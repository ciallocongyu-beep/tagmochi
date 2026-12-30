'use strict'

const $ = (id) => document.getElementById(id)
const root = 'https://github.com/ciallocongyu-beep/tagmochi'
const job = root + '/actions/workflows/radar.yml'
const params = new URLSearchParams(location.search)
function read(key, initial) {
  try {
    return JSON.parse(localStorage.getItem('radar.' + key)) ?? initial
  } catch {
    return initial
  }
}
function storeValue(key, value) {
  try {
    localStorage.setItem('radar.' + key, JSON.stringify(value))
  } catch {
    toast(t('storage'))
  }
}
const languages = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko']
function languageIndex(locale) {
  if (/^zh(-|$)/i.test(locale)) return /-(Hant|TW|MO|HK)/i.test(locale) ? 2 : 1
  return Math.max(0, languages.indexOf(String(locale).split('-')[0]))
}
let lang = languageIndex(params.get('lang') || read('language', navigator.language))
const t = (key) => words[key][lang]
const esc = (str) =>
  String(str).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const paths = {
  search: 'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  star: 'm12 2.8 2.9 5.9 6.6 1-4.8 4.6 1.2 6.6-5.9-3.1-5.9 3.1 1.2-6.6-4.8-4.6 6.6-1z',
  check: 'm5 12 4.5 4.5L19 7',
  next: 'm9 6 6 6-6 6',
  previous: 'm15 6-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M5 19 19 5M7 5h12v12',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  cube: 'm12 2 9 5v10l-9 5-9-5V7l9-5zm0 10 9-5m-9 5L3 7m9 5v10M7.5 4.5l9 5',
  link: 'm10 13 4-4m-6 1-3 3a4.2 4.2 0 0 0 6 6l3-3m2-2 3-3a4.2 4.2 0 0 0-6-6l-3 3',
  info: 'M12 11v5m0-9v.4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
}
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const option = (id, name) => `<option value="${esc(id)}">${esc(name)}</option>`
const ext = (url, label) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ${icon('arrow')}</a>`
const cols = [
  ['amd64', 'AMD64'],
  ['arm64', 'ARM64'],
  ['arm/v7', 'ARMv7'],
  ['riscv64', 'RISC-V 64'],
  ['ppc64le', 'PPC64LE'],
]
const perPage = 20
const saved = new Set([read('saved', [])].flat())
let db,
  rows = [],
  filtered = [],
  page = 1,
  tab = 'all',
  detail,
  active,
  against
let toastId
function toast(message) {
  const host = $('drawer').open ? $('drawer') : document.body
  host.append($('toast'))
  $('toast').textContent = message
  clearTimeout(toastId)
  toastId = setTimeout(() => ($('toast').textContent = ''), 2400)
}
const tagPart = (ref) => ref.slice(ref.lastIndexOf(':') + 1)
const baseName = (ref) => ref.slice(0, ref.lastIndexOf(':'))
const tagsOf = (row) => [row.image, ...row.tags].filter(Boolean)
const covers = Mochi.covers
const has = (img, p) => img?.platforms.some((h) => covers(h, p))
const difference = (a, b) => a.platforms.filter((p) => !has(b, p))
function changes(row, cutoff) {
  let prior, latest
  for (const snapshot of row.history) {
    if (!snapshot.digest) continue
    if (prior && snapshot.digest !== prior && snapshot.day >= cutoff) latest = snapshot.day
    prior = snapshot.digest
  }
  return latest
}
function selectOptions(id, pairs, label) {
  const el = $(id),
    was = el.value
  el.innerHTML = pairs.map(([id, text]) => option(id, text)).join('')
  if (pairs.some(([id]) => id === was)) el.value = was
  el.setAttribute('aria-label', t(label))
}
function translate() {
  document.documentElement.lang = languages[lang]
  document.title = 'TagMochi Radar · ' + t('title')
  $('language').value = languages[lang]
  $('language').setAttribute('aria-label', t('lang'))
  $('guide').textContent = t('about')
  $('download').innerHTML = icon('download') + t('download')
  $('github').innerHTML = 'GitHub' + icon('arrow')
  $('title').textContent = t('title')
  $('summary').textContent = t('headline')
  $('tmLive').innerHTML = TagActions.btn('live', 'live')
  $('tmCompose').innerHTML = TagActions.btn('compose', 'compose')
  $('lens').innerHTML = icon('search')
  $('query').placeholder = t('search')
  $('query').setAttribute('aria-label', t('search'))
  $('shortcuts').innerHTML =
    `<span>${t('example')}</span>` +
    ['nginx', 'redis', 'sdoc-server']
      .map((q) => `<button data-do="try" data-q="${q}">${q}</button>`)
      .join('')
  $('save').innerHTML = icon('download') + t('csv')
  const platforms = new Set(
    rows.flatMap((r) => tagsOf(r).flatMap((i) => i.platforms.map((s) => s.split('@')[0]))),
  )
  const choices = [...new Set([...cols.map((c) => 'linux/' + c[0]), ...Array.from(platforms).sort()])]
  selectOptions('platform', [['', t('platform')], ...choices.map((p) => [p, p])], 'platform')
  selectOptions(
    'support',
    ['coverage', 'has', 'miss', 'unknown'].map((k) => [k, t(k)]),
    'coverage',
  )
  selectOptions(
    'order',
    ['default', 'name', 'most', 'lastChanged'].map((k) => [k, t(k)]),
    'order',
  )
  $('caption').innerHTML = icon('info') + `<span>${t('note')}</span>`
  $('links').innerHTML =
    `<span>TagMochi Radar</span>${ext(root + '/releases/latest', t('download'))}<a href="data.json">${t('data')}</a>${ext(job, t('job'))}${ext(root, 'GitHub')}`
  if (!db) {
    $('results').innerHTML = `<div class="empty">${t('loading')}</div>`
    return
  }
  const stamp = new Date(db.updated)
  const pretty = new Intl.DateTimeFormat(languages[lang], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(stamp)
  $('stamp').innerHTML =
    icon('clock') +
    `<span>${t('last')} <time datetime="${esc(db.updated)}" title="${esc(stamp.toLocaleString(languages[lang]))}">${esc(pretty)}</time></span>`
  if (Date.now() - stamp.getTime() > 36 * 3600000) {
    $('notice').hidden = false
    $('notice').innerHTML = t('stale') + ' ' + ext(job, t('job'))
  }
  render()
}
const badge = (status) =>
  `<span class="badge ${status}">${t(status === 'diff' ? 'diffBadge' : status)}</span>`
function cell(img, p) {
  if (!img) return `<span title="${t('unknown')}">?</span>`
  return has(img, p)
    ? `<span class="yes" role="img" aria-label="${t('has')}" title="${t('has')}">${icon('check')}</span>`
    : `<span class="dash" aria-label="${t('miss')}" title="${t('miss')}">–</span>`
}
function line({ row: r, img, alt }) {
  const ref = img?.ref || r.ref
  const name = baseName(ref),
    tag = tagPart(ref),
    pinned = saved.has(r.ref)
  const key = alt ? 'more' : r.kind !== 'daily' ? 'pin' : r.changed ? 'changed' : ''
  const action = `data-do="detail" data-ref="${esc(r.ref)}" data-tag="${esc(ref)}"`
  const label = t(pinned ? 'unsave' : 'save')
  const status = alt ? (img.duplicates.length ? 'diff' : 'ok') : r.status
  return `<tr ${action}>
    <td class="id"><div class="rowname"><button class="star" data-do="star" data-ref="${esc(r.ref)}" aria-pressed="${pinned}" aria-label="${label} ${esc(r.ref)}" title="${label}">${icon('star')}</button>
      <button class="open" ${action} aria-label="${t('detail')} ${esc(ref)}"><strong>${esc(name)}</strong>
      <small>${esc(tag)}${key ? ' · ' + t(key) : ''}</small></button></div></td>
    <td class="version"><code>${esc(tag)}</code>${key ? `<small>${t(key)}</small>` : ''}</td>
    ${cols.map(([p]) => `<td class="arch">${cell(img, 'linux/' + p)}</td>`).join('')}
    <td class="num">${img?.platforms.length ?? '?'}</td>
    <td class="status">${badge(status)}</td>
    <td class="chevron">${icon('next')}</td></tr>`
}
function render() {
  if (!db) return
  const sets = {
    all: rows,
    diff: rows.filter((r) => r.status === 'diff'),
    starred: rows.filter((r) => saved.has(r.ref)),
    week: rows.filter((r) => r.updatedOn),
  }
  $('tabs').innerHTML = Object.entries(sets)
    .map(
      ([key, items]) =>
        `<button data-do="tab" data-tab="${key}" aria-pressed="${tab === key}">${key === 'starred' ? icon('star') : ''}${t(key)} <span>${items.length}</span></button>`,
    )
    .join('')
  const first = rows.every((r) => r.history.length <= 1)
  $('week').hidden = tab !== 'week'
  $('week').textContent = t(first ? 'first' : 'weeklyNote')
  const query = Mochi.clean($('query').value),
    q = query.toLowerCase(),
    platform = $('platform').value,
    support = $('support').value
  filtered = []
  for (const row of sets[tab]) {
    const img = Mochi.select(row, query)
    if (!img && query.includes(':') && row.ref !== query) continue
    const alt = img ? img !== row.image : !row.ref.toLowerCase().includes(q)
    if (alt && (!img || tab === 'diff' || tab === 'week')) continue
    if (support === 'unknown' && (alt || row.status !== 'unknown')) continue
    if (platform && support !== 'unknown' && (!img || has(img, platform) !== (support !== 'miss'))) continue
    filtered.push({ row, img, alt })
  }
  const order = $('order').value
  if (q && order === 'default') {
    const exact = (item) =>
      [item.row.ref, baseName(item.row.ref), item.img?.ref].some((v) => v?.toLowerCase() === q)
    filtered.sort((a, b) => Number(exact(b)) - Number(exact(a)))
  }
  if (query.includes(':') && filtered.some((x) => x.row.ref === query))
    filtered = filtered.filter((x) => x.row.ref === query)
  if (order === 'name') filtered.sort((a, b) => a.row.ref.localeCompare(b.row.ref))
  if (order === 'most')
    filtered.sort((a, b) => (b.img?.platforms.length || 0) - (a.img?.platforms.length || 0))
  if (order === 'lastChanged' || (tab === 'week' && order === 'default'))
    filtered.sort((a, b) => (b.row.updatedOn || '').localeCompare(a.row.updatedOn || ''))
  const count = filtered.length,
    pages = Math.ceil(count / perPage)
  page = Math.max(1, Math.min(pages, page))
  $('total').textContent = `${count} ${t('results')}`
  $('save').disabled = !count
  $('pagination').innerHTML =
    pages > 1
      ? `<button class="outline" data-do="previous" ${page === 1 ? 'disabled' : ''}>${icon('previous')}${t('previous')}</button><span>${t('page')} ${page} / ${pages}</span><button class="outline" data-do="next" ${page === pages ? 'disabled' : ''}>${t('next')}${icon('next')}</button>`
      : ''
  if (!count) {
    const hint = tab === 'starred' && !saved.size ? 'emptyStars' : tab === 'week' ? 'noChanges' : 'hint'
    $('results').innerHTML =
      `<div class="empty">${icon('search')}<strong>${t('empty')}</strong><p>${q ? TagActions.tr('moreLookup') : t(hint)}</p>${q ? TagActions.btn('live', 'live', 'tm-main') : ''}<button class="outline" data-do="clear">${t('clear')}</button></div>`
    return
  }
  $('results').innerHTML =
    `<table aria-label="${t('matrix')}"><thead><tr><th class="id">${t('image')}</th><th class="version">${t('tag')}</th>${cols.map(([p, n]) => `<th class="arch" title="linux/${p}">${n}</th>`).join('')}<th class="num">${t('count')}</th><th class="status">${t('state')}</th><th class="chevron"></th></tr></thead>
  <tbody>${filtered
    .slice((page - 1) * perPage, page * perPage)
    .map(line)
    .join('')}</tbody></table>`
}
function registry(ref) {
  const name = baseName(ref)
  if (name.startsWith('quay.io/')) return 'https://quay.io/repository/' + name.slice(8) + '?tab=tags'
  if (name.startsWith('ghcr.io/')) {
    const [, owner, ...rest] = name.split('/')
    return `https://github.com/${owner}/${rest[0]}/pkgs/container/${encodeURIComponent(rest.join('/'))}`
  }
  const path = name.includes('/') ? 'r/' + name : '_/' + name
  return `https://hub.docker.com/${path}/tags?name=${encodeURIComponent(tagPart(ref))}`
}
function permalink(includeSelection = true) {
  const url = new URL('./', location.href)
  url.searchParams.set('lang', languages[lang])
  if (detail) {
    url.searchParams.set('image', detail.ref)
    if (includeSelection && active && active.ref !== detail.ref) url.searchParams.set('tag', active.ref)
    if (includeSelection && against && against === detail.other && active?.ref !== detail.ref)
      url.searchParams.set('vs', ':previous')
    if (includeSelection && against && against !== detail.other) url.searchParams.set('vs', against.ref)
    if (includeSelection && !against && (detail.other || active?.ref !== detail.ref))
      url.searchParams.set('vs', 'none')
  }
  return url.href
}
function setUrl() {
  history.replaceState(null, '', permalink())
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    toast(t('copied'))
  } catch {
    window.prompt(t('manual'), value)
  }
}
function showPanel(title, content) {
  document.body.append($('toast'))
  $('drawer').innerHTML =
    `<div class="paneltop"><h2 id="panelTitle">${esc(title)}</h2><button class="naked" data-do="close" aria-label="${t('close')}">${icon('close')}</button></div><div class="inside">${content}</div>`
  if (!$('drawer').open) $('drawer').showModal()
}
function about() {
  showPanel(
    t('guide'),
    `<div class="help"><p>${t('intro')}</p><h3>${t('platform')}</h3><p>${t('choose')}</p><h3>${t('moreInfo')}</h3><p>${t('explain')}</p><p>${t('rules')}</p><h3>${t('daily')}</h3><p>${t('when')}</p>${ext(job, t('job'))} · ${ext(root + '/releases/latest', t('download'))}</div>`,
  )
}
function chips(platforms) {
  return `<div class="chips">${platforms.map((p) => `<code>${esc(p)}</code>`).join('')}</div>`
}
function details(img) {
  return `<section class="inventory"><h3>${esc(img.ref)} ${img.day ? esc(img.day) : ext(registry(img.ref), t('src'))}</h3>
    ${chips(img.platforms)}<div class="digest">${t('digest')} <code>${esc(img.digest)}</code></div>${img.duplicates?.length ? `<div class="lost">${t('dup')}${chips(img.duplicates)}</div>` : ''}</section>`
}
function openDetail(row, ref, vs) {
  if (!row) {
    toast(t('invalid'))
    return
  }
  detail = row
  active = tagsOf(row).find((i) => i.ref === ref) || row.image
  against =
    vs === 'none'
      ? null
      : tagsOf(row).find((i) => i.ref === vs && i !== active) ||
        (active !== row.image ? row.image : row.other)
  drawDetail()
  if (ref && ref !== active?.ref && ref !== row.ref) toast(t('invalid'))
}
function drawDetail() {
  const d = detail
  let html = `<div class="current">${badge(d.status)} <span>${t('newest')} · <b>${esc(d.ref)}</b></span></div>`
  if (active) {
    const list = tagsOf(d)
    const otherTitle =
      d.kind === 'daily' ? t('earlier') + ' · ' + d.other?.day : t(d.kind) + ' · ' + d.compare
    const choices = [option('', t('none'))]
    if ((d.other && active.ref !== d.other.ref) || d.other?.day)
      choices.push(option(':previous', otherTitle))
    choices.push(
      ...list
        .filter((i) => i !== active && (!d.other || d.other.day || i.ref !== d.other.ref))
        .map((i) => option(i.ref, i.ref)),
    )
    html += `<div class="selects"><label>${t('inspect')}<select id="currentTag">${list.map((i) => option(i.ref, tagPart(i.ref))).join('')}</select></label>
     <label>${t('other')}<select id="compareTag">${choices.join('')}</select></label></div>`
    if (against) {
      const lost = difference(against, active),
        added = difference(active, against)
      html += '<div class="diffs">'
      if (lost.length) html += `<div class="lost">${t('absent')}${chips(lost)}</div>`
      if (added.length) html += `<div class="extra">${t('added')}${chips(added)}</div>`
      if (!added.length && !lost.length) html += `<div class="extra">${t('same')}</div>`
      html += '</div>'
    }
    html += TagActions.snapshot(active, $('platform').value || d.lost?.[0] || 'linux/arm64')
    html += details(active)
    if (against) html += details(against)
  }
  if (d.status === 'unknown') html += `<p class="lost">${t('unknown')} · ${ext(job, t('job'))}</p>`
  const timeline = [...d.history]
    .reverse()
    .map(
      (item) =>
        `<li><time>${esc(item.day)}</time>${badge(item.status)}<span>${item.platforms?.length ?? '?'} ${t('count')}</span>${item.digest ? `<code title="${esc(item.digest)}">${esc(item.digest.slice(7, 19))}</code>` : ''}</li>`,
    )
    .join('')
  html += `<section class="history"><h3>${t('history')}</h3><p>${t('historyNote')} ${t('trackHint')}</p>${d.updatedOn ? `<p>${t('updatedOn')} · ${esc(d.updatedOn)}</p>` : ''}<ul>${timeline}</ul></section>
  <div class="share"><button class="primary" data-do="copy">${icon('link')}${t('copy')}</button><button class="outline" data-do="badge">${t('badge')}</button></div>`
  showPanel(baseName(d.ref), html)
  if (active) {
    $('currentTag').value = active.ref
    $('compareTag').value = against ? (against === d.other ? ':previous' : against.ref) : ''
  }
  setUrl()
}
function exportCSV() {
  const lines = [[t('image'), t('state'), t('matrix'), t('digest'), t('last')]]
  for (const { row, img, alt } of filtered)
    lines.push([
      img?.ref || row.ref,
      alt
        ? img.duplicates.length
          ? t('diffBadge')
          : t('ok')
        : t(row.status === 'diff' ? 'diffBadge' : row.status),
      img?.platforms.join(' ') || '',
      img?.digest || '',
      db.updated,
    ])
  const quote = (v) =>
    '"' +
    String(v)
      .replace(/^[=+\-@]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  const data = lines.map((r) => r.map(quote).join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + data], { type: 'text/csv;charset=utf-8' }))
  a.download = `tagmochi-${db.updated.slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function reset(query = '') {
  tab = 'all'
  $('query').value = query
  for (const id of ['platform', 'support', 'order']) $(id).selectedIndex = 0
  refresh()
}
function refresh() {
  page = 1
  render()
}
$('query').addEventListener('input', refresh)
$('platform').addEventListener('change', () => {
  if (!$('platform').value) $('support').value = 'coverage'
  else if (['coverage', 'unknown'].includes($('support').value)) $('support').value = 'has'
  refresh()
})
$('support').addEventListener('change', () => {
  if (['unknown', 'coverage'].includes($('support').value)) $('platform').value = ''
  else if (!$('platform').value) $('platform').value = 'linux/arm64'
  refresh()
})
$('order').addEventListener('change', refresh)
$('language').addEventListener('change', () => {
  lang = languages.indexOf($('language').value)
  storeValue('language', languages[lang])
  setUrl()
  translate()
  if (failed) showFailure()
})
$('drawer').addEventListener('change', (e) => {
  if (e.target.id === 'currentTag') openDetail(detail, e.target.value)
  else if (e.target.id === 'compareTag') {
    against =
      e.target.value === ':previous' ? detail.other : tagsOf(detail).find((i) => i.ref === e.target.value)
    drawDetail()
  }
  $(e.target.id)?.focus({ preventScroll: true })
})
$('drawer').addEventListener('close', () => {
  document.body.append($('toast'))
  detail = active = against = null
  setUrl()
})
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !$('drawer').open &&
    !$('tmDialog').open &&
    !['INPUT', 'SELECT'].includes(e.target.tagName) &&
    !e.ctrlKey &&
    !e.metaKey
  ) {
    e.preventDefault()
    $('query').focus()
  }
})
document.addEventListener('click', (e) => {
  if (e.target === $('drawer')) {
    const rect = $('drawer').getBoundingClientRect()
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      $('drawer').close()
    return
  }
  const el = e.target.closest('[data-do]')
  if (!el) return
  const { do: act, ref, tag } = el.dataset
  switch (act) {
    case 'about':
      about()
      break
    case 'close':
      $('drawer').close()
      break
    case 'copy':
      copy(permalink())
      break
    case 'badge':
      copy(
        `[![TagMochi ${detail.ref}](${new URL('./badges/' + detail.id + '.svg', location.href)})](${permalink(false)})`,
      )
      break
    case 'detail':
      openDetail(
        rows.find((i) => i.ref === ref),
        tag,
      )
      break
    case 'star':
      if (saved.has(ref)) saved.delete(ref)
      else saved.add(ref)
      storeValue('saved', [...saved])
      render()
      document.querySelector(`button.star[data-ref="${CSS.escape(ref)}"]`)?.focus({ preventScroll: true })
      break
    case 'try':
      reset(el.dataset.q)
      $('query').focus()
      break
    case 'tab':
      tab = el.dataset.tab
      refresh()
      document.querySelector(`[data-tab="${tab}"]`)?.focus({ preventScroll: true })
      break
    case 'previous':
    case 'next':
      page += act === 'next' ? 1 : -1
      render()
      $('tabs').scrollIntoView({ block: 'start' })
      break
    case 'clear':
      reset()
      break
    case 'csv':
      exportCSV()
      break
    case 'retry':
      location.reload()
      break
  }
})
let failed = false
function showFailure() {
  failed = true
  $('save').disabled = true
  $('results').innerHTML =
    `<div class="empty"><p>${t('error')}</p><button class="outline" data-do="retry">${t('retry')}</button> ${ext(job, t('job'))}</div>`
}
async function start() {
  translate()
  $('save').disabled = true
  const resp = await fetch('./data.json', { cache: 'no-cache' })
  if (!resp.ok) throw Error('HTTP ' + resp.status)
  db = await resp.json()
  if (db.schema !== 1 || !db.items.length) throw Error('Unexpected snapshot')
  const cutoff = new Date(Date.parse(db.updated) - 6 * 86400000).toISOString().slice(0, 10)
  rows = db.items
  for (const r of rows) r.updatedOn = changes(r, cutoff)
  translate()
  if (params.has('image'))
    openDetail(
      rows.find((r) => r.ref === params.get('image')),
      params.get('tag'),
      params.get('vs'),
    )
}
// Include fixed comparisons in the candidate pool, never treat an old day as a new tag.
function tagPool(ref) {
  const name = Mochi.parse(ref)?.short
  if (!name) return []
  return rows
    .filter((r) => baseName(r.ref) === name || (r.compare && baseName(r.compare) === name))
    .flatMap((r) => [...tagsOf(r), r.other?.day ? null : r.other])
    .filter((img) => img && baseName(img.ref) === name)
}
TagActions.init({
  locale: () => languages[lang],
  query: () => $('query').value,
  platform: () => $('platform').value,
  catalog: tagPool,
  snapshot: (ref) => {
    const tags = tagPool(ref)
    const image = tags.find((i) => i.ref === ref)
    if (image) return { image, tags, snapshot: true, updated: db.updated }
  },
  lookup: async (ref, signal) => {
    const url = new URL('https://tagmochi-lookup.bravebench16.chatgpt.site/v1/lookup')
    url.searchParams.set('image', ref)
    const timer = AbortSignal.timeout(22000)
    const res = await fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any ? AbortSignal.any([timer, signal]) : signal,
    })
    const data = await res.json()
    if (!res.ok && !data.error) throw Error('unavailable')
    return data
  },
})
$('query').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && $('query').value.trim()) {
    e.preventDefault()
    const exact = filtered.find(({ img }) => img?.ref === Mochi.clean($('query').value))
    if (exact) openDetail(exact.row, exact.img.ref)
    else TagActions.openLookup($('query').value)
  }
})

start().catch((err) => {
  console.error(err)
  showFailure()
})
