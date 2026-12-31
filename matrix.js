// Fixed ASCII grid with a cached glyph atlas.
(() => {
  const canvas = document.querySelector('.display canvas')
  // One instanced draw per sheet. The 2D fallback uses the same glyphs and positions.
  function renderer(surface) {
    const gl = surface.getContext('webgl2',{antialias:false,depth:false,stencil:false})
    if (!gl) {
      const pen=surface.getContext('2d')
      return {
        start(){pen.clearRect(0,0,surface.width,surface.height)},
        add(sheet,sx,sy,sw,sh,x,y,width,height,alpha=1){
          pen.globalAlpha=alpha
          pen.drawImage(sheet,sx,sy,sw,sh,x,y,width,height)
        },
        end(){}, invalidate(){}
      }
    }
    const program=gl.createProgram()
    function shader(kind,source){
      const sh=gl.createShader(kind)
      gl.shaderSource(sh,source)
      gl.compileShader(sh)
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
      gl.attachShader(program,sh)
      gl.deleteShader(sh)
    }
    shader(gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec4 rect;
      layout(location=1) in vec4 crop;
      layout(location=2) in float opacity;
      uniform vec2 viewport, sheetSize;
      uniform vec3 lighting;
      out float blendTint;
      out vec2 uv;
      out float fade;
      void main(){
        vec2 p=vec2(gl_VertexID & 1, gl_VertexID >> 1);
        gl_Position=vec4((rect.xy+p*rect.zw)/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        uv=(crop.xy+p*crop.zw)/sheetSize;
        fade=opacity;
        blendTint=lighting.x<0. ? 0. : (crop.y==0. ? lighting.y : lighting.z);
      }`)
    shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      in vec2 uv;
      in float fade;
      in float blendTint;
      uniform sampler2D sheet;
      out vec4 color;
      void main(){
        vec4 base=texture(sheet,uv);
        if(blendTint>0.) base=mix(base,texture(sheet,uv+vec2(0.,.5)),blendTint);
        color=base*fade;
      }`)
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const viewport=gl.getUniformLocation(program,'viewport')
    const sheetSize=gl.getUniformLocation(program,'sheetSize')
    const lighting=gl.getUniformLocation(program,'lighting')
    const textures=new Map(), dirty=new Set()
    const data=new Float32Array(32768*9)
    const buffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.STREAM_DRAW)
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,i===2?1:4,gl.FLOAT,false,36,i*16)
      gl.vertexAttribDivisor(i,1)
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
    let current, offset=0
    function flush(){
      if(!offset) return
      if(!textures.has(current)){
        textures.set(current,gl.createTexture())
        dirty.add(current)
      }
      gl.bindTexture(gl.TEXTURE_2D,textures.get(current))
      if(dirty.delete(current)){
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,current)
      }
      if(current===atlas) gl.uniform3f(lighting,1,Math.sqrt(night),night**2.6)
      else if(current===strokes) gl.uniform3f(lighting,1,night,night)
      else gl.uniform3f(lighting,-1,0,0)
      gl.uniform2f(sheetSize,current.width,current.height)
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,offset)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,offset/9)
      offset=0
    }
    return {
      dual:true,
      start(){
        gl.viewport(0,0,surface.width,surface.height)
        gl.uniform2f(viewport,surface.width,surface.height)
        gl.clear(gl.COLOR_BUFFER_BIT)
      },
      add(sheet,sx,sy,sw,sh,x,y,width,height,alpha=1){
        if(current!==sheet || offset===data.length){flush();current=sheet}
        data[offset++]=x;data[offset++]=y;data[offset++]=width;data[offset++]=height
        data[offset++]=sx;data[offset++]=sy;data[offset++]=sw;data[offset++]=sh
        data[offset++]=alpha
      },
      end:flush, invalidate(sheet){dirty.add(sheet)}
    }
  }
  let batch=renderer(canvas)
  canvas.addEventListener('webglcontextlost',event=>event.preventDefault())
  canvas.addEventListener('webglcontextrestored',()=>{batch=renderer(canvas);rebuild()})
  const extras=document.createElement('canvas')
  function paintExtras(){
    extras.width=9*64
    extras.height=64
    const pen=extras.getContext('2d')
    pen.font='bold 56px monospace'
    pen.textAlign='center'
    pen.textBaseline='middle'
    pen.fillStyle='#fff'
    pen.fillText('.',288,32)
    pen.fillText('+',352,32)
    // Bake four wing positions into the spare tiles beside the stars.
    for(let i=0;i<4;i++){
      pen.save()
      pen.translate(i*64+32,32)
      const halo=pen.createRadialGradient(0,5,0,0,5,26)
      halo.addColorStop(0,'#ffffffbb')
      halo.addColorStop(.38,'#ffffff45')
      halo.addColorStop(1,'#ffffff00')
      pen.fillStyle=halo
      pen.fillRect(-30,-26,60,58)
      pen.fillStyle='#fff'
      pen.font='bold 21px monospace'
      pen.fillText('o',0,6)
      pen.fillText(':',0,-6)
      pen.globalAlpha=.74
      for(const side of [-1,1]){
        pen.save()
        pen.rotate(side*(.38+i*.29))
        pen.fillText('i',0,-12)
        pen.restore()
      }
      pen.restore()
    }
    const shade=pen.createLinearGradient(0,0,0,64)
    shade.addColorStop(0,'rgba(28,43,22,0)')
    shade.addColorStop(.55,'rgba(28,43,22,.84)')
    shade.addColorStop(1,'rgba(23,33,20,.92)')
    pen.fillStyle=shade
    pen.fillRect(448,0,64,64)
    pen.font='bold 48px monospace'
    pen.fillStyle='#fff'
    pen.fillText('|',544,32)
    // Filter the narrow vertical stroke before minification to avoid striping.
    pen.filter='blur(2.8px)'
    pen.fillText('|',544,32)
    pen.filter='none'
  }
  paintExtras()


  const {sin, cos, sqrt, abs, hypot, max, min, exp, floor, round, ceil} = Math
  const clamp = n => min(1, max(0, n))
  const hash = n => { const s = sin(n * 12.9898 + 78.233) * 43758.545; return s - floor(s) }
  const root = document.documentElement
  const stage = canvas.parentElement
  const bearings = 32, stamp = 32
  const atlas = document.createElement('canvas')
  let cols, rows, scaleX, scaleY, w, h, levels, cells = []
  const day = ['#c28b32','#657458','#677969','#271e15','#0c221a','#274529','#152414','#526e2e','#967f33','#53412a','#8a734b','#392b20']
  const evening = ['#f2f2f2','#adadad','#787878','#565656','#424242','#6e6e6e','#979797','#858585','#ddd','#606060','#838383','#494949'].map(c=>c.length===4?c+c.slice(1):c)
  let night = 0, tint = -1
  function updateSky() {
    night = Number(root.style.getPropertyValue('--night')) || 0
    if(batch.dual || night === tint) return
    tint = night
    paintAtlas()
  }
  function paintAtlas() {
    if(batch.dual || strokes.dataset.tint !== String(round(night*10))){
      strokes.dataset.tint=String(round(night*10))
      tintStrokes()
    }
    batch.invalidate(atlas)
    atlas.width = stamp*bearings
    atlas.height = stamp*day.length*(batch.dual?2:1)
    const ink = atlas.getContext('2d')
    ink.textAlign = 'center'
    ink.textBaseline = 'middle'
    // Keep silhouettes dark against the fading sky until dusk.
    for(let pass=0;pass<(batch.dual?2:1);pass++) day.forEach((color,row)=>{
      const blend = batch.dual ? pass : row === 0 ? Math.sqrt(night) : night**2.6
      const rgb = [1,3,5].map(i=>round(parseInt(color.slice(i,i+2),16)*(1-blend)+parseInt(evening[row].slice(i,i+2),16)*blend))
      ink.fillStyle = 'rgb('+rgb.join(',')+')'
      for(let i=0;i<bearings;i++){
        const angle=i*Math.PI*2/bearings
        ink.setTransform(cos(angle),sin(angle),-sin(angle),cos(angle),(i+.5)*stamp,(pass*day.length+row+.5)*stamp)
        ink.font='bold 19px Consolas, monospace'
        if(row===0){
          // Stagger short strokes across the disc without a radial direction.
          ink.font='bold 16px Consolas, monospace'
          ink.fillText('=:',-1,-4)
          ink.fillText('+-',2,5)
        } else if(row===3 || row>=9){
          ink.font='bold 17px Consolas, monospace'
          const marks={3:['!', 'l', ':'],9:['i',';',','],10:[':',"'",'.'],11:['l','!', 'i']}[row]
          ink.fillText(marks[0],-3,-3)
          ink.rotate(row===11 ? -.26 : .21)
          ink.fillText(marks[1],3,2)
          ink.fillText(marks[2],-4,7)
          ink.rotate(-.32)
          ink.fillText(row===10?'i':'!',6,-4)
          ink.fillText(row===9?':':'l',-7,1)
          ink.fillText(row===10?'.':';',1,-6)
        } else if(row===4 || row===5 || row===7){
          // Three needles spreading from a common twig.
          ink.font='bold 16px Consolas, monospace'
          ink.fillText('|',0,-4)
          ink.fillText('!',-6,2)
          ink.fillText('i',6,2)
          ink.rotate(-.46); ink.fillText('i',-3,0)
          ink.rotate(.92); ink.fillText('!',3,0)
        } else {
          ink.fillText(row===2?'-':row===1?'~':row===8?'*':'|',0,0)
          if(row===2){
            ink.fillText('=',4,5)
            ink.fillText('=',-4,-6)
          }
        }
      }
    })
    // Soften the strokes once at atlas resolution, leaving the live canvas sharp.
    const soft=document.createElement('canvas')
    soft.width=atlas.width
    soft.height=atlas.height
    const brush=soft.getContext('2d')
    brush.filter='blur(1.95px)'
    brush.drawImage(atlas,0,0)
    ink.resetTransform()
    ink.globalCompositeOperation="destination-in"
    ink.globalAlpha=.42
    ink.fillRect(0,0,atlas.width,atlas.height)
    ink.globalCompositeOperation="source-over"
    ink.globalAlpha=1
    ink.drawImage(soft,0,0)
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
    batch.invalidate(strokes)
    strokes.width = tile*(angles+1)
    strokes.height = tile*tones*(batch.dual?2:1)
    const pen=strokes.getContext('2d')
    pen.font='bold 9px Consolas, monospace'
    pen.textAlign='center'
    pen.textBaseline='middle'
    const colors = [[39,55,29],[65,83,37],[105,126,54],[154,171,78],[204,210,126]]
    for(let pass=0;pass<(batch.dual?2:1);pass++) for(let i=0;i<tones;i++) for(let a=0;a<angles;a++){
      const dark=batch.dual?pass:night
      const bend=(a-13)*.08
      let x=(a+.5)*tile, y=(pass*tones+i+1)*tile-2
      for(let j=0;j<6;j++){
        const u=(j+.5)/6, angle=bend*(.15+.88*u)
        const dx=sin(angle),dy=cos(angle)
        const light=clamp(i/(tones-1)+.38*(u-.5)+.12*(dx-.5*bend))
        const k=min(3,floor(light*4))
        const rgb=colors[k].map((v,c)=>round((v+(colors[k+1][c]-v)*(4*light-k))*(1-dark)+(24+145*light)*dark))
        pen.fillStyle='rgb('+rgb.join(',')+')'
        pen.setTransform(dy,dx,-dx,dy,x+dx*3,y-dy*3)
        pen.fillText(glyphs[j],0,0)
        x+=dx*6
        y-=dy*6
      }
    }
    // Petals share the grass sheet and are drawn between successive blades.
    const petals=['#ad6048','#c09c41','#856584','#ede3bb']
    for(let pass=0;pass<(batch.dual?2:1);pass++) for(let style=0;style<4;style++){
      pen.save()
      pen.setTransform(1,0,0,1,(angles+.5)*tile,(pass*tones+style+.5)*tile)
      pen.fillStyle=petals[style]
      pen.font='bold 19px Consolas, monospace'
      for(let n=0;n<5;n++){
        pen.rotate(2*Math.PI/5)
        pen.fillText(n%2?'i':':',0,-9)
      }
      pen.fillStyle='#d7b45e'
      pen.fillText('o',0,0)
      pen.restore()
    }
  }
  function seedGrass(){
    const W=cols*scaleX, H=rows*scaleY
    const count=ceil(min(3900,canvas.clientWidth*2.38))
    blades=Array.from({length:count},(_,i)=>{
      const depth=hash(i+256), x=(hash(i+920)-.5)*(W+7)
      const y=ground(x,H)+depth*H*.145+hash(i+32)*.8
      const length=(2.15+hash(i+100)*3.5)*(1+depth*.37)
      return {x,y,length,depth,brush:0,brushed:-1,lean:hash(i+33)-.5,style:i%4,flower:i%19===0 && depth<.43}
    }).sort((a,b)=>a.y-b.y)
  }
  const ground=(x,H)=>H*.355+1.25*sin(x*.1)+.4*cos(x*.52)
  // Smooth value noise shared by neighbouring plants. The lattice moves with the air.
  const lattice=Float32Array.from({length:4096},(_,i)=>hash(i+556)*2-1)
  function air(x,y){
    const i=floor(x), j=floor(y), u=x-i, v=y-j
    const a=u*u*(3-2*u), b=v*v*(3-2*v), p=(i+j*137)&4095
    return (1-b)*((1-a)*lattice[p]+a*lattice[(p+1)&4095])+
      b*((1-a)*lattice[(p+137)&4095]+a*lattice[(p+138)&4095])
  }
  function meadow(t){
    const W=cols*scaleX,H=rows*scaleY, unit=w/scaleX
    batch.add(extras,449,0,62,64,0,H*.79*unit,W*unit,H*.23*unit,1-night*.24)
    for(const {x,y,length,depth,lean,style,flower,brush,brushed} of blades){
      // A moving front crosses the slope. The finer eddies break up its edge.
      const drift=x-6*t+2*sin(.57*t+y*.23)
      const eddy=air(drift*.072,y*.19+.21*t)
      const front=air(drift*.12+eddy*.93,y*.29+.045*x-.14*t)
      const crest=clamp(.45+.67*front+.39*eddy)
      const breeze=.26*eddy+.21*air(.29*x-1.36*t,.53*y+.23*t)+.09*sin(t*2.1+x*.63+lean*4)
      const push=gust(x,y-length*.56,.22*(1-depth),t)
      const age=t-brushed
      const sweep=age<1 ? brush*exp(-4*age)*cos(6*age) : 0
      const bend=.04+lean*.65+breeze+crest*.89+push*1.35+sweep
      const sun=.51+.17*air(x*.08-.24*t,y*.22+eddy)+.17*crest+.11*front+.18*lean
      const orientation = min(angles-1,max(0,round((bend+lean*.2)/.08)+13))
      const light = clamp(sun-.16+.15*sin(bend)-.13*depth)
      const span = length*unit*1.5
      let px=(x+W/2)*unit, py=(y+H/2)*unit
      batch.add(strokes,orientation*tile,round(light*(tones-1))*tile,tile,tile,
        px-span/2,py-span*52/54,span,span)
      if(flower && night<1){
        for(let j=0;j<6;j++){
          const angle=(orientation-13)*.08*(.15+.88*(j+.5)/6)
          px+=sin(angle)*span/9
          py-=cos(angle)*span/9
        }
        const size=min(h*3.15,span*.31)
        batch.add(strokes,angles*tile,style*tile,tile,tile,px-size/2,py-size/2,size,size,(1-night)*(.68+.31*light))
      }
    }
  }
  // Sample the two bark contours in growth order, from the roots up.
  const trunk=[]
  function section(left,right){
    const cubic=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3
    for(let j=0;j<=100;j++){
      const [l,r]=[left,right].map(curve=>[0,1].map(k=>cubic(curve[k],curve[k+2],curve[k+4],curve[k+6],j/100)))
      trunk.push({x:(l[0]+r[0])/2,y:(l[1]+r[1])/2,r:max(.28,(r[0]-l[0])/2)})
    }
  }
  section([-6,1,3,-3,-5.5,-10,2.88,-16],[9,1,6.8,-3,-.55,-8,5.12,-15])
  section([2.88,-16,9,-21,0,-23,9,-30],[5.12,-15,11,-21,4,-22,9,-30])
  let treeX,treeY,treeScale
  function valleyMist(t){
    const W=cols*scaleX,H=rows*scaleY,unit=w/scaleX
    // Fixed vertical strokes; only position and opacity drift with the air.
    for(let layer=0;layer<3;layer++){
      const count=ceil(cols*1.16)
      for(let i=0;i<count;i++){
        const x=((i*W/count+t*(.55+layer*.19))%W)
        const y=H*(.53+layer*.076)+1.35*sin(x*.15+t*.17)+.7*cos(x*.28-t*.19)
        const mist=(.44+.28*sin(x*.21-t*.33+layer)+.18*cos(x*.43-t*.5))*(1-.59*night)
        for(let j=-4;j<=4;j++){
          const alpha=mist*(1-abs(j)*.2)*.55
          batch.add(extras,513,1,62,62,round(x*unit)+j%2*w*.34-w*1.45,(y*unit+j*h*.83)-h*.65,w*2.9,h*1.3,alpha)
        }
      }
    }
  }
  // Branch anchors remain fixed. Tips and needle clusters have separate spring speeds.
  const springs=Array.from({length:7*43},(_,i)=>({
    x:0,y:0,vx:0,vy:0,tx:0,ty:0,wx:0,wy:0,touched:-1,branch:i%43===0
  }))
  function moveCanopy(dt){
    const steps=max(1,ceil(dt*90)), h=dt/steps
    for(const s of springs){
      if(elapsed-s.touched>.085 && (!drag || hypot(s.wx-drag.x,s.wy-drag.y)>(s.branch?10:5))){
        s.tx=0; s.ty=0
      }
      if(!s.tx && !s.ty && abs(s.vx)+abs(s.vy)+abs(s.x)+abs(s.y)<.001){
        s.x=s.y=s.vx=s.vy=0
        continue
      }
      const speed=s.branch?11:18
      for(let j=0;j<steps;j++){
        s.vx+=((s.tx-s.x)*speed-1.24*s.vx)*speed*h
        s.vy+=((s.ty-s.y)*speed-1.24*s.vy)*speed*h
        s.x+=s.vx*h
        s.y+=s.vy*h
      }
    }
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
    // Red: brightness, green: growth angle, blue: material.
    const grey = (n,id=2,angle=0) => 'rgb('+round(n)+' '+round(127+angle*36)+' '+id*28+')'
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
      shade.addColorStop(0,grey(k?119:85,2,k))
      shade.addColorStop(1,grey(0,2,k))
      g.beginPath()
      g.moveTo(-W/2,H)
      for(let x=-W/2;x<W/2+1;x+=.45)g.lineTo(x,ridge(x,k))
      g.lineTo(W/2,H)
      fill(shade)
    }
    const size = min(1.22,H/51,W/76)
    const base = -W/2+max(W*.065,6*size), rootY = ground(base,H)+1
    g.save()
    treeX=base; treeY=rootY; treeScale=size
    g.translate(base,rootY)
    g.scale(size,size)
    g.lineCap = 'round'
    // Curved trunk with staggered, wind-sculpted boughs.
    g.beginPath()
    g.moveTo(-6,1)
    g.bezierCurveTo(3,-3,-5.5,-10,2.88,-16)
    g.bezierCurveTo(9,-21,0,-23,9,-30)
    g.bezierCurveTo(4,-22,11,-21,5.12,-15)
    g.bezierCurveTo(-.55,-8,6.8,-3,9,1)
    fill(grey(237,3))
    const boughs = [[2,-12,-14,-15,8],[3,-15,16,-12,8],[6,-20,21,-19,8],[5,-19,-7,-22,9],[5,-24,14,-25,7],[6,-26,1,-27,6],[7,-28,9,-31,7]]
    boughs.forEach(([x,y,a,b,r],j)=>{
      const push = gust(base+a*size,rootY+b*size,.5)
      const tip=springs[j*43]
      tip.wx=base+a*size
      tip.wy=rootY+b*size
      const sway = wind(a+j)*.65 + push*2.4
      a += sway+tip.x
      b += sway*.23 - abs(push)*1.3+tip.y
      g.beginPath()
      g.moveTo(x,y)
      g.quadraticCurveTo((a+x-tip.x*.5)/2,y+1+tip.y*.28,a,b)
      line(grey(201,3,Math.atan2(a-x,y-b)),1.1)
      for(let n=0;n<42;n++){
        const id = j*53+n, u = hash(id)*2-1
        const flutter = gust(base+(a+r*u)*size,rootY+b*size,.5)
        const twig=springs[j*43+n+1]
        twig.wx=tip.wx+r*u*size
        twig.wy=tip.wy+(2*u*u-3*hash(id+434))*size
        const px = a+r*u+flutter*(1.25+sin(n+t*7)*.65)+twig.x
        const py = b+2*u*u-3*hash(id+434)+.3*wind(px)+twig.y
        if(n%6===0){
          g.beginPath(); g.moveTo(a,b+1); g.lineTo(px,py); line(grey(148,3,Math.atan2(px-a,b+1-py)),.55)
        }
        const breath=air((px+base)*.19-t*.73,py*.32+t*.13)
        const angle=1.24*u+.44*(hash(id+911)-.5)+.53*breath+.64*flutter+.073*sway+.36*twig.x+.17*u*twig.y+.12*tip.x
        const glint=clamp(.38+.29*sin(angle+.25)+.32*breath+.25*hash(id+249))
        oval(px+.35*sin(angle),py-.35*cos(angle),1.1+hash(id+591)*1.65,.55+hash(id+761)*.84)
        fill(grey(124+glint*123,glint>.79?7:glint>.52?5:4,angle))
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
    const unit=w/scaleX
    if(night>.01){
      for(let i=0;i<W*1.12;i++){
        const x=(hash(i+411)-.5)*W, y=H*(hash(i+721)*.38-.47)
        if(hypot(x-W*.36,y+H*.295)<6.5) continue
        batch.add(extras,i%8?256:320,0,64,64,(x+W/2-.65)*unit,(y+H/2-.65)*unit,1.3*unit,1.3*unit,night*(.57+.32*sin(t*1.6+i)))
      }
      for(let i=0;i<W*.32;i++){
        const u=(hash(i+901)+t*(.048+.032*hash(i)))%1
        const x=W*(hash(i+321)-.5)+2*sin(.9*t+i)+sin(t*1.57+i)
        const y=H*(.38-u*(.24+.25*hash(i+76)))+.7*cos(t+i)
        const wing=round(1.5+1.5*sin(17*t+i))
        const span=max(12,unit*(1.38+hash(i)*.51))
        batch.add(extras,wing*64,0,64,64,(x+W/2)*unit-span/2,(y+H/2)*unit-span/2,
          span,span,night*sin(Math.PI*u)*(.72+.28*sin(t*3+i)))
      }
    }

  }
  function draw(dt = 0) {
    // Each character follows its target with a frame-rate independent response.
    const response = dt ? 1 - exp(-dt / .085) : 1
    if (!cells.length) return
    batch.start()
    updateSky()
    valleyMist(elapsed)
    moveCanopy(dt)
    const field = landscape(elapsed)
    const age = elapsed - cursor.time
    cells.forEach(({x, y, left, top, noise, jitter, p, slope0, slope1}, i) => {
      const q = p + 4*fieldCanvas.width
      let value = (field[p]+field[p+4]+field[q]+field[q+4]) / 1020
      value *= .88 + noise*.23
      if (age < 1.2) {
        const distance = hypot(x-cursor.x,y-cursor.y)
        value += max(0, 1-abs(distance-9*age)*.4) * (.65-.54*age)
      }
      const level = levels[i] += (clamp(value) - levels[i]) * response
      if (level < .015) return
      // Read the strongest subsample to avoid blending unrelated orientations at edges.
      let sample=p
      if(field[p+4]>field[sample]) sample=p+4
      if(field[q]>field[sample]) sample=q
      if(field[q+4]>field[sample]) sample=q+4
      let material=min(8,round(field[sample+2]/28))
      let angle=(field[sample+1]-127)/36
      let opacity=Math.sqrt(level)
      let span=h*1.58, ox=0, oy=0
      if(material===0){
        angle=.36*(noise-.5)+.16*jitter
        opacity*=.83+.17*noise
        ox=w*(noise-.5)*.72; oy=h*(jitter)*.58
        span=h*(1.75+.32*noise)
      } else if(material===2){
        const k=round(angle)
        // Mist settles in the folds below each ridge, behind the pine.
        const mist=y-rows*scaleY*(.028+.086*k)-1.45*sin((x+cols*scaleX/2)*.15+elapsed*.17)
        const veil=.72+.24*cos(x*.23-elapsed*.26+sin(x*.13))
        opacity*=(k ? .91 : .73)*(1-veil*exp(-.19*mist*mist))
        angle=k ? slope1 : slope0
        span=h*(1.55+.4*noise)
        oy=h*(noise-.5)*.54
      } else if(material===3 && abs(angle)<.04) angle=.27*sin(y*.54)
      else if(material===1 || material===6) angle=0
      else if(material===4 || material===5 || material===7){
        const rustle=air(x*.34-elapsed*.86,y*.57+.31*elapsed)
        angle+=(noise-.5)*.72+.26*rustle
        ox=w*((noise-.5)*.93+.32*rustle)
        oy=h*((jitter)*.75-.16*rustle)
        span=h*(1.65+.48*noise)
      }
      if(material===3) {
        const tx=(x-treeX)/treeScale, ty=(y-treeY)/treeScale
        let lo=0,hi=trunk.length-1
        while(hi-lo>1){
          const mid=(lo+hi)>>1
          if(trunk[mid].y>ty) lo=mid
          else hi=mid
        }
        const center=trunk[lo], side=(tx-center.x)/center.r
        const onTrunk=abs(side)<1.15 && abs(angle)<.62
        if(onTrunk){
          const a=trunk[max(0,lo-4)],b=trunk[min(trunk.length-1,lo+4)]
          angle=Math.atan2(b.x-a.x,a.y-b.y)
        }
        const across=onTrunk ? side*3.7 : tx*cos(angle)+ty*sin(angle)
        const along=onTrunk ? ty : tx*sin(angle)-ty*cos(angle)
        const grain=air(across*1.36+.45*sin(along*.83),along*.37)
        const shade=clamp(.48+.33*grain+.29*(noise-.5)-(onTrunk ? .32*side : 0))
        material=shade>.69?3:shade>.48?11:shade>.27?9:10
        span=h*(1.57+.72*shade+.45*noise)
        angle+=.38*grain+.48*jitter
        ox=w*((noise-.5)*.85+.31*grain)
        oy=h*(jitter*.96+.2*grain)
        opacity*=.72+.28*clamp(shade*1.6+noise*.25)
      }
      if(material===6) opacity*=.62
      const index=round(angle*bearings/(2*Math.PI)) & (bearings-1)
      batch.add(atlas,index*stamp,material*stamp,stamp,stamp,
        left+ox+(w-span)*.5,top+oy+(h-span)*.5,span,span,opacity)
    })
    meadow(elapsed)
    accents(elapsed)
    batch.end()
  }
  function rebuild() {
    const rect = stage.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return
    const scenePitch = min(24, rect.width / 72, rect.height / 48)
    const dpr = min(2, devicePixelRatio || 1)
    w = round(max(3.5, min(6, scenePitch * .34)) * dpr)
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
      const x=(col-(cols-1)/2)*scaleX, y=(row-(rows-1)/2)*scaleY
      const slope=k=>Math.atan(.335*cos(x*.093+2*k)+.44*cos(x*.22+k)+.37*cos(x*.63+2*k)+.15*sin(y*.9))
      return {x,y,noise:hash(i),jitter:hash(i+75)-.5,left:col*w,top:row*h,
        p:8*(row*fieldCanvas.width+col),slope0:slope(0),slope1:slope(1)}
    })
    seedGrass()
    levels = new Float32Array(cells.length)
    cursor.time = -10
    gusts.length = 0
    paintAtlas()
    draw()
  }
  function tick(now) {
    if (now - last >= 12) {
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
  // Sweep the entire segment so fast mouse movements do not skip tufts.
  let drag=null
  function brushPlants(x,y){
    const dx=x-drag.x, dy=y-drag.y, len=dx*dx+dy*dy
    if(len<.015) return
    for(const s of springs){
      const bx=s.wx-drag.x, by=s.wy-drag.y
      const u=clamp((bx*dx+by*dy)/len)
      const radius=s.branch?10:5
      const falloff=clamp(1-((bx-u*dx)**2+(by-u*dy)**2)/(radius*radius))
      if(!falloff) continue
      s.touched=elapsed
      const weight=falloff*falloff/treeScale
      const limit=s.branch?1.45:1.8
      const k=s.branch ? .46 : .92
      s.tx=max(-limit,min(limit,s.tx+dx*weight*k))
      s.ty=max(-limit,min(limit,s.ty+dy*weight*k))
    }
    const force=Math.tanh(dx*1.7+abs(dy)*.6)
    for(const blade of blades){
      const bx=blade.x-drag.x, by=blade.y-blade.length*.65-drag.y
      const u=clamp((bx*dx+by*dy)/len)
      const d2=(bx-u*dx)**2+(by-u*dy)**2
      if(d2>22) continue
      const impulse=1.65*force*(1-d2/22)**2
      if(abs(impulse)<abs(blade.brush)*exp(-5*(elapsed-blade.brushed))) continue
      blade.brush=impulse
      blade.brushed=elapsed
    }
    drag.x=x
    drag.y=y
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(type,event=>{if(drag?.id===event.pointerId) drag=null})
  }
  canvas.addEventListener('pointermove', event => {
    if (!running || event.pointerType === 'touch') return
    cursor.x = (event.offsetX / canvas.clientWidth - .5) * cols * scaleX
    cursor.y = (event.offsetY / canvas.clientHeight - .5) * rows * scaleY
    if(drag?.id===event.pointerId && (event.buttons & 1)){
      brushPlants(cursor.x,cursor.y)
      cursor.time=-10
      return
    }
    cursor.time = elapsed
  })
  canvas.addEventListener('pointerdown', event => {
    if (!running || event.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    if(event.pointerType==='mouse'){
      if(event.isTrusted) canvas.setPointerCapture(event.pointerId)
      drag={id:event.pointerId,x:(event.clientX-rect.left-rect.width/2)*cols*scaleX/rect.width,
        y:(event.clientY-rect.top-rect.height/2)*rows*scaleY/rect.height}
    }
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
    if (!running) { drag=null; for(const s of springs) s.x=s.y=s.vx=s.vy=s.tx=s.ty=0; gusts.length = 0; cursor.time = -10; draw() }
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
