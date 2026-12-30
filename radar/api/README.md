# TagMochi Lookup

[Read-only endpoint](https://tagmochi-lookup.bravebench16.chatgpt.site/) · [Example response](https://tagmochi-lookup.bravebench16.chatgpt.site/v1/lookup?image=nginx%3Aalpine)

Radar runs on GitHub Pages. A separate Cloudflare Worker hosted through ChatGPT Sites answers explicit live queries. It accepts GET requests at `/v1/lookup?image=...` and OPTIONS requests. No registry credentials, request bodies, arbitrary URLs or uploaded files are accepted. The permitted browser origin is the upstream GitHub Pages site.

Client requests contain one selected public reference, including the tag or digest. Keep private references out of this service. The reference is visible to the hosting provider and registry and can appear in ordinary HTTP logs. The Worker does not maintain a database. The browser parses Compose locally. Desktop uses the local Go client without the Worker.

The Worker reads public manifest metadata from Docker Hub, GHCR and Quay. When Docker Hub is unavailable, the Worker may request that public reference from [Google’s mirror cache](https://docs.cloud.google.com/artifact-registry/docs/pull-cached-dockerhub-images). Responses identify the cache with `via: "mirror.gcr.io"`. The mirror may be stale. If no usable result is available, the UI shows the error and labels any locally available daily snapshot separately. A 429 response should be retried later.

Each image inventory contains a reference, digest, platform list and duplicate declarations. Recommendations use a sample of Docker Hub results, the daily snapshot where available and verified neighbouring patch manifests for supported versioned references. These are platform hints. Check the image digest and the application's upgrade instructions before changing a running service.

## Rebuild and test

From the repository root with a modern Node.js runtime, run the following commands. The build output is a single Worker module. Set the expected Pages origin in `worker.mjs` and the lookup URL in `radar/web/radar.js` for your own deployment.

~~~sh
node --test scripts/features_test.mjs
npx --yes esbuild@0.28.2 radar/api/worker.mjs --bundle --platform=browser --format=esm --target=es2022 --outfile=dist/server/index.js
~~~

The desktop and Radar share the prebuilt browser version of [yaml 2.9.1](https://registry.npmjs.org/yaml/-/yaml-2.9.1.tgz), under the [ISC license](../../licenses/yaml-ISC.txt). To reproduce `ui/yaml.min.js`, unpack the official archive in a temporary directory, change into its `package` folder and bundle `browser/index.js` with esbuild 0.28.2, passing `--bundle --format=iife --global-name=TagYAML --target=es2020 --minify`. No package installation or third-party script fetch is required at runtime.
