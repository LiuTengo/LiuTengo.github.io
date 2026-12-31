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
    // A travelling impulse with a soft recoil, sampled in scene coordinates.
    // Compact support: a wave cannot move samples outside its layer's radius.
    while (gusts.length && t-gusts[0].time > 2.6) gusts.shift()
    function gust(x,y,depth) {
      let force = 0
      const radius = 11-4*depth
      for (const wave of gusts) {
        const dx = x-wave.x, d = hypot(dx,y-wave.y)/radius
        if (d >= 1) continue
        const age = (t-wave.time-.12*depth-.22*d)/(1+.55*depth)
        if (age < 0 || age > 1.45) continue
        const envelope = (1-d*d)**2
        force += Math.tanh((dx+1.5)/1.6)*sin(7*age)*exp(-3*age)*envelope
      }
      return Math.tanh(force*2)*(1-.72*depth)
    }
    const wind = x => sin(.95*t+x*.12)+.42*sin(1.7*t+x*.25)
    const grey = n => 'rgb('+round(n)+' 0 0)'
    // Moon and thin banks of drifting mist
    const sunX = W*.36, sunY = -H*.295
    oval(sunX,sunY,6,6)
    fill('#ccc')
    for(let i=0;i<8;i++){
      const x = ((t*.75+i*31)%(W+36))-W/2-18
      const y = sunY+4+sin(i*8)*4, push = gust(x,y,1)
      oval(x+push*4,y-abs(push)*1.3,8+5*hash(i)+abs(push)*2,.44)
      fill('#444')
    }
    function ridge(x,k) {
      return H*(.014+k*.063) + 3.6*sin(x*.093+2*k)+2*sin(x*.22+k)+.6*sin(x*.63+2*k)+.3*cos(x*1.9)
    }
    for(let k=0;k<2;k++){
      const shade = g.createLinearGradient(0,H*(.014+k*.063)-4,0,H*(.014+k*.063)+7)
      shade.addColorStop(0,k?'#666':'#444')
      shade.addColorStop(1,'#000')
      g.beginPath()
      g.moveTo(-W/2,H)
      for(let x=-W/2;x<W/2+1;x+=.45)g.lineTo(x,ridge(x,k))
      g.lineTo(W/2,H)
      fill(shade)
    }
    // A distant stand of firs follows the slope.
    for(let i=0;i<W*.84;i++){
      const x = hash(i+8)*W-W/2, y = H*.21+1.3*sin(x*.09)-x*.012
      const h = (1+hash(i+32)*4)*(x>9?1.15:.76)
      g.beginPath()
      g.moveTo(x-h*.16,y)
      g.lineTo(x+wind(x)*.24,y-h)
      g.lineTo(x+h*.16,y)
      fill(grey(41+54*hash(i+81)))
    }
    const ground = x => H*.355 + 1.25*sin(x*.1)+.4*cos(x*.52)
    const size = min(1.22,H/51,W/76)
    const base = -W/2+max(W*.065,6*size), rootY = ground(base)+1
    g.save()
    g.translate(base,rootY)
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
      const push = gust(base+a*size,rootY+b*size,.5)
      const sway = wind(a+j)*.65 + push*2.4
      a += sway
      b += sway*.23 - abs(push)*1.3
      g.beginPath()
      g.moveTo(x,y)
      g.quadraticCurveTo((a+x)/2,y+1,a,b)
      line('#ccc',1.1)
      for(let n=0;n<42;n++){
        const id = j*53+n, u = hash(id)*2-1
        const flutter = gust(base+(a+r*u)*size,rootY+b*size,.5)
        const px = a+r*u+flutter*(1.25+sin(n+t*7)*.65), py = b+2*u*u-3*hash(id+434)+.3*wind(px)
        if(n%6===0){
          g.beginPath(); g.moveTo(a,b+1); g.lineTo(px,py); line('#999',.55)
        }
        oval(px,py,1.1+hash(id+591)*1.65,.55+hash(id+761)*.84)
        fill(grey(108+hash(id+249)*145))
      }
    })
    g.restore()
    // Two staggered rows of blades. Roots stay anchored as the tips bend.
    for(let layer=0;layer<2;layer++){
      for(let i=0;i<W*3;i++){
        const seed = i+layer*1703, x = i/3-W/2+hash(seed)*.3
        const y = ground(x)+layer*2+hash(seed+44)
        const lush = exp(-((x-base)**2)/240)
        const h = (1.3+hash(seed+8)*3.55)*(1+.32*lush)
        const bend = (.13+.17*wind(x)+.42*(hash(seed+90)-.5)+.91*gust(x,y-h*.6,layer ? 0 : .22))*h
        g.beginPath()
        g.moveTo(x,H/2)
        g.lineTo(x,y)
        g.quadraticCurveTo(x+.12*bend,y-h*.62,x+bend,y-h/(1+.45*abs(bend)/h))
        line(grey(56+layer*19+148*hash(seed+96)),.38+layer*.09)
      }
    }
    for(let i=0;i<22;i++){
      const x = ((t*2.2+hash(i+54)*W)%W)-W/2
      const y = ((t*.85+hash(i+68)*H)%H)-H/2+sin(i+t)*.7
      const push = gust(x,y,.35)
      oval(x+push*5,y-abs(push)*2,.68,.36); fill('#bbb')
    }
    return g.getImageData(0,0,fieldCanvas.width,fieldCanvas.height).data
  }
  let elapsed = 0, last = 0, frame, visible = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let running = !reduced.matches
  const cursor = {x: 0, y: 0, time: -10}
  const gusts = []
  function draw(dt = 0) {
    // Each character follows its target with a frame-rate independent response.
    const response = dt ? 1 - exp(-dt / .085) : 1
    if (!cells.length) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const field = landscape(elapsed)
    const age = elapsed - cursor.time
    cells.forEach(({x, y, left, top, noise}, i) => {
      const p = 4*(floor(i/cols)*2*fieldCanvas.width + (i%cols)*2)
      const q = p + 4*fieldCanvas.width
      let value = (field[p]+field[p+4]+field[q]+field[q+4]) / 1020
      value *= .88 + noise*.23
      if (age < 1.2) {
        const distance = hypot(x-cursor.x,y-cursor.y)
        value += max(0, 1-abs(distance-9*age)*.4) * (.65-.54*age)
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
    w = round(max(4, min(8, scenePitch * .44)) * dpr)
    h = round(w * 1.32)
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
    gusts.length = 0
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
  canvas.addEventListener('pointerdown', event => {
    if (!running || event.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    if (gusts.length >= 5) gusts.shift()
    gusts.push({
      x: ((event.clientX-rect.left)/rect.width-.5)*cols*scaleX,
      y: ((event.clientY-rect.top)/rect.height-.5)*rows*scaleY,
      time: elapsed
    })
    cursor.time = -10
  })
  reduced.onchange = () => {
    running = !reduced.matches
    if (!running) { gusts.length = 0; cursor.time = -10; draw() }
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
