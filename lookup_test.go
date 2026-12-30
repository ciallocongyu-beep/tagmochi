package main

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

type previewTransport func(r *http.Request) (*http.Response, error)

func (f previewTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestQuickLookup(t *testing.T) {
	count := 0
	d := "sha256:" + strings.Repeat("a", 64)
	record := `{"name":"2.0.9","digest":"` + d + `","images":[{"os":"linux","architecture":"arm64","digest":"` + d + `"}]}`
	c := &http.Client{Transport: previewTransport(func(r *http.Request) (*http.Response, error) {
		count++
		if r.URL.Host != "hub.docker.com" {
			t.Fatal(r.URL)
		}
		response := record
		status := 200
		if r.URL.Query().Get("page_size") == "100" {
			response = `{"results":[` + record + `,{"name":"bad"}]}`
		}
		if strings.HasSuffix(r.URL.Path, "/missing") {
			status = 404
		}
		return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(response)), Header: make(http.Header)}, nil
	})}
	for _, raw := range []string{"file:example", "http://example.com", "127.0.0.1/x:latest", "no-such.invalid/test:tag"} {
		if quickLookup(c, raw).Error != "invalid" {
			t.Fatal(raw)
		}
	}
	if count != 0 {
		t.Fatal(count)
	}
	result := quickLookup(c, "demo:2.0.10")
	if result.Image == nil || result.Image.Ref != "demo:2.0.10" || len(result.Tags) != 1 || result.Tags[0].Ref != "demo:2.0.9" || count != 2 {
		t.Fatalf("%+v", result)
	}
	if quickLookup(c, "demo:missing").Error != "notFound" {
		t.Fatal("404")
	}
}
