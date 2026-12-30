"""Exercise the local UI and its embedded guide without registry access.

Usage: python scripts/ui_smoke.py path/to/tagmochi-cli
Requires Playwright and Chromium. Set CHROMIUM_PATH to use an installed browser.
"""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

import os
import subprocess
import urllib.request

from playwright.sync_api import sync_playwright


def run(exe, captures):
    with TemporaryDirectory() as tmp:
        proc = subprocess.Popen([str(exe.resolve()), "--serve", tmp], stdout=subprocess.PIPE, text=True)
        try:
            url = proc.stdout.readline().strip()
            assert url.startswith("http://127.0.0.1:")
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), headless=True)
                try:
                    check_pages(browser, url, captures)
                finally:
                    browser.close()
        finally:
            try:
                host, key = url.split("/#")
                close = urllib.request.Request(host + "/api", data=b'{"Op":"quit"}', headers={
                    "Origin": host, "X-TagMochi": key, "Content-Type": "application/json"})
                urllib.request.urlopen(close, timeout=5).close()
                proc.wait(timeout=6)
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=5)


def check_pages(browser, url, captures):
    page = browser.new_page(viewport={"width": 1250, "height": 800})
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(url)
    page.wait_for_selector("#startRef")

    def click(action):
        page.locator('[data-act="' + action + '"]:visible').first.click()

    def capture(name):
        if captures:
            captures.mkdir(exist_ok=True, parents=True)
            page.mouse.move(1, 1)
            page.screenshot(path=captures / (name + ".png"))

    for lang, word in [("zh-CN", "使用说明"), ("en", "User guide"), ("ja", "使い方"),
                       ("ko", "사용 안내"), ("zh-TW", "使用說明")]:
        page.select_option("#locale", lang)
        page.wait_for_function("l => document.documentElement.lang === l", arg=lang)
        assert page.get_by_role("button", name=word, exact=True).count() > 0
        for width in (390, 940, 1250):
            page.set_viewport_size({"width": width, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        capture("home-" + lang)
        page.locator('[data-tm="live"]').first.click()
        page.fill("#tmRef", "file:not-a-registry")
        page.click("#tmCheck")
        assert page.locator("#tmError").inner_text()
        page.click('[data-tm="close"]')
        page.locator('[data-tm="compose"]').first.click()
        page.locator("#tmFile").set_input_files(str(Path(__file__).resolve().parents[1] / "examples/compose.yaml"))
        page.wait_for_selector("[data-tm-entry]")
        assert page.locator("[data-tm-entry]").count() == 3
        assert "local-build" in page.locator("#tmSelected").inner_text()
        page.click("#tmToggle")
        assert page.is_disabled("#tmRun")
        page.click('[data-tm="close"]')
        page.keyboard.press("F1")
        page.wait_for_selector("#findHelp")
        assert page.locator("h1").inner_text() == word
        assert page.locator(".topic").count() == 11
        assert "Compose" in page.locator(".topic").last.text_content()
        capture("guide-" + lang)
        page.fill("#findHelp", "429")
        assert page.locator(".topic:visible").count() == 1
        assert page.locator(".topic[open]").first.is_visible()
        page.fill("#findHelp", "")
        click("lesson")
        page.wait_for_selector("#practice .bFAIL")
        capture("example-" + lang)
        click("lesson:amd64")
        page.wait_for_selector("#practice .bPASS")
        click("close")
        assert page.evaluate("!cfg.Projects.length && !historyList.length")
        click("quick")
        page.fill("#startRef", "docker pull nginx:alpine")
        page.keyboard.press("F1")
        assert page.locator("#miniHelp").is_visible()
        page.keyboard.press("F1")
        assert page.input_value("#startRef") == "docker pull nginx:alpine"
        click("close")
        click("nav:projects")
        click("add")
        page.fill("#inputImages", "nginx:alpine")
        page.keyboard.press("F1")
        assert page.locator("#miniHelp").is_visible()
        page.keyboard.press("F1")
        assert page.input_value("#inputImages") == "nginx:alpine"
        click("close")
        print("Guide OK", lang, flush=True)

    page.select_option("#locale", "zh-CN")
    page.wait_for_function("()=>document.documentElement.lang==='zh-CN'")
    page.fill("#startRef", "docker pull nginx:alpine && echo ignored")
    click("fast")
    assert page.locator("#quickError").inner_text()
    assert page.evaluate("!cfg.Projects.length")
    click("add")
    page.locator("#importFile").set_input_files({
        "name": "images.csv", "mimeType": "text/csv",
        "buffer": b"image,base,mirror\nnginx:alpine,,\nnginx:alpine,,\nredis:alpine,,"
    })
    page.wait_for_function("()=>document.getElementById('inputImages').value.includes('redis')")
    page.locator("#runAfter").uncheck()
    click("commit")
    page.wait_for_function("()=>cfg.Projects.length===2")
    click("edit:1")
    page.locator("#modal [data-act='preset:2']").click()
    page.locator("#runAfter").uncheck()
    click("commit")
    page.wait_for_function("()=>cfg.Projects[0].Required==='linux/arm64'")
    for action in ("nav:schedule", "nav:history", "nav:export", "nav:help", "nav:projects"):
        click(action)
    assert not errors, errors
    assert not page.evaluate("historyList.length")
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", type=Path)
    parser.add_argument("--captures", type=Path)
    options = parser.parse_args()
    run(options.exe, options.captures)
