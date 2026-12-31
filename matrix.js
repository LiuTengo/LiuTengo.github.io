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
  const day = ['#b59a39','#657458','#455b48','#302f1f','#1e3520','#617333','#152414','#899f39','#967f33','#c5d35b','#e4e999','#435c26']
  const evening = ['#f2f2f2','#adadad','#929292','#aeaeae','#acacac','#cdcdcd','#979797','#c7c7c7','#ddd','#ccc','#eee','#aaa'].map(c=>c.length===4?c+c.slice(1):c)
  let night = 0, tint = -1
  function updateSky() {
    night = Number(root.style.getPropertyValue('--night')) || 0
    if(night === tint) return
    tint = night
    paintAtlas()
  }
  function paintAtlas() {
    if(strokes.dataset.tint !== String(round(night*10))){
      strokes.dataset.tint=String(round(night*10))
      tintStrokes()
    }
    atlas.width = w * ramp.length
    atlas.height = h*day.length
    const ink = atlas.getContext('2d')
    ink.font = 'bold ' + floor(min(w * 1.58, h * .96)) + 'px Consolas, monospace'
    ink.textAlign = 'center'
    ink.textBaseline = 'middle'
    // Keep silhouettes dark against the fading sky until dusk.
    day.forEach((color,row)=>{
      const blend = row === 0 ? Math.sqrt(night) : night**2.6
      const rgb = [1,3,5].map(i=>round(parseInt(color.slice(i,i+2),16)*(1-blend)+parseInt(evening[row].slice(i,i+2),16)*blend))
      ink.fillStyle = 'rgb('+rgb.join(',')+')'
      for(let i=0;i<ramp.length;i++){
        ink.globalAlpha = (row>=6 && row!==8 ? .32+.39*i/ramp.length : .11+.26*i/ramp.length)*(1-.85*night)
        ink.fillRect(i*w,row*h,w,h)
        ink.globalAlpha = 1
        ink.fillText(ramp[i],(i+.5)*w,(row+.52)*h)
      }
    })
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
  function gust(x,y,depth,t=elapsed) {
    let force = 0
    const radius = 14-5*depth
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
  // Cache transparent, upright ASCII strokes. Rotate each along the local tangent.
  const strokes = document.createElement('canvas')
  const glyphs = "|il!:'"
  const tile = 54, angles = 33, tones = 12
  let blades = []
  function tintStrokes(){
    // Cache curved six-character strands, with brighter tips and darker roots.
    strokes.width = tile*angles
    strokes.height = tile*tones
    const pen=strokes.getContext('2d')
    pen.font='bold 9px Consolas, monospace'
    pen.textAlign='center'
    pen.textBaseline='middle'
    const colors = [[23,38,23],[48,68,30],[103,126,48],[174,192,77],[236,236,153]]
    for(let i=0;i<tones;i++) for(let a=0;a<angles;a++){
      const bend=(a-13)*.08
      let x=(a+.5)*tile, y=(i+1)*tile-2
      for(let j=0;j<6;j++){
        const u=(j+.5)/6, angle=bend*(.15+.88*u)
        const dx=sin(angle),dy=cos(angle)
        const light=clamp(i/(tones-1)+.38*(u-.5)+.12*(dx-.5*bend))
        const k=min(3,floor(light*4))
        const rgb=colors[k].map((v,c)=>round((v+(colors[k+1][c]-v)*(4*light-k))*(1-night)+(24+145*light)*night))
        pen.fillStyle='rgb('+rgb.join(',')+')'
        pen.setTransform(dy,dx,-dx,dy,x+dx*3,y-dy*3)
        pen.fillText(glyphs[j],0,0)
        x+=dx*6
        y-=dy*6
      }
    }

  }
  function seedGrass(){
    const W=cols*scaleX, H=rows*scaleY
    const count=ceil(min(2800,canvas.clientWidth*1.7))
    blades=Array.from({length:count},(_,i)=>{
      const depth=hash(i+256), x=(hash(i+920)-.5)*(W+7)
      const y=ground(x,H)+depth*H*.145+hash(i+32)*.8
      const length=(1.65+hash(i+100)*3.6)*(1+depth*.37)
      return {x,y,length,depth,lean:hash(i+33)-.5,style:i%4,flower:i%13===0 && depth<.43}
    }).sort((a,b)=>a.y-b.y)
  }
  const ground=(x,H)=>H*.355+1.25*sin(x*.1)+.4*cos(x*.52)
  function meadow(t){
    const W=cols*scaleX,H=rows*scaleY, unit=w/scaleX
    ctx.save()
    ctx.scale(unit,unit)
    ctx.translate(W/2,H/2)
    const shade=ctx.createLinearGradient(0,H*.29,0,H*.48)
    shade.addColorStop(0,'transparent')
    shade.addColorStop(.55,'rgba(28,43,22,'+(.84-.28*night)+')')
    shade.addColorStop(1,'rgba(23,33,20,.92)')
    ctx.fillStyle=shade
    ctx.fillRect(-W/2,H*.29,W,H*.23)
    ctx.resetTransform()
    const flowers=[]
    for(const {x,y,length,depth,lean,style,flower} of blades){
      // A moving front crosses the slope. The finer eddies break up its edge.
      const phase=x*.265+y*.5-2.25*t+1.24*sin(.14*x-.62*t)+.55*sin(.63*y+.4*t)
      const crest=(.5+.5*cos(phase))**3
      const breeze=.16*sin(phase*.62)+.11*sin(2.3*t+x*.86+y*.38)
      const push=gust(x,y-length*.56,.22*(1-depth),t)
      const bend=.19+lean*.57+breeze+crest*.92+push*1.35
      const sun=.45+.2*sin(.18*x+.49*y-.49*t+sin(.27*x))+.26*crest+.09*cos(phase*2)+.16*lean
      const orientation = min(angles-1,max(0,round((bend+lean*.2)/.08)+13))
      const light = clamp(sun-.16+.15*sin(bend)-.13*depth)
      const span = length*unit*1.5
      let px=(x+W/2)*unit, py=(y+H/2)*unit
      ctx.drawImage(strokes,orientation*tile,round(light*(tones-1))*tile,tile,tile,
        px-span/2,py-span*52/54,span,span)
      if(flower && night<1){
        for(let j=0;j<6;j++){
          const angle=(orientation-13)*.08*(.15+.88*(j+.5)/6)
          px+=sin(angle)*span/9
          py-=cos(angle)*span/9
        }
        flowers.push({px,py,style})
      }
    }
    ctx.globalAlpha=1-night
    ctx.font='bold '+round(h*1.48)+'px monospace'
    for(const {px,py,style} of flowers){
      ctx.fillStyle=['#b05848','#d4ac3e','#88658b','#fff4d0'][style]
      ctx.fillText('*',px,py)
    }
    ctx.restore()
  }
  function landscape(t) {
    const W = cols*scaleX, H = rows*scaleY
    g.setTransform(2/scaleX,0,0,2/scaleY,cols,rows)
    g.fillStyle = '#000'
    g.fillRect(-W,-H,W*2,H*2)
    // A travelling impulse with a soft recoil, sampled in scene coordinates.
    // Compact support: a wave cannot move samples outside its layer's radius.
    while (gusts.length && t-gusts[0].time > 2.6) gusts.shift()

    const wind = x => sin(.95*t+x*.12)+.42*sin(1.7*t+x*.25)
    // Red encodes light, blue labels the material for the glyph palette.
    const grey = (n,id=2) => 'rgb('+round(n)+ ' '+((id===6||id===7)?255:0)+' '+id*28+')'
    // Moon and thin banks of drifting mist
    const sunX = W*.36, sunY = -H*.295
    oval(sunX,sunY,6,6)
    fill(grey(228,0))
    for(let i=0;i<19;i++){
      const x = ((t*.75+i*31)%(W+36))-W/2-18
      const y = sunY+4+sin(i*8)*4+(i>=8?hash(i)*H*.19:0), push = gust(x,y,1)
      oval(x+push*4,y-abs(push)*1.3,8+5*hash(i)+abs(push)*2,.44)
      g.globalAlpha = i<8 ? 1 : night
      fill(grey(104,1))
      g.globalAlpha = 1
    }
    function ridge(x,k) {
      return H*(.014+k*.063) + 3.6*sin(x*.093+2*k)+2*sin(x*.22+k)+.6*sin(x*.63+2*k)+.3*cos(x*1.9)
    }
    for(let k=0;k<2;k++){
      const shade = g.createLinearGradient(0,H*(.014+k*.063)-4,0,H*(.014+k*.063)+7)
      shade.addColorStop(0,grey(k?116:86))
      shade.addColorStop(1,grey(0))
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
    const size = min(1.22,H/51,W/76)
    const base = -W/2+max(W*.065,6*size), rootY = ground(base,H)+1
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
    fill(grey(237,3))
    const boughs = [[2,-12,-14,-15,8],[3,-15,16,-12,8],[6,-20,21,-19,8],[5,-19,-7,-22,9],[5,-24,14,-25,7],[6,-26,1,-27,6],[7,-28,9,-31,7]]
    boughs.forEach(([x,y,a,b,r],j)=>{
      const push = gust(base+a*size,rootY+b*size,.5)
      const sway = wind(a+j)*.65 + push*2.4
      a += sway
      b += sway*.23 - abs(push)*1.3
      g.beginPath()
      g.moveTo(x,y)
      g.quadraticCurveTo((a+x)/2,y+1,a,b)
      line(grey(201,3),1.1)
      for(let n=0;n<42;n++){
        const id = j*53+n, u = hash(id)*2-1
        const flutter = gust(base+(a+r*u)*size,rootY+b*size,.5)
        const px = a+r*u+flutter*(1.25+sin(n+t*7)*.65), py = b+2*u*u-3*hash(id+434)+.3*wind(px)
        if(n%6===0){
          g.beginPath(); g.moveTo(a,b+1); g.lineTo(px,py); line(grey(148,3),.55)
        }
        oval(px,py,1.1+hash(id+591)*1.65,.55+hash(id+761)*.84)
        fill(grey(108+hash(id+249)*145,hash(id+91)>.64?5:4))
      }
    })
    g.restore()
    for(let i=0;i<22;i++){
      const x = ((t*2.2+hash(i+54)*W)%W)-W/2
      const y = ((t*.85+hash(i+68)*H)%H)-H/2+sin(i+t)*.7
      const push = gust(x,y,.35)
      oval(x+push*5,y-abs(push)*2,.68,.36); fill(grey(188,8))
    }
    return g.getImageData(0,0,fieldCanvas.width,fieldCanvas.height).data
  }
  let elapsed = 0, last = 0, frame, visible = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let running = !reduced.matches
  const cursor = {x: 0, y: 0, time: -10}
  const gusts = []
  function accents(t) {
    const W=cols*scaleX, H=rows*scaleY
    ctx.save()
    ctx.scale(w/scaleX,h/scaleY)
    ctx.translate(W/2,H/2)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='bold 1.15px monospace'
    if(night>.01){
      ctx.fillStyle='#ffffff'
      for(let i=0;i<W*1.12;i++){
        const x=(hash(i+411)-.5)*W, y=H*(hash(i+721)*.38-.47)
        if(hypot(x-W*.36,y+H*.295)<6.5) continue
        ctx.globalAlpha=night*(.57+.32*sin(t*1.6+i))
        ctx.fillText(i%8?'.':'+',x,y)
      }
      for(let i=0;i<W*.32;i++){
        const u=(hash(i+901)+t*(.048+.032*hash(i)))%1
        const x=W*(hash(i+321)-.5)+2*sin(.9*t+i)+sin(t*1.57+i)
        const y=H*(.38-u*(.24+.25*hash(i+76)))+.7*cos(t+i)
        ctx.globalAlpha=night*sin(Math.PI*u)*(.66+.34*sin(t*3+i))
        const light=ctx.createRadialGradient(x,y,0,x,y,1.55)
        light.addColorStop(0,'#ffffff')
        light.addColorStop(.22,'#ffffff99')
        light.addColorStop(1,'#ffffff00')
        ctx.fillStyle=light
        ctx.fillRect(x-1.55,y-1.55,3.1,3.1)
        ctx.fillStyle='#ffffff'
        ctx.fillText('*',x,y)
      }
    }
    ctx.restore()
  }
  function draw(dt = 0) {
    // Each character follows its target with a frame-rate independent response.
    const response = dt ? 1 - exp(-dt / .085) : 1
    if (!cells.length) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    updateSky()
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
      const material = min(8,round((field[p+2]+field[p+6]+field[q+2]+field[q+6])/112))
      const srcY = h*material
      const density = level * (ramp.length - 1)
      const index = floor(density)
      const mix = density - index
      const alpha = Math.sqrt(level)
      ctx.globalAlpha = alpha * (1 - mix)
      ctx.drawImage(atlas, index * w, srcY, w, h, left, top, w, h)
      if (mix > 0) {
        ctx.globalAlpha = alpha * mix
        ctx.drawImage(atlas, (index + 1) * w, srcY, w, h, left, top, w, h)
      }
    })
    ctx.globalAlpha = 1
    meadow(elapsed)
    accents(elapsed)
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
    seedGrass()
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
  document.addEventListener('skychange',()=>{if(!running) draw()})
  let resizeFrame
  const scheduleRebuild = () => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(rebuild)
  }
  new ResizeObserver(scheduleRebuild).observe(stage)
  rebuild()
  sync()
})()
