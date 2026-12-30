"""Optional network integration suite. Run from the root with Python 3.9+."""
import concurrent.futures
import json
from pathlib import Path
import subprocess
import sys

cases = [
    ("Prometheus Operator v0.95.1", "prom-broken", "prom-before", "", 1, "prometheus-operator/prometheus-operator/issues/8953"),
    ("Prometheus Operator v0.95.2", "prom-after", "prom-before", "", 0, "prometheus-operator/prometheus-operator/issues/8953"),
    ("Seafile sdoc 2.0.10", "sdoc-2.0.10", "sdoc-2.0.9", "", 1, "haiwen/seafile-docker/issues/511"),
    ("Seafile sdoc 3.0.7", "sdoc-3.0.7", "sdoc-3.0.6", "", 1, "haiwen/seafile-docker/issues/511"),
    ("Traefik v3.6.7 (digest)", "traefik-broken", "traefik-before", "", 1, "traefik/traefik-library-image/issues/92"),
    ("Traefik v3.6.7 (tag)", "traefik-after", "traefik-before", "", 0, "traefik/traefik-library-image/issues/92"),
    ("box 2.7.0 GHCR vs Hub", "box-ghcr", "", "box-hub", 1, "link-foundation/box/issues/119"),
    ("Neo4j 5.26.34", "neo4j", "", "", 0, "neo4j/docker-neo4j/issues/603"),
    ("nginx 1.30.8-alpine", "nginx", "", "", 0, "nginx/docker-nginx/issues/1082"),
]

sources = json.loads(Path("testdata/sources.json").read_bytes())
refs = {Path(s["file"]).stem: s["source"] for s in sources}
exe = str(Path(sys.argv[1]).resolve())

def check(case):
    name, target, base, mirror, expected, issue = case
    args = ["--json", "--require", "linux/amd64,linux/arm64", "--strict"]
    if base:
        args.extend(["--no-loss", "--base", refs[base]])
    if mirror:
        args.extend(["--mirror", refs[mirror]])
    args.append(refs[target])
    proc = subprocess.run([exe, *args], stdout=subprocess.PIPE, timeout=180)
    r = json.loads(proc.stdout)
    print(name, r["Status"], proc.returncode, flush=True)
    return dict(name=name, args=args, exit=proc.returncode, expected=expected,
                issue="https://github.com/"+issue, result=r)

if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        records = list(pool.map(check, cases))
    Path(sys.argv[2]).write_text(json.dumps(records, indent=2), encoding="utf-8")
    sys.exit(0 if all(r["exit"] == r["expected"] for r in records) else 1)
