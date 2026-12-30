import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build import merge, targets, distinct_samples


def row(platforms=None, digest='a', kind='daily', other=None):
    r = {'ref': 'example:latest', 'kind': kind}
    if platforms is None:
        r['unknown'] = True
    else:
        r['image'] = {'platforms': platforms, 'digest': digest, 'duplicates': []}
    if other:
        r['other'] = {'platforms': other}
    return r


class History(unittest.TestCase):
    def test_no_invented_initial_loss(self):
        r = row(['linux/amd64'])
        state = merge([r], {}, '2026-10-01T00:00:00Z')
        self.assertEqual((r['status'], r['lost'], r['changed']), ('ok', [], False))
        self.assertEqual(len(state[r['ref']]), 1)

    def test_same_day_and_interruption(self):
        orig = row(['linux/amd64', 'linux/arm64'])
        old = merge([orig], {}, '2026-10-01')
        old = merge([row()], old, '2026-10-01')
        self.assertEqual(len(old[orig['ref']]), 1)
        self.assertEqual(old[orig['ref']][0]['digest'], 'a')
        failure = row()
        old = merge([failure], old, '2026-10-02')
        self.assertEqual(failure['status'], 'unknown')
        self.assertEqual(failure['lost'], [])
        changed = row(['linux/amd64'], 'b')
        old = merge([changed], old, '2026-10-03')
        self.assertTrue(changed['changed'])
        self.assertEqual(changed['status'], 'diff')
        self.assertEqual(changed['lost'], ['linux/arm64'])
        self.assertEqual(changed['lastSeen'], '2026-10-01')
        repeated = row(['linux/amd64'], 'b')
        merge([repeated], old, '2026-10-03')
        self.assertEqual(repeated['lost'], changed['lost'])

    def test_baseline_and_mirror(self):
        a = row(['linux/amd64','linux/arm64'], kind='baseline', other=['linux/amd64'])
        merge([a], {}, '2026-11-01')
        self.assertEqual(a['status'], 'ok')
        b = row(['linux/amd64','linux/arm64'], kind='mirror', other=['linux/amd64'])
        merge([b], {}, '2026-11-01')
        self.assertEqual(b['status'], 'diff')
        self.assertEqual(b['added'], ['linux/arm64'])

    def test_expiration(self):
        a = row(['linux/amd64'])
        s = merge([a], {}, '2026-10-01')
        cur = row(['linux/arm64'])
        merge([cur], s, '2026-10-31')
        self.assertEqual(len(cur['history']), 1)
        self.assertEqual(cur['status'], 'ok')

    def test_windows_revision_and_arm_variants(self):
        a = row(['windows/amd64@10.0.20348.2', 'linux/arm64'], kind='baseline',
                other=['windows/amd64@10.0.20348.1', 'linux/arm64/v8', 'linux/arm/v7'])
        merge([a], {}, '2026-11-01')
        self.assertEqual(a['lost'], ['linux/arm/v7'])
        self.assertEqual(a['added'], [])

    def test_explicit_observation_wins_over_sample(self):
        rows = [
            {'ref': 'demo:latest', 'image': {'ref': 'demo:latest'},
             'tags': [{'ref': 'demo:1.0.1'}, {'ref': 'demo:1.0.2'}]},
            {'ref': 'demo:1.0.2', 'image': {'ref': 'demo:1.0.2'}, 'tags': [{'ref': 'demo:1.0.1'}]},
        ]
        distinct_samples(rows)
        self.assertEqual(rows[0]['tags'], [{'ref': 'demo:1.0.1'}])
        self.assertEqual(rows[1]['tags'], [])

    def test_watchlist(self):
        self.assertTrue(any(m for _,_,m in targets()))
        self.assertTrue(any(r.endswith(':latest') for r,_,_ in targets()))
