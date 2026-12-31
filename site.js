(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector)
  const root = document.documentElement
  // Keep the same sixty-second phase through scrolling and page navigation.
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let preferred = root.dataset.mode === 'dark' ? 'dark' : 'light'
  let dawn = Date.now() - (preferred === 'dark' ? 30000 : 0)
  try { dawn = Number(sessionStorage.getItem('forestDawn')) || dawn
    sessionStorage.setItem('forestDawn',dawn) } catch {}
  root.classList.add('sky-cycle')
  const lock=$('#time-lock')
  let frozen=null
  function restoreTime(){
    try {
      dawn=Number(sessionStorage.getItem('forestDawn'))||dawn
      const saved=sessionStorage.getItem('forestLock')
      frozen=saved===null?null:Number(saved)
    } catch {}
    showLock()
  }
  function showLock(){
    lock.setAttribute('aria-pressed',String(frozen!==null))
    lock.title=frozen===null?'锁定当前时间':'恢复昼夜循环'
    lock.setAttribute('aria-label',lock.title)
  }
  function saveTime(){
    try {
      sessionStorage.setItem('forestDawn',dawn)
      if(frozen===null) sessionStorage.removeItem('forestLock')
      else sessionStorage.setItem('forestLock',frozen)
    } catch {}
    showLock()
    syncSky()
  }
  lock.onclick=()=>{
    if(frozen===null) frozen=(Date.now()-dawn)%60000
    else { dawn=Date.now()-frozen; frozen=null }
    saveTime()
  }
  restoreTime()
  let lastTint = -1
  function syncSky() {
    if(document.hidden) return
    const phase = (frozen??(Date.now()-dawn))*Math.PI/30000
    const u = motion.matches ? Number(preferred==='dark') : Math.min(1,Math.max(0,.5-.92*Math.cos(phase)))
    const tint = Math.round(u*u*(3-2*u)*100)
    if(tint===lastTint) return
    lastTint=tint
    root.style.setProperty('--night',tint/100)
    root.style.setProperty('--shade',tint+'%')
    const dark = tint>=53
    if(root.dataset.mode !== (dark?'dark':'light')) root.dataset.mode=dark?'dark':'light'
    document.body.classList.toggle('night-sky',dark)
    document.dispatchEvent(new Event('skychange'))
  }
  $('#mode').onclick = () => {
    preferred = root.dataset.mode === 'dark' ? 'light' : 'dark'
    dawn = Date.now() - (preferred==='dark'?30000:0)
    try { localStorage.setItem('mode',preferred) } catch {}
    if(frozen!==null) frozen=preferred==='dark'?30000:0
    saveTime()
  }
  syncSky()
  setInterval(syncSky,80)
  motion.addEventListener('change',syncSky)
  document.addEventListener('visibilitychange',syncSky)
  window.addEventListener('pageshow',()=>{
    restoreTime()
    syncSky()
  })
  const toggle = $('#menu-toggle')
  const menu = $('#menu')
  function setMenu(open) {
    toggle.setAttribute('aria-expanded', open)
    menu.classList.toggle('open', open)
  }
  toggle.onclick = () => setMenu(!menu.classList.contains('open'))
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target)) setMenu(false)
  })
  const views = document.querySelectorAll('[data-view]')
  function setView(view) {
    $('.entries').classList.toggle('grid', view === 'grid')
    views.forEach(button => button.setAttribute('aria-pressed', button.dataset.view === view))
  }
  if (views.length) {
    try { setView(localStorage.getItem('view') || 'list') } catch {}
    views.forEach(button => button.onclick = () => {
      setView(button.dataset.view)
      try { localStorage.setItem('view', button.dataset.view) } catch {}
    })
  }

  // Filter every visible article by tag. Multiple tags narrow the result (AND).
  const listing = $('.entries'), filter = $('#tag-filter'), postIndex = $('#entry-index')
  if (listing && filter && postIndex) {
    const originalListing = listing.innerHTML
    const pager = $('.pages')
    const chipsBox = $('.filter-chips', filter)
    const filterStatus = $('.filter-status', filter)
    const resetFilter = $('.filter-reset', filter)
    const posts = Array.from(postIndex.content.querySelectorAll('.entry'), node => ({
      node, tags: JSON.parse(node.dataset.tags || '[]')
    }))
    const totals = new Map()
    posts.forEach(post => post.tags.forEach(tag => totals.set(tag, (totals.get(tag) || 0) + 1)))
    const tags = Array.from(totals, ([name, total]) => ({name, total}))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'zh-CN'))
    const knownTags = new Set(tags.map(tag => tag.name))
    const selected = new Set(new URLSearchParams(location.search).getAll('tag').filter(tag => knownTags.has(tag)))
    const INITIAL_TAGS = 10
    let expanded = false

    function getMatches(selection = selected) {
      return posts.filter(post => Array.from(selection).every(tag => post.tags.includes(tag)))
    }
    function syncAddress() {
      try {
        const params = new URLSearchParams(location.search)
        params.delete('tag')
        for (const tag of selected) params.append('tag', tag)
        const query = params.toString()
        history.replaceState(history.state, '', location.pathname + (query ? '?' + query : '') + location.hash)
      } catch {}
    }
    function makeChip(tag, label, total, active, disabled) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'tag-chip'
      button.setAttribute('aria-pressed', String(active))
      button.disabled = disabled
      if (tag === null) {
        button.classList.add('all-chip')
        button.setAttribute('aria-label', `全部标签，共 ${total} 篇文章`)
      } else {
        button.dataset.tag = tag
        button.setAttribute('aria-label', `${tag}，${total} 篇文章`)
        button.title = disabled ? '与当前已选标签没有同时匹配的文章' : `筛选包含「${tag}」的文章`
        const hash = document.createElement('span')
        hash.className = 'tag-hash'
        hash.textContent = '#'
        hash.setAttribute('aria-hidden', 'true')
        button.append(hash)
      }
      const name = document.createElement('span')
      name.textContent = label
      const count = document.createElement('span')
      count.className = 'tag-count'
      count.textContent = String(total)
      button.append(name, count)
      button.onclick = () => {
        if (tag === null) selected.clear()
        else if (selected.has(tag)) selected.delete(tag)
        else selected.add(tag)
        commitFilter()
      }
      return button
    }
    function renderChips(result) {
      chipsBox.replaceChildren(makeChip(null, '全部', posts.length, !selected.size, false))
      const shown = expanded ? tags : tags.filter((tag, index) => index < INITIAL_TAGS || selected.has(tag.name))
      for (const tag of shown) {
        const active = selected.has(tag.name)
        const next = new Set(selected)
        next.add(tag.name)
        const total = active ? result.length : getMatches(next).length
        chipsBox.append(makeChip(tag.name, tag.name, total, active, !active && !total))
      }
      if (tags.length > INITIAL_TAGS) {
        const more = document.createElement('button')
        more.type = 'button'
        more.className = 'filter-toggle'
        more.setAttribute('aria-expanded', String(expanded))
        more.textContent = expanded ? '收起标签' : `全部 ${tags.length} 个标签`
        more.onclick = () => { expanded = !expanded; renderChips(result) }
        chipsBox.append(more)
      }
    }
    function commitFilter() {
      const result = getMatches()
      const active = selected.size > 0
      filter.classList.toggle('active', active)
      resetFilter.disabled = !active
      filterStatus.textContent = active ? `已选 ${selected.size} 项 · 匹配 ${result.length} 篇` : `全部文章 · ${posts.length} 篇`
      renderChips(result)
      if (active && result.length) {
        listing.classList.add('filtered')
        listing.replaceChildren(...result.map(post => post.node.cloneNode(true)))
      } else if (active) {
        listing.classList.add('filtered')
        const empty = document.createElement('div')
        empty.className = 'filter-empty'
        const code = document.createElement('b')
        code.textContent = 'NO MATCH'
        const note = document.createElement('p')
        note.textContent = '没有同时包含这些标签的文章，请减少筛选条件。'
        empty.append(code, note)
        listing.replaceChildren(empty)
      } else {
        listing.classList.remove('filtered')
        listing.innerHTML = originalListing
      }
      if (pager) pager.hidden = active
      syncAddress()
      setTimeout(queueReadingState) // The motion controller initializes below this filter block.
    }
    resetFilter.onclick = () => { selected.clear(); commitFilter() }
    filter.hidden = false
    commitFilter()
  }

  // Read the existing Hexo search index on demand, without inserting post HTML.
  const dialog = $('#search'), input = $('#search input'), results = $('.results')
  let entries
  async function openSearch() {
    setMenu(false)
    dialog.showModal()
    input.select()
    if (!entries) {
      results.textContent = '正在加载文章…'
      try {
        const response = await fetch(dialog.dataset.index)
        if (!response.ok) throw new Error(response.status)
        const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
        if (xml.querySelector('parsererror')) throw new Error('Invalid search index')
        entries = Array.from(xml.querySelectorAll('entry'), item => {
          const text = key => item.querySelector(key)?.textContent.trim() || ''
          const url = text('url').replace(/#/g, '%23')
          const title = text('title') || decodeURIComponent(url.split('/').filter(Boolean).pop())
          const content = text('content').replace(/<[^>]+>/g, ' ').replace(/\s+/g,' ')
          const labels = [text('categories'), text('tags')].join(' ')
          return {title, url, labels, content, index: `${title} ${labels} ${content}`.toLowerCase()}
        }).filter(item => item.content.trim())
      } catch {
        results.textContent = '搜索索引加载失败，请稍后重试。'
        return
      }
    }
    search()
  }
  function search() {
    if (!entries) return
    const query = input.value.trim().toLowerCase()
    const matches = entries.filter(item => query.split(/\s+/).every(word => item.index.includes(word)))
    results.replaceChildren()
    for (const item of query ? matches : matches.slice(0,6)) {
      const link = document.createElement('a')
      link.href = item.url
      link.textContent = item.title
      const preview = document.createElement('small')
      const pos = query ? item.content.toLowerCase().indexOf(query) : -1
      preview.textContent = pos < 0 ? item.labels : item.content.slice(Math.max(0,pos-20), pos+48)
      link.append(preview)
      results.append(link)
    }
    if (!matches.length) results.textContent = '未找到相关文章，换个关键词试试。'
    results.scrollTop = 0
  }
  // Only a press and release on the search control counts as a pointer click.
  const searchButton=$('#search-open')
  let press=null
  document.addEventListener('pointerdown',e=>{
    if(!e.isPrimary) return
    press={id:e.pointerId,x:e.clientX,y:e.clientY,valid:e.button===0 && searchButton.contains(e.target),down:true}
  },true)
  function trackPress(e){
    if(!press || press.id!==e.pointerId || !press.down) return
    if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>7) press.valid=false
    if(e.type!=='pointermove') press.down=false
    if(e.type==='pointercancel') press.valid=false
  }
  for(const type of ['pointermove','pointerup','pointercancel']) document.addEventListener(type,trackPress,true)
  window.addEventListener('blur',()=>{press=null})
  searchButton.onclick=e=>{
    if(e.detail===0 || press?.valid) openSearch()
  }
  const contact=$('.contact')
  const panel=contact.querySelector('.contact-panel')
  const wideHeader=matchMedia('(min-width: 1100px)')
  function placeContacts(){
    contact.open=false
    contact.hidden=wideHeader.matches
    if(wideHeader.matches) $('.mast').append(panel)
    else contact.append(panel)
  }
  placeContacts()
  wideHeader.addEventListener('change',placeContacts)
  document.addEventListener('click',e=>{if(!contact.contains(e.target)) contact.open=false})
  contact.addEventListener('toggle',()=>{if(contact.open) setMenu(false)})
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && contact.open){contact.open=false;contact.querySelector('summary').focus()}
  })
  input.oninput = search
  dialog.onclick = event => { if (event.target === dialog) dialog.close() }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') setMenu(false)
    if (event.key === '/' && !press?.down && !dialog.open && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      openSearch()
    }
  })

  const outline = $('aside details')
  if (outline) {
    const narrow = matchMedia('(max-width: 760px)')
    outline.open = !narrow.matches
    narrow.onchange = () => { outline.open = !narrow.matches }
  }
  // Signal instrument: a light-weight rAF loop drives reading progress and outline state.
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const progressBar = $('.scroll-progress i'), toTop = $('#to-top')
  const tocLinks = outline ? Array.from(outline.querySelectorAll('a[href^="#"]')) : []
  const tocTargets = tocLinks.map(link => {
    let heading
    try { heading = document.getElementById(decodeURIComponent(link.hash.slice(1))) } catch {}
    return heading ? {link, heading} : null
  }).filter(Boolean)
  let activeHeading, scrollQueued = false
  function updateReadingState() {
    const y = scrollY, viewport = innerHeight
    const max = Math.max(0, document.documentElement.scrollHeight - viewport)
    const fraction = max ? Math.min(1, Math.max(0, y / max)) : 0
    root.style.setProperty('--scroll-progress', fraction.toFixed(4))
    if (toTop) {
      const visible = y > Math.max(520, viewport * .62)
      if (toTop.classList.contains('is-visible') !== visible) {
        toTop.classList.toggle('is-visible', visible)
        toTop.tabIndex = visible ? 0 : -1
        toTop.setAttribute('aria-hidden', String(!visible))
      }
      toTop.style.setProperty('--scroll-angle', Math.round(fraction * 360) + 'deg')
    }
    if (tocTargets.length) {
      const readingLine = viewport * .26
      let current
      for (const item of tocTargets) {
        if (item.heading.getBoundingClientRect().top <= readingLine) current = item
        else break
      }
      if (current?.heading.id !== activeHeading) {
        activeHeading = current?.heading.id
        for (const item of tocTargets) {
          if (item === current) item.link.setAttribute('aria-current', 'location')
          else item.link.removeAttribute('aria-current')
        }
      }
    }
  }
  function queueReadingState() {
    if (scrollQueued) return
    scrollQueued = true
    requestAnimationFrame(() => { scrollQueued = false; updateReadingState() })
  }
  addEventListener('scroll', queueReadingState, {passive: true})
  addEventListener('resize', queueReadingState)
  addEventListener('load', queueReadingState, {once: true})
  if (toTop) toTop.onclick = () => window.scrollTo({top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth'})
  const heroExplore = $('#hero-explore')
  if (heroExplore) heroExplore.onclick = () => $('#posts')?.scrollIntoView({behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start'})
  updateReadingState()

  // Reveal below-the-fold content as it enters, keeping above-the-fold content immediate.
  if (!reducedMotion.matches && 'IntersectionObserver' in window) {
    const revealGroups = new Map(), pending = []
    const candidates = document.querySelectorAll('.journal .section-bar, .entries:not(.filtered) .entry, .page-head, .directory a, .prose > h2, .prose > h3, .prose > figure, .prose > pre, .prose > blockquote, .prose > table, .prose > .highlight')
    const entryLine = innerHeight * .9
    for (const el of candidates) {
      const rect = el.getBoundingClientRect()
      if (rect.top < entryLine || rect.bottom <= 0) continue
      const parent = el.parentElement
      const index = revealGroups.get(parent) || 0
      revealGroups.set(parent, index + 1)
      const stagger = el.matches('.entry, .directory a') ? Math.min(index, 4) * 55 : 0
      el.style.setProperty('--reveal-delay', stagger + 'ms')
      el.classList.add('reveal-wait')
      pending.push(el)
    }
    if (pending.length) {
      const revealObserver = new IntersectionObserver(entries => {
        for (const item of entries) {
          if (!item.isIntersecting) continue
          item.target.classList.add('reveal-in')
          revealObserver.unobserve(item.target)
        }
      }, {rootMargin: '0px 0px -6% 0px', threshold: .01})
      pending.forEach(el => revealObserver.observe(el))
      reducedMotion.addEventListener('change', () => {
        if (reducedMotion.matches) pending.forEach(el => el.classList.add('reveal-in'))
      }, {once: true})
    }
  }

  // A short signal ping follows primary mouse presses; the LED panel has its own stronger wave.
  document.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.pointerType !== 'mouse' || reducedMotion.matches) return
    if (event.target.closest?.('.display canvas')) return
    const ping = document.createElement('i')
    ping.className = 'signal-ping'
    ping.setAttribute('aria-hidden', 'true')
    ping.style.setProperty('--ping-x', event.clientX + 'px')
    ping.style.setProperty('--ping-y', event.clientY + 'px')
    document.body.append(ping)
    setTimeout(() => ping.remove(), 700)
  }, {passive: true})

  // Gooey controls: three lagged blobs below the buttons are fused by an SVG threshold filter.
  // The lead blob reaches the next button first; the slower tail stretches, pinches off and dissolves.
  {
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)')
    document.querySelectorAll('.mast, #menu, [data-gooey]').forEach(host => {
      const header = host.matches('.mast, #menu')
      if (!header && !finePointer.matches) return
      host.classList.add('goo-host')
      const layer = document.createElement('span')
      layer.className = 'goo-layer'
      layer.setAttribute('aria-hidden', 'true')
      const blobs = Array.from({length: 3}, () => {
        const blob = document.createElement('i')
        blob.className = 'goo-blob'
        layer.append(blob)
        return blob
      })
      host.append(layer)
      let activeTarget, leaveTimer
      function targetOf(node) {
        if (!(node instanceof Element)) return null
        if(node.closest('.contact-panel')) return null
        const target = node.closest('button, a[href], .contact summary')
        return target && target.closest('.goo-host') === host ? target : null
      }
      function place(target, immediate) {
        const box = layer.getBoundingClientRect(), rect = target.getBoundingClientRect(), pad = 2.5
        for (const blob of blobs) {
          if (immediate) blob.style.transition = 'none'
          const inset = target.closest(".tools") ? 3 : header ? 12 : pad
          blob.style.width = rect.width + inset * 2 + 'px'
          blob.style.height = rect.height + pad * 2 + 'px'
          blob.style.transform = `translate3d(${rect.left - box.left - inset}px,${rect.top - box.top - pad}px,0)`
        }
        if (immediate) requestAnimationFrame(() => {
          for (const blob of blobs) blob.style.transition = ''
          if (activeTarget !== target) return
          layer.classList.add('is-active')
        })
      }
      function moveTo(target) {
        clearTimeout(leaveTimer)
        if (reducedMotion.matches) return
        if (!target && host === menu) {
          // Let the tail bridge the gap between neighbouring links.
          leaveTimer = setTimeout(hide, 130)
          return
        }
        if (!target || target.matches(':disabled')) { hide(); return }
        if (activeTarget === target && layer.classList.contains('is-active')) return
        const first = !activeTarget
        activeTarget?.classList.remove("ink-inverse")
        if(header) target.classList.add("ink-inverse")
        activeTarget = target
        place(target, first)
      }
      function hide() {
        clearTimeout(leaveTimer)
        activeTarget?.classList.remove("ink-inverse")
        activeTarget = undefined
        layer.classList.remove('is-active')
      }
      host.addEventListener('pointerover', event => moveTo(targetOf(event.target)))
      host.addEventListener('pointerdown', event => moveTo(targetOf(event.target)))
      host.addEventListener('pointerleave', hide)
      if (header) {
        host.addEventListener('pointerup', event => {
          if (event.pointerType === 'touch') leaveTimer = setTimeout(hide, 180)
        })
        host.addEventListener('pointercancel', hide)
      }
      host.addEventListener('focusin', event => moveTo(targetOf(event.target)))
      host.addEventListener('focusout', event => { if (!host.contains(event.relatedTarget)) hide() })
      addEventListener('resize', hide, {passive: true})
      reducedMotion.addEventListener('change', hide)
      // Faceted tag buttons are replaced after every click; clear a stale blob until the next hover.
      new MutationObserver(() => { if (activeTarget && !activeTarget.isConnected) hide() }).observe(host, {childList: true, subtree: true})
    })
  }

  document.querySelectorAll('.highlight').forEach(block => {
    const code = block.querySelector('.code pre')
    if (!code || !navigator.clipboard) return
    const button = document.createElement('button')
    button.textContent = '复制'
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(code.innerText)
        button.textContent = '已复制'
      } catch { button.textContent = '请手动复制' }
      setTimeout(() => { button.textContent = '复制' }, 1600)
    }
    block.prepend(button)
  })
})()
