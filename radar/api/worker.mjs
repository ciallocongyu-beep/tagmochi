import '../../ui/images.js'
const { parse, digest, tagName } = globalThis.Mochi
const type =
  'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json'
const page = 'https://ciallocongyu-beep.github.io'
const headers = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': page,
  'access-control-allow-methods': 'GET, OPTIONS',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}
const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers })
const reject = (code) => {
  throw new Error(code)
}
const known = { notFound: 404, denied: 403, limited: 429, unreadable: 422, unavailable: 502 }
async function read(url, signal, accept = 'application/json', token = '') {
  const h = {
    Accept: accept,
    'User-Agent': 'TagMochi/0.5.0 (+https://github.com/ciallocongyu-beep/tagmochi)',
  }
  if (token) h.Authorization = 'Bearer ' + token
  const res = await fetch(url, { headers: h, signal, redirect: 'error', cache: 'no-store' })
  if (!res.ok)
    reject({ 401: 'denied', 403: 'denied', 404: 'notFound', 429: 'limited' }[res.status] || 'unavailable')
  const max = 8 * 1024 * 1024
  if (Number(res.headers.get('content-length')) > max) reject('unreadable')
  const reader = res.body.getReader()
  const parts = []
  let n = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    n += value.length
    if (n > max) {
      await reader.cancel()
      reject('unreadable')
    }
    parts.push(value)
  }
  const bytes = new Uint8Array(n)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return { bytes, doc: JSON.parse(new TextDecoder().decode(bytes)) }
}
function inventory(ref, doc, hash = '') {
  const hub = Array.isArray(doc.images)
  const records = hub ? doc.images : doc.manifests
  if (
    !Array.isArray(records) ||
    (hub && doc.manifests) ||
    (!hub && doc.schemaVersion !== 2) ||
    records.length > 512
  )
    reject('unreadable')
  const id = hub ? doc.digest : hash
  if (!digest.test(id)) reject('unreadable')
  const counts = new Map()
  for (const m of records) {
    if (!hub && (m.artifactType || m.annotations?.['vnd.docker.reference.type'] === 'attestation-manifest'))
      continue
    if (
      !hub &&
      m.mediaType &&
      ![
        'application/vnd.oci.image.manifest.v1+json',
        'application/vnd.docker.distribution.manifest.v2+json',
      ].includes(m.mediaType)
    )
      reject('unreadable')
    const p = hub ? m : m.platform
    if (p?.os === 'unknown' && p?.architecture === 'unknown') continue
    if (!p || !digest.test(m.digest)) reject('unreadable')
    const version = p['os.version'] || p.os_version
    const fields = [p.os, p.architecture]
    if (p.variant) fields.push(p.variant)
    if (
      !fields.every(
        (v) => typeof v === 'string' && v !== 'unknown' && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(v),
      )
    )
      reject('unreadable')
    if (version && !/^[a-z0-9][a-z0-9._-]{0,79}$/i.test(version)) reject('unreadable')
    let key = fields.join('/') + (version ? '@' + version : '')
    if (key === 'linux/arm64/v8') key = 'linux/arm64'
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  if (!counts.size) reject('unreadable')
  const platforms = [...counts.keys()].sort()
  return {
    ref,
    digest: id,
    platforms,
    duplicates: platforms.filter((k) => counts.get(k) > 1).map((k) => k + ' x' + counts.get(k)),
  }
}
async function manifest(r, signal, mirror = false) {
  const docker = r.host === 'docker.io'
  const host = mirror ? 'mirror.gcr.io' : docker ? 'registry-1.docker.io' : r.host
  const url = `https://${host}/v2/${r.repo}/manifests/${r.tag}`
  let result
  try {
    result = await read(url, signal, type)
  } catch (e) {
    if (mirror || e.message !== 'denied') throw e
    const endpoint = docker
      ? 'https://auth.docker.io/token'
      : host === 'quay.io'
        ? 'https://quay.io/v2/auth'
        : 'https://ghcr.io/token'
    const params = new URLSearchParams({
      service: docker ? 'registry.docker.io' : host,
      scope: 'repository:' + r.repo + ':pull',
    })
    const auth = await read(endpoint + '?' + params, signal)
    const token = auth.doc.token || auth.doc.access_token
    if (!token) reject('denied')
    result = await read(url, signal, type, token)
  }
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', result.bytes))
  const hash = 'sha256:' + Array.from(sum, (n) => n.toString(16).padStart(2, '0')).join('')
  if (r.pinned && hash !== r.tag) reject('unreadable')
  return inventory(r.ref, result.doc, hash)
}
// On registries without a sampled version list, only show neighbours after checking their actual manifests.
async function adjacent(r, signal, mirror = false) {
  const match = /^(v?\d{1,7}\.\d{1,7}\.)(\d{1,7})(-[a-zA-Z][\w.-]*)?$/.exec(r.tag)
  if (!match || signal.aborted) return []
  const patch = Number(match[2])
  const tags = await Promise.all(
    [patch - 1, patch + 1]
      .filter((p) => p >= 0)
      .map(async (p) => {
        const tag = match[1] + p + (match[3] || '')
        if (!tagName.test(tag)) return null
        try {
          return await manifest({ ...r, tag, ref: r.short + ':' + tag }, signal, mirror)
        } catch {
          return null
        }
      }),
  )
  return tags.filter(Boolean)
}
async function lookup(r, signal) {
  if (r.host !== 'docker.io') return { image: await manifest(r, signal), tags: await adjacent(r, signal) }
  const [ns, repo] = r.repo.split('/')
  const url = 'https://hub.docker.com/v2/namespaces/' + ns + '/repositories/' + repo + '/tags'
  let image
  try {
    image = await manifest(r, signal)
  } catch (e) {
    if (e.message === 'notFound') throw e
    try {
      if (r.pinned) throw e
      image = inventory(r.ref, (await read(url + '/' + r.tag, signal)).doc)
    } catch (hubError) {
      if (hubError.message === 'notFound') throw hubError
      if (!['limited', 'denied', 'unavailable'].includes(hubError.message)) throw hubError
      try {
        return {
          image: await manifest(r, signal, true),
          tags: await adjacent(r, signal, true),
          via: 'mirror.gcr.io',
          warning: hubError.message,
        }
      } catch {
        throw hubError
      }
    }
  }
  const tags = []
  try {
    const listing = await read(url + '?page_size=100', signal)
    for (const doc of listing.doc.results) {
      if (doc.name === r.tag || !tagName.test(doc.name) || !/^v?\d+\.\d+/.test(doc.name)) continue
      try {
        tags.push(inventory(r.short + ':' + doc.name, doc))
      } catch {
        /* Ignore incomplete candidates only. */
      }
    }
  } catch {
    /* The exact image remains useful when the list endpoint is unavailable. */
  }
  return { image, tags }
}
const worker = {
  async fetch(request) {
    const url = new URL(request.url)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'GET') return reply({ error: 'method' }, 405)
    if (url.pathname === '/')
      return reply({
        name: 'TagMochi Lookup',
        version: '0.5.0',
        query: '/v1/lookup?image=nginx%3Aalpine',
        radar: page + '/tagmochi/',
      })
    if (url.pathname !== '/v1/lookup') return reply({ error: 'notFound' }, 404)
    const image = url.searchParams.get('image'),
      r = parse(image)
    if (!r || [...url.searchParams].length !== 1) return reply({ error: 'invalid' }, 400)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 14000)
    try {
      const result = await lookup(r, controller.signal)
      return reply({ ...result, updated: new Date().toISOString() })
    } catch (e) {
      const code = Object.hasOwn(known, e.message) ? e.message : 'unavailable'
      return reply({ error: code }, known[code])
    } finally {
      clearTimeout(timer)
    }
  },
}
export { inventory }
export default worker
