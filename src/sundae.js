import * as THREE from 'three'
import { iceMaterial, metal, sauceMaterial, waffleHeight, waffleMaterial } from './materials.js'
import { clamp, lerp, noise, seeded, smooth } from './util.js'

// Cone rim sits at y = 0 in a sundae's own space.
const LONG = 1.18, WIDE = 0.335, SLANT = Math.hypot(LONG, WIDE), SIN = WIDE / SLANT
export const RIM = 1.3 // rim above the counter
export const SPOUT = 1.16 // nozzle mouth above the rim

const ALONG = 270, AROUND = 48, END = 56 // rings, of which END form the tip (or the falling stream)
const turns = p => 0.55 + 3.35 * p
const pathR = n => 0.212 * (1 - 0.165 * Math.max(0, n)) * (n < 0 ? 1 + 0.55 * n : 1)
const ropeR = n => 0.172 * (1 - 0.115 * Math.max(0, n))
const pathY = n => 0.072 + 0.232 * (n - 0.058 * n * n)

/** The soft-serve rope: coils up to `p`, ending in the falling stream (tip 0) or a pulled peak (tip 1). */
export class Swirl {
  constructor() {
    const g = this.geometry = new THREE.BufferGeometry(), n = ALONG * AROUND
    this.pos = new Float32Array(n * 3); this.info = new Float32Array(n * 3)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aI', new THREE.BufferAttribute(this.info, 3).setUsage(THREE.DynamicDrawUsage))
    const idx = []
    for (let i = 0; i < ALONG - 1; i++) for (let j = 0; j < AROUND; j++) {
      const a = i * AROUND + j, b = i * AROUND + (j + 1) % AROUND, c = a + AROUND, d = b + AROUND
      idx.push(a, b, c, b, d, c)
    }
    g.setIndex(idx)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.3)
    this.spine = new Float32Array(ALONG * 5)
  }
  shape(p, tip) {
    const N = turns(p), S = this.spine, body = ALONG - END, yN = pathY(N), rN = ropeR(N), RN = pathR(N)
    for (let i = 0; i < ALONG; i++) {
      let n, R, r, y
      if (i < body) { n = lerp(-0.6, N, i / body); R = pathR(n); r = ropeR(n); y = pathY(n) }
      else {
        const t = (i - body) / (END - 1); n = N + t * 0.95
        const slope = 0.232 * 0.95
        const tipR = RN * (1 - t) ** 1.7 + 0.01 * t, tipr = rN * Math.max(0.03, (1 - t) ** 0.8 * (1 + 0.1 * t)), tipY = yN + slope * t * (1 - 0.35 * t) + rN * 1.7 * t ** 2.2
        const st = smooth(0, 0.45, t), sR = RN * (1 - st), sr = lerp(rN, 0.082, smooth(0, 0.3, t)), sY = lerp(yN, SPOUT + 0.02, t * t * (1.6 - 0.6 * t) + 0) + slope * t * (1 - t)
        R = lerp(sR, tipR, tip); r = lerp(sr, tipr, tip); y = lerp(sY, tipY, tip)
      }
      const f = n * Math.PI * 2 + 0.6, k = i * 5
      const wob = 1 + 0.035 * Math.sin(n * 9.1) + 0.02 * Math.sin(n * 23)
      S[k] = Math.cos(f) * R; S[k + 1] = y; S[k + 2] = Math.sin(f) * R; S[k + 3] = i === ALONG - 1 ? r * wob * (1 - tip) : r * wob; S[k + 4] = n
    }
    const P = this.pos, I = this.info, T = new THREE.Vector3(), B = new THREE.Vector3(), U = new THREE.Vector3()
    let top = -9
    for (let i = 0; i < ALONG; i++) {
      const k = i * 5, a = Math.max(0, i - 1) * 5, b = Math.min(ALONG - 1, i + 1) * 5, n = S[k + 4], f = n * Math.PI * 2 + 0.6, r = S[k + 3]
      T.set(S[b] - S[a], S[b + 1] - S[a + 1], S[b + 2] - S[a + 2]).normalize()
      B.set(Math.cos(f), 0, Math.sin(f)); B.addScaledVector(T, -B.dot(T)).normalize(); U.crossVectors(B, T)
      if (U.y < 0) U.negate()
      const under = smooth(N - 0.35, N - 1.1, n), over = smooth(0.4, 0.9, n)
      for (let j = 0; j < AROUND; j++) {
        const an = j / AROUND * Math.PI * 2, c = Math.cos(an), s = Math.sin(an)
        const lobe = Math.abs(Math.sin(an * 4 + f * 1.5)) ** 0.75, groove = 0.23 * (1 - lobe) // eight rounded ridges
        const rad = r * (1.06 - groove), o = (i * AROUND + j) * 3
        P[o] = S[k] + rad * (c * B.x + s * 0.93 * U.x)
        P[o + 1] = S[k + 1] + rad * (c * B.y + s * 0.93 * U.y)
        P[o + 2] = S[k + 2] + rad * (c * B.z + s * 0.93 * U.z)
        if (P[o + 1] > top) top = P[o + 1]
        const hid = Math.max(under * smooth(0.25, 0.95, s), over * smooth(0.25, 0.95, -s), smooth(0.05, 0.75, -c) * Math.max(under, 0.25))
        I[o] = Math.sin(an + 0.28 * Math.sin(f * 0.37) - 0.05); I[o + 1] = clamp((1 - hid * 0.95) * (0.62 + 0.38 * lobe)); I[o + 2] = groove * r
      }
    }
    this.top = top
    const g = this.geometry
    g.attributes.position.needsUpdate = g.attributes.aI.needsUpdate = true
    g.computeVertexNormals()
  }
}

