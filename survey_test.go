package main

import (
	"bufio"
	"compress/gzip"
	"encoding/json"
	"os"
	"testing"
)

// Run with TAGMOCHI_SURVEY_OUT set to a new output path to replay the full
// public dataset. This opt-in test does not write to tracked data.
func TestPublicSurvey(t *testing.T) {
	dest := os.Getenv("TAGMOCHI_SURVEY_OUT")
	if dest == "" {
		t.Skip("set TAGMOCHI_SURVEY_OUT to replay captured public tags")
	}
	input, err := os.Open("reports/samples.jsonl.gz")
	if err != nil {
		t.Fatal(err)
	}
	defer input.Close()
	gz, err := gzip.NewReader(input)
	if err != nil {
		t.Fatal(err)
	}
	defer gz.Close()
	f, err := os.OpenFile(dest, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0644)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	sc := bufio.NewScanner(gz)
	sc.Buffer(nil, maxDocument*2)
	enc := json.NewEncoder(f)
	total := 0
	for sc.Scan() {
		var pair struct {
			Repo        string
			Base, Image json.RawMessage
			Last        bool
		}
		if err = json.Unmarshal(sc.Bytes(), &pair); err != nil {
			t.Fatal(err)
		}
		r := Result{Version: version, Policy: Policy{Strict: true, NoLoss: true}, Attempts: 1, CheckedAt: "snapshot"}
		names := []string{}
		for i, raw := range []json.RawMessage{pair.Base, pair.Image} {
			var tag struct{ Name string }
			if err = json.Unmarshal(raw, &tag); err != nil {
				t.Fatal(err)
			}
			names = append(names, tag.Name)
			inv, e := parseInventory(raw, pair.Repo+":"+tag.Name)
			if e != nil {
				r.Errors = append(r.Errors, e.Error())
				continue
			}
			if i == 0 {
				r.Base = &inv
			} else {
				r.Image = &inv
			}
		}
		r.evaluate()
		if err = enc.Encode(map[string]any{"repo": pair.Repo, "pair": names, "last": pair.Last, "result": r}); err != nil {
			t.Fatal(err)
		}
		total++
	}
	if err = sc.Err(); err != nil {
		t.Fatal(err)
	}
	if total < 1 {
		t.Fatal("no records")
	}
	t.Log("pairs checked", total)
}
