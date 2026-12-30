package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

// Import only the two data files from our 0.3 desktop build. Neither browser
// profiles nor session files are transferable. Never merge or replace a new profile.
func importLegacy(old, target string) error {
	if _, e := os.Lstat(target); e == nil {
		return nil
	} else if !errors.Is(e, os.ErrNotExist) {
		return e
	}
	cfg, err := os.ReadFile(filepath.Join(old, "projects.json"))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	var saved Settings
	if json.Unmarshal(cfg, &saved) != nil || saved.Language == "" || !validSchedule(saved.Schedule) {
		// Other programs also use the old name. Don't treat an unrelated profile as ours.
		return nil
	}
	if _, ok := locale(saved.Language); !ok {
		return nil
	}
	folder, err := os.MkdirTemp(filepath.Dir(target), ".tagmochi-import-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(folder)
	if err = os.WriteFile(filepath.Join(folder, "projects.json"), cfg, 0600); err != nil {
		return err
	}
	data, err := os.ReadFile(filepath.Join(old, "history.json"))
	if err == nil {
		if err = os.WriteFile(filepath.Join(folder, "history.json"), data, 0600); err != nil {
			return err
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if _, err = newMonitor(folder); err != nil {
		return fmt.Errorf("invalid profile: %w", err)
	}
	return os.Rename(folder, target)
}
