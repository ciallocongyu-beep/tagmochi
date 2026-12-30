package main

import (
	"bufio"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
)

type language int

const (
	en language = iota
	cn
	tw
	ja
	ko
)
const languages = "1 简体中文 (zh-CN)   2 English (en)   3 日本語 (ja)   4 한국어 (ko)   5 繁體中文 (zh-TW)"

func locale(s string) (language, bool) {
	switch strings.ReplaceAll(strings.ToLower(s), "_", "-") {
	case "en", "en-us", "en-gb", "2":
		return en, true
	case "zh", "zh-cn", "zh-hans", "1":
		return cn, true
	case "zh-tw", "zh-hant", "zh-hk", "5":
		return tw, true
	case "ko", "ko-kr", "4":
		return ko, true
	case "ja", "ja-jp", "3":
		return ja, true
	}
	return en, false
}
func defaultLanguage(fallback language) language {
	lang := os.Getenv("TAGMOCHI_LANG")
	if lang == "" {
		lang = os.Getenv("ARCHGUARD_LANG")
	}
	if l, ok := locale(lang); ok {
		return l
	}
	return fallback
}
func (l language) t(key string) string {
	if words, ok := translations[key]; ok {
		return words[l]
	}
	return key
}
func (l language) line(s string) string {
	if s == "waiting for a second matching successful check" {
		return l.t("waiting")
	}
	k, detail, ok := strings.Cut(s, ": ")
	if _, found := translations[k]; found && ok {
		return l.t(k) + ": " + detail
	}
	return s
}
func (l language) help(w io.Writer, fs *flag.FlagSet) {
	fmt.Fprintf(w, "TagMochi %s | %s\n%s: tagmochi [flags] IMAGE[:TAG] | file:PATH\n%s: tagmochi --require linux/amd64,linux/arm64 nginx:alpine\n%s: docker.io, quay.io, ghcr.io\n%s: 0 PASS/WARN/INFO, 1 FAIL, 2 UNKNOWN\n%s\n%s:\n", version, l.t("title"), l.t("usage"), l.t("example"), l.t("registry"), l.t("codes"), languages, l.t("flags"))
	fs.VisitAll(func(f *flag.Flag) {
		if f.Name == "h" || f.Name == "help" {
			return
		}
		suffix := ""
		if f.DefValue != "false" {
			suffix = " " + map[string]string{"require": "LIST", "base": "IMAGE", "mirror": "IMAGE", "save": "PATH", "interval": "DURATION", "attempts": "N", "timeout": "DURATION", "lang": "CODE"}[f.Name]
		}
		fmt.Fprintf(w, "  %-23s %s\n", "--"+f.Name+suffix, l.t(f.Name))
	})
}
func interactive(in io.Reader, out io.Writer) { menu(in, out, defaultLanguage(cn)) }
func menu(in io.Reader, out io.Writer, l language) {
	scan := bufio.NewScanner(in)
	ask := func(label string) (string, bool) {
		fmt.Fprint(out, l.t(label), " > ")
		if !scan.Scan() {
			return "", false
		}
		return strings.TrimSpace(scan.Text()), true
	}
	for {
		fmt.Fprintf(out, "\nTagMochi %s  |  %s\n%s\n[1] %s\n[2] %s\n[3] %s / Language\n[0] %s\n", version, l.t("title"), l.t("intro"), l.t("offline"), l.t("online"), l.t("language"), l.t("exit"))
		s, ok := ask("select")
		if !ok {
			return
		}
		switch s {
		case "0", "":
			return
		case "1":
			demo(out, false, l)
		case "3":
			fmt.Fprintln(out, languages)
			choice, more := ask("select")
			if !more {
				return
			}
			if next, valid := locale(choice); valid {
				l = next
			} else {
				fmt.Fprintln(out, l.t("invalid"))
			}
		case "2":
			image, more := ask("image")
			if !more {
				return
			}
			if _, e := parseRef(image); e != nil {
				fmt.Fprintln(out, l.t("badRef"))
				continue
			}
			req, more := ask("required")
			if !more {
				return
			}
			if req == "" {
				req = "linux/amd64,linux/arm64"
			}
			if _, e := requiredPlatforms(req); e != nil {
				fmt.Fprintln(out, l.t("badPlatform"))
				continue
			}
			args := []string{"--require", req, "--strict"}
			valid := true
			for i, prompt := range []string{"previous", "other"} {
				ref, more := ask(prompt)
				if !more {
					return
				}
				if ref == "" {
					continue
				}
				if _, e := parseRef(ref); e != nil {
					fmt.Fprintln(out, l.t("badRef"))
					valid = false
					break
				}
				if i == 0 {
					args = append(args, "--base", ref, "--no-loss")
				} else {
					args = append(args, "--mirror", ref)
				}
			}
			if !valid {
				continue
			}
			fmt.Fprintln(out, l.t("read"))
			execute(append(args, "--", image), out, out, l)
		default:
			fmt.Fprintln(out, l.t("invalid"))
		}
	}
}
