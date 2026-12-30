"""Build TagMochi Radar from public metadata. Uses the actual CLI for every inventory."""
import argparse
import datetime as dt
import hashlib
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
HOST = 'https://hub.docker.com/v2/namespaces/'
REF = re.compile(r'[a-z0-9][a-z0-9._/-]*(?::[a-zA-Z0-9_][a-zA-Z0-9._-]{0,127})?')
VERSION = re.compile(r'v?([0-9]{1,5})\.([0-9]{1,5})\.([0-9]{1,6})(?:-(alpine|bookworm|trixie|slim|pg[0-9]{2}))?$')


def targets():
    items = []
    for line in (HERE / 'images.txt').read_text(encoding='utf-8-sig').splitlines():
        if not line.strip() or line.startswith('#'):
            continue
        parts = [v.strip() for v in line.split(',')]
        if len(parts) == 1:
            if ':' not in parts[0]:
                parts[0] += ':latest'
            parts.extend(['', ''])
        if len(parts) != 3 or not parts[0] or any(
            x and (not REF.fullmatch(x) or '..' in x or '//' in x or x.startswith('file:'))
            for x in parts
        ):
            raise ValueError('Invalid entry ' + line)
        items.append(tuple(parts))
    if not items or len({t[0] for t in items}) != len(items):
        raise ValueError('Empty or duplicate watch list')
    return items


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def hub_tags(name, cache):
    repo = name if '/' in name else 'library/' + name
    namespace, image = repo.split('/')
    url = f'{HOST}{namespace}/repositories/{image}/tags?page_size=100'
    path = cache / (repo.replace('/', '_') + '.json') if cache else None
    if path and path.is_file():
        return json.loads(path.read_bytes())['results']
    for attempt in range(3):
        resp = subprocess.run(['curl', '--silent', '--max-time', '15', '--max-filesize',
                               '8388608', '--write-out', '%{http_code}', '--user-agent',
                               'TagMochi-Radar/1.0 (+https://github.com/ciallocongyu-beep/tagmochi)',
                               url], capture_output=True)
        code = resp.stdout[-3:]
        if resp.returncode == 0 and code == b'200':
            doc = json.loads(resp.stdout[:-3])
            if path:
                write(path, doc)
            return doc['results']
        if code in (b'401', b'403', b'404'):
            break
        if attempt < 2:
            time.sleep(12 if code == b'429' else 2 ** attempt)
    raise ValueError('HTTP ' + code.decode('ascii', 'ignore'))


def cli(exe, ref):
    cmd = [str(exe), '--json', '--timeout', '15s', '--', ref]
    proc = subprocess.run(cmd, capture_output=True, timeout=55)
    if proc.returncode not in (0, 1, 2):
        raise RuntimeError('CLI execution failed')
    report = json.loads(proc.stdout)
    inv = report['Image']
    if not inv:
        raise ValueError('No usable platform declarations')
    return {'digest': inv['Digest'], 'platforms': inv['Platforms'], 'duplicates': inv['Duplicates'] or []}


def parse_tags(exe, ref, records):
    tags = []
    name, tracked = ref.rsplit(':', 1)
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / 'tag.json'
        # Keep the exact monitored tag and common moving aliases in the sample.
        priority = (tracked, 'alpine', 'stable', 'slim', 'bookworm', 'trixie')
        for rec in sorted(records, key=lambda r: r.get('name') not in priority):
            tag = rec.get('name', '')
            if tag != tracked and tag not in ('alpine', 'slim', 'bookworm', 'trixie', 'stable') and not (
                    VERSION.fullmatch(tag) or re.fullmatch(r'v?[0-9]{1,3}(?:[.][0-9]{1,3})?(?:-alpine)?', tag)):
                continue
            if len(tags) >= 26:
                break
            if not any(r['ref'] == name + ':' + tag for r in tags):
                write(path, rec)
                try:
                    inv = cli(exe, 'file:' + str(path))
                except ValueError:
                    continue
                tags.append(dict(ref=name + ':' + tag, **inv))
    return tags


