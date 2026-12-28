(() => {
  const $ = selector => document.querySelector(selector)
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
