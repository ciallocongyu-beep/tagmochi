/* Shared by Radar and the desktop webview. Files are parsed on this device. */
globalThis.TagActions = (() => {
  const labels = {
    live: ['Live lookup', '实时查询', '即時查詢', 'リアルタイム検索', '실시간 조회'],
    compose: ['Import Compose', '导入 Compose', '匯入 Compose', 'Compose を読み込む', 'Compose 가져오기'],
    again: ['Check now', '立即查询', '立即查詢', '今すぐ確認', '지금 조회'],
    ref: ['Public image', '公开镜像', '公開映像檔', '公開イメージ', '공개 이미지'],
    arch: ['Target platform', '目标平台', '目標平台', '対象プラットフォーム', '대상 플랫폼'],
    both: ['AMD64 + ARM64', 'AMD64 和 ARM64', 'AMD64 與 ARM64', 'AMD64 と ARM64', 'AMD64 및 ARM64'],
    notify: [
      'Only selected public references go to TagMochi Lookup and the registry. Docker Hub may fall back to Google’s mirror.gcr.io cache.',
      '只向查询服务和仓库发送所选公开镜像名。Docker Hub 受限时会查询 Google 的 mirror.gcr.io 缓存。',
      '只向查詢服務和登錄庫傳送所選公開映像檔名稱。Docker Hub 受限時會查詢 Google 的 mirror.gcr.io 快取。',
      '公開イメージ名のみを照会します。Docker Hub が利用できない場合は Google の mirror.gcr.io キャッシュを確認します。',
      '선택한 공개 이미지 이름만 조회합니다. Docker Hub가 제한될 때 Google의 mirror.gcr.io 캐시를 조회합니다.',
    ],
    direct: [
      'Queries the registry directly. This check is not saved.',
      '直接查询公开仓库，本次查询不写入历史。',
      '直接查詢公開登錄庫，本次查詢不寫入歷史。',
      '公開レジストリを直接確認します。履歴には保存しません。',
      '공개 레지스트리에 직접 조회합니다. 기록에 저장하지 않습니다.',
    ],
    reading: [
      'Checking the registry…',
      '正在读取仓库清单…',
      '正在讀取登錄庫清單…',
      'レジストリを確認中…',
      '레지스트리 조회 중…',
    ],
    fresh: ['Live result', '实时结果', '即時結果', '最新の取得結果', '실시간 결과'],
    inList: [
      'All required platforms listed',
      '已列出所需平台',
      '已列出所需平台',
      '必要な環境の記載あり',
      '필요한 플랫폼 모두 표기됨',
    ],
    notListed: ['Not listed', '未列出', '未列出', '記載なし', '표기되지 않음'],
    recommend: [
      'Alternative tags for this platform',
      '兼容版本推荐',
      '相容版本建議',
      '対応する別のタグ',
      '호환 태그 추천',
    ],
    caution: [
      'Based on platform metadata. Check upgrade and rollback instructions before switching versions.',
      '仅按平台声明推荐。切换前请核对应用的升级和回退说明。',
      '僅依據平台宣告建議。切換前請查閱應用程式的升級與回復說明。',
      'プラットフォーム情報に基づく候補です。変更前に更新と復元の手順をご確認ください。',
      '플랫폼 선언을 기준으로 추천합니다. 변경 전에 업그레이드와 롤백 절차를 확인하세요.',
    ],
    noAlt: [
      'No matching alternative in the sampled tags.',
      '抽样标签里没有找到符合条件的替代版本。',
      '取樣標籤中找不到符合條件的替代版本。',
      '取得したタグに一致する別の候補はありません。',
      '조회한 태그에서 조건에 맞는 대체 버전을 찾지 못했습니다.',
    ],
    invalid: [
      'Use a public Docker Hub, GHCR or Quay image name.',
      '请输入 Docker Hub、GHCR 或 Quay 的公开镜像名。',
      '請輸入 Docker Hub、GHCR 或 Quay 的公開映像檔名稱。',
      'Docker Hub、GHCR、Quay の公開イメージ名を入力してください。',
      'Docker Hub, GHCR 또는 Quay의 공개 이미지 이름을 입력하세요.',
    ],
    notFound: [
      'Tag not found. Check the exact spelling.',
      '未找到标签，请核对名称和版本。',
      '找不到標籤，請核對名稱與版本。',
      'タグが見つかりません。表記をご確認ください。',
      '태그가 없습니다. 이름과 버전을 확인하세요.',
    ],
    limited: [
      'Registry rate limit. Please try later.',
      '仓库暂时限流，请稍后重试。',
      '登錄庫暫時限制流量，請稍後再試。',
      'レジストリの制限に達しました。後で再試行してください。',
      '요청 한도에 도달했습니다. 잠시 후 다시 시도하세요.',
    ],
    unavailable: [
      'Lookup failed. Check the connection and try again.',
      '查询失败，请检查网络后重试。',
      '查詢失敗，請檢查網路後再試。',
      '取得できません。接続を確認して再試行してください。',
      '조회 실패. 네트워크를 확인한 후 다시 시도하세요.',
    ],
    unreadable: [
      'No readable platform list. Support is unknown.',
      '无法读取平台列表，支持情况未知。',
      '無法讀取平台清單，支援情況未知。',
      '環境一覧を取得できないため、対応は不明です。',
      '플랫폼 목록을 읽을 수 없어 지원 여부를 알 수 없습니다.',
    ],
    denied: [
      'Anonymous access denied. Use a public image.',
      '仓库拒绝匿名访问，请检查镜像是否公开。',
      '登錄庫拒絕匿名存取，請確認映像檔是否公開。',
      '匿名でアクセスできません。公開設定をご確認ください。',
      '익명 접근이 거부되었습니다. 공개 이미지인지 확인하세요.',
    ],
    file: ['Choose YAML file', '选择 YAML 文件', '選取 YAML 檔案', 'YAML ファイルを選択', 'YAML 파일 선택'],
    privacy: [
      'Read locally. Only checked image names are queried. No file uploads or .env reads.',
      '在本地解析，只查询勾选的镜像。不会上传文件或读取 .env。',
      '在本機解析，僅查詢勾選的映像檔。不會上傳檔案或讀取 .env。',
      '端末内で解析し、選択したイメージ名だけを照会します。ファイルの送信や .env の読み込みはありません。',
      '기기에서 분석하고 선택한 이미지만 조회합니다. 파일 업로드나 .env 읽기는 없습니다.',
    ],
    badYaml: [
      'Choose a Compose YAML file with a services mapping.',
      '请选择包含 services 服务列表的有效 Compose YAML 文件。',
      '請選取包含 services 對應表的有效 Compose YAML 檔案。',
      'services マッピングを含む Compose YAML を選択してください。',
      'services 매핑이 있는 올바른 Compose YAML 파일을 선택하세요.',
    ],
    tooLarge: [
      'Limit of 2 MiB and 1,000 services.',
      '文件上限 2 MiB，最多 1,000 个服务。',
      '檔案上限 2 MiB，最多 1,000 個服務。',
      '上限は 2 MiB、1,000 サービスです。',
      '최대 2 MiB, 서비스 1,000개까지 가능합니다.',
    ],
    skip: [
      'Skipped services (build only, unresolved variables, unsupported image or platform)',
      '已跳过的服务（仅构建、变量未解析或镜像及平台不受支持）',
      '略過的服務（僅建置、變數未解析或不支援的映像檔及平台）',
      'スキップしたサービス（ビルドのみ、未解決の変数、未対応の形式）',
      '건너뛴 서비스(빌드 전용, 미확인 변수, 미지원 이미지 또는 플랫폼)',
    ],
    defaults: [
      'Using YAML default',
      '使用了变量默认值',
      '使用變數預設值',
      '変数の既定値を使用',
      '변수 기본값 사용',
    ],
    batch: [
      'Check selected',
      '查询所选镜像',
      '查詢選取的映像檔',
      '選択した項目を確認',
      '선택한 이미지 조회',
    ],
    save: ['Add and check', '添加并检测', '新增並檢查', '追加して確認', '추가하고 확인'],
    selected: ['Selected', '已选', '已選取', '選択中', '선택됨'],
    toggle: ['Select all', '全选', '全選', 'すべて選択', '전체 선택'],
    defaultArch: [
      'Fallback platform for services without platform',
      '未指定 platform 时使用',
      '未指定 platform 時使用',
      'platform が未指定の場合',
      'platform 미지정 시 사용',
    ],
    snapshot: ['Daily snapshot', '每日快照', '每日快照', '日次記録', '일일 스냅샷'],
    unknown: ['Not in snapshot', '快照未收录', '快照未收錄', '日次記録に未収録', '스냅샷에 없음'],
    close: ['Close', '关闭', '關閉', '閉じる', '닫기'],
    stop: ['Stop', '停止', '停止', '停止', '중지'],
    copy: ['Copy', '复制', '複製', 'コピー', '복사'],
    copied: ['Copied', '已复制', '已複製', 'コピー済み', '복사됨'],
    watch: ['Add to projects', '添加到项目', '新增到專案', 'プロジェクトに追加', '프로젝트에 추가'],
    more: [
      'Check platforms and alternatives',
      '查询平台与兼容版本',
      '查詢平台與相容版本',
      '対応環境と候補を確認',
      '플랫폼 및 대체 버전 조회',
    ],
    dupe: ['Repeated declaration', '平台重复声明', '平台重複宣告', '重複した宣言', '플랫폼 중복 선언'],
    hint: [
      'Choose a file to preview services and merge duplicate images.',
      '选择文件后预览服务，重复镜像会自动合并。',
      '選取檔案後預覽服務，重複映像檔會自動合併。',
      'ファイルを選択すると内容を確認できます。同じイメージはまとめます。',
      '파일을 선택하면 서비스를 미리 보고 중복 이미지를 합칩니다.',
    ],
    limitedBatch: [
      'Choose up to 30 images per live batch.',
      '每次实时查询最多选择 30 个镜像。',
      '每次即時查詢最多選擇 30 個映像檔。',
      '一度の検索で最大 30 件を選択できます。',
      '한 번에 최대 30개까지 실시간 조회할 수 있습니다.',
    ],
    cached: [
      'Docker Hub unavailable. Google mirror cache may lag.',
      'Docker Hub 暂不可用，Google 镜像缓存可能滞后。',
      'Docker Hub 暫時無法使用，Google 映像檔快取可能延遲。',
      'Docker Hub に接続できません。Google のキャッシュは古い場合があります。',
      'Docker Hub에 연결할 수 없어 오래된 Google 미러 캐시가 표시될 수 있습니다.',
    ],
    scope: [
      'Suggestions can include daily snapshots. Verify before switching.',
      '候选可能来自每日快照，请先复查再切换。',
      '候選版本可能來自每日快照，請先確認再切換。',
      '日次記録からの候補も含まれます。変更前に再確認してください。',
      '일일 스냅샷의 후보가 포함될 수 있습니다. 변경 전에 다시 확인하세요.',
    ],
    time: ['Checked', '查询时间', '查詢時間', '確認時刻', '조회 시각'],
    empty: [
      'Select at least one image.',
      '请至少勾选一个镜像。',
      '請至少勾選一個映像檔。',
      'イメージを選択してください。',
      '이미지를 하나 이상 선택하세요.',
    ],
    moreLookup: [
      'Not in Radar? Try a live lookup.',
      '没找到？试试实时查询。',
      '找不到？請試試即時查詢。',
      '見つからない場合はリアルタイム検索をお試しください。',
      '찾을 수 없으면 실시간 조회를 이용하세요.',
    ],
  }
  const langs = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko']
  const $ = (id) => document.getElementById(id)
  let config,
    dialog,
    version = 0,
    controller,
    entries = [],
    yaml = '',
    record,
    platformChoice = '',
    running = false
  const tr = (k) => (labels[k] || labels.unavailable)[Math.max(0, langs.indexOf(config.locale()))]
  const escape = (x) =>
    String(x).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    )
  const btn = (key, action, cls = '', attributes = '') =>
    `<button type="button" class="tm-btn ${cls}" data-tm="${action}" ${attributes}>${tr(key)}</button>`
  const needs = () => platformChoice.split(',').filter(Boolean)
  const code = (x) => `<code>${escape(x)}</code>`
  const notice = () => tr(config.add ? 'direct' : 'notify')
  const status = (img, targets) => {
    const missing = Mochi.missing(img, targets)
    return (
      (missing.length
        ? `<span class="tm-warn">${tr('notListed')} · ${escape(missing.join(', '))}</span>`
        : `<span class="tm-ok">${tr('inList')}</span>`) +
      (img.duplicates?.length
        ? `<p class="tm-warn">${tr('dupe')} · ${escape(img.duplicates.join(', '))}</p>`
        : '')
    )
  }
  function source(data) {
    if (data.via === 'mirror.gcr.io') return `<p class="tm-warn">mirror.gcr.io · ${tr('cached')}</p>`
    return `<span class="tm-source">${data.snapshot ? tr('snapshot') : tr('fresh')}</span>`
  }
  function platformSelect(fallback = false) {
    const all = [
      'linux/arm64',
      'linux/amd64',
      'linux/amd64,linux/arm64',
      'linux/arm/v7',
      'linux/riscv64',
      'linux/ppc64le',
      'linux/s390x',
      'linux/386',
      'windows/amd64',
      'windows/arm64',
    ]
    if (platformChoice && !all.includes(platformChoice)) all.unshift(platformChoice)
    return `<label>${tr(fallback ? 'defaultArch' : 'arch')}<select id="tmPlatform">${all.map((v) => `<option value="${escape(v)}" ${v === platformChoice ? 'selected' : ''}>${escape(v === 'linux/amd64,linux/arm64' ? tr('both') : v)}</option>`).join('')}</select></label>`
  }
  function recommendations(img, targets, extra = []) {
    const catalog = config.catalog?.(img.ref) || []
    const candidates = Array.from(new Map([...catalog, ...extra].map((x) => [x.ref, x])).values())
    const options = Mochi.recommend(img, candidates, targets)
    const items = options.map(
      (i) =>
        `<div class="tm-item"><div>${code(i.ref)}<small>${escape(i.platforms.join(' · '))}</small></div>${btn('copy', 'copy', '', `data-image="${escape(i.ref)}"`)}${btn('again', 'verify', '', `data-image="${escape(i.ref)}" data-needs="${escape(targets.join(','))}"`)}</div>`,
    )
    return `<div class="tm-recommend"><strong>${tr('recommend')}</strong>${items.length ? items.join('') + `<small>${tr('caution')} ${config.catalog ? tr('scope') : ''}</small>` : `<p>${tr('noAlt')}</p>`}</div>`
  }
  function snapshot(img, platform) {
    const target = platform || 'linux/arm64'
    return `<section class="tm-snap">${btn('more', 'preview', '', `data-image="${escape(img.ref)}" data-needs="${escape(target)}"`)}${Mochi.missing(img, target.split(',')).length ? recommendations(img, target.split(',')) : ''}</section>`
  }
  function halt() {
    version++
    controller?.abort()
    controller = null
    running = false
  }
  function shell(title, content) {
    halt()
    record = undefined
    entries = []
    yaml = ''
    dialog.innerHTML = `<div class="tm-top"><h2 id="tmTitle">${tr(title)}</h2><button type="button" data-tm="close" aria-label="${tr('close')}">×</button></div>
      <div class="tm-inner">${content}<div id="tmError" role="alert"></div><div id="tmResult" aria-live="polite"></div></div>`
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }
  function openLookup(value = '', platform = '') {
    platformChoice = platform || config.platform?.() || 'linux/arm64'
    const clean = Mochi.clean(value || '')
    shell(
      'live',
      `<form id="tmForm"><div class="tm-fields"><label>${tr('ref')}<input id="tmRef" maxlength="512" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="nginx:alpine" value="${escape(clean)}"></label>${platformSelect()}</div>
     <p>${notice()}</p><button id="tmCheck" class="tm-btn tm-main" type="submit">${tr('again')}</button></form>`,
    )
    $('tmRef').focus()
    $('tmRef').select()
  }
  function showResult() {
    const out = $('tmResult')
    if (!record) {
      out.textContent = ''
      return
    }
    const img = record.image
    const time = new Date(record.updated).toLocaleString(config.locale())
    out.innerHTML = `<div class="tm-reading"><div class="tm-ref"><b>${escape(img.ref)}</b>${btn('copy', 'copy', '', `data-image="${escape(img.ref)}"`)}</div>${source(record)} ${status(img, needs())}<p class="tm-pills">${img.platforms.map(code).join('')}</p><small>${tr('time')} · ${escape(time)}</small><small class="tm-digest">${escape(img.digest)}</small>${config.add ? btn('watch', 'watch') : ''}</div>${recommendations(img, needs(), record.tags || [])}`
  }
  async function read(ref, signal) {
    const d = await config.lookup(ref, signal)
    if (d.error) throw Error(d.error)
    if (d.image?.ref !== ref || !d.image.platforms?.length || !Mochi.digest.test(d.image.digest))
      throw Error('unreadable')
    return d
  }
  function problem(err) {
    return tr(Object.hasOwn(labels, err.message) ? err.message : 'unavailable')
  }
  async function check() {
    halt()
    const id = version
    record = undefined
    $('tmError').textContent = ''
    $('tmResult').textContent = ''
    const r = Mochi.parse($('tmRef').value)
    if (!r) {
      $('tmError').textContent = tr('invalid')
      return
    }
    const submit = $('tmCheck')
    submit.disabled = true
    $('tmResult').textContent = tr('reading')
    controller = new AbortController()
    try {
      const d = await read(r.ref, controller.signal)
      if (id !== version) return
      record = d
      showResult()
    } catch (err) {
      if (id !== version) return
      $('tmError').textContent = problem(err)
      record = config.snapshot?.(r.ref)
      showResult()
    } finally {
      submit.disabled = false
    }
  }
  function openCompose() {
    platformChoice = config.platform?.() || 'linux/amd64,linux/arm64'
    shell(
      'compose',
      `<div class="tm-fields"><div>${btn('file', 'file', 'tm-main')}<input type="file" id="tmFile" hidden accept=".yaml,.yml,text/yaml,application/yaml"><small id="tmFilename"></small></div>${platformSelect(true)}</div>
    <p>${tr('privacy')} ${config.add ? '' : notice()}</p><small>${tr('hint')}</small><div id="tmSelected"></div>`,
    )
  }
  function summary() {
    const count = entries.filter((e) => e.checked).length
    $('tmCount').textContent = `${tr('selected')} ${count} / ${entries.length}`
    $('tmRun').disabled = !count || running
    $('tmToggle').checked = count === entries.length && count > 0
    $('tmToggle').indeterminate = count > 0 && count < entries.length
  }
  function drawEntry(i) {
    const e = entries[i],
      img = e.data?.image
    const text = img ? source(e.data) + ' ' + status(img, e.needs) : config.add ? '' : tr('unknown')
    const html = `${e.message ? `<div class="tm-warn">${escape(e.message)}</div>` : ''}${text}`
    $('tmItem' + i).innerHTML =
      html +
      (img && Mochi.missing(img, e.needs).length ? recommendations(img, e.needs, e.data.tags || []) : '')
  }
  function drawFile(preserve = false) {
    if (!yaml) throw Error('badYaml')
    const previous = new Map(entries.map((e) => [e.ref, e]))
    const data = Mochi.compose(yaml, needs())
    entries = data.items.map((e) => {
      const last = preserve ? previous.get(e.ref) : null
      return { ...e, checked: last?.checked ?? true, data: last?.data || config.snapshot?.(e.ref) }
    })
    const body = entries
      .map(
        (e, i) =>
          `<section class="tm-service"><label><input type="checkbox" data-tm-entry="${i}" ${e.checked ? 'checked' : ''}><span>${code(e.ref)}<small>${escape(e.names.join(', '))} · ${escape(e.needs.join(', '))}${e.defaulted ? ' · ' + tr('defaults') : ''}</small></span></label><div id="tmItem${i}"></div></section>`,
      )
      .join('')
    $('tmSelected').innerHTML =
      (data.skipped.length
        ? `<p class="tm-warn">${tr('skip')} · ${escape(data.skipped.join(', '))}</p>`
        : '') +
      (entries.length
        ? `<div class="tm-toolbar"><label><input id="tmToggle" type="checkbox">${tr('toggle')}</label><span id="tmCount"></span>${btn(config.add ? 'save' : 'batch', 'run', 'tm-main', 'id="tmRun"')}<button type="button" data-tm="stop" class="tm-btn" hidden id="tmStop">${tr('stop')}</button></div>`
        : '')
    $('tmResult').innerHTML = body
    if (entries.length) summary()
    entries.forEach((_, i) => drawEntry(i))
  }
  function busy(value) {
    running = value
    dialog
      .querySelectorAll('#tmToggle,#tmPlatform,[data-tm-entry],[data-tm="file"],[data-tm="verify"]')
      .forEach((el) => (el.disabled = value))
    $('tmStop').hidden = !value || !!config.add
    summary()
  }
  async function add(items) {
    await config.add(items.map((e) => ({ Image: e.ref, Required: e.needs.join(',') })))
    dialog.close()
  }
  async function batch() {
    const selected = entries.filter((e) => e.checked)
    if (!selected.length || running) return
    if (!config.add && selected.length > 30) throw Error('limitedBatch')
    halt()
    const id = version
    controller = new AbortController()
    busy(true)
    try {
      if (config.add) {
        await add(selected)
        return
      }
      for (const e of selected) {
        const i = entries.indexOf(e)
        $('tmItem' + i).textContent = tr('reading')
        try {
          const data = await read(e.ref, controller.signal)
          if (id !== version) return
          e.data = data
          e.message = ''
        } catch (err) {
          if (id !== version) return
          e.data = config.snapshot?.(e.ref)
          e.message = problem(err)
        }
        drawEntry(i)
        if (e.message === tr('limited')) break
      }
    } finally {
      if (id === version && dialog.open) busy(false)
    }
  }
  async function change(e) {
    const el = e.target
    $('tmError').textContent = ''
    try {
      if (el.id === 'tmFile' && el.files.length) {
        const file = el.files[0]
        const id = ++version
        el.value = ''
        entries = []
        yaml = ''
        $('tmSelected').innerHTML = ''
        $('tmResult').innerHTML = ''
        $('tmFilename').textContent = file.name
        if (file.size > 2097152) throw Error('tooLarge')
        const data = await file.text()
        if (id !== version) return
        yaml = data
        drawFile()
      } else if (el.id === 'tmPlatform') {
        platformChoice = el.value
        if ($('tmForm')) showResult()
        else if (yaml) drawFile(true)
      } else if (el.id === 'tmToggle') {
        dialog.querySelectorAll('[data-tm-entry]').forEach((b) => (b.checked = el.checked))
        entries.forEach((row) => (row.checked = el.checked))
        summary()
      } else if (el.hasAttribute('data-tm-entry')) {
        entries[Number(el.dataset.tmEntry)].checked = el.checked
        summary()
      }
    } catch (err) {
      $('tmError').textContent = problem(err)
    }
  }
  async function click(e) {
    const el = e.target.closest('[data-tm]')
    if (!el) return
    const { tm, image, needs: platform } = el.dataset
    if ($('tmError')) $('tmError').textContent = ''
    try {
      switch (tm) {
        case 'live':
          openLookup(config.query?.() || '')
          break
        case 'preview':
          openLookup(image, platform)
          break
        case 'verify':
          if (!running) {
            openLookup(image, platform)
            await check()
          }
          break
        case 'compose':
          openCompose()
          break
        case 'file':
          $('tmFile').click()
          break
        case 'close':
          dialog.close()
          break
        case 'copy':
          try {
            await navigator.clipboard.writeText(image)
            el.textContent = tr('copied')
          } catch {
            window.prompt(tr('copy'), image)
          }
          break
        case 'watch':
          if (record) {
            el.disabled = true
            try {
              await add([{ ref: record.image.ref, needs: needs() }])
            } finally {
              el.disabled = false
            }
          }
          break
        case 'run':
          await batch()
          break
        case 'stop':
          halt()
          busy(false)
          entries.forEach((_, i) => drawEntry(i))
          break
      }
    } catch (err) {
      $('tmError').textContent =
        config.add && !Object.hasOwn(labels, err.message) ? err.message : problem(err)
    }
  }
  function init(options) {
    config = options
    dialog = document.createElement('dialog')
    dialog.id = 'tmDialog'
    dialog.setAttribute('aria-labelledby', 'tmTitle')
    document.body.append(dialog)
    dialog.addEventListener('close', () => {
      halt()
      yaml = ''
      entries = []
      record = undefined
      dialog.innerHTML = ''
    })
    dialog.addEventListener('submit', (e) => {
      e.preventDefault()
      check()
    })
    dialog.addEventListener('input', (e) => {
      if (e.target.id === 'tmRef') {
        halt()
        record = undefined
        $('tmError').textContent = ''
        $('tmCheck').disabled = false
        showResult()
      }
    })
    dialog.addEventListener('change', change)
    document.addEventListener('click', click)
  }
  return { init, tr, btn, snapshot, openLookup }
})()
