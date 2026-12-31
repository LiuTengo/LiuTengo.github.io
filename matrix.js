// A full-bleed adaptive light field. The solid atmosphere sits behind the canvas;
// this layer only draws lamps, so the matrix can extend right to the viewport edges.
(() => {
  const canvas = document.querySelector('.display canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const {sin, cos, sqrt, abs, hypot, max, min, exp, floor, round, ceil} = Math
  const clamp = n => min(1, max(0, n))
  const hash = n => { const s = sin(n * 12.9898 + 78.233) * 43758.545; return s - floor(s) }
  const root = document.documentElement
  const stage = canvas.parentElement
  const palettes = {
    light: {lit: '#ff5415', ember: '#25272a', emberAlpha: [.1, .17], bloom: [255, 104, 54], halo: [.5, .34]},
    dark: {lit: '#eeffff', ember: '#e8f5fa', emberAlpha: [.035, .075], bloom: [206, 236, 244], halo: [.41, .33]}
  }
  const getPalette = () => palettes[root.dataset.mode === 'dark' ? 'dark' : 'light']
  let palette = getPalette()
  let cols = 1, rows = 1, scale = 1, pitch = 12, cells = []
  let lamp, ember, grid, base, bloom, glow, pixels, levels, halo
  const haze = document.createElement("canvas")
  function paintBase() {
    if (!base) return
    base.clearRect(0, 0, grid.width, grid.height)
    base.fillStyle = palette.ember
    for (const {left, top, noise} of cells) {
      base.setTransform(1, 0, 0, 1, left, top)
      base.globalAlpha = palette.emberAlpha[0] + noise * (palette.emberAlpha[1] - palette.emberAlpha[0])
      base.fill(ember)
    }
    base.setTransform(1, 0, 0, 1, 0, 0)
    base.globalAlpha = 1
  }

  const stars = [[-32,-10,3],[-17,-16,2],[30,7,3],[18,15,2],[11,-19,1],[-34,17,1]]
  function sky(x, y, t, noise) {
    let light = noise > .972 ? (.16 + .78 * hash(noise)) * (.65 + .35 * sin(t * 2 + noise * 800)) : 0
    for (const [a, b, r] of stars) {
      const dx = abs(x-a), dy = abs(y-b)
      if (dx > r || dy > r) continue
      const dist = dx + dy + (dx && dy ? 1 : 0)
      const twinkle = .65 + .35 * sin(t * 2.5 + a)
      light = max(light, clamp(1.5 - dist / r * 1.2) * (dist ? twinkle : 1))
    }
    return light
  }

  // Rotate into the planet's equatorial plane. Draw the far half of the rings
  // behind the sphere, then cut a narrow shadow along their near edge.
  function orbit(x, y, t, noise) {
    const a = .36 + .025 * sin(t * .5)
    const u = x*cos(a) - y*sin(a), v = x*sin(a) + y*cos(a)
    const d = hypot(u,v), r = 14.1
    const ring = hypot(u, v * 4.55)
    if (d < r && !(v > 0 && ring > 18 && ring < 34)) {
      const z = sqrt(r*r-d*d)
      const lat = v - .22*z
      const diffuse = clamp((.68*z - .65*u - .48*v)/r)
      const bands = .77 + .12*sin(1.2*lat) + .08*cos(2.9*lat + t*.5) + .07*sin(.5*lat)
      const rim = clamp(d - r + 1.25)
      return max(rim*.72, .055 + diffuse * bands + (noise-.44)*.18)
    }
    if (ring > 19 && ring < 33) {
      const light = ring < 23 ? .45 : ring < 28.6 ? 1 : ring < 30.4 ? .07 : .77
      return light * (.83 + noise*.22 + .16*cos(u*.3 - t*1.8))
    }
    return d < r ? 0 : sky(x,y,t,noise)
  }

  function alpine(x, y, t, noise) {
    const moon = hypot(x+13, y+10)
    if (moon < 6.4) return .95 + noise*.07
    const ridge = 4 + sin(x*.28)*2 - max(0, 12-abs(x-12)*.74, 10-abs(x+31)*.8, 9-abs(x-31)*.63) + sin(x*1.7)
    const near = 13 - abs(x+6)*.25 + 1.4*sin(x*.4) + .8*cos(x*1.3)
    if (y < ridge && y < near) return sky(x,y,t,noise) + exp(-.42*(moon-6))*.2
    if (y >= 14 && abs(x+10) < 32-(y-14)*1.4) {
      return (.18 + exp(-abs(x+13)*.12)) * clamp(.2 + .7*sin(x*.32+y*15+t*1.8)+noise*.42)
    }
    if (y >= near) return y-near < 1 ? .35 : noise*.04
    const snow = max(0, 1 - (y-ridge)*.11)
    return (.16 + .84*clamp(sin(x*1.4-y*1.2) + noise*.8)) * snow
  }

  function cat(x, y, t, noise) {
    let u = abs(x)
    const blink = t%4.5 > 4.23
    if (u > 25) return sky(x,y,t,noise)
    const head = (u/20)**2 + ((y-2)/15)**2 < 1 || (u > 5 && u < 18 && y >= -18+abs(u-16)*.95 && y < 0)
    const eye = (u-9)**2 + y*y
    u = round(u)
    y = round(y)
    const mouth = (u < 4 && y === 5+min(u,2)) || (u === 4 && y===6)
    const whiskers = u > 14 && u < 24 && (y === 4 || y === 7+round((u-16)*.22))
    if (whiskers) return head ? 0 : .9
    if (!head) return sky(x,y,t,noise)
    if (u < 2 && y===4 || mouth || (blink ? abs(u-9)<4 && y===1 : eye < 14)) {
      return !blink && u===8 && y===-1 ? 1 : 0
    }
    if (y < -7 && u>5 && u<14 && y<-7-abs(u-10)*.9) return .52
    return .82 + noise*.15 + .08*sin(x*.2+t)
  }

  function wave(x, y, t) {
    let light = 0
    for (let i=0; i<9; i++) {
      const h = 11*sin(.094*x + t + i*.24) + 6*cos(.16*x - t*.65 + i*.13)
      light = max(light, (1 - abs(y-h)*.81) * (1 - .097*i))
    }
    return light
  }

  const scenes = [['星环', orbit], ['月下山谷', alpine], ['眨眼小猫', cat], ['波形', wave]]
  const SCENE_HOLD = 6.2, SCENE_FADE = 3.2
  let scene = 0, outgoing = -1, fade = 1, nextSwitch = SCENE_HOLD
  let elapsed = 0, last = 0, frame, visible = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let running = !reduced.matches
  const cursor = {x: 0, y: 0, time: -10}
  const impulse = {x: 0, y: 0, time: -10}
  function paintBloom() {
    if (!pixels) return
    for (let i = 0; i < cells.length; i++) pixels.data.set([...palette.bloom, 0], i * 4)
  }
  function draw(dt = 0) {
    // Each stationary lamp follows its target with a frame-rate independent response.
    const response = dt ? 1 - exp(-dt / .085) : 1
    if (!cells.length) return
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.filter = 'none'
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(grid, 0, 0)
    ctx.fillStyle = palette.lit
    const render = scenes[scene][1], previous = outgoing >= 0 ? scenes[outgoing][1] : null
    const mix = outgoing >= 0 ? clamp(fade / SCENE_FADE) : 1, eased = mix ** 3 * (10 + mix * (6 * mix - 15))
    const age = elapsed - cursor.time, burstAge = elapsed - impulse.time
    cells.forEach(({x, y, left, top, noise}, i) => {
      let value = clamp(render(x, y, elapsed, noise))
      if (previous) value = clamp(previous(x, y, elapsed, noise)) * (1 - eased) + value * eased
      if (age < 1.2) {
        const distance = hypot(x-cursor.x,y-cursor.y)
        value += max(0, 1-abs(distance-9*age)*.4) * (.65-.54*age)
      }
      if (burstAge >= 0 && burstAge < 1.6) {
        const distance = hypot(x-impulse.x,y-impulse.y)
        value += max(0, 1-abs(distance-19*burstAge)*.48) * (.94-.55*burstAge)
      }
      const level = levels[i] += (clamp(value) - levels[i]) * response
      if (level > .004) {
        ctx.setTransform(1, 0, 0, 1, left, top)
        ctx.globalAlpha = level
        ctx.fill(lamp)
      }
      pixels.data[i * 4 + 3] = round(level * 255)
    })
    glow.putImageData(pixels, 0, 0)
    ctx.resetTransform()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = palette.halo[0]
    ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height)
    ctx.globalAlpha = palette.halo[1]
    // Blur the intensity texture before enlarging it to screen size.
    halo.clearRect(0, 0, cols, rows)
    halo.drawImage(bloom, 0, 0)
    ctx.drawImage(haze, 0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }
  // Build enough lamps to cover the live hero at every aspect ratio. Art coordinates stay
  // centred and constant-sized while extra space becomes more star field around them.
  function rebuild() {
    const rect = stage.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return
    const scenePitch = min(16, rect.width / 72, rect.height / 48)
    pitch = max(3, scenePitch * .6)
    scale = pitch / scenePitch
    cols = max(1, ceil(rect.width / pitch))
    rows = max(1, ceil(rect.height / pitch))
    const width = round(cols * pitch), height = round(rows * pitch)
    const dx = width / cols, dy = height / rows, unit = min(dx, dy)
    canvas.width = width
    canvas.height = height
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    grid = document.createElement('canvas')
    grid.width = width
    grid.height = height
    base = grid.getContext('2d')
    lamp = new Path2D()
    lamp.roundRect(dx * .18, dy * .18, dx * .64, dy * .64, unit * .175)
    ember = new Path2D()
    ember.roundRect(dx * .4, dy * .4, dx * .2, dy * .2, unit * .08)
    cells = Array.from({length: cols * rows}, (_, i) => {
      const col = i % cols, row = floor(i / cols)
      return {x: (col - (cols - 1) / 2) * scale, y: (row - (rows - 1) / 2) * scale, noise: hash(i), left: col * dx, top: row * dy}
    })
    bloom = document.createElement('canvas')
    levels = new Float32Array(cells.length)
    haze.width = cols
    haze.height = rows
    halo = haze.getContext('2d')
    halo.filter = 'blur(' + 15 / pitch + 'px)'
    bloom.width = cols
    bloom.height = rows
    glow = bloom.getContext('2d')
    pixels = glow.createImageData(cols, rows)
    cursor.time = -10
    impulse.time = -10
    paintBase()
    paintBloom()
    draw()
  }
  // Keep native scroll and let the light field ease back to horizontal.
  let lastY = scrollY, tiltTime = 0, tilt = 0
  function updateTilt(now) {
    const y = scrollY, dt = min(80, max(1, now - tiltTime))
    const speed = (y - lastY) / dt
    lastY = y
    tiltTime = now
    if (!speed && !tilt) return
    const target = -3 * Math.tanh(speed / 1.6)
    tilt += (target - tilt) * (1 - exp(-dt / (speed ? 75 : 170)))
    if (!speed && abs(tilt) < .01) tilt = 0
    stage.style.transform = tilt ? 'perspective(1500px) rotateX(' + tilt.toFixed(3) + 'deg)' : ''
  }
  function tick(now) {
    updateTilt(now)
    if (now - last >= 15) {
      const dt = min(.1, (now-last)/1000)
      elapsed += dt
      last = now
      if (outgoing < 0 && elapsed >= nextSwitch) {
        outgoing = scene
        scene = (scene + 1) % scenes.length
        fade = 0
        nextSwitch = elapsed + SCENE_HOLD
        canvas.setAttribute('aria-label', `点阵动画：${scenes[scene][0]}`)
      }
      if (outgoing >= 0 && (fade += dt) >= SCENE_FADE) { outgoing = -1; fade = 1 }
      draw(dt)
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    lastY = scrollY
    tiltTime = last = performance.now()
    tilt = 0
    stage.style.transform = ""
    if (visible && running && !document.hidden) frame = requestAnimationFrame(tick)
  }
  canvas.addEventListener('pointermove', event => {
    if (!running || event.pointerType === 'touch') return
    cursor.x = (event.offsetX / canvas.clientWidth - .5) * cols * scale
    cursor.y = (event.offsetY / canvas.clientHeight - .5) * rows * scale
    cursor.time = elapsed
  })
  // A press launches a brighter ring through the lamps, on touch screens too.
  canvas.addEventListener('pointerdown', event => {
    if (!running) return
    const rect = canvas.getBoundingClientRect()
    impulse.x = ((event.clientX - rect.left) / rect.width - .5) * cols * scale
    impulse.y = ((event.clientY - rect.top) / rect.height - .5) * rows * scale
    impulse.time = elapsed
    cursor.x = impulse.x
    cursor.y = impulse.y
    cursor.time = elapsed
  })
  reduced.onchange = () => {
    running = !reduced.matches
    if (!running) { outgoing = -1; fade = 1; nextSwitch = elapsed + SCENE_HOLD; draw() }
    sync()
  }
  document.addEventListener('visibilitychange', sync)
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() }).observe(canvas)
  new MutationObserver(() => {
    const next = getPalette()
    if (next === palette) return
    palette = next
    paintBase()
    paintBloom()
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
