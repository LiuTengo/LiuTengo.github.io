// The glass is a fixed-resolution LED panel: scenes supply intensity, not RGB.
(() => {
  const canvas = document.querySelector('.display canvas')
  const ctx = canvas.getContext('2d', {alpha: false})
  if (!ctx) return
  const {sin, cos, sqrt, abs, hypot, max, min, exp, floor, round} = Math
  const clamp = n => min(1, max(0, n))
  const hash = n => { const s = sin(n * 12.9898 + 78.233) * 43758.545; return s - floor(s) }
  const cols = 81, rows = 45, pitch = 12
  canvas.width = cols * pitch
  canvas.height = rows * pitch
  const grid = document.createElement('canvas')
  grid.width = canvas.width
  grid.height = canvas.height
  const base = grid.getContext('2d')
  base.fillStyle = '#0b0e10'
  base.fillRect(0, 0, grid.width, grid.height)
  const lamp = new Path2D()
  lamp.roundRect(1.25, 1.25, 9.5, 9.5, 2.1)
  const cells = Array.from({length: cols * rows}, (_, i) => {
    const x = i % cols, y = floor(i / cols), noise = hash(i)
    base.setTransform(1, 0, 0, 1, x * pitch, y * pitch)
    base.globalAlpha = 0.56 + noise * .28
    base.fillStyle = '#202427'
    base.fill(lamp)
    return {x: x - 40, y: y - 22, noise, left: x * pitch, top: y * pitch}
  })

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
    const u = abs(x), blink = t%4.5 > 4.23
    if (u > 25) return sky(x,y,t,noise)
    const head = (u/20)**2 + ((y-2)/15)**2 < 1 || (u > 5 && u < 18 && y >= -18+abs(u-16)*.95 && y < 0)
    const eye = (u-9)**2 + y*y
    const mouth = (u < 4 && y === 5+min(u,2)) || (u === 4 && y===6)
    const whiskers = u > 14 && u < 24 && (y === 4 || y === 7+round((u-16)*.22))
    if (whiskers) return head ? 0 : .9
    if (!head) return 0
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
  let scene = 0, elapsed = 0, last = 0, frame, visible = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = reduced.matches
  const pause = document.querySelector('#pause')
  const cursor = {x: 0, y: 0, time: -10}
  const impulse = {x: 0, y: 0, time: -10}
  // One pixel per lamp for the diffuse halo, so bloom doesn't need a blur per LED.
  const bloom = document.createElement('canvas')
  bloom.width = cols
  bloom.height = rows
  const glow = bloom.getContext('2d')
  const pixels = glow.createImageData(cols, rows)
  for (let i=0; i<cells.length; i++) pixels.data.set([206,236,244,0], i*4)
  function draw() {
    ctx.drawImage(grid, 0, 0)
    ctx.fillStyle = '#eeffff'
    const render = scenes[scene][1]
    const age = elapsed - cursor.time, burstAge = elapsed - impulse.time
    cells.forEach(({x, y, left, top, noise}, i) => {
      let value = render(x, y, elapsed, noise)
      if (age < 1.2) {
        const distance = hypot(x-cursor.x,y-cursor.y)
        value += max(0, 1-abs(distance-9*age)*.4) * (.65-.54*age)
      }
      if (burstAge >= 0 && burstAge < 1.6) {
        const distance = hypot(x-impulse.x,y-impulse.y)
        value += max(0, 1-abs(distance-19*burstAge)*.48) * (.94-.55*burstAge)
      }
      const level = clamp(value)
      if (level > .025) {
        ctx.setTransform(1, 0, 0, 1, left, top)
        ctx.globalAlpha = level
        ctx.fill(lamp)
      }
      pixels.data[i*4+3] = round(level*255)
    })
    glow.putImageData(pixels, 0, 0)
    ctx.resetTransform()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = .41
    ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height)
    ctx.globalAlpha = .33
    ctx.filter = 'blur(15px)'
    ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height)
    ctx.filter = 'none'
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }
  function tick(now) {
    if (now - last >= 55) {
      elapsed += min(.1, (now-last)/1000)
      last = now
      draw()
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    pause.classList.toggle('paused', paused)
    pause.title = paused ? '播放动画' : '暂停动画'
    pause.setAttribute('aria-label', pause.title)
    if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick)
  }
  document.querySelectorAll('[data-step]').forEach(button => button.onclick = () => {
    scene = (scene + Number(button.dataset.step) + scenes.length) % scenes.length
    document.querySelector('.counter b').textContent = String(scene + 1).padStart(2,'0')
    canvas.setAttribute('aria-label', `点阵动画：${scenes[scene][0]}`)
    cursor.time = -10
    impulse.time = -10
    elapsed = 0
    draw()
  })
  canvas.addEventListener('pointermove', event => {
    if (paused || event.pointerType === 'touch') return
    cursor.x = (event.offsetX / canvas.clientWidth - .5)*cols
    cursor.y = (event.offsetY / canvas.clientHeight - .5)*rows
    cursor.time = elapsed
  })
  // A press launches a brighter ring through the LEDs, on touch screens too.
  canvas.addEventListener('pointerdown', event => {
    if (paused) return
    const rect = canvas.getBoundingClientRect()
    impulse.x = ((event.clientX - rect.left) / rect.width - .5)*cols
    impulse.y = ((event.clientY - rect.top) / rect.height - .5)*rows
    impulse.time = elapsed
    cursor.x = impulse.x
    cursor.y = impulse.y
    cursor.time = elapsed
  })
  pause.onclick = () => { paused = !paused; sync() }
  reduced.onchange = () => { paused = reduced.matches; sync() }
  document.addEventListener('visibilitychange', sync)
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() }).observe(canvas)
  draw()
  sync()
})()

