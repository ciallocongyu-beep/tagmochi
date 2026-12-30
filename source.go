package main

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
)

const maxDocument = 8 << 20
const accept = "application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"

var repoPart = regexp.MustCompile(`^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*$`)
var tagRE = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,127}$`)

type reference struct{ host, repo, ref string }

func parseRef(s string) (reference, error) {
	var r reference
	name, dig, pinned := strings.Cut(s, "@")
	if pinned && !validDigest.MatchString(dig) {
		return r, fmt.Errorf("expected sha256 digest")
	}
	tag := "latest"
	if pos := strings.LastIndex(name, ":"); pos > strings.LastIndex(name, "/") {
		name, tag = name[:pos], name[pos+1:]
	}
	if !tagRE.MatchString(tag) {
		return r, fmt.Errorf("invalid image tag")
	}
	if pinned {
		tag = dig
	}
	host := "docker.io"
	if h, rest, ok := strings.Cut(name, "/"); ok && (strings.ContainsAny(h, ".:") || h == "localhost") {
		host, name = h, rest
	}
	switch host {
	case "docker.io", "index.docker.io", "registry-1.docker.io":
		host = "docker.io"
		if !strings.Contains(name, "/") {
			name = "library/" + name
		}
	case "quay.io", "ghcr.io":
		if !strings.Contains(name, "/") {
			return r, fmt.Errorf("expected namespace/image")
		}
	default:
		return r, fmt.Errorf("unsupported registry %q", host)
	}
	for _, p := range strings.Split(name, "/") {
		if !repoPart.MatchString(p) {
			return r, fmt.Errorf("invalid repository; use file:PATH for local JSON")
		}
	}
	return reference{host, name, tag}, nil
}
func digestOf(b []byte) string { return fmt.Sprintf("sha256:%x", sha256.Sum256(b)) }
func readLimit(reader io.Reader) ([]byte, error) {
	b, e := io.ReadAll(io.LimitReader(reader, maxDocument+1))
	if len(b) > maxDocument {
		return nil, fmt.Errorf("input exceeds 8 MiB")
	}
	return b, e
}
func get(c *http.Client, endpoint, token, types string) ([]byte, int, error) {
	req, err := http.NewRequest("GET", endpoint, nil)
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("User-Agent", "TagMochi/"+version)
	req.Header.Set("Accept", types)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, e := c.Do(req)
	if e != nil {
		return nil, 0, e
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, resp.StatusCode, fmt.Errorf("%s returned HTTP %d", req.URL.Hostname(), resp.StatusCode)
	}
	b, e := readLimit(resp.Body)
	return b, resp.StatusCode, e
}

// Anonymous pull tokens are obtained only from the registry's fixed public endpoint.
func download(c *http.Client, r reference) ([]byte, error) {
	host := r.host
	if host == "docker.io" {
		if !validDigest.MatchString(r.ref) {
			b, _, e := get(c, "https://hub.docker.com/v2/repositories/"+r.repo+"/tags/"+r.ref, "", "application/json")
			return b, e
		}
		host = "registry-1.docker.io"
	}
	api := "https://" + host + "/v2/" + r.repo + "/manifests/" + r.ref
	b, status, e := get(c, api, "", accept)
	if status == 401 {
		tokenURL, service := "https://"+host+"/token", host
		if host == "registry-1.docker.io" {
			tokenURL, service = "https://auth.docker.io/token", "registry.docker.io"
		}
		if host == "quay.io" {
			tokenURL = "https://quay.io/v2/auth"
		}
		params := url.Values{"service": {service}, "scope": {"repository:" + r.repo + ":pull"}}
		body, _, err := get(c, tokenURL+"?"+params.Encode(), "", "application/json")
		if err != nil {
			return nil, err
		}
		var auth struct {
			Token       string
			AccessToken string `json:"access_token"`
		}
		if json.Unmarshal(body, &auth) != nil {
			return nil, fmt.Errorf("invalid token response")
		}
		if auth.Token == "" {
			auth.Token = auth.AccessToken
		}
		if auth.Token == "" {
			return nil, fmt.Errorf("anonymous pull unavailable")
		}
		b, _, e = get(c, api, auth.Token, accept)
	}
	if e == nil && validDigest.MatchString(r.ref) && digestOf(b) != r.ref {
		return nil, fmt.Errorf("response does not match requested digest")
	}
	return b, e
}
func load(c *http.Client, source string) (*Inventory, []byte, error) {
	var b []byte
	var err error
	if path, ok := strings.CutPrefix(source, "file:"); ok {
		f, e := os.Open(path)
		if e != nil {
			return nil, nil, e
		}
		defer f.Close()
		b, err = readLimit(f)
	} else {
		r, e := parseRef(source)
		if e != nil {
			return nil, nil, e
		}
		b, err = download(c, r)
	}
	if err != nil {
		return nil, nil, err
	}
	inv, e := parseInventory(b, source)
	if e != nil {
		return nil, nil, e
	}
	return &inv, b, nil
}
