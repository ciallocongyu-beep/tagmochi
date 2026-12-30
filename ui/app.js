'use strict'
const $ = (id) => document.getElementById(id),
  html = (id, s) => ($(id).innerHTML = s)
const locs = { 'zh-CN': '简体中文', en: 'English', ja: '日本語', ko: '한국어', 'zh-TW': '繁體中文' }
let lang = 'zh-CN',
  rev = 0,
  cfg,
  active = [],
  historyList = [],
  latest = new Map(),
  view = 'projects',
  page = 0,
  selected = new Set(),
  polling = false,
  force = false,
  toastTimer,
  stopped = false
const token = location.hash.slice(1) || sessionStorage.getItem('tagmochi')
if (token) {
  sessionStorage.setItem('tagmochi', token)
  history.replaceState(null, '', '/')
}
const t = (k) => words[k]?.[Object.keys(locs).indexOf(lang)] || k
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k],
  )
const paths = {
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9.3 9a2.7 2.7 0 1 1 4.2 2.3Q12 12 12 14 M12 17h.01',
  projects: 'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 1.4 7M12 7v5l3 2',
  schedule: 'M8 2v4m8-4v4M4 10h16M5 4h14l2 2v14l-1 1H4l-1-1V6zM8 14h2m4 0h2m-8 4h2',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  exit: 'M12 2v10M6 5a9 9 0 1 0 12 0',
  lang: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c-5 4-5 14 0 18 5-4 5-14 0-18',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  play: 'M6 4v16l14-8z',
  refresh: 'M20 4v6h-6M4 20v-6h6M20 10A8 8 0 0 0 5 7M4 14a8 8 0 0 0 15 3',
  alert: 'M12 3 2 21h20zM12 9v5m0 3v.3',
  tick: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4.25l9 5',
  more: 'M5 12h.2m6.7 0h.2m6.7 0h.2',
  edit: 'M12 20h9M4 16 16 4l4 4L8 20H4zM14 6l4 4',
  prev: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  pause: 'M8 5v14m8-14v14',
  file: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
}
const ico = (n) => `<svg class="svg" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]}"/></svg>`
const btn = (a, k, ic = '', cl = '', dis = false) =>
  `<button data-act="${a}" class="${cl}" title="${t(k)}" aria-label="${t(k)}" ${dis ? 'disabled' : ''}>${ic ? ico(ic) : ''}${cl.includes('icon') ? '' : t(k)}</button>`
const op = (value, name, curr) =>
  `<option value="${esc(value)}" ${curr === value ? 'selected' : ''}>${esc(name)}</option>`
