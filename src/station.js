import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { iceMaterial, metal, steelMaterial } from './materials.js'
import { dry } from './sundae.js'
import { clamp, fbm, seeded, smooth } from './util.js'

const R = 0.2, COLS = 4, FOV = 24 // a well's radius in scene units; everything else follows from it
const lathe = (pts, n = 96) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0] * R, p[1] * R)), n)

/** Ice cream worked round a tub with a spatula, folded into a peak in the middle. */
function tub(r, seed) {
  const A = 150, V = 64, pos = [], info = [], idx = [], way = seed % 2 ? 1 : -1, turn = seed * 1.7
  const lift = (x, z) => {
    const d = Math.hypot(x, z), a = Math.atan2(z, x) * way, w = 0.5 + 0.5 * Math.sin(d * 13 - a * 2 + turn + (fbm(x * 2 + seed * 5 + 20, z * 2 + 9) - 0.5) * 5)
    return 0.05 * (1 - d * d) + 0.034 * (1 - (1 - w) ** 1.8) * smooth(1, 0.8, d) * smooth(0, 0.22, d) + 0.03 * smooth(0.3, 0, d) + (fbm(x * 5 + seed * 9 + 20, z * 5 + 9) - 0.47) * 0.03 * smooth(1, 0.85, d)
  }
  for (let i = 0; i <= V; i++) for (let j = 0; j <= A; j++) {
    const d = i / V, a = j / A * 6.283185, x = d * Math.cos(a), z = d * Math.sin(a), y = lift(x, z)
    let around = 0; for (let k = 0; k < 6; k++) around += lift(clamp(x + 0.12 * Math.cos(k * 1.047), -0.7, 0.7), clamp(z + 0.12 * Math.sin(k * 1.047), -0.7, 0.7)) / 6
    pos.push(x * r, y, z * r); info.push(-1, clamp(0.94 + (y - around) * 16, 0.5, 1) * smooth(1.05, 0.88, d), 0)
  }
  for (let i = 0; i < V; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry(), at = new THREE.Float32BufferAttribute(pos, 3)
  g.setAttribute('position', at); g.setAttribute('aRest', at); g.setAttribute('aI', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}

/** A station of flavors or toppings: eight wells sunk in brushed steel, seen from straight above. Drawn once, then reused until something changes. */
export class Station {
  constructor(renderer, environment, items) {
    this.items = items
    this.renderer = renderer; this.scene = new THREE.Scene(); this.scene.environment = environment; this.scene.environmentIntensity = 0.75
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40); this.camera.up.set(0, 0, -1)
    this.open = this.openTo = 0; this.wells = {}
    const key = this.key = new THREE.DirectionalLight('#fff4e4', 2.6); key.position.set(-1.5, 2.3, -1.7); key.castShadow = true
    key.shadow.mapSize.set(4096, 2048); key.shadow.radius = 4; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.camera.near = 0.5; key.shadow.camera.far = 6
    for (const [k, v] of [['left', -2.2], ['right', 2.2], ['top', 1.6], ['bottom', -1.6]]) key.shadow.camera[k] = v
    this.scene.add(key, key.target)
    this.steel = steelMaterial(); this.panel = new THREE.Mesh(new THREE.BufferGeometry(), this.steel); this.panel.receiveShadow = true; this.scene.add(this.panel)
    this.edge = new THREE.Mesh(new RoundedBoxGeometry(40, 0.07, 0.05, 4, 0.024), metal('#dcdcd8', 0.16)); this.edge.castShadow = true; this.scene.add(this.edge)
    items.forEach((t, i) => this.scene.add(this.well(t, i)))
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.quad = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false, depthWrite: false }))
    this.stale = true
  }
  well(t, i) {
    const g = new THREE.Group(), add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m }
    this.rim ??= metal('#e2e1dc', 0.13); this.rim.side = THREE.DoubleSide
    this.china ??= new THREE.MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide })
    // a rolled lip standing on the panel, then the wall going down
    add(lathe([[1.11, 0], [1.112, 0.05], [1.09, 0.1], [1.05, 0.12], [1.01, 0.1], [0.99, 0.05], [0.98, -0.1], [0.94, -0.6], [0.8, -0.8], [0, -0.8]]), t.sauce ? this.china : this.rim)
    const d = dry()[t.id]
    if (d) this.pile(g, d, i)
    else if (t.fleck) add(tub(R * 0.975, i), iceMaterial([t.id])).position.y = -0.16 * R
    else {
      const pool = new THREE.RingGeometry(0.0001, R * 0.985, 128, 90), p = pool.attributes.position
      for (let k = 0; k < p.count; k++) { // a slow ribbon folded into the middle
        const x = p.getX(k) / R, y = p.getY(k) / R, r = Math.hypot(x, y), w = 0.5 + 0.5 * Math.sin(r * 21 - Math.atan2(y, x) + i)
        p.setZ(k, R * (0.075 * w * w * smooth(0.82, 0.45, r) * smooth(0, 0.08, r) + 0.03 * smooth(0.93, 1, r)))
      }
      pool.computeVertexNormals()
      const m = add(pool, new THREE.MeshPhysicalMaterial({ color: t.sauce, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.03 })); m.rotation.x = -Math.PI / 2; m.position.y = -0.2 * R
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.13, R * 0.055, 14, 110), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc65e').multiplyScalar(1.7) }))
    ring.rotation.x = Math.PI / 2; ring.position.y = R * 0.1; ring.visible = false; g.add(ring)
    this.wells[t.id] = { group: g, ring }
    return g
  }
  /** Pieces laid layer on layer without running through each other, the lower ones in shade. */
  pile(g, d, seed) {
    const rnd = seeded(40 + seed), spots = [], LAYERS = 4, k = 1.28, gap = d.pack * k, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(), c = new THREE.Color()
    for (let l = 0; l < LAYERS; l++) {
      const layer = [], tries = l === LAYERS - 1 ? 260 : 1600
      for (let i = 0; i < tries; i++) {
        const r = Math.sqrt(rnd()) * (R * 0.95 - gap * 0.42), a = rnd() * 6.2832, x = Math.cos(a) * r, z = Math.sin(a) * r
        if (layer.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < gap * gap)) continue
        layer.push({ x, z, l, y: -R * 0.34 + l * gap * 0.42 + R * 0.24 * (1 - (r / R) ** 2) + rnd() * gap * 0.12 })
      }
      spots.push(...layer)
    }
    const mesh = new THREE.InstancedMesh(d.geo, d.mat, spots.length)
    spots.forEach((s, i) => {
      const lean = d.lean ?? (d.lie ? 0.35 : 0.9)
      q.setFromEuler(e.set((d.lie ? Math.PI / 2 : 0) + (rnd() - 0.5) * lean, rnd() * 6.28, (rnd() - 0.5) * lean, 'YXZ'))
      const size = (d.size[0] + rnd() * d.size[1]) * k * (d.big ?? 1)
      mesh.setMatrixAt(i, m.compose(one.set(s.x, s.y, s.z).clone(), q, new THREE.Vector3(size, size, size)))
      mesh.setColorAt(i, c.copy(d.colors[Math.floor(rnd() * d.colors.length)]).multiplyScalar([0.22, 0.42, 0.74, 1][s.l]))
    })
    mesh.castShadow = mesh.receiveShadow = true; g.add(mesh)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R * 0.97, 64), new THREE.MeshStandardMaterial({ color: new THREE.Color(d.base).multiplyScalar(0.4), roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -R * 0.42; g.add(floor)
  }

  /** Lay the wells out for a screen of w x h CSS pixels. */
  resize(w, h, ratio) {
    const cell = Math.min((w - 12) / COLS, 122), size = Math.min(cell * 0.86, h * 0.118), bar = h <= 760 ? 86 : 96, row = size + 31
    this.w = w; this.h = h; this.size = size; this.tall = Math.round(19 + row * 2 + bar); this.at = {}
    const unit = size / (R * 2.24), P = this.tall // pixels per scene unit
    this.items.forEach((t, i) => {
      const x = w / 2 + (i % COLS - (COLS - 1) / 2) * cell, y = 19 + size / 2 + Math.floor(i / COLS) * row
      this.at[t.id] = { x, y }; this.wells[t.id].group.position.set((x - w / 2) / unit, 0, (y - P / 2) / unit)
    })
    const hw = w / 2 / unit + 0.5, hh = P / 2 / unit, s = new THREE.Shape([[-hw, -hh - 0.5], [hw, -hh - 0.5], [hw, hh], [-hw, hh]].map(p => new THREE.Vector2(...p)))
    for (const { group: { position: p } } of Object.values(this.wells)) s.holes.push(new THREE.Path().absarc(p.x, -p.z, R * 1.06, 0, 6.2832, true))
    this.panel.geometry.dispose(); this.panel.geometry = new THREE.ShapeGeometry(s, 48).rotateX(-Math.PI / 2)
    this.edge.position.set(0, 0.02, -hh + 0.02)
    this.camera.aspect = w / P; this.camera.position.set(0, hh / Math.tan(FOV / 2 * Math.PI / 180), 0); this.camera.lookAt(0, 0, 0); this.camera.updateProjectionMatrix()
    this.rt.setSize(Math.round(w * ratio), Math.round(P * ratio)); this.stale = true
    if (!this.warm) { this.warm = true; this.paint() } // so the first slide up does not wait for shaders
  }
  locate(id) { const a = this.at[id]; return { x: a.x, y: this.h - this.tall + a.y, r: this.size / 2, drop: this.size / 2 + 4 } }
  step(dt) { const gap = this.openTo - this.open; if (gap) this.open = Math.abs(gap) < 0.003 ? this.openTo : this.open + gap * Math.min(1, dt * 11) }
  paint() {
    const r = this.renderer
    const keep = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = true
    r.setRenderTarget(this.rt); r.render(this.scene, this.camera); r.setRenderTarget(null); r.shadowMap.needsUpdate = keep; this.stale = false
  }
  draw() {
    if (this.open <= 0) return
    const r = this.renderer; if (this.stale) this.paint()
    const auto = r.autoClear, y = -Math.round(this.tall * (1 - clamp(this.open)))
    r.autoClear = false; r.setViewport(0, y, this.w, this.tall); this.quad.render(r); r.setViewport(0, 0, this.w, this.h); r.autoClear = auto
  }
}
