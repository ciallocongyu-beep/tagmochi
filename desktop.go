package main

import (
	"compress/gzip"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed ui/*
var static embed.FS
var launchDesktop func()
var desktop = "0"

type localServer struct {
	monitor      *Monitor
	host, secret string
	quit         chan struct{}
}

func (s *localServer) stop() {
	select {
	case s.quit <- struct{}{}:
	default:
	}
}
func (s *localServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if r.Host != s.host {
		http.Error(w, "invalid host", 403)
		return
	}
	if r.URL.Path != "/api" {
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "" {
			name = "index.html"
		}
		typ := map[string]string{"index.html": "text/html; charset=utf-8", "style.css": "text/css", "app.js": "text/javascript; charset=utf-8", "lang.js": "text/javascript; charset=utf-8", "mark.svg": "image/svg+xml", "empty.svg": "image/svg+xml", "help.js": "text/javascript; charset=utf-8", "guide.js": "text/javascript; charset=utf-8", "learn.css": "text/css", "images.js": "text/javascript; charset=utf-8", "yaml.min.js": "text/javascript", "features.js": "text/javascript; charset=utf-8", "features.css": "text/css"}[name]
		b, e := static.ReadFile("ui/" + name)
		if e != nil || typ == "" || r.Method != "GET" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", typ)
		w.Write(b)
		return
	}
	if r.Method != "POST" || r.Header.Get("X-TagMochi") != s.secret || r.Header.Get("Origin") != "http://"+s.host {
		http.Error(w, "forbidden", 403)
		return
	}
	var q Request
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20)).Decode(&q) != nil {
		http.Error(w, "invalid request", 400)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if q.Op == "lookup" {
		c := &http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		json.NewEncoder(w).Encode(quickLookup(c, q.Image))
		return
	}
	if q.Op == "quit" {
		s.monitor.Lock()
		busy := len(s.monitor.active) > 0
		s.monitor.Unlock()
		if busy {
			json.NewEncoder(w).Encode(Reply{Error: "busy"})
			return
		}
		io.WriteString(w, "{}")
		time.AfterFunc(250*time.Millisecond, s.stop)
		return
	}
	response := s.monitor.act(q)
	var dst io.Writer = w
	if len(response.History) > 30 && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		g, _ := gzip.NewWriterLevel(w, gzip.BestSpeed)
		defer g.Close()
		dst = g
	}
	json.NewEncoder(dst).Encode(response)
}
func startServer(dir string) (*localServer, string, func(), error) {
	m, e := newMonitor(dir)
	if e != nil {
		return nil, "", nil, e
	}
	var key [24]byte
	if _, e = rand.Read(key[:]); e != nil {
		return nil, "", nil, e
	}
	ln, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return nil, "", nil, e
	}
	s := &localServer{m, ln.Addr().String(), hex.EncodeToString(key[:]), make(chan struct{}, 1)}
	url := "http://" + s.host + "/#" + s.secret
	srv := http.Server{Handler: s, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 45 * time.Second}
	addr := filepath.Join(dir, "session.url")
	if e = os.WriteFile(addr, []byte(url), 0600); e != nil {
		ln.Close()
		return nil, "", nil, e
	}
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.stop()
		}
	}()
	m.start()
	return s, url, func() {
		srv.Close()
		os.Remove(addr)
		m.Lock()
		defer m.Unlock()
		if m.lastSave > 0 || m.diskError {
			m.saveHistory()
		}
	}, nil
}
func serveOnly(dir string) int {
	s, url, closeAll, e := startServer(dir)
	if e != nil {
		fmt.Fprintln(os.Stderr, e)
		return 2
	}
	defer closeAll()
	fmt.Println(url)
	<-s.quit
	return 0
}