function coneGeometry() {
  const A = 176, V = 96, pos = [], uv = [], idx = []
  const ring = (v, inset) => {
    for (let j = 0; j <= A; j++) {
      const u = j / A, th = u * Math.PI * 2, rho = Math.max(0.02, v) * SLANT
      const lip = v > 0.97 ? (noise(u * 26, 3) - 0.5) * 0.02 + Math.sin(th * 2 + 1) * 0.006 : 0
      const seam = 0.016 * smooth(1, 0.94, u) * u // the sheet's outer edge overlaps where it was rolled
      const r = rho * SIN + (inset ? -0.022 : waffleHeight(th, rho, SIN) * 0.0085 * smooth(0, 0.15, v) + seam) + (noise(u * 7, v * 5) - 0.5) * 0.008
      const a = th + 0.75 // turn the seam to one side of the camera
      pos.push(Math.cos(a) * Math.max(0.004, r), v * LONG - LONG + lip, Math.sin(a) * Math.max(0.004, r)); uv.push(u, 1 - v)
    }
  }
  for (let i = 0; i <= V; i++) ring(i / V, false)
  for (let i = 0; i <= 12; i++) ring(1 - i / 30, true)
  for (let i = 0; i < V + 13; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

export function nutGeometry() {
  const g = new THREE.IcosahedronGeometry(0.026, 1), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.6 * noise(x * 60 + 9, y * 60 + z * 47)
    p.setXYZ(i, x * k * 1.25, Math.max(-0.012, y * k * 0.8), z * k)
  }
  g.computeVertexNormals(); return g
}
export const sprinkleGeometry = () => new THREE.CapsuleGeometry(0.0085, 0.042, 3, 7)
export const SPRINKLES = ['#e8344e', '#ffcb2e', '#3fae5a', '#2f8fe0', '#ff7fb2', '#fff4e4', '#f57c26'].map(c => new THREE.Color(c))
export const NUTS = ['#d9b27c', '#c99a5e', '#e6c795', '#8d5630', '#b98348'].map(c => new THREE.Color(c))
export const sprinkleMaterial = () => new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 })
export const nutMaterial = () => new THREE.MeshPhysicalMaterial({ roughness: 0.68, flatShading: true, sheen: 0.3 })

