/* Shared browser, desktop and Worker helpers. No file reads or network requests. */
globalThis.Mochi = (() => {
  const tagName = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/
  const part = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*$/
  const digest = /^sha256:[0-9a-f]{64}$/
  function clean(raw) {
    return raw
      .trim()
      .replace(/^(?:docker|podman)\s+pull\s+/i, '')
      .replace(/^(?:index\.docker\.io|registry-1\.docker\.io|docker\.io)\//i, '')
      .replace(/^library\//, '')
  }
  function parse(input) {
    if (typeof input !== 'string' || input.length > 512) return null
    const raw = clean(input)
    const [name, pin, ...extra] = raw.split('@')
    if (raw.startsWith('file:') || extra.length || (pin !== undefined && !digest.test(pin))) return null
    const [path, version, ...rest] = name.split(':')
    if (rest.length || (version !== undefined && !tagName.test(version))) return null
    const parts = path.split('/')
    let host = 'docker.io'
    if (parts.length > 1 && (parts[0].includes('.') || parts[0] === 'localhost')) host = parts.shift()
    if (
      !['quay.io', 'ghcr.io', 'docker.io'].includes(host) ||
      !parts.every((s) => part.test(s)) ||
      path.length > 255
    )
      return null
    if (host === 'docker.io' && parts.length === 1) parts.unshift('library')
    if (parts.length < 2 || (host === 'docker.io' && parts.length !== 2)) return null
    const repo = parts.join('/'),
      short = host === 'docker.io' ? repo.replace(/^library\//, '') : host + '/' + repo
    const tag = pin || version || 'latest'
    return { host, repo, short, tag, pinned: !!pin, ref: short + (pin ? '@' : ':') + tag }
  }
  function select(row, query) {
    const term = clean(query)
    const q = term.toLowerCase()
    const exact = row.tags.find((i) => i.ref === term)
    if (exact) return exact
    if (term.includes(':') || term.includes('@')) return row.ref === term ? row.image : undefined
    if (row.ref.toLowerCase().includes(q)) return row.image
    return (
      row.tags.find((i) => i.ref.toLowerCase() === q) ||
      row.tags.find((i) => i.ref.toLowerCase().includes(q))
    )
  }
  function covers(have, need) {
    const [h, hv] = have.split('@'),
      [n, nv] = need.split('@')
    const win = /^\d+\.\d+\.\d+\.\d+$/
    if (
      nv &&
      hv !== nv &&
      !(
        h.startsWith('windows/') &&
        win.test(hv) &&
        win.test(nv) &&
        hv.split('.').slice(0, 3).join('.') === nv.split('.').slice(0, 3).join('.')
      )
    )
      return false
    return h === n || h.startsWith(n + '/') || (h === 'linux/arm64' && n === 'linux/arm64/v8')
  }
  const missing = (img, needs) => needs.filter((n) => !img.platforms.some((h) => covers(h, n)))
  const version = /^v?(\d{1,7})(?:\.(\d{1,7}))?(?:\.(\d{1,7}))?(?:-([a-zA-Z][\w.-]*))?$/
  function recommend(target, candidates, needs) {
    const origin = parse(target.ref)
    if (!origin || !needs.length) return []
    const base = version.exec(origin.tag)
    const variant = base ? base[4] || '' : origin.pinned || origin.tag === 'latest' ? '' : origin.tag
    const chosen = [],
      seen = new Set([target.digest])
    for (const img of candidates) {
      const item = parse(img.ref)
      if (
        !item ||
        item.short !== origin.short ||
        item.ref === origin.ref ||
        item.pinned ||
        !digest.test(img.digest) ||
        img.duplicates?.length ||
        missing(img, needs).length
      )
        continue
      const v = version.exec(item.tag)
      // Preserve the image flavour and major release line. Never silently switch to pre-release builds.
      if (
        !v ||
        !(v[3] || (item.short === 'postgres' && v[2])) ||
        (v[4] || '') !== variant ||
        /(?:^|[.-])(rc|alpha|beta|dev|pre|nightly)\d*/i.test(variant)
      )
        continue
      if (
        base &&
        (v[1] !== base[1] || (item.short !== 'postgres' && base[2] && !base[3] && v[2] !== base[2]))
      )
        continue
      chosen.push({ img, v, near: !!base && base[2] === v[2] })
    }
    chosen.sort(
      (a, b) =>
        Number(b.near) - Number(a.near) ||
        b.v[1] - a.v[1] ||
        b.v[2] - a.v[2] ||
        (b.v[3] || 0) - (a.v[3] || 0) ||
        a.img.ref.localeCompare(b.img.ref),
    )
    const unique = chosen
      .filter(({ img }) => {
        if (seen.has(img.digest)) return false
        seen.add(img.digest)
        return true
      })
      .map((r) => r.img)
    // Reserve a slot for the closest prior patch, even if newer releases fill the list.
    const prior =
      base?.[3] &&
      unique.find((i) => {
        const v = version.exec(parse(i.ref).tag)
        return v[2] === base[2] && Number(v[3]) < Number(base[3])
      })
    const best = unique.slice(0, 3)
    if (prior && !best.includes(prior)) best[2] = prior
    return best
  }
  function expand(text) {
    if (typeof text !== 'string') return ''
    // Only literal defaults are available. Never read the host environment or .env files.
    return text.replace(/\$\{[A-Za-z_]\w*:?-([^${}]+)\}/g, '$1')
  }
  function compose(text, defaults) {
    if (typeof text !== 'string' || text.length > 2097152) throw Error('tooLarge')
    let services
    try {
      const doc = globalThis.TagYAML.parseDocument(text, {
        merge: true,
        uniqueKeys: true,
        prettyErrors: false,
        strict: true,
      })
      if (doc.errors.length) throw Error()
      services = doc.toJS({ mapAsMap: true, maxAliasCount: 40 }).get('services')
    } catch {
      throw Error('badYaml')
    }
    if (!(services instanceof Map) || !services.size) throw Error('badYaml')
    if (services.size > 1000) throw Error('tooLarge')
    const entries = new Map(),
      skipped = []
    for (const [service, config] of services) {
      const name = typeof service === 'string' && /^[\w.-]{1,128}$/.test(service) ? service : '?'
      const raw = config instanceof Map ? expand(config.get('image')) : ''
      const r = /\s/.test(raw) ? null : parse(raw)
      const custom = config instanceof Map && config.has('platform')
      const platform = custom ? expand(config.get('platform')) : ''
      if (!r || (custom && !/^[a-z0-9_.-]+\/[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)?$/.test(platform))) {
        skipped.push(name)
        continue
      }
      const entry = entries.get(r.ref) || { ref: r.ref, names: [], needs: [], defaulted: false }
      entry.names.push(name)
      if (config.get('image').includes('$') || (custom && String(config.get('platform')).includes('$')))
        entry.defaulted = true
      for (let p of custom ? [platform] : defaults) {
        if (p === 'linux/arm64/v8') p = 'linux/arm64'
        if (!entry.needs.includes(p)) entry.needs.push(p)
      }
      entries.set(r.ref, entry)
    }
    return { items: [...entries.values()], skipped }
  }
  return { clean, parse, select, compose, missing, covers, recommend, tagName, digest }
})()
