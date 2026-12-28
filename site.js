(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector)
  const root = document.documentElement
  $('#mode').onclick = () => {
    root.dataset.mode = root.dataset.mode === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem('mode', root.dataset.mode) } catch {}
  }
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
  $('#search-open').onclick = openSearch
  input.oninput = search
  dialog.onclick = event => { if (event.target === dialog) dialog.close() }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') setMenu(false)
    if (event.key === '/' && !dialog.open && !event.ctrlKey && !event.metaKey) {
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
