package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"
)

const historyLimit = 5000

type Project struct {
	ID                            int
	Image, Base, Mirror, Required string
	Paused                        bool
}
type Schedule struct {
	Enabled bool
	Daily   bool
	Time    string
	Minutes int
	Next    int64
}

func (s *Schedule) advance(now time.Time) {
	s.Next = 0
	if !s.Enabled {
		return
	}
	if !s.Daily {
		s.Next = now.Add(time.Duration(s.Minutes) * time.Minute).Unix()
		return
	}
	t, _ := time.Parse("15:04", s.Time)
	when := time.Date(now.Year(), now.Month(), now.Day(), t.Hour(), t.Minute(), 0, 0, now.Location())
	if !when.After(now) {
		when = when.AddDate(0, 0, 1)
	}
	s.Next = when.Unix()
}

type Settings struct {
	Language string
	Projects []Project
	Schedule Schedule
	Sequence int
}
type Observation struct {
	Project   Project
	Automatic bool
	Check     Result
}
type task struct {
	project Project
	auto    bool
}
type Monitor struct {
	sync.Mutex
	cfg       Settings
	history   []Observation
	active    map[int]bool
	queue     chan task
	dir       string
	rev       uint64
	diskError bool
	lastSave  int
	inspect   func(Project) Result
}

func decode(path string, x any) error {
	b, e := os.ReadFile(path)
	if os.IsNotExist(e) {
		return nil
	}
	if e != nil {
		return e
	}
	return json.Unmarshal(b, x)
}
func storeJSON(path string, x any) error {
	f, e := os.CreateTemp(filepath.Dir(path), ".saving-*")
	if e != nil {
		return e
	}
	defer os.Remove(f.Name())
	e = json.NewEncoder(f).Encode(x)
	if e == nil {
		e = f.Sync()
	}
	ce := f.Close()
	if e != nil {
		return e
	}
	if ce != nil {
		return ce
	}
	return os.Rename(f.Name(), path)
}
func newMonitor(dir string) (*Monitor, error) {
	if e := os.MkdirAll(dir, 0700); e != nil {
		return nil, e
	}
	m := &Monitor{dir: dir, rev: 1, queue: make(chan task, 1000), active: map[int]bool{}, inspect: inspectProject}
	m.cfg = Settings{Language: "zh-CN", Projects: []Project{}, Schedule: Schedule{Minutes: 360, Time: "09:00"}}
	if e := decode(filepath.Join(dir, "projects.json"), &m.cfg); e != nil {
		return nil, e
	}
	if e := decode(filepath.Join(dir, "history.json"), &m.history); e != nil {
		return nil, e
	}
	if len(m.cfg.Projects) > 1000 || !validSchedule(m.cfg.Schedule) {
		return nil, fmt.Errorf("invalid projects.json")
	}
	for _, p := range m.cfg.Projects {
		if _, e := validateProject(p); e != "" {
			return nil, fmt.Errorf("invalid image in projects.json")
		}
	}
	return m, nil
}
func inspectProject(p Project) Result {
	args := []string{"--json", "--strict", "--require", p.Required}
	if p.Base != "" {
		args = append(args, "--base", p.Base, "--no-loss")
	}
	if p.Mirror != "" {
		args = append(args, "--mirror", p.Mirror)
	}
	var data bytes.Buffer
	execute(append(args, "--", p.Image), &data, io.Discard, en)
	var r Result
	if json.Unmarshal(data.Bytes(), &r) != nil || r.Status == "" {
		return Result{Status: "UNKNOWN", CheckedAt: time.Now().UTC().Format(time.RFC3339), Errors: []string{"Invalid input"}}
	}
	return r
}
func validateProject(p Project) (Project, string) {
	p.Image = strings.TrimSpace(p.Image)
	p.Base = strings.TrimSpace(p.Base)
	p.Mirror = strings.TrimSpace(p.Mirror)
	for i, s := range []string{p.Image, p.Base, p.Mirror} {
		if i != 0 && s == "" {
			continue
		}
		if strings.HasPrefix(s, "file:") || len(s) > 512 {
			return p, "badRef"
		}
		if _, err := parseRef(s); err != nil {
			return p, "badRef"
		}
	}
	platforms, err := requiredPlatforms(strings.TrimSpace(p.Required))
	if err != nil || len(platforms) == 0 || len(p.Required) > 500 {
		return p, "badPlatform"
	}
	p.Required = strings.Join(platforms, ",")
	return p, ""
}
func identity(p Project) string {
	r, _ := parseRef(p.Image)
	return r.host + "/" + r.repo + "@" + r.ref
}
func validSchedule(s Schedule) bool {
	_, e := time.Parse("15:04", s.Time)
	return s.Minutes >= 1 && s.Minutes <= 43200 && len(s.Time) == 5 && e == nil
}

