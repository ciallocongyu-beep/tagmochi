"""Validate exactly what will be published and produce an Actions job summary."""
import datetime as dt
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import targets


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify(folder):
    for name in ('index.html', 'radar.js', 'radar.css', 'i18n.js', 'mark.svg', 'station.svg', 'social.png', 'images.js', 'yaml.min.js', 'features.js', 'features.css'):
        check((folder / name).stat().st_size > 0, name)
    for name in ('mark.svg', 'station.svg'):
        ET.parse(folder / name)
    html = (folder / 'index.html').read_text(encoding='utf8')
    locales = re.findall(r'<option value="([^"]+)">', html)
    check(locales == ['en', 'zh-CN', 'zh-TW', 'ja', 'ko'], 'Incorrect language selector')
    text = (folder / 'i18n.js').read_text(encoding='utf8').strip()
    check(text.startswith('const words = ') and text.endswith(';'), 'Incorrect translation format')
    translations = json.loads(text.split('=', 1)[1][:-1])
    js = (folder / 'radar.js').read_text(encoding='utf8')
    for key in re.findall(r"""\bt\(['"](\w+)['"]\)""", js):
        check(key in translations, f'No translation for {key}')
    for key, values in translations.items():
        check(len(values) == len(locales) and all(v.strip() for v in values), f'Incomplete translation for {key}')

    data = json.loads((folder / 'data.json').read_bytes())
    check(data['schema'] == 1, 'Unsupported schema')
    dt.datetime.fromisoformat(data['updated'].replace('Z', '+00:00'))
    rows = data['items']
    check([r['ref'] for r in rows] == [r[0] for r in targets()], 'Watch list mismatch')
    check(len({r['id'] for r in rows}) == len(rows), 'Duplicate badge ID')
    all_refs = [i['ref'] for r in rows for i in [r.get('image'), *r['tags']] if i]
    check(len(set(all_refs)) == len(all_refs), 'Duplicate image in search index')
    failed, differences = [], []
    for row in rows:
        ref = row['ref']
        check(re.fullmatch('[0-9a-f]{16}', row['id']), ref)
        ET.parse(folder / 'badges' / (row['id'] + '.svg'))
        check(row['status'] in ('ok', 'diff', 'unknown'), ref)
        if row['status'] == 'unknown':
            failed.append(ref)
        else:
            check(row['image']['ref'] == ref, ref)
            check(row['kind'] == 'daily' or row['other']['ref'] == row['compare'], ref)
        if row['status'] == 'diff':
            differences.append(ref)
        for img in [row.get('image'), row.get('other'), *row['tags']]:
            if img:
                check(img['platforms'] and re.fullmatch(r'sha256:[0-9a-f]{64}', img['digest']), ref)
        days = [d['day'] for d in row['history']]
        check(0 < len(days) <= 30 and days[-1] == data['updated'][:10] and days == sorted(set(days)), ref)
    check(len(failed) <= len(rows) * 0.2, 'Below 80% coverage')
    print('## TagMochi Radar')
    print(f"\n{data['updated']} · {len(rows)-len(failed)}/{len(rows)} readable · "
          f"{sum(len(r['tags']) for r in rows)} additional tags · {len(differences)} differences")
    for name, entries in [('Differences', differences), ('Unverified', failed)]:
        if entries:
            print(f'\n### {name}\n')
            for ref in entries:
                print(f'- `{ref}`')


if __name__ == '__main__':
    verify(Path(sys.argv[1]))
