const deviceModes = ['both', 'pc', 'arm', 'custom']
const defaultPlatforms = ['linux/amd64,linux/arm64', 'linux/amd64', 'linux/arm64']
function presets(requirements, id = 'field_platforms') {
  const k = defaultPlatforms.indexOf(requirements)
  return `<div class="choices" data-for="${id}">${deviceModes.map((key, i) => `<button type="button" data-act="preset:${i}" aria-pressed="${i === (k < 0 ? 3 : k)}">${esc(t(key))}</button>`).join('')}</div>`
}
function selectPreset(n, el) {
  const bar = el.closest('.choices'),
    entry = $(bar.dataset.for)
  bar.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(n === i)))
  if (n !== 3) entry.value = defaultPlatforms[n]
  if (entry.id === 'field_platforms' && entry.closest('label')) entry.closest('label').hidden = n !== 3
  if (entry.id === 'startReq') entry.hidden = n !== 3
  if (n === 3) entry.focus()
}
function inputPanel(compact = false) {
  return `<div class="quickForm">
 <label for="startRef">${t('target')}</label>
 <input type="text" spellcheck="false" id="startRef" value="${compact ? '' : 'nginx:alpine'}" placeholder="nginx:alpine" autocomplete="off">
 <div class="smalltitle">${t('platformAsk')} <button class="learnDevice" data-act="choose" aria-expanded="false">${t('searchDevice')}</button></div><p id="deviceHelp" hidden>${t('a1')}</p>
 ${presets(defaultPlatforms[0], 'startReq')}
 <input id="startReq" type="text" value="${defaultPlatforms[0]}" aria-label="${t('platforms')}" hidden>
 <small>${t('tipBoth')}</small>
 <div class="error" id="quickError" role="alert"></div>
 <div class="row quickbuttons">${btn('fast', 'runSave', 'play', 'primary')}${TagActions.btn('live', 'live')}${compact ? btn('close', 'cancel') : btn('guide', 'readGuide', 'help', 'plain')}</div>
 <small class="scope">${t('network')}</small></div>`
}
function home() {
  html(
    'body',
    `<div class="launch block"><div class="launchCopy"><h2>${t('startTitle')}</h2><p>${t('intro')}</p>${inputPanel()}</div><div class="mascot"><img src="empty.svg" alt=""><div class="localNote">${ico('box')} Docker Hub · GHCR · Quay</div></div></div>
 <div class="firstLinks">
 <button class="block firstBox" data-act="lesson"><span class="bubble green">${ico('play')}</span><span><b>${t('try')}</b><small>${t('noSave')}</small></span>${ico('next')}</button>
 <button class="block firstBox" data-act="add"><span class="bubble">${ico('file')}</span><span><b>${t('bulk')}</b><small>${t('batchHow')}</small></span>${ico('next')}</button></div>`,
  )
}
function quick() {
  dialog('one', inputPanel(true), '')
  $('startRef').focus()
}
function normalizeName(str) {
  return str
    .trim()
    .replace(/^(?:docker|podman)\s+pull\s+/i, '')
    .replace(/^https?:\/\/hub\.docker\.com\/(?:r\/|_\/)([^?#]+)\/?$/i, '$1')
    .replace(/\/$/, '')
}
async function fast() {
  let img = normalizeName($('startRef').value)
  const entry = $('quickError')
  if (!img || /\s/.test(img)) {
    entry.textContent = t('badQuick')
    return
  }
  try {
    const s = await api('add', {
      Projects: [{ Image: img, Required: $('startReq').value.trim() }],
      Run: true,
    })
    if (!s.Count) {
      entry.textContent = t('dupExists')
      return
    }
    if ($('modal').open) $('modal').close()
    filter = clearFilter()
    page = Math.floor((cfg.Projects || []).length / 12)
    view = 'projects'
    selected.clear()
    await sync(true)
    toast(t('added') + ' · ' + img)
  } catch (e) {
    entry.textContent = e.message.includes(t('badRef')) ? t('badQuick') : e.message
  }
}
const extraExamples = [
  'nginx:alpine\ndocker pull redis:alpine',
  'linux/amd64   ·   linux/arm64   ·   linux/arm/v7',
  null,
  'image,base,mirror\nnginx:alpine,,\nseafileltd/sdoc-server:2.0.10,seafileltd/sdoc-server:2.0.9,',
  'prom/pushgateway:v1.11.5,,quay.io/prometheus/pushgateway:v1.11.5',
  null,
  null,
  null,
  '%LOCALAPPDATA%\\TagMochi',
  null,
  null,
]
function topic(i, open = false) {
  return `<details class="topic" ${open ? 'open' : ''}><summary>${t('q' + i)}${ico('next')}</summary><p>${t('a' + i)}</p>${extraExamples[i] ? `<pre>${esc(extraExamples[i])}</pre>` : ''}</details>`
}
function helpPage() {
  html(
    'body',
    `<div class="block guideIntro"><div class="between row"><h2>${t('guideTop')}</h2><small>${ico('help')} ${t('localSample')}</small></div>
 <div class="guideSteps">${[1, 2, 3].map((i) => `<div><span class="step">${i}</span><b>${t('s' + i)}</b><p>${t('s' + i + 'b')}</p></div>`).join('')}</div>
 <div class="row">${btn('quick', 'one', 'plus', 'primary')}${btn('lesson', 'try', 'play')}</div></div>
 <div class="block topics"><div class="between row"><h2>${t('topics')}</h2><label class="search">${ico('search')}<input id="findHelp" type="search" placeholder="${t('helpSearch')}" aria-label="${t('helpSearch')}"></label></div>
 <div class="shortcuts">${['add', 'nav:schedule', 'nav:history', 'nav:export'].map((a, i) => btn(a, ['bulk', 'schedule', 'history', 'export'][i], ['file', 'schedule', 'history', 'export'][i], 'plain tiny')).join('')}</div>
 ${extraExamples.map((_, i) => topic(i)).join('')}<p hidden id="noTopic">${t('noMatch')}</p></div>
 <p class="version">TagMochi 0.5.0 · ${t('scope')}</p>`,
  )
}
function searchGuide(value) {
  const q = value.toLowerCase().trim()
  let n = 0
  document.querySelectorAll('.topic').forEach((el) => {
    el.hidden = !el.textContent.toLowerCase().includes(q)
    el.open = !el.hidden && !!q
    if (!el.hidden) n++
  })
  $('noTopic').hidden = !!n
}
let lessonId = 0
async function lesson(arch = 'arm64') {
  const seq = ++lessonId
  if (!$('modal').open)
    dialog(
      'practice',
      `<div id="practice"></div>`,
      btn('close', 'close') + btn('quick', 'one', 'plus', 'primary'),
    )
  const response = await api('lesson', { Platform: 'linux/' + arch })
  if (seq !== lessonId || !$('practice') || !$('modal').open) return
  const c = response.Example
  const item = (inv, key) =>
    `<div class="snap"><small>${t(key)}</small><b>${esc(inv.Source.split(':')[1])}</b>${['amd64', 'arm64']
      .map((a) => {
        const present = inv.Platforms.includes('linux/' + a)
        return `<div class="arch ${present ? 'found' : 'absent'} ${a === arch ? 'focusArch' : ''}">${ico(present ? 'tick' : 'close')} ${a.toUpperCase()}</div>`
      })
      .join('')}</div>`
  html(
    'practice',
    `<p>${t('lessonInfo')}</p><div class="choices">${['amd64', 'arm64'].map((a, i) => `<button data-act="lesson:${a}" aria-pressed="${a === arch}">${t(i ? 'arm' : 'pc')}</button>`).join('')}</div>
 <small>seafileltd/sdoc-server</small><div class="compare">${item(c.Base, 'older')}${ico('next')}${item(c.Image, 'newer')}</div>
 <div class="feedback">${badge(c.Status)}<p>${t(c.Status === 'FAIL' ? 'noDemo' : 'yesDemo')}</p></div><small>${t('snapshot')}</small>`,
  )
}
function contextual() {
  const m = $('modal')
  if (!m.open) {
    if (view === 'help') {
      $('findHelp').focus()
      return
    }
    go('help')
    return
  }
  const existing = $('miniHelp')
  if (existing) {
    existing.remove()
    return
  }
  const nums = $('inputImages') ? [3, 4] : $('field_image') ? [1, 4] : $('startRef') ? [0, 1] : [2, 7]
  m.querySelector('.top').insertAdjacentHTML(
    'afterend',
    `<div id="miniHelp">${nums.map((k) => topic(k, true)).join('')}</div>`,
  )
  m.scrollTop = 0
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'F1') {
    e.preventDefault()
    contextual()
  }
  if (e.key === 'Enter' && e.target.id === 'startRef' && !e.isComposing) {
    e.preventDefault()
    e.target.closest('.quickForm').querySelector('[data-act="fast"]').click()
  }
})