const pad = (n) => String(n).padStart(2, '0')
function date(v, short = false) {
  if (!v) return '—'
  let x = new Date(v)
  return (
    `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` +
    (short ? '' : ` ${pad(x.getHours())}:${pad(x.getMinutes())}:${pad(x.getSeconds())}`)
  )
}
function toast(v) {
  clearTimeout(toastTimer)
  $('toast').textContent = v
  toastTimer = setTimeout(() => html('toast', ''), 3800)
}
function error(v) {
  if ($('modal').open && $('err')) {
    $('err').textContent = v
  } else toast(v)
}
async function api(Op, data = {}) {
  const r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-TagMochi': token },
    body: JSON.stringify({ Op, ...data }),
  })
  if (!r.ok) throw Error(t('offline'))
  const s = await r.json()
  if (s.Error) throw Error((s.Row ? t('row') + ' ' + s.Row + ' · ' : '') + t(s.Error))
  return s
}
async function sync(all = false) {
  if (polling) {
    force = true
    return
  }
  if (stopped) return
  polling = true
  try {
    const s = await api('state', { Rev: all ? 0 : rev })
    $('alert').textContent = s.DiskError ? t('disk') : ''
    if (!s.Settings) return
    const refresh = !cfg || s.Settings.Language !== lang || all
    cfg = s.Settings
    active = s.Active || []
    lang = cfg.Language
    rev = s.Rev
    historyList = (s.History || []).slice().reverse()
    latest = new Map()
    for (let r of historyList) if (!latest.has(r.Project.ID)) latest.set(r.Project.ID, r)
    selected = new Set([...selected].filter((id) => cfg.Projects?.some((p) => p.ID === id)))
    cfg.Projects ||= []
    if (refresh) build()
    else {
      service()
      if (view !== 'schedule' && view !== 'help' && $('table')) list()
      else if ($('nextTime'))
        $('nextTime').textContent = cfg.Schedule.Enabled
          ? t('next') + ' · ' + date(cfg.Schedule.Next * 1000)
          : t('off')
    }
  } catch (e) {
    $('alert').textContent = t('offline')
    console.error(e)
  } finally {
    polling = false
    if (force) {
      force = false
      sync(true)
    }
  }
}
function service() {
  let s = cfg.Schedule
  html(
    'service',
    `<div><span class="dot"></span> ${active.length ? t('running') + ' · ' + active.length : t('idle')}</div><small>${s.Enabled ? t('next') + '<br>' + date(s.Next * 1000) : t('off')}</small>`,
  )
}
function build() {
  document.documentElement.lang = lang
  document.title = 'TagMochi · ' + t(view)
  html(
    'side',
    `<div class="brand"><img src="mark.svg" alt="">TagMochi<sup>0.5</sup></div><nav>${['projects', 'schedule', 'history', 'export', 'help'].map((k) => btn('nav:' + k, k, k, k === view ? 'active' : '')).join('')}</nav><div class="spacer"></div><div class="service" id="service" data-act="nav:schedule"></div><div class="lang">${ico('lang')}<select aria-label="${t('language')}" id="locale">${Object.entries(
      locs,
    )
      .map(([id, value]) => op(id, value, lang))
      .join('')}</select></div>${btn('quit', 'quit', 'exit', 'plain')}`,
  )
  service()
  html(
    'head',
    `<div><h1>${t(view)}</h1><p>${t(view + 'Info')}</p></div><div class="actions">${view === 'projects' && cfg.Projects.length ? TagActions.btn('live', 'live') + TagActions.btn('compose', 'compose') + btn('allrun', 'allrun', 'play', '', !cfg.Projects.length) + btn('add', 'bulk', 'file') + btn('quick', 'one', 'plus', 'primary') : view === 'projects' ? TagActions.btn('compose', 'compose') : view === 'history' ? btn('nav:export', 'export', 'export', 'primary') : ''}</div>`,
  )
  if (view === 'help' || (view === 'projects' && !cfg.Projects.length)) {
    if (view === 'help') helpPage()
    else home()
    window.tagMochiTitle?.(t(view))
    return
  }
  if (view === 'schedule') {
    scheduleForm()
    window.tagMochiTitle?.(t(view))
    return
  }
  const proj = view === 'projects'
  html(
    'body',
    `<div id="stats"></div><div class="block"><div id="busy"></div><div class="tools"><div class="search">${ico('search')}<input id="query" type="search" aria-label="${t('search')}" placeholder="${t('search')}" value="${esc(filter.q)}"></div><div class="row"><select id="status" aria-label="${t('status')}">${['all', 'PASS', 'FAIL', 'UNKNOWN', ...(proj ? ['pending', 'unsure'] : [])].map((k) => op(k, t(k), filter.status)).join('')}</select>${!proj ? btn('reset', 'reset', '', 'plain') : ''}</div></div>
 ${proj ? '<div id="selection"></div>' : `<div class="dates">${['from', 'to'].map((k) => `<label>${t(k)}<input type="date" id="${k}" value="${esc(filter[k])}"></label>`).join('')}</div>`}
 ${view === 'export' ? `<div class="between row exportbox"><div class="left">${t('format')}<select id="format">${['html', 'csv', 'json'].map((x, i) => op(x, x.toUpperCase() + ' · ' + t(['web', 'sheet', 'raw'][i]), '')).join('')}</select></div>${btn('download', 'download', 'export', 'primary')}</div>` : ''}
 <div id="table"></div></div>`,
  )
  list()
  window.tagMochiTitle?.(t(view))
}
function clearFilter() {
  return { q: '', status: 'all', from: '', to: '' }
}
let filter = clearFilter(),
  filtered = [],
  shown = []
