/* REC-OBS overlay runtime, shared by every style.
 * A style page declares elements with data-* hooks; this fills them:
 *   data-field="game|goal|run|best|notes|broadcast|progress|percent|elapsed|date"
 *   data-labels='{"PLAYING":"..."}'  (broadcast text per state)
 *   data-progress (hidden when there is no total) · data-progress-fill (width = percent)
 *   data-fit="maxHeight" data-fit-retro="maxHeight" data-fit-number="40" data-fit-text="26" (shrink to fit)
 *   data-fit-sizes="33 22 18" (try only these sizes, largest first: whole multiples keep pixel fonts sharp)
 *   data-bump (short pulse when the value changes) · data-format="vhs|ko" on date
 *   .state-badge (flashes once when the broadcast state changes)
 *   window.recObsRender(data, stage, real): optional style hook after each render; real is false for the placeholder
 * Local server: polls /data every second and reloads when the chosen style changes or the server restarts
 * (serverSince changes), so OBS picks up updated files without a manual refresh. liveSince, the broadcast clock,
 * may move without a reload: the server moves it to the moment OBS starts streaming or recording.
 * MIG DOT preview (?embed): receives data by postMessage from the parent page.
 * Assets: <html data-assets="/_rec-obs/styles/<id>/assets/"> loads manifest.json there and adds
 *   asset-<id> to #stage for every image that loads. Styles draw the image only under that class,
 *   so a missing or broken file falls back to the CSS drawing instead of breaking the overlay.
 * Finale (QUEST CLEAR): when data.finale_at changes, #stage gets .finale-on for FINALE_MS and #finale is filled:
 *   [data-finale=game|goal|run|count|best] and .finale-list (the latest milestones, oldest first). A style may draw
 *   its own #finale in overlay.html; otherwise a plain one is added. A page opened later plays a finale set within
 *   the last 90 seconds, so a reload or OBS opening the source a moment late still shows it, and an old one never.
 * Sprite: data.sprite names an entry of /_rec-obs/sprites/catalog.json (empty: none). Once its strip (frames side
 *   by side) loads, #stage gets .sprite-on and --sprite-url, --sprite-frames, --sprite-ms, --sprite-ratio, so a
 *   style's steps() animation fits any character. An unknown id or a failed strip leaves the class off.
 */
