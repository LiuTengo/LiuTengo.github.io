// Fixed ASCII grid with a cached glyph atlas.
(() => {
  const canvas = document.querySelector('.display canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const {sin, cos, sqrt, abs, hypot, max, min, exp, floor, round, ceil} = Math
  const clamp = n => min(1, max(0, n))
  const hash = n => { const s = sin(n * 12.9898 + 78.233) * 43758.545; return s - floor(s) }
  const root = document.documentElement
  const stage = canvas.parentElement
  const ramp = '.,:;~-+=ox*%#@'
  const atlas = document.createElement('canvas')
  let cols, rows, scaleX, scaleY, w, h, levels, cells = []
  function paintAtlas() {
    atlas.width = w * ramp.length
    atlas.height = h
    const ink = atlas.getContext('2d')
    ink.fillStyle = root.dataset.mode === 'dark' ? '#d2f7ff' : '#e94b14'
    ink.font = 'bold ' + floor(min(w * 1.58, h * .96)) + 'px Consolas, monospace'
    ink.textAlign = 'center'
    ink.textBaseline = 'middle'
    for (let i = 0; i < ramp.length; i++) ink.fillText(ramp[i], (i + .5) * w, h * .52)
  }

  // Sample a small luminance canvas at the fixed character centres.
  const fieldCanvas = document.createElement('canvas')
  const g = fieldCanvas.getContext('2d', {willReadFrequently: true})
  function fill(color) { g.fillStyle = color; g.fill() }
  function line(color, width) { g.strokeStyle = color; g.lineWidth = width; g.stroke() }
  function oval(x,y,a,b) {
    g.beginPath()
    g.ellipse(x,y,a,b,0,0,2*Math.PI)
  }
  function landscape(t) {
    const W = cols*scaleX, H = rows*scaleY
    g.setTransform(2/scaleX,0,0,2/scaleY,cols,rows)
    g.fillStyle = '#000'
    g.fillRect(-W,-H,W*2,H*2)
    const wind = x => sin(.95*t+x*.12)+.42*sin(1.7*t+x*.25)
    const grey = n => 'rgb('+round(n)+' 0 0)'
    // Moon and thin banks of drifting mist
    const moonX = min(23,W*.29), moonY = -H*.21
    oval(moonX,moonY,6,6)
    fill('#ccc')
    for(let i=0;i<8;i++){
      const x = ((t*.75+i*31)%(W+36))-W/2-18
      oval(x,moonY+2+sin(i*8)*4,8+5*hash(i),.36)
      fill('#444')
    }
    function ridge(x,k) {
      return H*(.065+k*.068) + 3.6*sin(x*.093+2*k)+2*sin(x*.22+k)+.6*sin(x*.63+2*k)+.3*cos(x*1.9)
    }
    for(let k=0;k<2;k++){
      const shade = g.createLinearGradient(0,H*(.065+k*.068)-4,0,H*(.065+k*.068)+7)
      shade.addColorStop(0,k?'#888':'#555')
      shade.addColorStop(1,'#080808')
      g.beginPath()
      g.moveTo(-W/2,H)
      for(let x=-W/2;x<W/2+1;x+=.45)g.lineTo(x,ridge(x,k))
      g.lineTo(W/2,H)
      fill(shade)
    }
    // A distant stand of firs follows the slope.
    for(let i=0;i<W*.84;i++){
      const x = hash(i+8)*W-W/2, y = H*.34+3*sin(x*.09)-x*.04
      const h = (2+hash(i+32)*8)*(x>9?1.35:.76)
      g.beginPath()
      g.moveTo(x-h*.16,y)
      g.lineTo(x+wind(x)*.24,y-h)
      g.lineTo(x+h*.16,y)
      fill(grey(65+95*hash(i+81)))
    }
    const ground = x => H*.32 + 3*sin(x*.1)+.5*cos(x*.52)
    const base = -min(18,W*.14), rootY = ground(base)+1
    g.save()
    g.translate(base,rootY)
    const size = min(1.22,H/51,W/70)
    g.scale(size,size)
    g.lineCap = 'round'
    // Curved trunk with staggered, wind-sculpted boughs.
    g.beginPath()
    g.moveTo(-5,1)
    g.bezierCurveTo(4,-3,-5,-10,3,-16)
    g.bezierCurveTo(9,-21,0,-23,9,-30)
    g.bezierCurveTo(4,-22,11,-21,5,-15)
    g.bezierCurveTo(-1,-8,6,-3,8,1)
    fill('#eee')
    const boughs = [[2,-12,-14,-15,8],[3,-15,16,-12,8],[6,-20,21,-19,8],[5,-19,-7,-22,9],[5,-24,14,-25,7],[6,-26,1,-27,6],[7,-28,9,-31,7]]
    boughs.forEach(([x,y,a,b,r],j)=>{
      const sway = wind(a+j)*.65
      a += sway
      b += sway*.37
      g.beginPath()
      g.moveTo(x,y)
      g.quadraticCurveTo((a+x)/2,y+1,a,b)
      line('#ccc',1.1)
      for(let n=0;n<42;n++){
        const id = j*53+n, u = hash(id)*2-1
        const px = a+r*u, py = b+2*u*u-3*hash(id+434)+.3*wind(px)
        if(n%6===0){
          g.beginPath(); g.moveTo(a,b+1); g.lineTo(px,py); line('#999',.55)
        }
        oval(px,py,1.1+hash(id+591)*1.65,.55+hash(id+761)*.84)
        fill(grey(108+hash(id+249)*145))
      }
    })
    g.restore()
    for(let x=-W/2;x<W/2;x+=.37){
      const y = ground(x), h = hash(round(x*50)+900)*4
      g.beginPath()
      g.moveTo(x,H/2)
      g.lineTo(x,y)
      g.lineTo(x+(.28+.22*wind(x))*h,y-h)
      line(grey(55+145*hash(round(x*20))),.55)
    }
    for(let i=0;i<22;i++){
      const x = ((t*2.2+hash(i+54)*W)%W)-W/2
      const y = ((t*.85+hash(i+68)*H)%H)-H/2+sin(i+t)*.7
      oval(x,y,.68,.36); fill('#bbb')
    }
    return g.getImageData(0,0,fieldCanvas.width,fieldCanvas.height).data
  }
  let elapsed = 0, last = 0, frame, visible = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let running = !reduced.matches
  const cursor = {x: 0, y: 0, time: -10}
  const impulse = {x: 0, y: 0, time: -10}
  function draw(dt = 0) {
    // Each character follows its target with a frame-rate independent response.
    const response = dt ? 1 - exp(-dt / .085) : 1
    if (!cells.length) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const field = landscape(elapsed)
    const age = elapsed - cursor.time, burstAge = elapsed - impulse.time
    cells.forEach(({x, y, left, top, noise}, i) => {
      const p = 4*(floor(i/cols)*2*fieldCanvas.width + (i%cols)*2)
      const q = p + 4*fieldCanvas.width
      let value = (field[p]+field[p+4]+field[q]+field[q+4]) / 1020
      value *= .88 + noise*.23
      if (age < 1.2) {
        const distance = hypot(x-cursor.x,y-cursor.y)
        value += max(0, 1-abs(distance-9*age)*.4) * (.65-.54*age)
      }
      if (burstAge >= 0 && burstAge < 1.6) {
        const distance = hypot(x-impulse.x,y-impulse.y)
        value += max(0, 1-abs(distance-19*burstAge)*.48) * (.94-.55*burstAge)
      }
      const level = levels[i] += (clamp(value) - levels[i]) * response
      if (level < .015) return
      const density = level * (ramp.length - 1)
      const index = floor(density)
      const mix = density - index
      const alpha = Math.sqrt(level)
      ctx.globalAlpha = alpha * (1 - mix)
      ctx.drawImage(atlas, index * w, 0, w, h, left, top, w, h)
      if (mix > 0) {
        ctx.globalAlpha = alpha * mix
        ctx.drawImage(atlas, (index + 1) * w, 0, w, h, left, top, w, h)
      }
    })
    ctx.globalAlpha = 1
  }
  function rebuild() {
    const rect = stage.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return
    const scenePitch = min(24, rect.width / 72, rect.height / 48)
    const dpr = min(2, devicePixelRatio || 1)
    w = round(max(5, min(10, scenePitch * .55)) * dpr)
    h = round(w * 1.38)
    scaleX = w / dpr / scenePitch
    scaleY = h / dpr / scenePitch
    cols = ceil(rect.width * dpr / w)
    rows = ceil(rect.height * dpr / h)
    fieldCanvas.width = cols*2
    fieldCanvas.height = rows*2
    canvas.width = cols * w
    canvas.height = rows * h
    canvas.style.width = canvas.width / dpr + 'px'
    canvas.style.height = canvas.height / dpr + 'px'
    cells = Array.from({length: cols * rows}, (_, i) => {
      const col = i % cols, row = floor(i / cols)
      return {x: (col - (cols - 1) / 2) * scaleX, y: (row - (rows - 1) / 2) * scaleY, noise: hash(i), left: col * w, top: row * h}
    })
    levels = new Float32Array(cells.length)
    cursor.time = -10
    impulse.time = -10
    paintAtlas()
    draw()
  }
  function tick(now) {
    if (now - last >= 15) {
      const dt = min(.1, (now-last)/1000)
      elapsed += dt
      last = now
      draw(dt)
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    last = performance.now()
    if (visible && running && !document.hidden) frame = requestAnimationFrame(tick)
  }
  canvas.addEventListener('pointermove', event => {
    if (!running || event.pointerType === 'touch') return
    cursor.x = (event.offsetX / canvas.clientWidth - .5) * cols * scaleX
    cursor.y = (event.offsetY / canvas.clientHeight - .5) * rows * scaleY
    cursor.time = elapsed
  })
  // A press launches a brighter ring through the landscape, on touch screens too.
  canvas.addEventListener('pointerdown', event => {
    if (!running) return
    const rect = canvas.getBoundingClientRect()
    impulse.x = ((event.clientX - rect.left) / rect.width - .5) * cols * scaleX
    impulse.y = ((event.clientY - rect.top) / rect.height - .5) * rows * scaleY
    impulse.time = elapsed
    cursor.x = impulse.x
    cursor.y = impulse.y
    cursor.time = elapsed
  })
  reduced.onchange = () => {
    running = !reduced.matches
    if (!running) draw()
    sync()
  }
  document.addEventListener('visibilitychange', sync)
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() }).observe(canvas)
  new MutationObserver(() => {
    paintAtlas()
    draw()
  }).observe(root, {attributes: true, attributeFilter: ['data-mode']})
  let resizeFrame
  const scheduleRebuild = () => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(rebuild)
  }
  new ResizeObserver(scheduleRebuild).observe(stage)
  rebuild()
  sync()
})()