let shared
const parts = () => shared ??= {
  cone: coneGeometry(), waffle: waffleMaterial(SIN, SLANT), brass: metal('#c8954a', 0.22),
  sprinkle: sprinkleGeometry(), nut: nutGeometry(), sprinkleM: sprinkleMaterial(), nutM: nutMaterial(),
}

/** How far above the sauce's lower edge a point is; the same curve as sauceEdge in materials.js. */
function sauceOver(p, top) {
  const a = Math.atan2(p.z, p.x), l = 0.5 + 0.1 * Math.sin(a * 3 + 1.1) + 0.11 * Math.sin(a * 5 + 4) + 0.13 * Math.sin(a * 9 + 0.6) + 0.05 * Math.sin(a * 14)
  return p.y - (top - Math.max(0.3, l) * top * 1.08)
}
const COUNT = { sprinkles: 210, nuts: 120 }, FALL = 0.55, SPREAD = 0.75

/** A cone in its brass stand, with whatever has been poured and scattered on it. */
export class Sundae {
  constructor(seed) {
    const s = parts()
    this.root = new THREE.Group(); this.top = new THREE.Group(); this.top.position.y = RIM; this.root.add(this.top)
    this.seed = seed; this.swirl = new Swirl()
    this.ice = new THREE.Mesh(this.swirl.geometry, iceMaterial())
    this.sauce = new THREE.Mesh(this.swirl.geometry, sauceMaterial())
    this.cone = new THREE.Mesh(s.cone, s.waffle)
    this.bits = { sprinkles: new THREE.InstancedMesh(s.sprinkle, s.sprinkleM, COUNT.sprinkles), nuts: new THREE.InstancedMesh(s.nut, s.nutM, COUNT.nuts) }
    this.top.add(this.ice, this.sauce, this.cone, this.bits.sprinkles, this.bits.nuts)
    this.stand(s.brass)
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false } })
    this.sauce.castShadow = false
    this.clear()
  }
  stand(brass) {
    const y = RIM - 0.4, r = WIDE * (1 - 0.4 / LONG) + 0.018, add = (g, x, yy, z) => { const m = new THREE.Mesh(g, brass); m.position.set(x, yy, z); this.root.add(m); return m }
    add(new THREE.TorusGeometry(r, 0.017, 16, 72), 0, y, 0).rotation.x = Math.PI / 2
    add(new THREE.CylinderGeometry(0.016, 0.016, y - 0.04, 20), 0, y / 2 + 0.02, -r - 0.09)
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 16), 0, y, -r - 0.045).rotation.x = Math.PI / 2
    add(new THREE.SphereGeometry(0.026, 24, 16), 0, y, -r - 0.09)
    add(new THREE.LatheGeometry([[0.228, 0], [0.235, 0.006], [0.235, 0.026], [0.224, 0.04], [0.2, 0.046], [0, 0.046]].map(p => new THREE.Vector2(...p)), 72), 0, 0, -0.12)
  }
  clear() {
    this.flavors = []; this.toppings = []; this.height = 0; this.tip = 0; this.time = {}
    this.ice.visible = this.sauce.visible = this.bits.sprinkles.visible = this.bits.nuts.visible = false
  }
  /** Stream has fallen `drop` (0..1) of the way; coils are at `p`; `tip` closes the peak. */
  pour(flavors, p, tip, drop = 1) {
    this.flavors = [...flavors]; this.height = p; this.tip = tip
    this.ice.material.userData.set(flavors); this.ice.visible = true
    this.ice.material.userData.u.uClip.value = drop < 1 ? SPOUT * (1 - drop) : -99
    this.swirl.shape(p, tip)
  }
  addTopping(id) {
    if (this.toppings.includes(id)) return
    this.toppings.push(id); this.time[id] = 0
    if (id === 'sauce') {
      const u = this.sauce.material.userData.u
      u.uTop.value = this.swirl.top + 0.01; u.uTall.value = this.swirl.top; this.sauce.visible = true
    } else this.scatter(id)
    this.step(0)
  }
  scatter(id) {
    const rnd = seeded(this.seed + id.length * 77 + Math.round(this.height * 1000)), g = this.swirl.geometry, P = g.attributes.position, M = g.attributes.normal, I = g.attributes.aI
    const mesh = this.bits[id], want = Math.round(COUNT[id] * (0.4 + 0.6 * this.height)), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q2 = new THREE.Quaternion()
    const colors = id === 'nuts' ? NUTS : SPRINKLES, spots = []
    for (let tries = 0; spots.length < want && tries < 40000; tries++) {
      const v = Math.floor(rnd() * P.count), ny = M.getY(v)
      if (v > P.count * 0.97 || I.getY(v) < 0.72 || P.getY(v) < 0.02 || ny < -0.12 || rnd() > 0.25 + 0.75 * ny + 0.35 * P.getY(v)) continue
      n.set(M.getX(v), ny, M.getZ(v))
      const at = new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)).addScaledVector(n, id === 'nuts' ? 0.008 : 0.005)
      if (spots.some(s => s.at.distanceToSquared(at) < (id === 'nuts' ? 0.0016 : 0.0007))) continue
      const q = new THREE.Quaternion().setFromUnitVectors(up, n)
      q.multiply(q2.setFromAxisAngle(up, rnd() * 6.28))
      if (id === 'sprinkles') q.multiply(q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + (rnd() - 0.5) * 0.5))
      spots.push({ at, q, n: n.clone(), deep: clamp(sauceOver(at, this.swirl.top) / 0.05) * (0.012 + I.getZ(v) * 0.75), s: id === 'nuts' ? 0.65 + rnd() * 0.75 : 0.85 + rnd() * 0.3, wait: rnd() * SPREAD, spin: rnd() * 9 })
      mesh.setColorAt(spots.length - 1, colors[Math.floor(rnd() * colors.length)])
    }
    mesh.count = spots.length; mesh.instanceColor.needsUpdate = true; mesh.userData.spots = spots; mesh.visible = true
  }
  /** Advance falling toppings. Returns whether anything moved. */
  step(dt) {
    let moved = false
    // sauce first: the others ride on it
    for (const id of [...this.toppings].sort((a, b) => (b === 'sauce') - (a === 'sauce'))) {
      const was = this.time[id]
      if (was > 2.2 && !(id !== 'sauce' && this.time.sauce - dt < 2.2)) continue
      const t = this.time[id] = was + dt; moved = true
      if (id === 'sauce') { this.sauce.material.userData.u.uFlow.value = 1 - (1 - clamp(t / 1.5)) ** 3; continue }
      const sauce = this.toppings.includes('sauce') ? clamp(this.time.sauce / 1.2) : 0 // sauce lifts what it flows under
      const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sp = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0.4, 0).normalize(), sc = new THREE.Vector3()
      this.bits[id].userData.spots.forEach((s, i) => {
        const f = clamp((t - s.wait) / FALL), left = 1 - f * f
        p.copy(s.at).addScaledVector(s.n, s.deep * sauce); p.y += left * 1.1; q.copy(s.q).multiply(sp.setFromAxisAngle(ax, left * s.spin))
        sc.setScalar(f > 0 ? s.s : 0); this.bits[id].setMatrixAt(i, m.compose(p, q, sc))
      })
      this.bits[id].instanceMatrix.needsUpdate = true
    }
    return moved
  }
  show(spec) {
    this.clear(); this.pour(spec.flavors, spec.height, 1)
    for (const t of spec.toppings) this.addTopping(t)
    this.step(3)
  }
}
