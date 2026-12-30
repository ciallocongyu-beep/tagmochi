import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import worker, { inventory } from '../radar/api/worker.mjs'

const context = { Map }
runInNewContext(readFileSync(new URL('../ui/yaml.min.js', import.meta.url), 'utf8'), context)
globalThis.TagYAML = context.TagYAML
const { select, parse, compose, recommend, covers } = globalThis.Mochi
const hash = (c = '1') => 'sha256:' + c.repeat(64)
const image = (ref, c = '1', platforms = ['linux/amd64', 'linux/arm64']) => ({
  ref,
  digest: hash(c),
  platforms,
  duplicates: [],
})

test('exact version wins over a variant, and an absent version never matches a longer name', () => {
  const row = {
    ref: 'node:latest',
    image: image('node:latest'),
    tags: [image('node:22.24.0-trixie'), image('node:22.24.0')],
  }
  assert.equal(select(row, 'docker pull docker.io/library/node:22.24.0').ref, 'node:22.24.0')
  assert.equal(select(row, 'node:22.24'), undefined)
  assert.equal(select(row, 'node:latest').ref, 'node:latest')
  assert.equal(select(row, 'trixie').ref, 'node:22.24.0-trixie')
  assert.equal(parse('library/nginx').ref, 'nginx:latest')
  assert.equal(parse('ghcr.io/acme/release:v2').host, 'ghcr.io')
  assert.equal(parse('nginx@' + hash()).pinned, true)
})
test('compose merges anchors and aliases, respects per-service platforms and only emits references', () => {
  const doc = `x-common: &common
  image: docker.io/library/nginx:alpine
  environment:
    PASSWORD: private-value
services:
  one: { <<: *common, platform: linux/amd64 }
  two:
    image: nginx:alpine
    platform: linux/arm64/v8
  three: { image: 'redis:\${TAG:-7.4.1}' }
  four: { build: . }
  five: { image: '\${NO_DEFAULT}' }
  six: { image: 'unlisted.invalid/redis:7' }
`
  const data = compose(doc, ['linux/arm64'])
  assert.deepEqual(
    data.items.map((e) => e.ref),
    ['nginx:alpine', 'redis:7.4.1'],
  )
  assert.deepEqual(data.items[0].needs, ['linux/amd64', 'linux/arm64'])
  assert.equal(data.items[1].defaulted, true)
  assert.deepEqual(data.skipped, ['four', 'five', 'six'])
  assert.ok(!JSON.stringify(data).includes('private-value'))
  for (const bad of [
    'broken: [',
    'services: []',
    'services: {a: {},a: {}}',
    '---\nservices: {}\n---\nx: y',
  ])
    assert.throws(() => compose(bad, []), /badYaml/)
  assert.throws(() => compose('x'.repeat(2097153), []), /tooLarge/)
})
test('require all targets, preserve major and variant, prefer patches and skip duplicate metadata', () => {
  const current = image('demo:2.0.10', '1', ['linux/amd64'])
  const options = [
    image('demo:2.0.11-alpine', '2'),
    image('other:2.0.10', '3'),
    image('demo:2.0.12', '4', ['linux/amd64']),
    image('demo:2.0.9', '5'),
    image('demo:3.0.0', '6'),
    image('demo:2.0.10', '7'),
    image('demo:2.0.15', '8'),
    image('demo:2.0.14', '9'),
    image('demo:2.0.13', 'a'),
    { ...image('demo:2.0.16', 'b'), duplicates: ['linux/arm64 x2'] },
  ]
  assert.deepEqual(
    recommend(current, options, ['linux/amd64', 'linux/arm64']).map((i) => i.ref),
    ['demo:2.0.15', 'demo:2.0.14', 'demo:2.0.9'],
  )
  assert.equal(recommend(current, options, ['windows/amd64']).length, 0)
  assert.ok(covers('windows/amd64@10.0.1.2', 'windows/amd64@10.0.1.1'))
  assert.ok(!covers('linux/arm64', 'linux/arm/v7'))
})
test('worker only accepts public registries and cannot process uploaded content', async () => {
  for (const ref of [
    'file:test',
    'localhost/app',
    'https://example.com',
    'private.invalid/app',
    'ghcr.io/../a',
    'nginx@bad',
  ]) {
    assert.equal(parse(ref), null)
    const response = await worker.fetch(
      new Request('https://example.test/v1/lookup?image=' + encodeURIComponent(ref)),
    )
    assert.equal(response.status, 400)
  }
  assert.equal(
    (
      await worker.fetch(
        new Request('https://example.test/v1/lookup', { method: 'POST', body: 'services: {}' }),
      )
    ).status,
    405,
  )
  const item = { os: 'linux', architecture: 'arm64', variant: 'v8', digest: hash() }
  assert.deepEqual(inventory('demo:latest', { digest: hash(), images: [item, item] }).duplicates, [
    'linux/arm64 x2',
  ])
  assert.throws(() => inventory('a', {}), /unreadable/)
})
test('all published alternate tags resolve exactly', { skip: !process.env.RADAR_DATA }, () => {
  const { items } = JSON.parse(readFileSync(process.env.RADAR_DATA, 'utf8'))
  for (const row of items) for (const tag of row.tags) assert.equal(select(row, tag.ref)?.ref, tag.ref)
})