function go(k) {
  if (!(view === 'history' && k === 'export')) filter = clearFilter()
  page = 0
  view = k
  selected.clear()
  build()
  window.scrollTo(0, 0)
}
const badge = (k) => `<span class="badge b${k}"><i class="dot"></i>${t(k)}</span>`
function results() {
  let rows =
    view === 'projects'
      ? cfg.Projects.map((p) => {
          let o = latest.get(p.ID)
          if (o && ['Image', 'Base', 'Mirror', 'Required'].some((k) => o.Project[k] !== p[k])) o = null
          return {
            Project: p,
            Check: o?.Check,
            status: active.includes(p.ID) ? 'running' : o?.Check.Status || 'pending',
          }
        })
      : historyList.map((r) => ({ ...r, status: r.Check.Status }))
  if (view === 'projects') {
    let info = [
      ['total', 'box', '', rows.length, 'all'],
      ['ok', 'tick', 'green', rows.filter((x) => x.status === 'PASS').length, 'PASS'],
      ['issue', 'alert', 'red', rows.filter((x) => x.status === 'FAIL').length, 'FAIL'],
      [
        'unsure',
        'clock',
        'gray',
        rows.filter((x) => !['FAIL', 'PASS'].includes(x.status)).length,
        'unsure',
      ],
    ]
    html(
      'stats',
      `<div class="stats">${info.map(([k, i, c, n, f]) => `<button class="stat" data-act="filter:${f}"><span class="bubble ${c}">${ico(i)}</span><span><span class="dim">${t(k)}</span><b>${n}</b></span></button>`).join('')}</div>`,
    )
    html('busy', active.length ? `${t('running')} · ${active.length}` : '')
    document.querySelector('[data-act="allrun"]').disabled =
      !cfg.Projects.length || active.length === cfg.Projects.length
  }
  return rows.filter((r) => {
    let d = date(r.Check?.CheckedAt, true)
    return (
      (filter.status === 'all' ||
        filter.status === r.status ||
        (filter.status === 'unsure' && !['PASS', 'FAIL'].includes(r.status))) &&
      r.Project.Image.toLowerCase().includes(filter.q.trim().toLowerCase()) &&
      (!filter.from || d >= filter.from) &&
      (!filter.to || d <= filter.to)
    )
  })
}
function list() {
  let proj = view === 'projects'
  filtered = results()
  const n = filtered.length
  page = Math.max(0, Math.min(page, Math.ceil(n / 12) - 1))
  shown = filtered.slice(page * 12, page * 12 + 12)
  if (proj)
    html(
      'selection',
      !selected.size
        ? ''
        : `<div class="row selection">${t('selected')} ${selected.size}${btn('run', 'runSelected', 'play', 'tiny')}${btn('pause', 'pause', 'pause', 'tiny')}${btn('resume', 'resume', '', 'tiny')}${btn('remove', 'remove', 'trash', 'tiny danger')}</div>`,
    )
  if (view === 'export') document.querySelector('[data-act=download]').disabled = !n
  if (!n) {
    const msg =
      filter.from && filter.to && filter.from > filter.to
        ? 'range'
        : !proj && !historyList.length
          ? 'emptyHistory'
          : 'noMatch'
    html(
      'table',
      `<div class="empty"><p>${t(msg)}</p>${msg === 'emptyHistory' ? btn('nav:projects', 'projects', 'projects') : btn('reset', 'reset', 'refresh')}</div>`,
    )
    return
  }
  html(
    'table',
    `<div class="table"><table><thead><tr>${proj ? `<th><input type="checkbox" id="selectAll" aria-label="${t('select')}" ${shown.every((x) => selected.has(x.Project.ID)) ? 'checked' : ''}></th>` : ''}${['image', 'status', 'count', proj ? 'last' : 'time', proj ? 'actions' : 'source'].map((k) => `<th>${t(k)}</th>`).join('')}</tr></thead><tbody>${shown
      .map(({ Project: p, Check: c, status, Automatic }, i) => {
        let registry = p.Image.startsWith('ghcr.io/')
          ? 'ghcr'
          : p.Image.startsWith('quay.io/')
            ? 'quay'
            : 'docker'
        let busy = active.includes(p.ID)
        return `<tr data-detail="${i}">${proj ? `<td><input type="checkbox" data-pick="${p.ID}" aria-label="${esc(p.Image)}" ${selected.has(p.ID) ? 'checked' : ''}></td>` : ''}
 <td><div class="left"><span class="cube ${registry}">${ico('box')}</span><div><div class="ref" title="${esc(p.Image)}">${esc(p.Image)}</div><span class="muted">${{ docker: 'Docker Hub', ghcr: 'GHCR', quay: 'Quay' }[registry]}${p.Paused && proj ? ' · ' + t('paused') : ''}</span></div></div></td>
 <td>${badge(status)}</td><td>${c?.Image?.Platforms?.length ?? '—'}</td><td class="dim">${date(c?.CheckedAt)}</td>
 <td>${proj ? btn('run:' + p.ID, 'run', 'play', 'icon', busy) + btn('edit:' + p.ID, 'edit', 'edit', 'icon', busy) : t(Automatic ? 'auto' : 'manual')}${btn('detail:' + i, 'details', 'next', 'icon')}</td></tr>`
      })
      .join('')}</tbody></table></div>
 <div class="pages between"><span>${page * 12 + 1}–${page * 12 + shown.length} / ${n} ${t('records')}</span><div>${btn('prev', 'prev', 'prev', 'icon', !page)} ${page + 1} / ${Math.ceil(n / 12)} ${btn('more', 'more', 'next', 'icon', (page + 1) * 12 >= n)}</div></div>`,
  )
}
function scheduleForm() {
  const s = cfg.Schedule
  html(
    'body',
    `<div class="panel block"><div class="between"><h2>${t('enabled')}</h2><label class="switch"><input aria-label="${t('enabled')}" class="toggle" type="checkbox" id="enabled" ${s.Enabled ? 'checked' : ''}></label></div>
 <hr class="line"><div class="row">${['interval', 'daily'].map((key, i) => `<label class="switch"><input type="radio" name="mode" value="${key}" ${!!i === s.Daily ? 'checked' : ''}>${t(key)}</label>`).join('')}</div>
 <label class="group" id="every" ${s.Daily ? 'hidden' : ''}>${t('minutes')}<input id="minutes" type="number" min="1" max="43200" value="${s.Minutes}"></label>
 <label class="group" id="each" ${!s.Daily ? 'hidden' : ''}>${t('time')}<input id="time" type="time" value="${esc(s.Time)}"></label>
 <div class="hint" id="nextTime">${s.Enabled ? t('next') + ' · ' + date(s.Next * 1000) : t('off')}</div><p>${t('tray')}</p><div class="foot">${btn('schedule', 'save', 'tick', 'primary')}</div></div>`,
  )
}
const samples = `nginx:alpine
redis:alpine
prom/pushgateway:v1.11.5,,quay.io/prometheus/pushgateway:v1.11.5
seafileltd/sdoc-server:2.0.10,seafileltd/sdoc-server:2.0.9
redmine:7.0.4-trixie,redmine:7.0-trixie`
let editing, confirmAction
function dialog(name, body, footer) {
  html(
    'modal',
    `<div class="between top"><h2 id="dialogTitle">${esc(t(name))}</h2><div class="left">${btn('guide', 'help', 'help', 'icon')}${btn('close', 'close', 'close', 'icon')}</div></div>${body}<div class="error" id="err" role="alert"></div><div class="foot">${footer}</div>`,
  )
  $('modal').setAttribute('aria-labelledby', 'dialogTitle')
  if (!$('modal').open) $('modal').showModal()
  $('modal').scrollTop = 0
}
function addForm(p) {
  editing = p
  const field = (k, v) =>
    `<label class="group">${t(k)}${k === 'base' || k === 'mirror' ? ' · ' + t('optional') : ''}<input type="text" id="field_${k}" value="${esc(v)}"></label>`
  dialog(
    p ? 'edit' : 'add',
    p
      ? field('image', p.Image) + field('base', p.Base) + field('mirror', p.Mirror)
      : `<div class="row">${btn('import', 'import', 'file', 'tiny')}${TagActions.btn('compose', 'compose')}${btn('demo', 'demo', 'box', 'tiny')}<input hidden type="file" id="importFile" accept=".txt,.csv,text/plain,text/csv"></div>
 <label class="group"><small>${t('paste')}</small><textarea spellcheck="false" id="inputImages" placeholder="nginx:alpine&#10;redis:alpine&#10;prom/pushgateway:v1.11.5,prom/pushgateway:v1.11.4"></textarea><small>${t('tip')}</small></label>`,
    '',
  )
  $('err').insertAdjacentHTML(
    'beforebegin',
    field('platforms', p?.Required || 'linux/amd64,linux/arm64') +
      `<label class="switch"><input id="runAfter" type="checkbox" checked>${t('runOnAdd')}</label>`,
  )
  const pf = $('field_platforms')
  const label = pf.closest('label')
  label.insertAdjacentHTML('beforebegin', '<b>' + t('platformAsk') + '</b>' + presets(pf.value))
  label.hidden = defaultPlatforms.includes(pf.value)
  $('modal').querySelector('.foot').innerHTML =
    btn('close', 'cancel') + btn('commit', 'save', 'tick', 'primary')
  $(p ? 'field_image' : 'inputImages').focus()
}
function findings(c) {
  if (!c) return t('pending')
  const map = {
    'Missing required platforms': 'missing',
    'Lost vs baseline': 'lost',
    'Missing at mirror': 'mirrorMiss',
    'Only at mirror': 'onlyMirror',
    'Duplicate platform': 'dup',
    'Duplicate at mirror': 'dupMirror',
  }
  return (
    [...(c.Errors || []), ...(c.Failures || []), ...(c.Warnings || [])]
      .map((s) => {
        const tag = Object.keys(map).find((k) => s.startsWith(k + ':'))
        return tag ? t(map[tag]) + s.slice(tag.length) : s
      })
      .join(' · ') || t('good')
  )
}
function detail(i) {
  let { Project: p, Check: c, status } = shown[i]
  const info = (k, v) => `<div class="detail"><small>${t(k)}</small>${esc(v)}</div>`
  let h =
    `<div class="between"><strong class="ref" title="${esc(p.Image)}">${esc(p.Image)}</strong>${badge(status)}</div>` +
    info('platforms', p.Required)
  if (c) {
    h += info('time', date(c.CheckedAt)) + info('reason', findings(c))
    if (c.Status === 'FAIL' || c.Status === 'UNKNOWN')
      h += '<div class="hint">' + t(c.Status === 'UNKNOWN' ? 'nextUnknown' : 'nextFail') + '</div>'
    for (const [key, title] of [
      ['Image', 'image'],
      ['Base', 'base'],
      ['Mirror', 'mirror'],
    ]) {
      const inv = c[key]
      if (inv)
        h += `<div class="detail"><small>${t(title)} · ${t('supported')} (${inv.Platforms.length})</small><strong>${esc(inv.Source)}</strong><p>${esc(inv.Platforms.join(', '))}</p><small class="code">${esc(inv.Digest)}</small></div>`
    }
  } else {
    if (p.Base) h += info('base', p.Base)
    if (p.Mirror) h += info('mirror', p.Mirror)
  }
  h += TagActions.btn(
    'more',
    'preview',
    '',
    'data-image="' + esc(p.Image) + '" data-needs="' + esc(p.Required) + '"',
  )
  h += `<p style="margin-top:14px">${t('scope')}</p>`
  dialog(
    'details',
    h,
    view === 'projects'
      ? btn('remove:' + p.ID, 'remove', 'trash', 'danger', active.includes(p.ID)) +
          btn('edit:' + p.ID, 'edit', 'edit', '', active.includes(p.ID)) +
          btn('run:' + p.ID, 'run', 'play', 'primary', active.includes(p.ID))
      : btn('close', 'close'),
  )
}
function ask(k, action) {
  confirmAction = action
  dialog(k, `<p>${t(k + 'Q')}</p>`, btn('close', 'cancel') + btn('confirm', k, '', 'danger'))
}
function exportData(rows, type) {
  const headers = [
    'time',
    'image',
    'source',
    'status',
    'platforms',
    'supported',
    'base',
    'mirror',
    'reason',
    'hash',
  ].map(t)
  const values = rows.map(({ Project: p, Check: c, Automatic }) => [
    date(c.CheckedAt),
    p.Image,
    t(Automatic ? 'auto' : 'manual'),
    t(c.Status),
    p.Required,
    c.Image?.Platforms.join(', ') || '',
    p.Base,
    p.Mirror,
    findings(c),
    c.Image?.Digest || '',
  ])
  if (type === 'json')
    return JSON.stringify(
      rows.map(({ Project, Check, Automatic }) => ({ Project, Check, Automatic })),
      null,
      2,
    )
  if (type === 'csv') {
    const cell = (v) => '"' + (/^[\s]*[=+\-@]/.test(v) ? "'" : '') + String(v).replaceAll('"', '""') + '"'
    return '\uFEFF' + [headers, ...values].map((r) => r.map(cell).join(',')).join('\r\n')
  }
  const columns = [0, 1, 2, 3, 5, 8]
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>TagMochi · ${t('report')}</title><style>body{color:#15323c;margin:4vw;font:14px/1.6 "Segoe UI",sans-serif}h1{border-bottom:4px solid #087e70;padding-bottom:12px}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{vertical-align:top;padding:10px;text-align:left;overflow-wrap:anywhere;border-bottom:1px solid #d8e5e5}th{background:#e9f6f2}th:nth-child(2),th:last-child{width:23%}small{display:block;color:#59707b;margin-top:6px}.FAIL{color:#b33e22}.PASS{color:#087e70}tr{break-inside:avoid}@media print{body{font-size:10px;margin:0}td,th{padding:5px}}@page{size:landscape}</style>
 <h1>TagMochi · ${t('report')}</h1><p>${date(Date.now())} · ${rows.length} ${t('records')} · ${t('scope')}</p><p>${['PASS', 'FAIL', 'UNKNOWN'].map((s) => t(s) + ' ' + rows.filter((r) => r.status === s).length).join('　')}</p><table><thead><tr>${columns.map((i) => '<th>' + headers[i] + '</th>').join('')}</tr></thead><tbody>${values
   .map(
     (r, j) =>
       `<tr>${columns
         .map(
           (i) =>
             `<td class="${i === 3 ? rows[j].status : ''}">${esc(r[i])}${
               i === 1
                 ? [4, 6, 7, 9]
                     .filter((k) => r[k])
                     .map((k) => `<small>${headers[k]} · ${esc(r[k])}</small>`)
                     .join('')
                 : ''
             }</td>`,
         )
         .join('')}</tr>`,
   )
   .join('')}</tbody></table></html>`
}
async function download() {
  const format = $('format').value,
    rows = filtered.slice(),
    name = 'TagMochi-' + date(Date.now()).replace(/[ :]/g, '-') + '.' + format
  if (!rows.length) return
  const text = exportData(rows, format)
  const types = { html: 'text/html', csv: 'text/csv', json: 'application/json' }
  if (window.showSaveFilePicker) {
    try {
      const handle = await showSaveFilePicker({
        suggestedName: name,
        types: [{ description: format.toUpperCase(), accept: { [types[format]]: ['.' + format] } }],
      })
      const stream = await handle.createWritable()
      await stream.write(text)
      await stream.close()
      toast(t('saved') + ' · ' + handle.name)
      return
    } catch (e) {
      if (e.name === 'AbortError') return
      if (!['NotSupportedError', 'SecurityError', 'TypeError'].includes(e.name)) throw Error(t('disk'))
    }
  }
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([text], { type: types[format] + ';charset=utf-8' }))
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  toast(t('exported'))
}
async function commit() {
  let items = [],
    req = $('field_platforms').value.trim()
  if (editing)
    items = [
      {
        ID: editing.ID,
        Image: normalizeName($('field_image').value),
        Base: $('field_base').value.trim(),
        Mirror: $('field_mirror').value.trim(),
        Required: req,
      },
    ]
  else {
    const lines = $('inputImages')
      .value.split(/\r?\n/)
      .map((x) => x.trim())
      .filter((x) => x && !x.startsWith('#'))
    if (!lines.length) throw Error(t('badQuick'))
    for (const [i, line] of lines.entries()) {
      const arr = line.split(',').map((x) => x.trim().replace(/^"(.*)"$/, '$1'))
      if (arr.length > 3) throw Error(t('badRef') + ' · ' + (i + 1))
      if (i === 0 && /^image$/i.test(arr[0]) && arr.length > 1 && /^base(line)?$/i.test(arr[1])) continue
      const [raw, Base = '', Mirror = ''] = arr
      const Image = normalizeName(raw)
      items.push({ Image, Base, Mirror, Required: req })
    }
  }
  if (!items.length) throw Error(t('badQuick'))
  let s = await api(editing ? 'edit' : 'add', { Projects: items, Run: $('runAfter').checked })
  $('modal').close()
  filter = clearFilter()
  selected.clear()
  page = 0
  view = 'projects'
  await sync(true)
  toast(editing ? t('saved') : `${t('added')} ${s.Count} · ${t('skipped')} ${s.Skipped}`)
}
async function act(a, el) {
  const [k, v] = a.split(':'),
    id = Number(v)
  if (k === 'guide') {
    contextual()
    return
  }
  if (k === 'choose') {
    $('deviceHelp').hidden = !$('deviceHelp').hidden
    el.setAttribute('aria-expanded', String(!$('deviceHelp').hidden))
    return
  }
  if (k === 'quick') {
    if (!cfg.Projects.length && view === 'projects') {
      $('modal').close()
      $('startRef').select()
      return
    }
    return quick()
  }
  if (k === 'fast') return fast()
  if (k === 'lesson') return lesson(v)
  if (k === 'preset') return selectPreset(id, el)
  let ids = v ? [id] : [...selected]
  if (k === 'nav') return go(v)
  if (k === 'close') return $('modal').close()
  if (k === 'add') return addForm(null)
  if (k === 'edit') return addForm(cfg.Projects.find((p) => p.ID === id))
  if (k === 'commit') return commit()
  if (k === 'import') return $('importFile').click()
  if (k === 'demo') {
    $('inputImages').value = samples
    return
  }
  if (k === 'filter') {
    filter.status = v
    $('status').value = v
    page = 0
    selected.clear()
    list()
    return
  }
  if (k === 'reset') {
    filter = clearFilter()
    selected.clear()
    page = 0
    build()
    return
  }
  if (k === 'prev' || k === 'more') {
    page += k === 'prev' ? -1 : 1
    list()
    return
  }
  if (k === 'detail') return detail(id)
  if (k === 'download') return download()
  if (k === 'confirm') return confirmAction()
  if (k === 'quit')
    return ask(k, async () => {
      await api('quit')
      stopped = true
      $('modal').close()
      html('body', '')
      html('head', '<h2>TagMochi · ' + t('quit') + '</h2>')
    })
  if (k === 'remove')
    return ask(k, async () => {
      await api(k, { IDs: ids })
      $('modal').close()
      selected.clear()
      await sync(true)
    })
  if (k === 'schedule') {
    const Daily = document.querySelector('[name=mode]:checked').value === 'daily'
    const Minutes = Daily ? cfg.Schedule.Minutes : Number($('minutes').value),
      Time = Daily ? $('time').value : cfg.Schedule.Time
    if (!Number.isInteger(Minutes) || Minutes < 1 || Minutes > 43200 || !Time)
      throw Error(t('invalidSchedule'))
    await api('schedule', { Schedule: { Enabled: $('enabled').checked, Daily, Minutes, Time } })
    await sync(true)
    toast(t('saved'))
    return
  }
  if (k === 'allrun') ids = cfg.Projects.map((p) => p.ID)
  const s = await api(k === 'allrun' ? 'run' : k, { IDs: ids })
  if ($('modal').open) $('modal').close()
  selected.clear()
  await sync()
  toast(['pause', 'resume'].includes(k) ? t('saved') : s.Count ? t('running') + ' · ' + s.Count : t('busy'))
}
document.addEventListener('click', async (e) => {
  if (e.target.type === 'checkbox' || e.target.type === 'radio') return
  const el = e.target.closest('[data-act]'),
    tr = e.target.closest('tr[data-detail]')
  if (!el && !tr) return
  if (!el) {
    detail(+tr.dataset.detail)
    return
  }
  if (el.disabled) return
  if (el.tagName === 'BUTTON') el.disabled = true
  try {
    await act(el.dataset.act, el)
  } catch (x) {
    error(x.message)
  } finally {
    if (el.isConnected && el.tagName === 'BUTTON')
      el.disabled = el.dataset.act === 'allrun' && active.length === cfg.Projects.length
  }
})
document.addEventListener('input', (e) => {
  const el = e.target
  if (el.id === 'findHelp') {
    searchGuide(el.value)
    return
  }
  if (el.id === 'query') {
    filter.q = el.value
    page = 0
    selected.clear()
    list()
  }
})
document.addEventListener('change', async (e) => {
  const el = e.target
  try {
    if (el.id === 'locale') {
      await api('language', { Language: el.value })
      await sync(true)
    }
    if (el.id === 'importFile' && el.files.length) {
      if (el.files[0].size > 2 * 1024 * 1024) throw Error(t('limit'))
      $('inputImages').value = await el.files[0].text()
      el.value = ''
    }
    if (el.name === 'mode') {
      $('every').hidden = el.value !== 'interval'
      $('each').hidden = el.value !== 'daily'
    }
    if (el.id === 'status' || el.id === 'from' || el.id === 'to') {
      filter[el.id] = el.value
      page = 0
      selected.clear()
      list()
    }
    if (el.id === 'selectAll' || el.dataset.pick) {
      const ids = el.id === 'selectAll' ? shown.map((x) => x.Project.ID) : [+el.dataset.pick]
      for (const id of ids) {
        if (el.checked) selected.add(id)
        else selected.delete(id)
      }
      list()
    }
  } catch (x) {
    error(x.message)
  }
})
TagActions.init({
  locale: () => lang,
  platform: () => $('startReq')?.value || $('field_platforms')?.value || 'linux/amd64,linux/arm64',
  query: () => $('startRef')?.value || '',
  lookup: (ref) => api('lookup', { Image: ref }),
  add: async (items) => {
    const s = await api('add', { Projects: items, Run: true })
    if ($('modal').open) $('modal').close()
    filter = clearFilter()
    selected.clear()
    page = 0
    view = 'projects'
    await sync(true)
    toast(`${t('added')} ${s.Count} · ${t('skipped')} ${s.Skipped}`)
  },
})

sync(true)
setInterval(() => sync(), 1500)
