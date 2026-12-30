package main

import (
	"bytes"
	"encoding/json"

	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestOfflineSuite(t *testing.T) {
	var b bytes.Buffer
	if run([]string{"--demo", "--json"}, &b, io.Discard) != 0 {
		t.Fatal(b.String())
	}
	var all []demoResult
	if e := json.Unmarshal(b.Bytes(), &all); e != nil || len(all) != 13 {
		t.Fatalf("%v count=%d", e, len(all))
	}
	for i, r := range all {
		want := []string{"FAIL", "PASS", "FAIL", "FAIL", "FAIL", "PASS", "FAIL", "PASS", "PASS", "FAIL", "FAIL", "FAIL", "FAIL"}[i]
		if r.Check.Status != want {
			t.Errorf("%s: %s", r.Name, r.Check.Status)
		}
	}
	inv := all[0].Check.Image
	if inv.Ignored != 5 || inv.Entries != 5 || len(inv.Platforms) != 1 || len(inv.Duplicates) != 1 || inv.Duplicates[0] != "linux/amd64 x5" {
		t.Fatalf("%+v", inv)
	}
	if len(all[6].Check.Failures) != 1 || all[6].Check.Failures[0] != "Missing at mirror: linux/arm64" {
		t.Fatal(all[6].Check)
	}
}

func TestTraceableFixtures(t *testing.T) {
	var list []struct{ File, Source, Digest string }
	b, _ := samples.ReadFile("testdata/sources.json")
	if json.Unmarshal(b, &list) != nil || len(list) != 22 {
		t.Fatal("missing provenance")
	}
	for _, item := range list {
		b, e := samples.ReadFile("testdata/" + item.File)
		if e != nil {
			t.Fatal(e)
		}
		v, e := parseInventory(b, item.Source)
		if e != nil || v.Digest != item.Digest {
			t.Errorf("%s: %s %v", item.Source, v.Digest, e)
		}
	}
}
func TestCLI(t *testing.T) {
	for _, c := range []struct {
		name, args, status string
		code               int
	}{
		{"inspection", "file:testdata/neo4j.json", "INFO", 0},
		{"missing", "--require linux/arm64 file:testdata/sdoc-2.0.10.json", "FAIL", 1},
		{"lossWarn", "--base file:testdata/sdoc-2.0.9.json file:testdata/sdoc-2.0.10.json", "WARN", 0},
		{"lossBlocks", "--no-loss --base file:testdata/sdoc-2.0.9.json file:testdata/sdoc-2.0.10.json", "FAIL", 1},
		{"unknown", "--require linux/arm64 file:testdata/not-found.json", "UNKNOWN", 2},
		{"unknownBase", "--base file:missing file:testdata/neo4j.json", "UNKNOWN", 2},
		{"unknownMirror", "--mirror file:missing file:testdata/neo4j.json", "UNKNOWN", 2},
		{"duplicates", "--strict file:testdata/prom-broken.json", "FAIL", 1},
		{"warnDuplicate", "file:testdata/prom-broken.json", "WARN", 0},
		{"variant", "--require linux/arm/v7,linux/arm64/v8 file:testdata/prom-before.json", "PASS", 0},
		{"wrongVariant", "--require linux/arm/v6 file:testdata/prom-before.json", "FAIL", 1},
		{"sameMirror", "--mirror file:testdata/neo4j.json file:testdata/box-ghcr.json", "PASS", 0},
		{"extraMirror", "--mirror file:testdata/nginx.json file:testdata/neo4j.json", "FAIL", 1},
		{"twoObservations", "--confirm --attempts 2 --interval 1ms --require linux/amd64 file:testdata/neo4j.json", "PASS", 0},
		{"retry", "--attempts 2 --interval 0s --require linux/arm64 file:testdata/box-hub.json", "FAIL", 1},
	} {
		t.Run(c.name, func(t *testing.T) {
			var b bytes.Buffer
			got := run(append([]string{"--json"}, strings.Fields(c.args)...), &b, io.Discard)
			var r Result
			if e := json.Unmarshal(b.Bytes(), &r); e != nil || got != c.code || r.Status != c.status {
				t.Fatalf("%d %s %v", got, b.String(), e)
			}
			if (c.name == "twoObservations" || c.name == "retry") && r.Attempts != 2 {
				t.Fatal("unexpected attempt count")
			}
		})
	}
}
func TestInvalidOptions(t *testing.T) {
	for _, args := range []string{"", "--no-loss x", "--require linux x", "--require linux/amd64, x", "--confirm x", "--timeout 0s x", "--attempts 11 x", "--demo other", "--demo --mirror x", "--unknown"} {
		if run(strings.Fields(args), io.Discard, io.Discard) != 2 {
			t.Error(args)
		}
	}
}
func TestSave(t *testing.T) {
	f := filepath.Join(t.TempDir(), "report.json")
	args := []string{"--save", f, "file:testdata/prom-before.json"}
	if run(args, io.Discard, io.Discard) != 0 {
		t.Fatal("cannot save")
	}
	if run(args, io.Discard, io.Discard) != 2 {
		t.Fatal("should not overwrite")
	}
	src, _ := os.ReadFile("testdata/prom-before.json")
	dst, _ := os.ReadFile(f)
	if !bytes.Equal(src, dst) {
		t.Fatal("metadata changed")
	}
}
func TestVariants(t *testing.T) {
	if covers("linux/arm/v7", "linux/arm/v6") || covers("linux/arm64", "linux/arm") || !covers("linux/arm/v7", "linux/arm") {
		t.Error("arm matching")
	}
	if covers("windows/amd64@10.0.1", "windows/amd64@10.0.2") {
		t.Error("windows")
	}
}
func TestInvalidInventory(t *testing.T) {
	for _, s := range []string{"{", "null", `{"schemaVersion":2,"manifests":[]}`, `{"schemaVersion":2,"manifests":[{}]}`, `{"schemaVersion":2,"manifests":[{"mediaType":"application/vnd.oci.image.index.v1+json"}]}`, `{"schemaVersion":2,"manifests":[{"platform":{"os":"unknown","architecture":"unknown"}}]}`, `{"schemaVersion":2,"config":{},"layers":[]}`} {
		if _, e := parseInventory([]byte(s), "test"); e == nil {
			t.Errorf("accepted %q", s)
		}
	}
}
func TestReference(t *testing.T) {
	for _, s := range []string{"http://localhost/a", "../x", "ghcr.io/x", "a:", "abc@sha256:01", "host.local/repo:tag", "x//a", "UPPER/lower", "quay.io/ns/../../file"} {
		if _, e := parseRef(s); e == nil {
			t.Error(s)
		}
	}
	if r, e := parseRef("nginx"); e != nil || r.repo != "library/nginx" || r.ref != "latest" {
		t.Error(r)
	}
}

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestPublicRegistry(t *testing.T) {
	b, _ := os.ReadFile("testdata/box-ghcr.json")
	n := 0
	c := &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
		n++
		var body string
		code := 200
		switch n {
		case 1:
			code = 401
		case 2:
			if r.URL.Query().Get("scope") != "repository:org/box:pull" {
				t.Error(r.URL)
			}
			body = `{"token":"sample"}`
		case 3:
			if r.Header.Get("Authorization") != "Bearer sample" {
				t.Error("token")
			}
			body = string(b)
		case 4:
			body = string(b)
		default:
			code = 429
		}
		return &http.Response{StatusCode: code, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}
	if _, _, e := load(c, "ghcr.io/org/box@"+digestOf(b)); e != nil {
		t.Fatal(e)
	}
	if _, _, e := load(c, "ghcr.io/org/box@sha256:"+strings.Repeat("0", 64)); e == nil {
		t.Error("digest")
	}
	if _, _, e := load(c, "nginx:latest"); e == nil || !strings.Contains(e.Error(), "429") {
		t.Error(e)
	}
}
func TestInteractive(t *testing.T) {
	t.Setenv("TAGMOCHI_LANG", "zh-CN")
	var b bytes.Buffer
	interactive(strings.NewReader("1\n2\n../bad\n0\n"), &b)
	if !strings.Contains(b.String(), "13/13 "+cn.t("matched")) {
		t.Fatal(b.String())
	}
}
func TestSizeLimit(t *testing.T) {
	if _, e := readLimit(strings.NewReader(strings.Repeat("x", maxDocument+1))); e == nil {
		t.Error("missing size limit")
	}
}
