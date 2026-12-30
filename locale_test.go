package main

import (
	"bytes"
	"io"
	"strings"
	"testing"
)

func TestTranslations(t *testing.T) {
	for name, set := range translations {
		for _, text := range set {
			if text == "" || strings.Count(text, "%") != strings.Count(set[0], "%") {
				t.Fatalf("invalid text %s: %s", name, text)
			}
		}
	}
	var ref bytes.Buffer
	if run([]string{"--demo", "--json"}, &ref, io.Discard) != 0 {
		t.Fatal("demo")
	}
	for i, id := range []string{"zh-CN", "en", "ja", "ko", "zh-TW"} {
		t.Run(id, func(t *testing.T) {
			l, ok := locale(id)
			if !ok {
				t.Fatal(id)
			}
			var w bytes.Buffer
			menu(strings.NewReader("3\n"+string(rune('1'+i))+"\n1\n0\n"), &w, cn)
			for _, s := range []string{l.t("title"), l.t("Missing required platforms"), "13/13 " + l.t("matched")} {
				if !strings.Contains(w.String(), s) {
					t.Error(s)
				}
			}
			w.Reset()
			if run([]string{"--lang", id, "--help"}, &w, io.Discard) != 0 || !strings.Contains(w.String(), l.t("usage")) {
				t.Fatal(w.String())
			}
			w.Reset()
			if run([]string{"--lang", id, "--demo", "--json"}, &w, io.Discard) != 0 || !bytes.Equal(ref.Bytes(), w.Bytes()) {
				t.Fatal("JSON changed")
			}
			w.Reset()
			if run([]string{"--lang", id, "--require", "linux/arm64", "file:testdata/prom-broken.json"}, &w, io.Discard) != 1 || !strings.Contains(w.String(), l.t("Missing required platforms")) {
				t.Error(w.String())
			}
		})
	}
	if run([]string{"--lang", "invalid", "--demo"}, io.Discard, io.Discard) != 2 {
		t.Fatal("unsupported language")
	}
}
func TestWindowsBuildChanges(t *testing.T) {
	tests := []struct {
		have, need string
		want       bool
	}{
		{"windows/amd64@10.0.20348.6500", "windows/amd64@10.0.20348.5873", true},
		{"windows/amd64@10.0.26100.6500", "windows/amd64@10.0.20348.5873", false},
		{"windows/arm64@10.0.20348.6500", "windows/amd64@10.0.20348.5873", false},
		{"windows/amd64", "windows/amd64@10.0.20348.5873", false},
		{"linux/amd64@10.0.20348.6500", "linux/amd64@10.0.20348.5873", false},
	}
	for _, tc := range tests {
		if covers(tc.have, tc.need) != tc.want {
			t.Errorf("%+v", tc)
		}
	}
}