// Only the caller holding the monitor lock can publish a new configuration.
func (m *Monitor) commit(s Settings) bool {
	if storeJSON(filepath.Join(m.dir, "projects.json"), s) != nil {
		return false
	}
	m.cfg = s
	m.rev++
	return true
}
func (m *Monitor) enqueue(projects []Project, auto bool) int {
	n := 0
	for _, p := range projects {
		if m.active[p.ID] || auto && p.Paused {
			continue
		}
		m.active[p.ID] = true
		m.queue <- task{p, auto}
		n++
	}
	if n > 0 {
		m.rev++
	}
	return n
}
func (m *Monitor) saveHistory() {
	if len(m.history) > historyLimit {
		m.history = slices.Clone(m.history[len(m.history)-historyLimit:])
	}
	m.diskError = storeJSON(filepath.Join(m.dir, "history.json"), m.history) != nil
	m.lastSave = 0
}
func (m *Monitor) worker() {
	for t := range m.queue {
		r := m.inspect(t.project)
		m.Lock()
		m.history = append(m.history, Observation{t.project, t.auto, r})
		delete(m.active, t.project.ID)
		m.lastSave++
		if len(m.active) == 0 || m.lastSave >= 15 || len(m.history) > historyLimit+14 {
			m.saveHistory()
		}
		m.rev++
		m.Unlock()
		time.Sleep(250 * time.Millisecond)
	}
}
func (m *Monitor) tick(now time.Time) {
	m.Lock()
	defer m.Unlock()
	if m.lastSave > 0 || m.diskError {
		m.saveHistory()
		m.rev++
	}
	if !m.cfg.Schedule.Enabled || now.Unix() < m.cfg.Schedule.Next {
		return
	}
	s := m.cfg
	s.Schedule.advance(now)
	if !m.commit(s) {
		m.diskError = true
		m.rev++
		return
	}
	m.enqueue(m.cfg.Projects, true)
}
func (m *Monitor) start() {
	for i := 0; i < 3; i++ {
		go m.worker()
	}
	go func() {
		for now := range time.Tick(3 * time.Second) {
			m.tick(now)
		}
	}()
}

type Request struct {
	Op, Language, Platform, Image string
	Projects                      []Project
	IDs                           []int
	Schedule                      Schedule
	Run                           bool
	Rev                           uint64
}
type Reply struct {
	Example             *Result `json:",omitempty"`
	Error               string
	Row, Count, Skipped int
	Rev                 uint64
	Active              []int
	Settings            *Settings
	History             []Observation
	DiskError           bool
}

func (m *Monitor) act(q Request) Reply {
	m.Lock()
	defer m.Unlock()
	s := m.cfg
	res := Reply{}
	fail := func(e string) Reply { return Reply{Error: e} }
	switch q.Op {
	case "lesson":
		return lesson(q.Platform)
	case "state":
		res.Rev = m.rev
		if q.Rev == m.rev {
			return res
		}
		res.Settings = &s
		res.DiskError = m.diskError
		for id := range m.active {
			res.Active = append(res.Active, id)
		}
		res.History = slices.Clone(m.history[max(0, len(m.history)-historyLimit):])
		return res
	case "add", "edit":
		if len(q.Projects) < 1 || len(q.Projects) > 1000 {
			return fail("limit")
		}
		seen := map[string]int{}
		s.Projects = slices.Clone(s.Projects)
		for _, p := range s.Projects {
			seen[identity(p)] = p.ID
		}
		var pending []Project
		for i, item := range q.Projects {
			p, e := validateProject(item)
			if e != "" {
				return Reply{Error: e, Row: i + 1}
			}
			key := identity(p)
			if q.Op == "edit" {
				if len(q.Projects) != 1 || p.ID == 0 {
					return fail("badRef")
				}
				if m.active[p.ID] {
					return fail("busy")
				}
				if id := seen[key]; id != 0 && id != p.ID {
					return fail("duplicate")
				}
				idx := slices.IndexFunc(s.Projects, func(old Project) bool { return old.ID == p.ID })
				if idx < 0 {
					return fail("noSelection")
				}
				p.Paused = s.Projects[idx].Paused
				s.Projects[idx] = p
			} else {
				if seen[key] != 0 {
					res.Skipped++
					continue
				}
				s.Sequence++
				p.ID = s.Sequence
				seen[key] = p.ID
				s.Projects = append(s.Projects, p)
			}
			pending = append(pending, p)
		}
		if len(s.Projects) > 1000 {
			return fail("limit")
		}
		if !m.commit(s) {
			return fail("disk")
		}
		if q.Run {
			m.enqueue(pending, false)
		}
		res.Count = len(pending)
		return res
	case "run", "pause", "resume", "remove":
		var chosen, keep []Project
		for _, p := range s.Projects {
			if !slices.Contains(q.IDs, p.ID) {
				keep = append(keep, p)
				continue
			}
			chosen = append(chosen, p)
			if q.Op == "remove" {
				if m.active[p.ID] {
					return fail("busy")
				}
				continue
			}
			p.Paused = q.Op == "pause"
			keep = append(keep, p)
		}
		if len(chosen) == 0 {
			return fail("noSelection")
		}
		if q.Op == "run" {
			res.Count = m.enqueue(chosen, false)
			return res
		}
		s.Projects = keep
		res.Count = len(chosen)
	case "schedule":
		if !validSchedule(q.Schedule) {
			return fail("invalidSchedule")
		}
		s.Schedule = q.Schedule
		s.Schedule.advance(time.Now())
	case "language":
		if !slices.Contains([]string{"zh-CN", "en", "ja", "ko", "zh-TW"}, q.Language) {
			return fail("invalid")
		}
		s.Language = q.Language
	default:
		return fail("invalid")
	}
	if !m.commit(s) {
		return fail("disk")
	}
	return res
}
