package main

import (
	"encoding/json"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Quick lookups do not enter the project list, scheduler or history.
type previewImage struct {
	Ref        string   `json:"ref"`
	Digest     string   `json:"digest"`
	Platforms  []string `json:"platforms"`
	Duplicates []string `json:"duplicates"`
}
type previewResult struct {
	Image   *previewImage  `json:"image,omitempty"`
	Tags    []previewImage `json:"tags"`
	Updated string         `json:"updated,omitempty"`
	Error   string         `json:"error,omitempty"`
}

func preview(ref string, inv *Inventory) previewImage {
	return previewImage{ref, inv.Digest, inv.Platforms, append([]string{}, inv.Duplicates...)}
}

var patchTag = regexp.MustCompile(`^(v?\d{1,7}\.\d{1,7}\.)(\d{1,7})(-[a-zA-Z][\w.-]*)?$`)

// A neighbouring patch is just a candidate until its own platform list has been read.
func adjacentTags(c *http.Client, r reference) []previewImage {
	tags := []previewImage{}
	m := patchTag.FindStringSubmatch(r.ref)
	if m == nil {
		return tags
	}
	patch, _ := strconv.Atoi(m[2])
	client := *c
	client.Timeout = 3500 * time.Millisecond
	for _, next := range []int{patch - 1, patch + 1} {
		if next < 0 {
			continue
		}
		ref := r.host + "/" + r.repo + ":" + m[1] + strconv.Itoa(next) + m[3]
		inv, _, err := load(&client, ref)
		if err == nil {
			tags = append(tags, preview(ref, inv))
		}
	}
	return tags
}
func quickLookup(c *http.Client, name string) previewResult {
	r, e := parseRef(name)
	if e != nil || len(name) > 512 || strings.HasPrefix(name, "file:") {
		return previewResult{Error: "invalid"}
	}
	inv, _, err := load(c, name)
	if err != nil {
		code := "unavailable"
		switch {
		case strings.Contains(err.Error(), "HTTP 404"):
			code = "notFound"
		case strings.Contains(err.Error(), "HTTP 429"):
			code = "limited"
		case strings.Contains(err.Error(), "HTTP 401") || strings.Contains(err.Error(), "HTTP 403"):
			code = "denied"
		case strings.Contains(err.Error(), "platform") || strings.Contains(err.Error(), "descriptor"):
			code = "unreadable"
		}
		return previewResult{Error: code}
	}
	current := preview(name, inv)
	result := previewResult{Image: &current, Tags: []previewImage{}, Updated: time.Now().UTC().Format(time.RFC3339)}
	if r.host != "docker.io" {
		result.Tags = adjacentTags(c, r)
		return result
	}
	// The version catalogue is optional. A catalogue failure must not hide a good lookup.
	data, _, err := get(c, "https://hub.docker.com/v2/repositories/"+r.repo+"/tags?page_size=100", "", "application/json")
	var listing struct{ Results []json.RawMessage }
	if err != nil || json.Unmarshal(data, &listing) != nil {
		return result
	}
	for _, rec := range listing.Results[:min(100, len(listing.Results))] {
		var tag struct{ Name string }
		if json.Unmarshal(rec, &tag) != nil || !tagRE.MatchString(tag.Name) || tag.Name == r.ref {
			continue
		}
		ref := strings.TrimPrefix(r.repo, "library/") + ":" + tag.Name
		item, err := parseInventory(rec, ref)
		if err == nil {
			result.Tags = append(result.Tags, preview(ref, &item))
		}
	}
	return result
}