(() => {
  const q = new URLSearchParams(location.search)
  const embed = q.has('embed')
  const stage = document.getElementById('stage')
  const ownStyle = document.documentElement.dataset.style
  const DAYS = ['일', '월', '화', '수', '목', '금', '토']
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  const pad = n => String(n).padStart(2, '0')
  let current = null
  let first = true
  let servedSince = null
  let shownState = null

  function elapsed(since) {
    const start = Date.parse(since || '')
    if (!start) return '00:00:00'
    const s = Math.max(0, Math.floor((Date.now() - start) / 1000))
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`
  }
  function date(format) {
    const d = new Date()
    if (format === 'vhs') return `${MONTHS[d.getMonth()]}. ${d.getDate()} ${d.getFullYear()}`
    if (format === 'ko') return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
  }
  function fit(el) {
    const retro = stage.classList.contains('retro')
    const max = Number((retro && el.dataset.fitRetro) || el.dataset.fit) || 100
    const fits = () => el.scrollHeight <= max + 1 && el.scrollWidth <= el.clientWidth + 1
    if (el.dataset.fitSizes) {
      el.style.maxHeight = max + 'px'
      for (const size of el.dataset.fitSizes.split(/\s+/).map(Number)) {
        el.style.fontSize = size + 'px'
        if (fits()) break
      }
      return
    }
    const numeric = /^\s*[0-9,.]+\s*(?:F|층|점|%|초|분|시간|위)?\s*$/i.test(el.textContent)
    el.style.maxHeight = max + 'px'
    for (let size = Number(numeric ? el.dataset.fitNumber || 40 : el.dataset.fitText || 26); size >= 14; size--) {
      el.style.fontSize = size + 'px'
      if (fits()) break
    }
  }
  function tick() {
    if (!current) return
    for (const el of document.querySelectorAll('[data-field=elapsed]')) el.textContent = elapsed(current.liveSince)
    for (const el of document.querySelectorAll('[data-field=date]')) el.textContent = date(el.dataset.format)
  }

  /** real is false for the placeholder drawn before data arrives; only real changes flash the badge. */
  // A web font that arrives after the first render, or a picture that loads and adds an asset class, changes the room
  // text has: fit again then. (A style's own class observer registers first, so its layout changes land before this.)
  const refit = () => { for (const el of document.querySelectorAll('[data-fit]')) fit(el) }
  if (document.fonts) document.fonts.addEventListener('loadingdone', refit)
  new MutationObserver(refit).observe(stage, { attributes: true, attributeFilter: ['class'] })

  function render(d, real = true) {
    current = d
    const mode = q.get('mode') || d.mode || 'wide'
    stage.classList.toggle('retro', mode === 'retro')
    stage.classList.toggle('wide', mode !== 'retro')
    stage.classList.toggle('logo-on', d.logo !== 'off')
    showSprite(d.sprite)
    stage.classList.toggle('chat-on', q.has('chat'))
    const state = String(d.broadcast || 'PLAYING').toLowerCase()
    if (real) {
      if (shownState && shownState !== state) {
        for (const el of document.querySelectorAll('.state-badge')) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') }
      }
      shownState = state
    }
    stage.dataset.state = state
    const total = Number(d.total) || 0
    const done = Number(d.current) || 0
    const percent = total > 0 ? Math.max(0, Math.min(100, 100 * done / total)) : 0
    for (const el of document.querySelectorAll('[data-field]')) {
      const field = el.dataset.field
      if (field === 'elapsed' || field === 'date') continue
      let text
      if (field === 'broadcast') text = (el.dataset.labels ? JSON.parse(el.dataset.labels) : {})[d.broadcast] ?? d.broadcast
      else if (field === 'progress') text = `${done} / ${total}`
      else if (field === 'percent') text = percent.toFixed(Number(el.dataset.digits || 0)) + '%'
      else text = String(d[field] ?? '').trim() || el.dataset.empty || '—'
      if (el.textContent !== text) {
        el.textContent = text
        if (!first && el.hasAttribute('data-bump')) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
      }
    }
    stage.classList.toggle('has-progress', total > 0)
    for (const el of document.querySelectorAll('[data-progress]')) el.hidden = !(total > 0)
    for (const el of document.querySelectorAll('[data-progress-fill]')) el.style.width = percent + '%'
    for (const el of document.querySelectorAll('[data-fit]')) fit(el)
    tick()
    if (typeof window.recObsRender === 'function') window.recObsRender(d, stage, real)
    if (real) finale(d)
    first = false
  }

  const FINALE_MS = 24000, FINALE_LIST = 8
  let finaleSeen, finaleTimer = 0
  function finaleElement() {
    let el = document.getElementById('finale')
    if (el) return el
    el = document.createElement('section')
    el.id = 'finale'
    el.className = 'slot-game finale-plain'
    el.setAttribute('aria-live', 'polite')
    el.innerHTML = '<div class="finale-card"><p class="finale-kicker">QUEST CLEAR</p><h2 data-finale="game"></h2><p class="finale-goal" data-finale="goal"></p>'
      + '<dl class="finale-stats"><div><dt>회차</dt><dd data-finale="run"></dd></div><div><dt>마일스톤</dt><dd data-finale="count"></dd></div><div><dt>최고 기록</dt><dd data-finale="best"></dd></div></dl>'
      + '<ol class="finale-list"></ol></div>'
    stage.append(el)
    return el
  }
  function finale(d) {
    const at = String(d.finale_at || '')
    if (finaleSeen === undefined) {
      finaleSeen = at
      const age = Date.now() - Date.parse(at)
      if (!at || !(age >= -60000 && age <= 90000)) return
    } else if (at === finaleSeen) return
    finaleSeen = at
    clearTimeout(finaleTimer)
    stage.classList.remove('finale-on')
    if (!at) return
    const el = finaleElement()
    const milestones = Array.isArray(d.milestones) ? d.milestones.filter(item => item && item.text) : []
    const values = {
      game: String(d.game || '').trim() || '—', goal: String(d.goal || '').trim(), run: String(d.run || '').trim() || '—',
      count: String(Number(d.milestoneCount) || milestones.length), best: String(d.best || '').trim() || '—',
    }
    for (const field of el.querySelectorAll('[data-finale]')) field.textContent = values[field.dataset.finale] ?? ''
    const list = el.querySelector('.finale-list')
    if (list) list.replaceChildren(...milestones.slice(-FINALE_LIST).map((item, i) => {
      const li = document.createElement('li')
      li.style.setProperty('--i', i)
      const text = document.createElement('span'); text.textContent = item.text
      const time = document.createElement('time')
      const day = new Date(item.at)
      time.textContent = Number.isNaN(day.getTime()) ? '' : `${day.getMonth() + 1}/${day.getDate()}`
      li.append(text, time)
      return li
    }))
    void stage.offsetWidth
    stage.classList.add('finale-on')
    finaleTimer = setTimeout(() => stage.classList.remove('finale-on'), FINALE_MS)
  }

  const empty = { mode: 'wide', broadcast: 'PLAYING', game: '', goal: '', run: '', best: '', logo: 'on', sprite: '', current: '', total: 0, notes: '', milestones: [], milestoneCount: 0, finale_at: '', liveSince: null }
  async function load() {
    try {
      const response = await fetch('/data', { cache: 'no-store' })
      if (!response.ok) return
      const d = await response.json()
      // The server picks the page for the chosen style; reload to switch without touching OBS.
      if (d.style && ownStyle && d.style !== ownStyle) return location.reload()
      // Older servers sent only liveSince, which then marked the restart.
      const since = d.serverSince ?? d.liveSince
      if (servedSince && since && since !== servedSince) return location.reload()
      if (!servedSince) servedSince = since
      render({ ...empty, ...d })
    } catch { /* keep showing the last values */ }
  }

  const SPRITES = '/_rec-obs/sprites/'
  let catalog = null
  let wantedSprite = ''
  function showSprite(value) {
    const id = typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value) ? value : ''
    if (id === wantedSprite) return
    wantedSprite = id
    stage.classList.remove('sprite-on')
    if (!id) return
    catalog ??= fetch(SPRITES + 'catalog.json', { cache: 'no-store' })
      .then(response => response.ok ? response.json() : { sprites: [] })
      .catch(() => { catalog = null; return { sprites: [] } })
    catalog.then(({ sprites = [] }) => {
      const whole = n => Number.isInteger(n) && n > 0
      const sprite = sprites.find(entry => entry.id === id)
      if (!sprite || !/^[\w.-]+\.png$/.test(sprite.file) || ![sprite.frames, sprite.frameMs, sprite.frameWidth, sprite.frameHeight].every(whole)) return
      const image = new Image()
      image.onload = () => {
        if (wantedSprite !== id || !image.naturalWidth) return
        stage.style.setProperty('--sprite-url', `url("${SPRITES + sprite.file}")`)
        stage.style.setProperty('--sprite-frames', sprite.frames)
        stage.style.setProperty('--sprite-ms', sprite.frameMs)
        stage.style.setProperty('--sprite-ratio', sprite.frameWidth / sprite.frameHeight)
        stage.classList.add('sprite-on')
      }
      image.src = SPRITES + sprite.file
    })
  }

  async function loadAssets(base) {
    try {
      const response = await fetch(base + 'manifest.json', { cache: 'no-store' })
      if (!response.ok) return
      const { assets = [] } = await response.json()
      for (const asset of assets) {
        if (!/^[a-z0-9-]+$/.test(asset.id) || !/^[\w.-]+\.png$/.test(asset.file)) continue
        const image = new Image()
        image.onload = () => { if (image.naturalWidth) stage.classList.add('asset-' + asset.id) }
        image.src = base + asset.file
      }
    } catch { /* no manifest: every part stays on its CSS drawing */ }
  }

  render(empty, false)
  if (document.documentElement.dataset.assets) loadAssets(document.documentElement.dataset.assets)
  if (embed) {
    addEventListener('message', event => {
      if (event.origin === location.origin && event.data?.type === 'rec-obs:data') render({ ...empty, ...event.data.data })
    })
    parent.postMessage({ type: 'rec-obs:ready' }, location.origin)
  } else {
    load()
    setInterval(load, 1000)
  }
  setInterval(tick, 1000)
})()
