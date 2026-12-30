// TagMochi inspects public container image metadata without pulling layers.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const version = "0.4.0"

func main() {
	if launchDesktop != nil && (desktop == "1" || (len(os.Args) == 2 && os.Args[1] == "--gui")) {
		launchDesktop()
		return
	}
	if len(os.Args) == 3 && os.Args[1] == "--serve" {
		os.Exit(serveOnly(os.Args[2]))
	}
	if runtime.GOOS == "windows" && len(os.Args) == 1 {
		if info, err := os.Stdin.Stat(); err == nil && info.Mode()&os.ModeCharDevice != 0 {
			interactive(os.Stdin, os.Stdout)
			return
		}
	}
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}
func printText(w io.Writer, r Result, l language) {
	fmt.Fprintf(w, "TagMochi %s   [%s]   %s   %s %d · %s\n", version, r.Status, r.CheckedAt, l.t("attempt"), r.Attempts, l.t(r.Status))
	for i, v := range []*Inventory{r.Image, r.Base, r.Mirror} {
		if v == nil {
			continue
		}
		fmt.Fprintf(w, "%-7s %s\n        %s\n        %s\n        %s\n", l.t([]string{"Image", "Base", "Mirror"}[i]), v.Source, v.Digest, fmt.Sprintf(l.t("count"), len(v.Platforms), v.Entries, v.Ignored), strings.Join(v.Platforms, ", "))
	}
	for i, list := range [][]string{r.Errors, r.Failures, r.Warnings} {
		for _, s := range list {
			if i == 0 && l != en {
				s = l.t("unknown") + " · " + l.line(s)
			}
			fmt.Fprintln(w, l.t([]string{"UNKNOWN", "FAIL", "WARN"}[i]), l.line(s))
		}
	}
}
func run(args []string, out, log io.Writer) int {
	return execute(args, out, log, defaultLanguage(en))
}
func execute(args []string, out, log io.Writer, l language) int {
	fs := flag.NewFlagSet("tagmochi", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	langOpt := fs.String("lang", "", "language")
	menuMode := fs.Bool("menu", false, "interactive mode")
	required := fs.String("require", "", "comma-separated required platforms, e.g. linux/amd64,linux/arm64")
	base := fs.String("base", "", "previous image or file:PATH")
	mirror := fs.String("mirror", "", "second registry image or file:PATH; fail on platform coverage differences")
	strict := fs.Bool("strict", false, "fail on duplicate platform declarations")
	noLoss := fs.Bool("no-loss", false, "fail on any platform loss vs --base")
	save := fs.String("save", "", "save raw candidate metadata to a new file")
	asJSON := fs.Bool("json", false, "emit a JSON report")
	attempts := fs.Int("attempts", 1, "maximum checks, retry on non-pass (1..10)")
	delay := fs.Duration("interval", 5*time.Second, "time between checks")
	timeout := fs.Duration("timeout", 18*time.Second, "HTTP timeout per request")
	confirm := fs.Bool("confirm", false, "require two consecutive good checks of unchanged candidate and mirror digests")
	demoMode := fs.Bool("demo", false, "replay embedded cases offline (may combine with --json)")
	guideMode := fs.Bool("guide", false, "read the user guide offline")
	ver := fs.Bool("version", false, "print version")
	fs.Usage = func() { l.help(log, fs) }
	var wantHelp bool
	fs.BoolVar(&wantHelp, "help", false, "help")
	fs.BoolVar(&wantHelp, "h", false, "help")
	err := fs.Parse(args)
	if *langOpt != "" {
		selected, ok := locale(*langOpt)
		if !ok {
			fmt.Fprintln(log, languages)
			return 2
		}
		l = selected
	}
	if err != nil {
		fmt.Fprintln(log, l.t("badArgs"), err)
		return 2
	}
	if wantHelp {
		l.help(out, fs)
		return 0
	}
	nf := fs.NFlag()
	fs.Visit(func(f *flag.Flag) {
		if f.Name == "lang" {
			nf--
		}
	})
	if *guideMode {
		if nf != 1 || fs.NArg() != 0 {
			fs.Usage()
			return 2
		}
		return printGuide(out, l)
	}
	if *menuMode {
		if nf != 1 || fs.NArg() != 0 {
			fs.Usage()
			return 2
		}
		menu(os.Stdin, out, l)
		return 0
	}
	if *demoMode {
		if fs.NArg() != 0 || nf > 1 && (!*asJSON || nf != 2) {
			fs.Usage()
			return 2
		}
		return demo(out, *asJSON, l)
	}
	if *ver {
		fmt.Fprintln(out, version)
		return 0
	}
	if fs.NArg() != 1 || (*noLoss && *base == "") || *attempts < 1 || *attempts > 10 || *timeout <= 0 || *delay < 0 || (*confirm && (*attempts < 2 || *delay == 0)) {
		fs.Usage()
		return 2
	}
	needs, e := requiredPlatforms(*required)
	if e != nil {
		fmt.Fprintln(log, l.t("badPlatform"), e)
		return 2
	}
	c := &http.Client{Timeout: *timeout, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 3 || req.URL.Scheme != "https" || req.URL.Host != via[0].URL.Host {
			return http.ErrUseLastResponse
		}
		return nil
	}}
	var r Result
	var raw []byte
	var lastOK string
	code := 2
	for i := 1; i <= *attempts; i++ {
		r = Result{Version: version, Attempts: i, Policy: Policy{needs, *noLoss, *strict}}
		raw = nil
		for j, src := range []string{fs.Arg(0), *base, *mirror} {
			if src == "" {
				continue
			}
			v, b, err := load(c, src)
			if err != nil {
				r.Errors = append(r.Errors, fmt.Sprintf("%s: %v", src, err))
				continue
			}
			switch j {
			case 0:
				r.Image = v
				raw = b
			case 1:
				r.Base = v
			case 2:
				r.Mirror = v
			}
		}
		r.CheckedAt = time.Now().UTC().Format(time.RFC3339)
		code = r.evaluate()
		if *confirm && code == 0 {
			key := r.Image.Digest
			if r.Mirror != nil {
				key += r.Mirror.Digest
			}
			if key != lastOK {
				lastOK = key
				r.Errors = append(r.Errors, "waiting for a second matching successful check")
				r.Status = "UNKNOWN"
				code = 2
			}
		} else {
			lastOK = ""
		}
		if code == 0 {
			break
		}
		if i < *attempts {
			fmt.Fprintf(log, "TagMochi %s %d/%d %s · %s\n", l.t("attempt"), i, *attempts, l.t(r.Status), fmt.Sprintf(l.t("retry"), delay.String()))
			time.Sleep(*delay)
		}
	}
	if *save != "" && raw != nil {
		if e := writeNew(*save, raw); e != nil {
			r.Errors = append(r.Errors, e.Error())
			r.Status = "UNKNOWN"
			code = 2
		}
	}
	if *asJSON {
		enc := json.NewEncoder(out)
		enc.SetIndent("", "  ")
		if err := enc.Encode(r); err != nil {
			fmt.Fprintln(log, err)
			return 2
		}
	} else {
		printText(out, r, l)
	}
	return code
}
func writeNew(path string, b []byte) error {
	f, e := os.OpenFile(filepath.Clean(path), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0644)
	if e != nil {
		return e
	}
	_, e = f.Write(b)
	closeErr := f.Close()
	if e != nil {
		return e
	}
	return closeErr
}
