package main

import (
	"embed"
	"io"
	"strings"
)

//go:embed docs/guide.*.md
var guides embed.FS

func printGuide(w io.Writer, l language) int {
	name := [5]string{"en", "zh-CN", "zh-TW", "ja", "ko"}[l]
	doc, e := guides.ReadFile("docs/guide." + name + ".md")
	if e != nil {
		return 2
	}
	var lines []string
	for _, line := range strings.Split(string(doc), "\n") {
		if strings.HasPrefix(line, "<!--") || strings.HasPrefix(line, "[TagMochi]") || strings.HasPrefix(line, "~~~") {
			continue
		}
		lines = append(lines, strings.TrimLeft(strings.ReplaceAll(line, "**", ""), "# "))
	}
	if _, e = io.WriteString(w, strings.Join(lines, "\n")); e != nil {
		return 2
	}
	return 0
}
