# TagMochi Radar

[Open the dashboard](https://ciallocongyu-beep.github.io/tagmochi/) · [Workflow](../.github/workflows/radar.yml) · [Watch list](images.txt) · [Daily JSON](https://ciallocongyu-beep.github.io/tagmochi/data.json)

Radar is a static dashboard in English, 简体中文, 繁體中文, 日本語 and 한국어. Search the monitored image tags, filter by platform and open a row to compare two inventories. The star saves a monitored tag in this browser. CSV export includes all filtered rows across pages. The link button preserves a selected tag and comparison in the URL. The Markdown badge always points to the monitored tag. A shared view uses the latest snapshot, so its contents can change.

## What the numbers mean

* A target is an image **tag**, so multiple versions of the same repository can appear. The watch list is curated. Search works within the snapshot. Choose **Live lookup** for an unlisted tag. Read [API and privacy notes](api/README.md).
* Bare Docker Hub names default to `:latest`. Add a single tag such as `timescale/timescaledb:latest-pg16` to follow a different release line. A daily check compares that tag with its last readable observation on an earlier UTC day. A lost target or a repeated declaration is flagged. Build revisions within the same Windows OS build family count as the same platform.
* Use `target,baseline,` to check for losses against a fixed version or `target,,mirror` to check both directions across registries. Fixed examples are rechecked each day. A difference may be intentional and is not necessarily new.
* For the rolling targets, the builder requests the first 100 Docker Hub tag records and offers up to 26 sampled tags including common aliases. The TagMochi CLI parses public metadata. If the monitored tag is missing from the sample it is queried separately. The list is not a complete version index.
* The table summarizes common Linux platforms. Open the row for the full platform list, registry links and manifest digests. A check reads declarations only. It never pulls layers or launches containers. An unreadable result remains unverified. Comparisons skip days without a readable target.
* The seven-day view shows a change to the monitored digest observed in the last seven UTC calendar days. The first snapshot establishes a baseline. A rebuilt image may still support exactly the same platforms.
* Each published file includes the most recent 30 UTC calendar days of observations. The separate [radar-data branch](https://github.com/ciallocongyu-beep/tagmochi/tree/radar-data) stores the rolling window in `history.json`. Earlier versions may remain in Git history. Only public registry metadata belongs here.

## Looking up your own images

Use **Live lookup** to query a public image by exact reference. **Import Compose** parses a local YAML file, combines duplicate references and their target platforms, and previews any exact matches in the daily snapshot. The web app checks up to 30 selected images per batch. File contents, service names and environment blocks stay in the browser. Configuration is never executed. Review the default platform, skipped services and variable defaults. Include files, overrides and local environment interpolation are outside this single-file preview.

Each suggested tag has metadata listing all requested platforms. Up to three suggestions are selected from available samples, favouring the same release line, image flavour and a nearby previous patch. Older versions may be incompatible with current data. A suggestion never changes the deployment. For exact behaviour, see [the shared matcher](../ui/images.js).

## Publishing

[TagMochi Radar](https://github.com/ciallocongyu-beep/tagmochi/actions/workflows/radar.yml) is scheduled for 01:23 UTC daily. A push to the relevant files on main or a manual workflow run also refreshes the site. No local computer or registry credentials are needed. The job tests the CLI and snapshot logic, verifies site assets and languages, and deploys a GitHub Pages artifact. A run with fewer than 80% readable targets stops before publication. Reruns on the same UTC day do not manufacture another day of history. If a deployment fails, the previous published site remains available. The dashboard flags data older than 36 hours.

To refresh manually, open **Actions → TagMochi Radar → Run workflow** on main. GitHub may [delay scheduled runs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) or [disable schedules in inactive public repositories](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows). The workflow is scoped to the upstream repository. For a fork, change the repository guard, URLs and project path, and enable **Settings → Pages → GitHub Actions**.

## Local preview

From the repository root, with Go, Python 3.10+, curl and a POSIX shell, use an empty preview directory outside the repository.

~~~sh
tmp=$(mktemp -d)
go test ./...
go build -trimpath -o "$tmp/tagmochi" .
python3 -m unittest discover -s radar/tests -v
python3 radar/build.py --cli "$tmp/tagmochi" --out "$tmp/site" --history "$tmp/history.json"
python3 radar/verify.py "$tmp/site"
python3 -m http.server 8080 --bind 127.0.0.1 --directory "$tmp/site"
~~~

Open [localhost](http://127.0.0.1:8080/). For another scan, pass the same history file and a new empty output directory. The optional `--cache DIRECTORY` reuses raw Docker Hub responses during local development. Keep the cache outside the repository. Published runs disallow this option. No generated site, analytics script, or user favourites are checked in.
