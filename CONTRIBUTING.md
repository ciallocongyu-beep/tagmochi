# Contributing to TagMochi

Bug reports, reproducible platform differences, clearer wording and translations are welcome. Use the issue forms for bugs and suggestions. For suspected security problems see [SECURITY.md](SECURITY.md).

## A useful reproduction

Include the TagMochi version, OS, interface language, expected result and observed result. Public tags can move. When available, include the UTC observation time and public manifest digest. Remove credentials, internal names, local paths and session URLs.

## Where to work

| Area | Files |
| --- | --- |
| Registry metadata and policy | source.go, check.go |
| Scheduling and local state | monitor.go, migration.go |
| Windows shell and service | shell_windows.go, desktop.go |
| Desktop interface | ui/app.js, ui/help.js, ui/style.css, ui/learn.css |
| Interface translations | ui/lang.js, ui/guide.js |
| CLI translations | locale.go, translations.go |
| Regression samples | testdata/, reports/ |

Keep changes focused. Add a regression test for an observable behavior change. Prefer a minimal synthetic fixture when a full response contains unrelated personal data. Avoid introducing network calls into the offline tests.

## Help and translations

Translation rows in ui/lang.js and ui/guide.js use Simplified Chinese, English, Japanese, Korean and Traditional Chinese in that order. Preserve identifiers, flags and platform strings. Run `python scripts/guides.py` after updating guide text. Include the regenerated Markdown in the same pull request. Do not hand-edit generated guides.

Follow [Build and test](docs/build.md). Run gofmt on changed Go files, go vet and go test. For UI changes, verify the affected locales and include a screenshot without private data. Mention anything you could not test.

Contributions to the original project files are made under the [MIT license](LICENSE). Preserve third-party license notices.