def read_one(args, row):
    ref, baseline, mirror = row
    versions = []
    data = {'ref': ref, 'tags': versions, 'compare': baseline or mirror,
            'kind': 'baseline' if baseline else 'mirror' if mirror else 'daily'}
    try:
        if data['kind'] == 'daily':
            try:
                records = hub_tags(ref.rsplit(':', 1)[0], args.cache)
            except (ValueError, KeyError):
                records = []  # Fall back to the CLI's single-tag lookup.
            versions.extend(parse_tags(args.cli, ref, records))
            current = next((item for item in versions if item['ref'] == ref), None)
            data['image'] = current or dict(ref=ref, **cli(args.cli, ref))
            data['tags'] = [i for i in versions if i['ref'] != ref]
        else:
            data['image'] = dict(ref=ref, **cli(args.cli, ref))
            data['other'] = dict(ref=data['compare'], **cli(args.cli, data['compare']))
            repository = ref.rsplit(':', 1)[0]
            if not repository.startswith(('quay.io/', 'ghcr.io/')):
                try:
                    sample = parse_tags(args.cli, ref, hub_tags(repository, args.cache))
                    data['tags'] = [t for t in sample if t['ref'] != ref]
                except (ValueError, KeyError, TypeError, subprocess.TimeoutExpired):
                    pass  # Candidate tags do not affect the fixed comparison.
    except (ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as err:
        print('Unverified:', ref, type(err).__name__, flush=True)
        data['unknown'] = True
    return data


def covers(have, need):
    """Keep variant and Windows build semantics in sync with check.go."""
    h, _, hv = have.partition('@')
    n, _, nv = need.partition('@')
    build = r'[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+'
    if nv and hv != nv:
        if not (h.startswith('windows/') and re.fullmatch(build, hv) and re.fullmatch(build, nv)
                and hv.rsplit('.', 1)[0] == nv.rsplit('.', 1)[0]):
            return False
    return h == n or h.startswith(n + '/') or (h == 'linux/arm64' and n == 'linux/arm64/v8')


def missing(needs, have):
    return sorted(n for n in needs if not any(covers(h, n) for h in have))


def compare(row, earlier):
    image = row.get('image')
    row.update(lost=[], added=[], changed=False)
    if row.get('unknown') or not image:
        row['status'] = 'unknown'
        return
    if earlier:
        row['changed'] = earlier['digest'] != image['digest']
        row['lastSeen'] = earlier['day']
    other = row.get('other')
    if not other and earlier:
        other = dict(earlier, ref=row['ref'])
        row['other'] = other
    if other:
        now, then = set(image['platforms']), set(other['platforms'])
        row['lost'] = missing(then, now)
        row['added'] = missing(now, then)
    mismatch = row['lost'] or (row['kind'] == 'mirror' and row['added'])
    row['status'] = 'diff' if mismatch or image['duplicates'] or (other and other.get('duplicates')) else 'ok'


def merge(rows, previous, stamp):
    day = stamp[:10]
    floor = (dt.date.fromisoformat(day) - dt.timedelta(days=29)).isoformat()
    items = {}
    for row in rows:
        key = row['ref']
        tail = [v for v in previous.get(key, []) if floor <= v['day'] <= day]
        before = [s for s in tail if s['day'] < day]
        prior = next((s for s in reversed(before) if s.get('digest')), None)
        compare(row, prior)
        image = row.get('image')
        point = {'day': day, 'status': row['status']}
        if image:
            point.update(digest=image['digest'], platforms=image['platforms'])
        # An outage later on the same day must not erase that day's valid observation.
        if row['status'] == 'unknown' and tail and tail[-1]['day'] == day and tail[-1].get('digest'):
            point = tail[-1]
        items[key] = before + [point]
        row['history'] = items[key]
        row['id'] = hashlib.sha256(key.encode()).hexdigest()[:16]
    return items


def distinct_samples(rows):
    # A fixed comparison may reference a version also sampled by a rolling tag.
    # Keep the explicit observation as the single canonical search result.
    seen = {row['ref'] for row in rows if row.get('image')}
    for row in rows:
        unique = []
        for sample in row['tags']:
            if sample['ref'] not in seen:
                seen.add(sample['ref'])
                unique.append(sample)
        row['tags'] = unique


def badge(row, folder):
    status = row['status']
    color = {'ok': '#007b69', 'unknown': '#627687', 'diff': '#b34222'}[status]
    label = 'unverified' if status == 'unknown' else str(len(row['image']['platforms'])) + ' platforms'
    label = label.replace('1 platforms', '1 platform') if label.startswith('1 ') else label
    if status == 'diff':
        label += ' · diff'
    width = 87 + 7 * len(label) + 16
    title = html.escape(row['ref'] + ' · ' + label)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="22" role="img" aria-label="{title}">
<title>{title}</title><rect width="{width}" height="22" rx="4" fill="{color}"/>
<path fill="#18353d" d="M4 0H87V22H4Q0 22 0 18V4Q0 0 4 0Z"/>
<g fill="white" font-family="Verdana,Arial,sans-serif" font-size="12" text-anchor="middle">
<text x="43" y="15">TagMochi</text><text x="{(width+87)/2}" y="15">{label}</text></g></svg>'''
    (folder / (row['id'] + '.svg')).write_text(svg, encoding='utf8')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--cli', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--history', type=Path, required=True)
    p.add_argument('--cache', type=Path, help='Local development only. Reuses saved registry responses.')
    args = p.parse_args()
    args.cli = args.cli.resolve(strict=True)
    if args.cache and os.environ.get('GITHUB_ACTIONS'):
        p.error('Published runs must use fresh responses')
    if args.out.exists() and any(args.out.iterdir()):
        p.error('Use a new or empty output directory')
    previous = json.loads(args.history.read_bytes()) if args.history.exists() else {}
    work = targets()
    jobs = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        for entry in work:
            jobs.append(pool.submit(read_one, args, entry))
            name = entry[0].rsplit(':', 1)[0]
            key = (name if '/' in name else 'library/' + name).replace('/', '_')
            if not args.cache or not (args.cache / (key + '.json')).exists():
                time.sleep(.72)
    rows = [j.result() for j in jobs]
    distinct_samples(rows)
    stamp = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    state = merge(rows, previous, stamp)
    count = sum(r['status'] != 'unknown' for r in rows)
    print(f'{stamp} | {count}/{len(rows)} verified | {sum(r["status"]=="diff" for r in rows)} differences')
    if count < .8 * len(rows):
        raise SystemExit('Below 80% minimum coverage. Keep the previous deployment.')
    shutil.copytree(HERE / 'web', args.out, dirs_exist_ok=True)
    for asset in ('mark.svg', 'images.js', 'yaml.min.js','features.js','features.css'):
        shutil.copyfile(ROOT / 'ui' / asset, args.out / asset)
    shutil.copyfile(ROOT / 'licenses/yaml-ISC.txt', args.out / 'yaml-ISC.txt')
    badges = args.out / 'badges'
    badges.mkdir()
    for row in rows:
        badge(row, badges)
    # Version histories live in the published snapshot and a dedicated data branch.
    write(args.out / 'data.json', {'schema': 1, 'updated': stamp, 'run': os.getenv('GITHUB_RUN_ID', ''), 'items': rows})
    write(args.history, state)


if __name__ == '__main__':
    main()
