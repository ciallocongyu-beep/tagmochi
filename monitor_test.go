package main

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestBatchProjects(t *testing.T) {
	dir := t.TempDir()
	m, e := newMonitor(dir)
	if e != nil {
		t.Fatal(e)
	}
	add := func(names ...string) Reply {
		var p []Project
		for _, x := range names {
			p = append(p, Project{Image: x, Required: "linux/amd64,linux/arm64"})
		}
		return m.act(Request{Op: "add", Projects: p})
	}
	if res := add("nginx", "file:example"); res.Error != "badRef" || res.Row != 2 || len(m.cfg.Projects) != 0 {
		t.Fatal(res)
	}
	if res := add("redis", "nginx", "docker.io/library/nginx:latest"); res.Count != 2 || res.Skipped != 1 {
		t.Fatal(res)
	}
	if r := m.act(Request{Op: "language", Language: "ja"}); r.Error != "" {
		t.Fatal(r)
	}
	if r := m.act(Request{Op: "pause", IDs: []int{1}}); r.Error != "" {
		t.Fatal(r)
	}
	m, e = newMonitor(dir)
	if e != nil || m.cfg.Language != "ja" || len(m.cfg.Projects) != 2 || !m.cfg.Projects[0].Paused {
		t.Fatal(e)
	}
	if m.enqueue(m.cfg.Projects, true) != 1 || m.enqueue(m.cfg.Projects, true) != 0 || m.enqueue(m.cfg.Projects, false) != 1 {
		t.Fatal("invalid queue handling")
	}
	if r := m.act(Request{Op: "remove", IDs: []int{2}}); r.Error != "busy" {
		t.Fatal("queued project removed")
	}
}
func TestScheduleNext(t *testing.T) {
	now := time.Date(2026, 12, 31, 23, 59, 0, 0, time.FixedZone("local", 8*3600))
	s := Schedule{Enabled: true, Daily: true, Time: "00:05", Minutes: 30}
	s.advance(now)
	if s.Next != now.Add(6*time.Minute).Unix() {
		t.Fatal(s)
	}
	s.Daily = false
	s.advance(now)
	if s.Next != now.Add(30*time.Minute).Unix() {
		t.Fatal(s)
	}
	s.Enabled = false
	s.advance(now)
	if s.Next != 0 {
		t.Fatal(s)
	}
}
func TestOverdueAndPersistence(t *testing.T) {
	d := t.TempDir()
	m, _ := newMonitor(d)
	m.cfg.Projects = []Project{{ID: 1, Image: "nginx", Required: "linux/arm64"}}
	m.cfg.Sequence = 1
	m.cfg.Schedule = Schedule{Enabled: true, Minutes: 1, Time: "09:30", Next: 1}
	m.tick(time.Now())
	m.tick(time.Now())
	if len(m.queue) != 1 {
		t.Fatal("missed intervals must be coalesced")
	}
	close(m.queue)
	m.inspect = func(Project) Result { return Result{Status: "PASS"} }
	m.worker()
	if m.act(Request{Op: "remove", IDs: []int{1}}).Error != "" {
		t.Fatal("cannot remove")
	}
	after, e := newMonitor(d)
	if e != nil || len(after.history) != 1 || !after.history[0].Automatic || len(after.cfg.Projects) != 0 {
		t.Fatal("history should outlive project", e)
	}
	if e = os.WriteFile(filepath.Join(d, "history.json"), []byte("{"), 0600); e != nil {
		t.Fatal(e)
	}
	if _, e = newMonitor(d); e == nil {
		t.Fatal("broken data should not be overwritten")
	}
}
func TestServiceBoundary(t *testing.T) {
	m, _ := newMonitor(t.TempDir())
	s := localServer{host: "127.0.0.1:23456", secret: "local-only", monitor: m}
	for _, test := range []struct {
		origin, secret string
		want           int
	}{{"http://" + s.host, s.secret, 200}, {"https://example.net", s.secret, 403}, {"http://" + s.host, "", 403}} {
		r := httptest.NewRequest("POST", "http://"+s.host+"/api", strings.NewReader(`{"Op":"state"}`))
		r.Header.Set("Origin", test.origin)
		r.Header.Set("X-TagMochi", test.secret)
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if w.Code != test.want {
			t.Fatal(w.Code)
		}
	}
}
