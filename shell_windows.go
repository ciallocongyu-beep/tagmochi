package main

import (
	"fyne.io/systray"
	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
	"os"
	"path/filepath"
	"runtime"
	"sync/atomic"
	"time"
)

func init()                 { launchDesktop = desktopMain }
func wide(s string) *uint16 { p, _ := windows.UTF16PtrFromString(s); return p }
func message(s string)      { windows.MessageBox(0, wide(s), wide("TagMochi"), windows.MB_ICONWARNING) }
func desktopMain() {
	dir := os.Getenv("TAGMOCHI_DATA")
	automaticDir := dir == ""
	if dir == "" {
		dir = filepath.Join(os.Getenv("LOCALAPPDATA"), "TagMochi")
	}
	event, e := windows.CreateEvent(nil, 0, 0, wide("Local\\TagMochi-"+digestOf([]byte(dir))[7:31]))
	if event != 0 {
		defer windows.CloseHandle(event)
	}
	if e == windows.ERROR_ALREADY_EXISTS {
		windows.SetEvent(event)
		return
	}
	if e != nil {
		message(e.Error())
		return
	}
	if automaticDir {
		legacy := os.Getenv("ARCHGUARD_DATA")
		if legacy == "" {
			legacy = filepath.Join(os.Getenv("LOCALAPPDATA"), "ArchGuard")
		}
		if e = importLegacy(legacy, dir); e != nil {
			message("TagMochi · Could not import old data. Original files are unchanged.\n" + e.Error())
			return
		}
	}
	s, url, finish, e := startServer(dir)
	if e != nil {
		message(e.Error())
		return
	}
	defer finish()
	var opened atomic.Bool
	var current atomic.Uintptr
	open := func() {
		if !opened.CompareAndSwap(false, true) {
			hwnd := current.Load()
			if hwnd != 0 {
				u := windows.NewLazySystemDLL("user32.dll")
				u.NewProc("ShowWindow").Call(hwnd, 9)
				u.NewProc("SetForegroundWindow").Call(hwnd)
			}
			return
		}
		go func() {
			runtime.LockOSThread()
			defer runtime.UnlockOSThread()
			defer opened.Store(false)
			windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED)
			defer windows.CoUninitialize()
			metric := windows.NewLazySystemDLL("user32.dll").NewProc("GetSystemMetrics")
			sw, _, _ := metric.Call(0)
			sh, _, _ := metric.Call(1)
			width := min(uint(1250), uint(sw)*96/100)
			height := min(uint(810), uint(sh)*90/100)
			w := webview.NewWithOptions(webview.WebViewOptions{DataPath: filepath.Join(dir, "WebView2"), AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "TagMochi", Width: width, Height: height, Center: true, IconId: 1}})
			if w == nil {
				message("Microsoft Edge WebView2 runtime required.\n" + url)
				return
			}
			current.Store(uintptr(w.Window()))
			defer current.Store(0)
			w.Bind("tagMochiTitle", func(title string) {
				if len(title) <= 100 {
					w.SetTitle("TagMochi · " + title)
				}
			})
			w.Navigate(url)
			w.Run()
		}()
	}
	systray.Run(func() {
		icon, _ := static.ReadFile("ui/tagmochi.ico")
		systray.SetIcon(icon)
		systray.SetTooltip("TagMochi " + version)
		systray.SetOnTapped(open)
		show := systray.AddMenuItem("TagMochi", "")
		systray.AddSeparator()
		exit := systray.AddMenuItem("Exit", "")
		lastTitle := ""
		update := func() {
			s.monitor.Lock()
			name := s.monitor.cfg.Language
			busy := len(s.monitor.active) > 0
			s.monitor.Unlock()
			l, _ := locale(name)
			title := [5]string{"Open TagMochi", "打开 TagMochi", "開啟 TagMochi", "TagMochi を開く", "TagMochi 열기"}[l]
			if title != lastTitle {
				lastTitle = title
				show.SetTitle(title)
				exit.SetTitle(l.t("exit"))
			}
			if busy != exit.Disabled() {
				if busy {
					exit.Disable()
				} else {
					exit.Enable()
				}
			}
		}
		update()
		if len(os.Args) != 2 || os.Args[1] != "--background" {
			open()
		}
		tick := time.NewTicker(time.Second)
		defer tick.Stop()
		for {
			select {
			case <-show.ClickedCh:
				open()
			case <-exit.ClickedCh:
				s.monitor.Lock()
				busy := len(s.monitor.active) > 0
				s.monitor.Unlock()
				if !busy {
					s.stop()
				}
			case <-s.quit:
				systray.Quit()
				return
			case <-tick.C:
				update()
				if status, _ := windows.WaitForSingleObject(event, 0); status == windows.WAIT_OBJECT_0 {
					open()
				}
			}
		}
	}, func() {})
}
