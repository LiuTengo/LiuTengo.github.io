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
  const sea = document.createElement('canvas')
  const g = sea.getContext('2d', {willReadFrequently: true})
  function fill(color) { g.fillStyle = color; g.fill() }
  function line(color, width) { g.strokeStyle = color; g.lineWidth = width; g.stroke() }
  function oval(x,y,a,b) {
    g.beginPath()
    g.ellipse(x,y,a,b,0,0,2*Math.PI)
  }
  function whale(t, drift) {
    g.save()
    g.translate(-drift*sin(t*.18), 1.6*sin(t*.54))
    g.rotate(-.075 + .045*cos(t*.54))
    const beat = sin(t*1.35), tail = -4 + 4*beat
    // Far flipper and dorsal fin
    g.beginPath()
    g.moveTo(-12,4)
    g.bezierCurveTo(-13,8,-20,14,-23,13)
    g.quadraticCurveTo(-21,9,-19,3)
    fill('#666')
    g.beginPath()
    g.moveTo(1,-5)
    g.quadraticCurveTo(6,-6,10,-9)
    g.quadraticCurveTo(8,-6,13,-3)
    fill('#bbb')
    // The tail stock bends into the two lobes of the fluke.
    g.beginPath()
    g.moveTo(-30,0)
    g.bezierCurveTo(-27,-8,-12,-11,3,-6)
    g.bezierCurveTo(15,-2,19,tail+3,24,tail)
    g.bezierCurveTo(25,tail-4,28,tail-8,34,tail-9)
    g.quadraticCurveTo(31,tail-6,29,tail)
    g.quadraticCurveTo(34,tail+2,34,tail+6)
    g.quadraticCurveTo(28,tail+5,24,tail+2)
    g.bezierCurveTo(12,tail+9,-1,11,-17,8)
    g.quadraticCurveTo(-29,6,-30,0)
    const shade = g.createLinearGradient(0,-8,0,9)
    ;['#fff','#aaa','#555','#999','#eee'].forEach((v,i)=>shade.addColorStop(i/4,v))
    fill(shade)
    line('#ccc',.48)
    g.save()
    g.clip()
    for(let i=0;i<6;i++) {
      g.beginPath()
      g.moveTo(-30,.4+i*.54)
      g.bezierCurveTo(-22,1+i*1.6,-11,1+i*1.7,-4,9+i)
      line(i ? '#555' : '#161616',i ? .44 : .85)
    }
    for(let i=0;i<100;i++) {
      oval(hash(i)*56-28,hash(i+101)*8-8,.22+hash(i+250)*.45,.23)
      fill('#fff')
    }
    g.restore()
    oval(-19,.2,1.65,1.38); fill('#eee')
    oval(-19,.2,1.23,1.12); fill('#000')
    g.translate(-10,3)
    g.rotate(.22*beat)
    g.beginPath()
    g.moveTo(-2,1)
    g.bezierCurveTo(0,5,9,13,16,12)
    g.bezierCurveTo(12,10,8,-1,2,-1)
    fill('#888')
    line('#eee',.65)
    g.restore()
  }
  function ocean(t) {
    const width = cols*scaleX, height = rows*scaleY
    g.setTransform(2/scaleX,0,0,2/scaleY,cols,rows)
    g.fillStyle = '#000'
    g.fillRect(-width,-height,width*2,height*2)
    // Ribbon kelp rooted along the edges.
    for(let i=0;i<width*.65;i++) {
      const x = (hash(i+17)-.5)*width
      const length = height*(.09+.23*(x*2/width)**2)*(.42+.58*hash(i+9))
      g.save()
      g.translate(x,height*.51)
      g.beginPath()
      for(let j=0;j<=32;j++) {
        const u = 1-abs(j/16-1)
        const sway = u*(3*sin(t*.72+i+u*4)+2*cos(t*.55+u*3))
        g.lineTo(sway+(j<16?1:-1)*sin(u*3.14)*.85,-u*length)
      }
      fill('rgb('+round(44+hash(i+75)*95)+' 0 0)')
      g.restore()
    }
    for(let i=0;i<65;i++) {
      const y = height*(.5-((hash(i+33)+t*(.012+.019*hash(i)))%1))
      oval(width*(hash(i+81)-.5)+1.2*sin(t+i),y,.46,.46)
      line('#888',.4)
    }
    for(let i=0;i<21;i++) {
      const x = (width+16)*((hash(i+16)+t*.031)%1-.5)
      const y = (i%3 ? -1 : 1)*height*(.24+.16*hash(i+55))+sin(t+i)
      g.save()
      g.translate(x,y)
      const size = .46+.68*hash(i+6)
      g.scale(size,size)
      oval(0,0,2.7,.95)
      fill('#bbb')
      const end = -4.1+.6*sin(t*5+i)
      g.beginPath()
      g.moveTo(-1.6,0); g.lineTo(end,-1.3); g.lineTo(end,1.3)
      fill('#aaa')
      g.restore()
    }
    whale(t,max(1,(width-69)*.32))
    return g.getImageData(0,0,sea.width,sea.height).data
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
    const field = ocean(elapsed)
    const age = elapsed - cursor.time, burstAge = elapsed - impulse.time
    cells.forEach(({x, y, left, top, noise}, i) => {
      const p = 4*(floor(i/cols)*2*sea.width + (i%cols)*2)
      const q = p + 4*sea.width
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
    sea.width = cols*2
    sea.height = rows*2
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
  // A press launches a brighter ring through the water, on touch screens too.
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
