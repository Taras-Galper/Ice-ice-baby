import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { FLAVORS, HOLDERS, TOPPINGS } from './rules.js'
import { iceMaterial, marbleMaterial, metal } from './materials.js'
import { FOOT, RIM, SPOUT, Sundae, dry, holder } from './sundae.js'
import { Shower } from './shower.js'
import { clamp, fbm, lerp, noise, seeded, smooth } from './util.js'

// Where the camera looks: centre, size that must fit, tilt in degrees, pixels kept free below for controls
const VIEWS = {
  show: { y: 1.42, z: 0, w: 1.35, h: 2.95, tilt: 9, pad: 0 },
  make: { y: 1.31, z: 0.45, w: 1.98, h: 3.66, tilt: 25, pad: 100 },
  reveal: { y: 1.16, z: 0.3, w: 2.05, h: 3.15, tilt: 16, pad: 130 },
  judge: { y: 1.74, z: 0, w: 2.0, h: 2.35, tilt: 9, pad: 366 },
}
const FOV = 26

export class Shop {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false
    this.scene = new THREE.Scene(); this.back = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 30)
    this.now = { ...VIEWS.show }; this.from = this.now; this.to = VIEWS.show; this.blend = 1; this.time = 0; this.lever = 0
    this.light(); this.wall(); this.counter(); this.machine(); this.ingredients(); this.serve(-1, true); this.blurry()
    this.order = new Sundae(11); this.mine = new Sundae(29)
    this.scene.add(this.order.root, this.mine.root)
    this.mine.root.visible = false; this.shower = new Shower(this.scene)
    this.dirty()
  }
  dirty() { this.renderer.shadowMap.needsUpdate = true }

  light() {
    // A small lit room, seen only in reflections: big window left, warm lamps above, dark tile all round.
    const room = new THREE.Scene(), box = (w, h, d, x, y, z, c, k = 1) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }))
      m.position.set(x, y, z); room.add(m)
    }
    box(12, 8, 12, 0, 2, 0, '#4a5450', 0.6); box(11.8, 0.1, 11.8, 0, -1.4, 0, '#efe6d8', 0.62); box(9, 0.1, 1.6, 0, -1.3, 3.1, '#efe6d8', 1.5); box(11, 3, 0.1, 0, 3.6, -5.8, '#ffe6c4', 0.9); box(11.8, 0.1, 11.8, 0, 5.6, 0, '#cdbfa8', 0.8)
    box(0.1, 3.4, 1.5, -5.6, 2.4, 1.2, '#e9f3ff', 11); box(0.1, 3.4, 1.5, -5.6, 2.4, 3.1, '#e9f3ff', 11)
    box(2.6, 0.1, 1.2, 1.4, 5.3, 1.8, '#ffdcae', 14); box(0.1, 2.6, 0.7, 5.6, 2.2, 0.6, '#ffc58a', 7); box(5, 2.6, 0.1, -1.2, 2.9, 5.7, '#fff3e4', 1.7); box(1.1, 3.4, 0.1, 3.4, 2.2, 5.7, '#fff3e4', 4)
    const p = new THREE.PMREMGenerator(this.renderer), env = p.fromScene(room, 0.025).texture
    this.scene.environment = this.back.environment = env; this.scene.environmentIntensity = 0.62; this.back.environmentIntensity = 0.3
    const key = new THREE.SpotLight('#fff6ea', 58, 14, 0.42, 0.7, 2); key.position.set(-2.7, 4.6, 3.9); key.target.position.set(0, 0.9, 0.2)
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.camera.near = 2; key.shadow.camera.far = 10
    const rim = new THREE.DirectionalLight('#ffb673', 1.5); rim.position.set(3, 2.6, -1.8)
    this.scene.add(key, key.target, rim); this.rim = rim; this.mood = this.moodTo = 0; this.sweep = 9
  }

  wall() {
    // Hand-glazed tiles, each set a hair crooked so each catches the light its own way.
    const rnd = seeded(5), W = 0.17, H = 0.56, nx = 74, ny = 11
    const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(W - 0.012, H - 0.012, 0.06, 1, 0.014), new THREE.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }), nx * ny)
    const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color()
    for (let i = 0, k = 0; i < nx; i++) for (let j = 0; j < ny; j++, k++) {
      q.setFromEuler(e.set((rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.006))
      tiles.setMatrixAt(k, m.compose(new THREE.Vector3((i - nx / 2 + 0.5) * W, -0.5 + (j + (i % 2) / 2) * H, -1.75 + rnd() * 0.008), q, one))
      tiles.setColorAt(k, c.setHSL(0.455 + rnd() * 0.02, 0.42 + rnd() * 0.12, 0.10 + rnd() * 0.055 + (rnd() < 0.08 ? 0.03 : 0)))
    }
    const grout = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshStandardMaterial({ color: '#2b2a26', roughness: 1 })); grout.position.set(0, 2, -1.76)
    const lamp = new THREE.PointLight('#ffc98f', 9, 7, 2); lamp.position.set(1.3, 3, -0.5)
    const day = new THREE.PointLight('#dfeeff', 5, 8, 2); day.position.set(-2.4, 1.7, 0.2)
    this.back.add(tiles, grout, lamp, day)
  }
  blurry() {
    // The wall is out of focus, as behind any close-up photo: drawn small, blurred twice, used as the backdrop.
    const opt = { type: THREE.HalfFloatType, depthBuffer: true }
    this.rt = [new THREE.WebGLRenderTarget(4, 4, opt), new THREE.WebGLRenderTarget(4, 4, opt)]
    this.blurQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 d;
 void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-9;i<=9;i++){ float k=exp(-float(i*i)/34.); s+=texture2D(t,v+d*float(i)).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`,
      toneMapped: false, depthTest: false,
    }))
    this.scene.background = this.rt[0].texture
  }

  counter() {
    const top = new THREE.Mesh(new RoundedBoxGeometry(13, 0.12, 5, 3, 0.03), marbleMaterial())
    top.position.set(0, -0.06, 0.85); top.receiveShadow = true; this.scene.add(top)
  }

  machine() {
    const steel = metal('#cfd0cf', 0.2), brass = metal('#c8954a', 0.2), g = this.head = new THREE.Group()
    const lathe = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 96), mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m }
    lathe([[0.075, 0.0], [0.098, 0.0], [0.104, 0.012], [0.112, 0.09], [0.15, 0.13], [0.158, 0.145], [0.158, 0.165], [0.15, 0.18]], brass)
    lathe([[0.07, 0.17], [0.19, 0.17], [0.205, 0.185], [0.205, 0.36], [0.19, 0.375], [0.24, 0.385], [0.252, 0.4], [0.252, 0.46], [0.24, 0.475]], steel)
    lathe([[0, 0.02], [0.078, 0.02]], new THREE.MeshStandardMaterial({ color: '#0b0a09', roughness: 1 }))
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.25, 1.3, 0.95, 5, 0.09), metal('#c3c4c2', 0.3)); body.position.set(0, 1.12, -0.1); body.castShadow = true; g.add(body)
    const trim = new THREE.Mesh(new RoundedBoxGeometry(1.262, 0.035, 0.962, 3, 0.015), brass); trim.position.set(0, 0.6, -0.1); g.add(trim)
    const arm = this.arm = new THREE.Group(); arm.position.set(0, 0.29, 0.19)
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.24, 20), steel); rod.position.set(0, 0.09, 0.09); rod.rotation.x = 0.75
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.046, 32, 24), new THREE.MeshPhysicalMaterial({ color: '#3a1c10', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 })); knob.position.set(0, 0.19, 0.18)
    arm.add(rod, knob); g.add(arm)
    g.position.y = RIM + SPOUT; this.scene.add(g)
  }

  ingredients() {
    this.spots = {} // id -> { at, r } for the tap targets
    // Three trays share the front of the counter: cones, flavors, toppings. They slide past as the order is made.
    this.trays = [0, 1, 2].map(() => { const g = new THREE.Group(); this.scene.add(g); return g }); this.tray = this.trayAt = -1
    const steel = metal('#d6d6d3', 0.17), brass = metal('#d9a558', 0.24), china = new THREE.MeshPhysicalMaterial({ color: '#f1ece2', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide })
    steel.side = brass.side = THREE.DoubleSide
    const bowl = (r, h, mat) => {
      const pts = [[0, 0.004], [0.55, 0.004], [0.62, 0.02], [0.84, 0.4], [0.96, 0.86], [0.985, 0.97], [1.05, 1], [1.055, 0.97], [1, 0.9], [0.93, 0.8], [0.8, 0.4], [0.58, 0.08], [0, 0.08]]
      const m = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0] * r, p[1] * h))).getPoints(70), 72), mat)
      const p = m.geometry.attributes.position, c = [] // metal near the counter sees mostly its own shadow
      for (let i = 0; i < p.count; i++) { const k = 0.22 + 0.78 * smooth(0, h * 0.75, p.getY(i)); c.push(k, k, k) }
      m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); mat.vertexColors = true
      m.castShadow = m.receiveShadow = true; return m
    }
    const halo = r => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 12, 80), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd58c').multiplyScalar(2.2) })); m.rotation.x = Math.PI / 2; m.visible = false; return m }
    const place = (tray, id, x, z, r, h, group) => { group.position.set(x, 0, z); const ring = halo(r * 1.09); ring.position.y = h; group.add(ring); this.trays[tray].add(group); this.spots[id] = { at: new THREE.Vector3(x, h, z), r: r * 1.1, ring, group } }

    HOLDERS.forEach((t, i) => {
      const g = new THREE.Group(), k = 0.6, m = holder(t.id), down = t.id === 'waffle' || t.id === 'dipped' // cones wait upside down
      m.scale.setScalar(k); if (down) m.rotation.x = Math.PI; m.position.y = down ? 0.012 : FOOT[t.id] * k; m.rotation.y = i * 1.3; g.add(m)
      place(0, t.id, (i - 1.5) * 0.475, 1.16, 0.2, 0.012, g)
    })
    FLAVORS.forEach((f, i) => {
      const g = new THREE.Group(), r = 0.212, ice = new THREE.Mesh(this.mound(r * 0.95, i), iceMaterial([f.id]))
      ice.position.y = 0.125; ice.receiveShadow = ice.castShadow = true
      g.add(bowl(r, 0.17, steel), ice); place(1, f.id, (i % 4 - 1.5) * (i < 4 ? 0.47 : 0.438), i < 4 ? 0.8 : 1.5, r, 0.17, g)
    })
    const heap = (geo, mat, n, r, colors, seed, tilt, s) => {
      const rnd = seeded(seed), mesh = new THREE.InstancedMesh(geo, mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
      for (let i = 0; i < n; i++) {
        const d = Math.sqrt(rnd()) * r, a = rnd() * 6.283, k = 0.8 + rnd() * 0.5
        q.setFromEuler(e.set(tilt + (rnd() - 0.5) * 1.1, rnd() * 6.28, (rnd() - 0.5) * 1.1, 'YXZ'))
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * d, 0.12 + 0.055 * (1 - (d / r) ** 2) + rnd() * 0.02, Math.sin(a) * d), q, new THREE.Vector3(k * s, k * s, k * s)))
        mesh.setColorAt(i, colors[Math.floor(rnd() * colors.length)])
      }
      mesh.castShadow = mesh.receiveShadow = true; return mesh
    }
    const base = (r, color) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ color, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.12; return m }
    TOPPINGS.forEach((t, i) => {
      const g = new THREE.Group(), r = 0.2
      g.add(bowl(r, 0.15, t.sauce ? china : brass))
      const d = dry()[t.id]
      if (d) g.add(base(r * 0.93, d.base), heap(d.geo, d.mat, d.heap, r * 0.78, d.colors, 3 + i, d.lie ? Math.PI / 2 : 0, d.size[0] + d.size[1] / 3))
      else {
        const pool = new THREE.Mesh(new THREE.RingGeometry(0.0001, r * 0.945, 96, 60), new THREE.MeshPhysicalMaterial({ color: t.sauce, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }));
        const p = pool.geometry.attributes.position
        for (let k = 0; k < p.count; k++) { const x = p.getX(k) / r, y = p.getY(k) / r, d = Math.hypot(x, y); p.setZ(k, 0.012 * Math.sin(d * 13 - Math.atan2(y, x)) * smooth(0.9, 0.2, d) * smooth(0, 0.15, d)) }
        pool.geometry.computeVertexNormals(); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.128; pool.receiveShadow = true; g.add(pool)
      }
      place(2, t.id, (i % 4 - 1.5) * (i < 4 ? 0.47 : 0.438), i < 4 ? 0.8 : 1.5, r, 0.15, g)
    })
  }
  mound(r, seed) { // ice cream worked into a bowl with a spatula
    const A = 110, V = 46, pos = [], info = [], idx = []
    const lift = (x, z) => {
      const d = Math.hypot(x, z), a = Math.atan2(z, x), sw = d * 15 - a * 2 + seed * 1.7
      return 0.085 * Math.max(0, 1 - d * d) ** 0.8 + 0.02 * Math.sin(sw) * smooth(1, 0.75, d) * smooth(0, 0.2, d) + (fbm(x * 4 + seed * 9 + 20, z * 4 + 9) - 0.47) * 0.055 * smooth(1, 0.8, d)
    }
    for (let i = 0; i <= V; i++) for (let j = 0; j <= A; j++) {
      const d = i / V, a = j / A * 6.283185, x = d * Math.cos(a), z = d * Math.sin(a), y = lift(x, z)
      let around = 0; for (let k = 0; k < 6; k++) around += lift(clamp(x + 0.13 * Math.cos(k), -0.7, 0.7), clamp(z + 0.13 * Math.sin(k), -0.7, 0.7)) / 6
      pos.push(x * r, y, z * r); info.push(-1, clamp(0.92 + (y - around) * 14, 0.45, 1) * smooth(1.04, 0.86, d) , 0)
    }
    for (let i = 0; i < V; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRest', g.attributes.position); g.setAttribute('aI', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
  }

  /** 0: open for business. 0.35: a miss. 1 to 3: the shop's lights going out, down to one lamp. */
  dim(level, cut = false) { this.moodTo = level; if (cut) { this.mood = level; this.sweep = 9 } }
  /** Bring a tray to the front: 0 cones, 1 flavors, 2 toppings; -1 and 3 clear the counter. */
  serve(i, cut = false) { this.tray = i; if (cut) this.trayAt = i; this.slide() }
  slide() { this.trays.forEach((g, i) => { g.position.x = (i - this.trayAt) * 5.4; g.visible = Math.abs(i - this.trayAt) < 0.98 }) }
  look(name, cut = false) { this.from = { ...this.now }; this.to = VIEWS[name]; this.blend = cut ? 1 : 0; if (cut) this.now = { ...this.to }; this.stale = true }
  resize(w, h, ratio) {
    this.w = w; this.h = h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false)
    const bh = 300, bw = Math.max(1, Math.round(bh * w / h)); for (const t of this.rt) t.setSize(bw, bh)
    this.stale = true
  }
  step(dt) {
    this.time += dt
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 0.75); const t = smooth(0, 1, this.blend)
      for (const k in this.to) this.now[k] = lerp(this.from[k], this.to[k], t)
      this.stale = true
    }
    if (this.trayAt !== this.tray) {
      const gap = this.tray - this.trayAt, by = Math.max(Math.abs(gap) * 9, 0.5) * dt
      this.trayAt = Math.abs(gap) <= by ? this.tray : this.trayAt + Math.sign(gap) * by; this.slide(); this.dirty()
    }
    this.arm.rotation.x += (this.lever * 0.75 - this.arm.rotation.x) * Math.min(1, dt * 14)
    const a = this.order.step(dt), b = this.mine.step(dt), c = this.shower.step(dt); if (a || b || c) this.dirty()
    this.mood += (this.moodTo - this.mood) * Math.min(1, dt * 12); this.sweep += dt
    const k = this.mood, s = this.scene, glow = this.sweep < 1.6 ? Math.sin(this.sweep / 1.6 * Math.PI) : 0
    s.backgroundIntensity = lerp(1, 0.07, clamp(k)); s.environmentIntensity = 0.62 * lerp(1, 0.2, clamp(k / 2)); this.renderer.toneMappingExposure = 1.02 * lerp(1, 0.78, clamp(k / 3))
    this.rim.intensity = 1.5 * lerp(1, 0.1, clamp(k - 1)) + glow * 5; this.rim.position.set(glow || this.sweep < 1.6 ? 3 - this.sweep * 3.75 : 3, 2.6, this.sweep < 1.6 ? -1.8 + glow * 3 : -1.8)
  }
  aim() {
    const v = this.now, c = this.camera, half = Math.tan(FOV / 2 * Math.PI / 180), tilt = v.tilt * Math.PI / 180, free = Math.max(200, this.h - v.pad)
    c.aspect = this.w / free; c.setViewOffset(this.w, free, 0, 0, this.w, this.h)
    const d = Math.max(v.h / 2 / half, v.w / 2 / (half * c.aspect))
    c.position.set(0, v.y + Math.sin(tilt) * d, v.z + Math.cos(tilt) * d); c.lookAt(0, v.y, v.z); c.updateMatrixWorld()
  }
  /** Screen position and size of a bowl, for its button. */
  locate(id) {
    const s = this.spots[id], p = s.at.clone().project(this.camera), e = s.at.clone(); e.x += s.r; // where it rests, even mid-slide
    e.project(this.camera)
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, r: Math.abs(e.x - p.x) / 2 * this.w }
  }
  across(x) { const p = new THREE.Vector3(x, RIM, 0).project(this.camera); return (p.x + 1) / 2 * this.w }
  draw() {
    this.aim(); const r = this.renderer
    if (this.stale) {
      const [a, b] = this.rt, q = this.blurQuad, u = q.material.uniforms, tex = 1 / 300 * 0.9, keep = r.shadowMap.needsUpdate
      r.shadowMap.needsUpdate = false
      r.setRenderTarget(a); r.render(this.back, this.camera)
      u.t.value = a.texture; u.d.value.set(tex * this.h / this.w, 0); r.setRenderTarget(b); q.render(r)
      u.t.value = b.texture; u.d.value.set(0, tex); r.setRenderTarget(a); q.render(r)
      r.setRenderTarget(null); this.stale = false; r.shadowMap.needsUpdate = keep
    }
    r.render(this.scene, this.camera)
  }
}
