# Build and test

Use Go 1.22 or later from the repository root. Windows desktop builds target amd64 and use the installed WebView2 Runtime. The command line can also be built on Linux and macOS.

## Development

~~~sh
go mod download
go mod verify
go vet ./...
go test -count=1 ./...
go build -trimpath -o tagmochi .
./tagmochi --demo
~~~

On Windows use the following PowerShell commands.

~~~powershell
go build -trimpath -o tagmochi-cli.exe .
.\tagmochi-cli.exe --gui
~~~

Direct development builds may use the default Windows icon. To build the icon-bearing desktop application, CLI, checksums and Windows archive together, use Python 3.10+ on Windows x64.

~~~powershell
python scripts/guides.py --check
python scripts/release.py
~~~

The release script builds in a temporary directory, uses rsrc v0.10.2 for the Windows icon and writes output under dist. It does not sign or publish files. After populating the Go module cache, you can use a local rsrc executable with `--rsrc PATH`. For consistent output use the same Go and rsrc versions, OS, architecture and environment.

## Tests

- The default Go tests use embedded fixtures and simulated request responses.
- To replay the larger public sample, set TAGMOCHI_SURVEY_OUT to a new file path, then run `go test -run TestPublicSurvey -count=1 -v`. A successful run means the dataset was processed. Inspect the individual result statuses. See [sampling notes](../reports/README.md).
- The optional UI smoke test needs Python 3.10+ and Playwright. It starts a temporary loopback server, exercises all five locales and the offline lesson, then removes its own temporary data directory. It does not check real registry images.

~~~sh
python -m pip install playwright==1.56.0
python -m playwright install chromium
python scripts/ui_smoke.py ./tagmochi
~~~

On Windows pass the CLI executable. Set CHROMIUM_PATH to a local Chromium or Edge executable to use it instead. To refresh illustrations, add `--captures DIRECTORY` and review the images before committing.

The optional `examples/live_check.py` checks nine dated public scenarios. It requires network access, a CLI path and an output JSON path. Since public tags can change, verify any difference against a pinned digest before treating it as an error.
