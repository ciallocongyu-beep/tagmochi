# Public sample

samples.jsonl.gz contains 2,303 comparisons of adjacent patch tags from 151 public Docker Hub repositories. Registry names count repositories, not distinct software projects or users. Each line contains the repository, reduced baseline and target metadata, and whether the candidate was the last patch observed in its sampled series.

For the original selection, up to 100 tags per repository were read from the public Docker Hub tags endpoint on 2026-12-30. Pairs share repository, prefix, major/minor version and suffix. Candidate tags were updated between 2026-01-01 and 2026-12-28 UTC. The sample excludes common prerelease markers, empty platform lists, missing digests, identical digests and duplicate digest pairs. A rebuild can change the tag update time.

A strict loss check on these fixed inputs produced 2,277 passes and 26 differences. A difference can be intentional, temporary, or a release error. No conclusion about current tag state or adoption follows from these counts.

The small fixtures in testdata are independent offline examples. See [sources.json](../testdata/sources.json) for timestamps and source references. Docker Hub digests identify referenced manifests, not the reduced JSON files. See [test instructions](../docs/build.md) to replay the larger sample.
