package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io"
)

//go:embed testdata/*.json
var samples embed.FS

type scenario struct{ name, image, base, mirror, expected string }

var scenarios = []scenario{
	{"Prometheus Operator v0.95.1", "prom-broken", "prom-before", "", "FAIL"},
	{"Prometheus Operator v0.95.2", "prom-after", "prom-before", "", "PASS"},
	{"Seafile sdoc 2.0.10", "sdoc-2.0.10", "sdoc-2.0.9", "", "FAIL"},
	{"Seafile sdoc 3.0.7", "sdoc-3.0.7", "sdoc-3.0.6", "", "FAIL"},
	{"Traefik v3.6.7 (digest)", "traefik-broken", "traefik-before", "", "FAIL"},
	{"Traefik v3.6.7 (tag)", "traefik-after", "traefik-before", "", "PASS"},
	{"box 2.7.0 GHCR vs Hub", "box-ghcr", "", "box-hub", "FAIL"},
	{"Neo4j 5.26.34", "neo4j", "", "", "PASS"},
	{"nginx 1.30.8-alpine", "nginx", "", "", "PASS"},
	{"Pushgateway v1.11.5", "raw-pushgateway-v1.11.5", "", "raw-pushgateway-quay", "FAIL"},
	{"Redmine 7.0.4-trixie", "raw-redmine-7.0.4-trixie", "raw-redmine-7.0-trixie", "", "FAIL"},
	{"Redmine 6.1.7-trixie", "raw-redmine-6.1.7-trixie", "raw-redmine-6.1-trixie", "", "FAIL"},
	{"Redmine 6.0.13-trixie", "raw-redmine-6.0.13-trixie", "raw-redmine-6.0-trixie", "", "FAIL"},
}

type demoResult struct {
	Name, Expected string
	Check          Result
}

func demo(w io.Writer, asJSON bool, l language) int {
	var results []demoResult
	matched := 0
	if !asJSON {
		fmt.Fprintln(w, "TagMochi "+version+" · "+l.t("offline")+" · 2026-12-30", l.t("demoNote"))
	}
	for _, tc := range scenarios {
		r := Result{Version: version, CheckedAt: "snapshot", Attempts: 1, Policy: Policy{[]string{"linux/amd64", "linux/arm64"}, true, true}}
		for i, key := range []string{tc.image, tc.base, tc.mirror} {
			if key == "" {
				continue
			}
			b, e := samples.ReadFile("testdata/" + key + ".json")
			if e != nil {
				fmt.Fprintln(w, e)
				return 2
			}
			v, e := parseInventory(b, key)
			if e != nil {
				fmt.Fprintln(w, e)
				return 2
			}
			switch i {
			case 0:
				r.Image = &v
			case 1:
				r.Base = &v
			case 2:
				r.Mirror = &v
			}
		}
		r.evaluate()
		results = append(results, demoResult{tc.name, tc.expected, r})
		if r.Status == tc.expected {
			matched++
		}
		if !asJSON {
			fmt.Fprintf(w, "\n%-30s %s %-5s %s %-5s   %s %d\n", tc.name, l.t("expected"), tc.expected, l.t("actual"), r.Status, l.t("platforms"), len(r.Image.Platforms))
			for _, f := range r.Failures {
				fmt.Fprintln(w, "   ", l.line(f))
			}
		}
	}
	if asJSON {
		if e := json.NewEncoder(w).Encode(results); e != nil {
			return 2
		}
	} else {
		fmt.Fprintf(w, "\n%d/%d %s\n", matched, len(results), l.t("matched"))
	}
	if matched != len(results) {
		return 1
	}
	return 0
}
