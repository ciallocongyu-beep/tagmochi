package main

// The interactive tutorial uses fixed snapshots and the same evaluator as real
// checks. Only the selected device is required.
func lesson(platform string) Reply {
	if platform != "linux/amd64" && platform != "linux/arm64" {
		return Reply{Error: "badPlatform"}
	}
	r := Result{Version: version, CheckedAt: "snapshot", Attempts: 1, Policy: Policy{Required: []string{platform}, Strict: true}}
	var previous Inventory
	for i, name := range []string{"2.0.9", "2.0.10"} {
		data, err := samples.ReadFile("testdata/sdoc-" + name + ".json")
		if err != nil {
			return Reply{Error: "invalid"}
		}
		inv, err := parseInventory(data, "seafileltd/sdoc-server:"+name)
		if err != nil {
			return Reply{Error: "invalid"}
		}
		if i == 0 {
			previous = inv
		} else {
			r.Image = &inv
		}
	}
	// Evaluate the selected device in each version independently. A full
	// baseline comparison is intentionally reserved for the project editor.
	r.evaluate()
	r.Base = &previous
	return Reply{Example: &r}
}
