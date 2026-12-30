package main

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestLegacyImport(t *testing.T) {
	root := t.TempDir()
	src, dst := filepath.Join(root, "ArchGuard"), filepath.Join(root, "TagMochi")
	m, e := newMonitor(src)
	if e != nil {
		t.Fatal(e)
	}
	preset := Project{ID: 1, Image: "nginx:alpine", Required: "linux/amd64", Paused: true}
	if !m.commit(Settings{Language: "ko", Sequence: 1, Projects: []Project{preset}, Schedule: Schedule{Time: "08:00", Daily: true, Enabled: true, Minutes: 20, Next: 1960000000}}) {
		t.Fatal("save")
	}
	m.history = []Observation{{Project: preset, Automatic: true, Check: Result{Status: "PASS", Version: "0.3.0"}}}
	m.saveHistory()
	os.WriteFile(filepath.Join(src, "session.url"), []byte("test-only"), 0600)
	if e = importLegacy(src, dst); e != nil {
		t.Fatal(e)
	}
	if _, e = os.Stat(filepath.Join(dst, "session.url")); !os.IsNotExist(e) {
		t.Fatal("unexpected session copy")
	}
	for _, f := range []string{"projects.json", "history.json"} {
		a, _ := os.ReadFile(filepath.Join(src, f))
		b, _ := os.ReadFile(filepath.Join(dst, f))
		if len(a) == 0 || !bytes.Equal(a, b) {
			t.Fatal(f)
		}
	}
	n, e := newMonitor(dst)
	if e != nil || n.cfg.Projects[0] != preset || n.cfg.Language != "ko" || n.cfg.Schedule != m.cfg.Schedule || len(n.history) != 1 {
		t.Fatal("incomplete copy", e)
	}
	n.act(Request{Op: "language", Language: "en"})
	if e = importLegacy(src, dst); e != nil {
		t.Fatal(e)
	}
	if last, e := newMonitor(dst); e != nil || last.cfg.Language != "en" {
		t.Fatal("profile replaced")
	}
	if old, e := newMonitor(src); e != nil || old.cfg.Language != "ko" {
		t.Fatal("source changed")
	}
}

func TestNoPartialImport(t *testing.T) {
	root := t.TempDir()
	src := filepath.Join(root, "source")
	dst := filepath.Join(root, "target")
	if err := importLegacy(src, dst); err != nil {
		t.Fatal(err)
	}
	m, _ := newMonitor(src)
	m.commit(m.cfg)
	os.WriteFile(filepath.Join(src, "history.json"), []byte("{"), 0600)
	if err := importLegacy(src, dst); err == nil {
		t.Error("accepted invalid history")
	}
	if _, err := os.Stat(dst); !os.IsNotExist(err) {
		t.Error("partial target exists")
	}
}

func TestTutorial(t *testing.T) {
	m, _ := newMonitor(t.TempDir())
	m.inspect = func(Project) Result { t.Fatal("unexpected request"); return Result{} }
	for _, requirement := range []string{"linux/arm64", "linux/amd64"} {
		r := m.act(Request{Op: "lesson", Platform: requirement})
		expected := "PASS"
		if requirement == "linux/arm64" {
			expected = "FAIL"
		}
		if r.Example == nil || r.Example.Status != expected || r.Example.Image.Entries != 1 || r.Example.Base.Entries != 2 {
			t.Fatal(r)
		}
	}
	if len(m.history)+len(m.cfg.Projects)+len(m.queue) != 0 {
		t.Fatal("lesson changed real state")
	}
}
