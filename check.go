package main

import (
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"
)

// The same descriptor is used for an OCI platform and a Hub tag's images array.
type platform struct {
	OS           string
	Architecture string
	Variant      string
	OSVersion    string `json:"os.version"`
	HubVersion   string `json:"os_version"`
}
type descriptor struct {
	Platform     platform
	Annotations  map[string]string
	MediaType    string
	ArtifactType string
	Digest       string
}
type document struct {
	SchemaVersion int
	Manifests     []descriptor
	Images        []struct {
		platform
		Digest string
	}
	Digest    string
	MediaType string
}
type Inventory struct {
	Source     string
	Digest     string
	Entries    int
	Ignored    int
	Platforms  []string
	Duplicates []string
}

var component = regexp.MustCompile(`^[a-z0-9][a-z0-9_.-]*$`)
var validDigest = regexp.MustCompile(`^sha256:[0-9a-f]{64}$`)

func (p platform) key() (string, error) {
	parts := []string{p.OS, p.Architecture}
	if p.Variant != "" {
		parts = append(parts, p.Variant)
	}
	for _, v := range parts {
		if !component.MatchString(v) || v == "unknown" {
			return "", fmt.Errorf("missing or invalid platform information")
		}
	}
	k := strings.Join(parts, "/")
	version := p.OSVersion
	if version == "" {
		version = p.HubVersion
	}
	if version != "" {
		if !component.MatchString(strings.ToLower(version)) {
			return "", fmt.Errorf("invalid os.version")
		}
		k += "@" + version
	}
	return k, nil
}

func parseInventory(b []byte, source string) (Inventory, error) {
	var d document
	var inv Inventory
	inv.Source = source
	if err := json.Unmarshal(b, &d); err != nil {
		return inv, fmt.Errorf("invalid JSON: %w", err)
	}
	counts := map[string]int{}
	add := func(p platform, digest string) error {
		if p.OS == "unknown" && p.Architecture == "unknown" {
			inv.Ignored++
			return nil
		}
		if !validDigest.MatchString(digest) {
			return fmt.Errorf("missing or unsupported descriptor digest")
		}
		k, e := p.key()
		if e != nil {
			return e
		}
		// The two public APIs may encode the same default ARM64 variant differently.
		if k == "linux/arm64/v8" {
			k = "linux/arm64"
		}
		counts[k]++
		inv.Entries++
		return nil
	}
	switch {
	case d.Manifests != nil && d.Images == nil && d.SchemaVersion == 2:
		for _, m := range d.Manifests {
			if m.Annotations["vnd.docker.reference.type"] == "attestation-manifest" || m.ArtifactType != "" {
				inv.Ignored++
				continue
			}
			if m.MediaType != "" && m.MediaType != "application/vnd.oci.image.manifest.v1+json" && m.MediaType != "application/vnd.docker.distribution.manifest.v2+json" {
				return inv, fmt.Errorf("unsupported descriptor type %q (nested indexes not expanded)", m.MediaType)
			}
			if e := add(m.Platform, m.Digest); e != nil {
				return inv, e
			}
		}
		inv.Digest = digestOf(b)
	case d.Images != nil && d.Manifests == nil && validDigest.MatchString(d.Digest):
		inv.Digest = d.Digest
		for _, m := range d.Images {
			if e := add(m.platform, m.Digest); e != nil {
				return inv, e
			}
		}
	default:
		return inv, fmt.Errorf("need OCI index, Docker manifest list or Hub tag metadata; standalone registry manifest has no platform list")
	}
	if inv.Entries == 0 {
		return inv, fmt.Errorf("no usable platform declarations")
	}
	for k, n := range counts {
		inv.Platforms = append(inv.Platforms, k)
		if n > 1 {
			inv.Duplicates = append(inv.Duplicates, fmt.Sprintf("%s x%d", k, n))
		}
	}
	slices.Sort(inv.Platforms)
	slices.Sort(inv.Duplicates)
	return inv, nil
}

type Policy struct {
	Required       []string
	NoLoss, Strict bool
}

func requiredPlatforms(input string) ([]string, error) {
	if input == "" {
		return nil, nil
	}
	var out []string
	for _, v := range strings.Split(input, ",") {
		v = strings.ToLower(strings.TrimSpace(v))
		parts := strings.Split(v, "/")
		if len(parts) < 2 || len(parts) > 3 {
			return nil, fmt.Errorf("expected os/arch[/variant], got %q", v)
		}
		for _, part := range parts {
			if !component.MatchString(part) || part == "unknown" {
				return nil, fmt.Errorf("bad platform %q", v)
			}
		}
		if !slices.Contains(out, v) {
			out = append(out, v)
		}
	}
	return out, nil
}

var windowsBuild = regexp.MustCompile(`^[0-9]+[.][0-9]+[.][0-9]+[.][0-9]+$`)

func covers(have, need string) bool {
	h, osv, _ := strings.Cut(have, "@")
	n, nv, _ := strings.Cut(need, "@")
	// A Windows monthly revision does not remove its OS build family.
	// Preserve full versions in the inventory for diagnostics.
	if nv != "" && osv != nv && strings.HasPrefix(h, "windows/") && windowsBuild.MatchString(osv) && windowsBuild.MatchString(nv) {
		osv = osv[:strings.LastIndexByte(osv, '.')]
		nv = nv[:strings.LastIndexByte(nv, '.')]
	}
	if nv != "" && osv != nv {
		return false
	}
	if n == "linux/arm64/v8" && h == "linux/arm64" {
		return true
	}
	return h == n || strings.HasPrefix(h, n+"/")
}
func missing(needs, have []string) []string {
	var diff []string
	for _, need := range needs {
		if !slices.ContainsFunc(have, func(p string) bool { return covers(p, need) }) {
			diff = append(diff, need)
		}
	}
	return diff
}

type Result struct {
	Version, CheckedAt, Status string
	Attempts                   int
	Policy                     Policy
	Image, Base, Mirror        *Inventory
	Errors, Failures, Warnings []string
}

func (r *Result) note(fail bool, message string) {
	if fail {
		r.Failures = append(r.Failures, message)
	} else {
		r.Warnings = append(r.Warnings, message)
	}
}
func (r *Result) diff(fail bool, title string, need, have []string) {
	if d := missing(need, have); len(d) > 0 {
		r.note(fail, title+": "+strings.Join(d, ", "))
	}
}
func (r *Result) evaluate() int {
	if c := r.Image; c != nil {
		r.diff(true, "Missing required platforms", r.Policy.Required, c.Platforms)
		if b := r.Base; b != nil {
			r.diff(r.Policy.NoLoss, "Lost vs baseline", b.Platforms, c.Platforms)
		}
		if m := r.Mirror; m != nil {
			r.diff(true, "Missing at mirror", c.Platforms, m.Platforms)
			r.diff(true, "Only at mirror", m.Platforms, c.Platforms)

		}
		for i, v := range []*Inventory{c, r.Mirror} {
			if v != nil && len(v.Duplicates) > 0 {
				r.note(r.Policy.Strict, []string{"Duplicate platform", "Duplicate at mirror"}[i]+": "+strings.Join(v.Duplicates, ", "))
			}
		}
	}
	switch {
	case len(r.Errors) > 0:
		r.Status = "UNKNOWN"
		return 2
	case len(r.Failures) > 0:
		r.Status = "FAIL"
		return 1
	case len(r.Warnings) > 0:
		r.Status = "WARN"
	case len(r.Policy.Required) == 0 && r.Base == nil && r.Mirror == nil:
		r.Status = "INFO"
	default:
		r.Status = "PASS"
	}
	return 0
}
