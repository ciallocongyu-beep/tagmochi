# CLI and GitHub Actions

Run `tagmochi-cli.exe --help` in PowerShell, or build the CLI as `tagmochi` from the source root. Put flags before the image name. PowerShell users should quote comma-separated values.

~~~powershell
.\tagmochi-cli.exe --lang zh-CN --guide
.\tagmochi-cli.exe --demo
.\tagmochi-cli.exe --require 'linux/amd64,linux/arm64' --strict nginx:alpine
.\tagmochi-cli.exe --base nginx:stable --no-loss --json nginx:alpine
.\tagmochi-cli.exe --mirror quay.io/prometheus/pushgateway:v1.11.5 prom/pushgateway:v1.11.5
~~~

### Options

| Flag | Behavior |
| --- | --- |
| `--lang` | en, zh-CN, zh-TW, ja or ko. Overrides TAGMOCHI_LANG. JSON keys, status codes and technical diagnostics stay stable. |
| `--guide`, `--menu`, `--demo` | Read the guide, open the interactive CLI menu or replay 13 captured cases. The demo succeeds when the results match expectations, including known failures. |
| `--require` | Comma-separated targets such as linux/amd64,linux/arm64. A bare architecture accepts its variants. Linux arm64/v8 and arm64 are treated alike. |
| `--strict` | Fail when a target or mirror declares a platform repeatedly. Otherwise emit a warning. |
| `--base` and `--no-loss` | Warn when a platform present on the baseline disappears. Add --no-loss to fail the check. |
| `--mirror` | Compare coverage in both directions. This does not compare image contents. |
| `--attempts`, `--interval` | Make 1–10 attempts with a delay such as 15s. Defaults are one attempt and 5s. |
| `--confirm` | Require two consecutive successful observations with stable target and mirror digests. Set attempts to at least 2 and a positive interval. |
| `--timeout` | Per HTTP request, default 18s. |
| `--save` | Save the candidate's raw response to a new file. Replay with file:PATH. Existing files will not be overwritten. |
| `--json` | Emit a JSON report on stdout. Progress goes to stderr. |

### Exit codes

- **0** means PASS, INFO for an inventory or WARN for nonblocking findings.
- **1** means one or more rules failed.
- **2** means a usage or write error, or UNKNOWN because evidence was incomplete. Review both Errors and Failures if a source was unavailable.

The desktop enforces strict duplicates and baseline losses. Windows versions remain visible in full. A change only to the fourth part of the Windows OS version leaves its build family unchanged for coverage comparisons.

### Composite action

[The example workflow](../examples/workflow.yml) runs inside a checkout of this repository on an Ubuntu runner with Bash and Go. Save it in .github/workflows/ and run it manually. To call from another project, use the full name of the published repository followed by @ and its reviewed commit SHA in place of the local path.

~~~yaml
- uses: ./
  with:
    image: nginx:alpine
    platforms: linux/amd64,linux/arm64
    attempts: '3'
    interval: 15s
    confirm: 'true'
~~~

Optional inputs are baseline and mirror. This action accepts public references only. It always checks duplicates and treats losses against a supplied baseline as failures.
