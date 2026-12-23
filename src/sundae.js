import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { TOPPINGS } from './rules.js'
import { iceMaterial, metal, paperMaterial, sauceMaterial, waferHeight, waferMaterial, waffleHeight, waffleMaterial } from './materials.js'
import { clamp, fbm, lerp, noise, seeded, smooth } from './util.js'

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
    this.rest = new Float32Array(n * 3); g.setAttribute('aRest', new THREE.BufferAttribute(this.rest, 3).setUsage(THREE.DynamicDrawUsage))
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
    this.top = top; this.rest.set(P)
    const g = this.geometry
    g.attributes.aRest.needsUpdate = true
    g.attributes.position.needsUpdate = g.attributes.aI.needsUpdate = true
    g.computeVertexNormals()
  }
}

function gridGeometry(rows, A, at) { // at(row, u) -> [radius, y, v, angle]
  const pos = [], uv = [], idx = []
  for (let i = 0; i < rows; i++) for (let j = 0; j <= A; j++) {
    const [r, y, v, a] = at(i, j / A); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(j / A, v)
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
const TURN = 0.75 // turns the rolled seam to one side of the camera
const join = u => smooth(0, 0.015, u) * smooth(1, 0.985, u) // both edges of the sheet meet
const lip = (u, v) => v > 0.97 ? (noise(u * 26, 3) - 0.5) * 0.02 * join(u) + Math.sin(u * 12.566 + 1) * 0.006 : 0
const seam = u => 0.016 * smooth(1, 0.94, u) * u // the sheet's outer edge overlaps where it was rolled
const waver = (u, v) => (noise(u * 7, v * 5) - 0.5) * 0.008 * join(u)
const FLOOR = -RIM, LET_GO = 0.72, FALL_G = 7, OVER = 1.75 // where the counter is; seconds until it slips; pull; how far it tips
/**
 * A failed ice cream: it sags forward, slips off the front of its cone and flops onto the marble.
 * Returns bend(p), which moves any point of the standing ice cream to where it is at time t.
 */
function flopAt(t, top) {
  const mid = 0.4 * top, edge = 0.3, low = FLOOR + 0.27
  const endY = mid * Math.cos(OVER) + edge * Math.sin(OVER), hit = LET_GO + Math.sqrt((endY - low) / FALL_G), since = t - hit
  const sag = smooth(0, 0.85, t), turn = OVER * smooth(0.45, hit, t), c = Math.cos(turn), s = Math.sin(turn), fall = clamp(t - LET_GO, 0, hit - LET_GO)
  const splat = since > 0 ? 1 - Math.exp(-since * 11) : 0, melt = smooth(0.15, 3, since), jig = since > 0 ? 0.16 * Math.exp(-since * 5) * Math.sin(since * 21) : 0
  const cy = Math.max(low, mid * c + edge * s - FALL_G * fall * fall) - 0.05 * melt, cz = edge + mid * s - edge * c + 0.35 * fall
  const tall = lerp(1, 0.4, splat) * (1 - 0.35 * melt) * (1 + jig), wide = (1 + 0.34 * splat + 0.18 * melt) * (1 - jig * 0.4)
  return {
    hit, since, turn, melt, x: 0, z: cz,
    bend(p) {
      const up = clamp(p.y / top, 0, 1.1), grow = 1 + 0.15 * sag * (1 - up), droop = sag * up * up
      const x = p.x * grow, y = p.y * (1 - 0.2 * sag) - 0.12 * droop - mid, z = p.z * grow + 0.34 * droop
      const ry = y * c - z * s, rz = y * s + z * c
      let h = cy - FLOOR + ry * (since > 0 ? tall : 1), out = wide
      if (h < 0.03) { out += Math.min(0.5, (0.03 - h) * 0.9) * (0.4 + splat); h = 0.012 + 0.018 * Math.exp((h - 0.03) * 9) }
      if (splat) out *= 1 + 0.34 * splat * (noise(Math.atan2(rz, x) * 2.2 + 9, 4) - 0.45) * clamp(1 - h * 1.5)
      return p.set(x * out, FLOOR + h, cz + rz * out)
    },
  }
}
function puddleGeometry() {
  const A = 96, V = 18, pos = [], info = [], idx = []
  for (let i = 0; i <= V; i++) for (let j = 0; j <= A; j++) {
    const d = i / V, a = j / A * 6.283185, x = Math.cos(a), z = Math.sin(a), R = 0.4 + 0.3 * (fbm(x * 1.6 + 5, z * 1.6 + 5, 3) - 0.45) + 0.1 * (noise(x * 4 + 9, z * 4 + 9) - 0.5)
    pos.push(x * R * d, 0.02 * Math.sqrt(Math.max(0, 1 - d ** 5)), z * R * d); info.push(fbm(x * d * 3 + 8, z * d * 3 + 2, 3) * 4 - 1.9, 1, 0)
  }
  for (let i = 0; i < V; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRest', g.attributes.position); g.setAttribute('aI', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
const DROPS = 18
function dropGeometry() {
  const g = new THREE.SphereGeometry(0.03, 14, 10), n = g.attributes.position.count
  g.setAttribute('aRest', g.attributes.position); g.setAttribute('aI', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [-1, 0.95, 0][i % 3]), 3)); return g
}
function coneGeometry() {
  const V = 96
  return gridGeometry(V + 14, 176, (i, u) => {
    const inset = i > V, v = inset ? 1 - (i - V - 1) / 30 : i / V, th = u * Math.PI * 2, rho = Math.max(0.02, v) * SLANT
    const r = rho * SIN + (inset ? -0.022 : waffleHeight(th, rho, SIN) * join(u) * 0.0085 * smooth(0, 0.15, v) + seam(u)) + waver(u, v)
    return [Math.max(0.004, r), v * LONG - LONG + lip(u, v), 1 - v, th + TURN]
  })
}
function dipGeometry() { // chocolate that set in runs down the outside and over the lip
  const V = 64
  return gridGeometry(V + 12, 176, (i, u) => {
    const th = u * Math.PI * 2, edge = 0.66 + 0.035 * Math.sin(th * 3 + 0.4) + 0.045 * Math.sin(th * 7 + 1) + 0.02 * Math.sin(th * 13)
    const inset = i > V, k = i / V, v = inset ? 1 - (i - V - 1) / 34 : lerp(edge, 1, k), thick = inset ? 0.009 : 0.014 * Math.sqrt(clamp((v - edge) / 0.03)) - 0.001, rho = v * SLANT
    const r = rho * SIN + (inset ? -0.022 - thick : waffleHeight(th, rho, SIN) * join(u) * 0.0058 + seam(u) + thick) + waver(u, v)
    return [r, v * LONG - LONG + lip(u, v) + 0.012 * smooth(0.96, 1, v), v, th + TURN]
  })
}
const WAFER = 0.84, CUP = 0.62
const waferR = y => y > -0.27 ? lerp(0.345, 0.325, -y / 0.27) : y > -0.34 ? lerp(0.325, 0.222, smooth(-0.27, -0.34, y)) : lerp(0.222, 0.178, (-y - 0.34) / 0.5)
function waferGeometry() {
  const V = 120
  return gridGeometry(V + 14, 176, (i, u) => {
    const inset = i > V, y = inset ? -(i - V - 1) / 60 : -WAFER * (1 - i / V)
    return [waferR(y) + (inset ? -0.02 : (waferHeight(u, y) - 1) * 0.007), y, -y / WAFER, u * Math.PI * 2]
  })
}
const cupR = y => lerp(0.352, 0.245, -y / CUP)
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 120)
function cupMeshes(paper) {
  const plain = new THREE.MeshPhysicalMaterial({ color: '#f4ecde', roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.35, side: THREE.DoubleSide }), roll = new THREE.TorusGeometry(0.352, 0.0125, 16, 140)
  roll.rotateX(Math.PI / 2)
  return [new THREE.Mesh(lathe([[0.245, -CUP], [cupR(-0.3), -0.3], [0.352, 0]]), paper), new THREE.Mesh(roll, plain), new THREE.Mesh(lathe([[0, -CUP + 0.03], [0.237, -CUP + 0.03], [0.344, 0]]), plain)]
}

/** The four things ice cream can sit in; each has its rim at y = 0. `foot` is how far it reaches down. */
let holders
export function holder(id) {
  if (!holders) {
    const waffle = waffleMaterial(SIN, SLANT), cone = coneGeometry(), choc = new THREE.MeshPhysicalMaterial({ color: '#3a190d', roughness: 0.27, clearcoat: 0.7, clearcoatRoughness: 0.14, side: THREE.DoubleSide })
    holders = {
      waffle: () => [new THREE.Mesh(cone, waffle)],
      dipped: ((dip = dipGeometry()) => () => [new THREE.Mesh(cone, waffle), new THREE.Mesh(dip, choc)])(),
      wafer: ((g = waferGeometry(), m = waferMaterial(WAFER)) => () => [new THREE.Mesh(g, m)])(),
      cup: ((m = paperMaterial()) => () => cupMeshes(m))(),
    }
  }
  const g = new THREE.Group(); g.add(...holders[id]())
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true } })
  return g
}
export const FOOT = { waffle: LONG, dipped: LONG, wafer: WAFER, cup: CUP }
const GRIP = { waffle: WIDE * (1 - 0.4 / LONG) + 0.018, dipped: WIDE * (1 - 0.4 / LONG) + 0.018, wafer: waferR(-0.4) + 0.016, cup: cupR(-0.4) + 0.016 }

/** A chopped nut: brown skin on the round side, pale flesh where the knife went through. */
function choppedGeometry() {
  let g = new THREE.IcosahedronGeometry(0.027, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5)
  const p = g.attributes.position, c = [], skin = new THREE.Color('#8a4d24'), flesh = new THREE.Color('#efd3a2'), k = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 0.86 + 0.3 * noise(x * 55 + 9, y * 55 + z * 41 + 9)
    let X = x * w * 1.35, Y = y * w * 0.85, Z = z * w; const cut = 0.007 + X * 0.18 + (noise(x * 160 + 5, z * 160 + 5) - 0.5) * 0.0035, side = 0.021 - Y * 0.3
    const open = Y > cut || X > side; if (Y > cut) Y = cut; if (X > side) X = side
    p.setXYZ(i, X, Y, Z); k.copy(open ? flesh : skin).multiplyScalar(0.88 + 0.24 * noise(x * 210 + 3, z * 210 + y * 160 + 3)); c.push(k.r, k.g, k.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g
}
/** A broken bit of cookie: flat snapped faces, crumbly all over. */
function crumbGeometry() {
  let g = new THREE.IcosahedronGeometry(0.027, 2); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5)
  const p = g.attributes.position, v = new THREE.Vector3(), snaps = [[1, 0.2, 0.1, 0.016], [-0.5, 0.1, 0.9, 0.017], [-0.6, -0.3, -0.8, 0.018], [0.1, 1, 0.2, 0.012], [0, -1, 0.1, 0.012]].map(([x, y, z, d]) => ({ n: new THREE.Vector3(x, y, z).normalize(), d }))
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    for (const { n, d } of snaps) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over) }
    v.multiplyScalar(0.84 + 0.36 * noise(v.x * 190 + 7, v.y * 190 + v.z * 150 + 7)); p.setXYZ(i, v.x * 1.15, v.y, v.z)
  }
  g.computeVertexNormals(); return g
}
const sprinkleGeometry = () => new THREE.CapsuleGeometry(0.0085, 0.042, 3, 7)
const SPRINKLES = ['#e8344e', '#ffcb2e', '#3fae5a', '#2f8fe0', '#ff7fb2', '#fff4e4', '#f57c26'].map(c => new THREE.Color(c))
const sprinkleMaterial = () => new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 })

const chipGeometry = () => lathe2([[0, -0.011], [0.021, -0.011], [0.0258, -0.007], [0.027, -0.001], [0.0245, 0.007], [0.018, 0.0145], [0.0105, 0.021], [0.0055, 0.028], [0.003, 0.035], [0, 0.037]], 20)
const mallowGeometry = () => lathe2([[0, -0.024], [0.02, -0.024], [0.027, -0.017], [0.0285, 0], [0.027, 0.017], [0.02, 0.024], [0, 0.024]], 16)
const lathe2 = (pts, n) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(12).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), n)
const shades = list => list.map(c => new THREE.Color(c))

/** Dry toppings. gap, pack: least distance between pieces on the ice cream and in the station; lie: tipped over at random; lean, big: how far they tip and how large they are in the station. */
let bits
export const dry = () => bits ??= {
  sprinkles: { geo: sprinkleGeometry(), mat: sprinkleMaterial(), colors: SPRINKLES, count: 210, gap: 0.026, rise: 0.005, size: [0.85, 0.3], lie: true, pack: 0.027, base: '#6b3a44' },
  nuts: { geo: choppedGeometry(), mat: new THREE.MeshPhysicalMaterial({ roughness: 0.55, vertexColors: true, clearcoat: 0.12, clearcoatRoughness: 0.5 }), colors: shades(['#ffffff', '#f3e6d6', '#fff3df', '#e6d2ba']), count: 120, gap: 0.04, rise: 0.008, size: [0.65, 0.75], pack: 0.046, base: '#5c3a20' },
  chips: { geo: chipGeometry(), mat: new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.3 }), colors: shades(['#3b1a0d', '#44200f', '#34160b']), count: 95, gap: 0.052, rise: 0.004, size: [0.85, 0.3], pack: 0.047, lean: 2.6, base: '#241008' },
  cookie: { geo: crumbGeometry(), mat: new THREE.MeshPhysicalMaterial({ roughness: 0.92, flatShading: true }), colors: shades(['#17110f', '#1f1714', '#120d0b', '#261b16', '#1a1311', '#efe6d6']), count: 260, gap: 0.024, rise: 0.003, size: [0.28, 0.5], pack: 0.034, big: 1.75, lean: 3, base: '#15100e' },
  mallows: { geo: mallowGeometry(), mat: new THREE.MeshPhysicalMaterial({ roughness: 0.78, sheen: 0.6, sheenColor: new THREE.Color('#fff') }), colors: shades(['#fffaf3', '#fff6ec', '#fffdf9']), count: 48, gap: 0.075, rise: 0.012, size: [0.9, 0.3], lie: true, pack: 0.054, base: '#cfc4b4' },
}
export const SAUCES = TOPPINGS.filter(t => t.sauce)
const PHASE = i => i * 2.3
let brass
const FALL = 0.55, SPREAD = 0.75

/** How far above the sauce's lower edge a point is; the same curve as sauceEdge in materials.js. */
function sauceOver(p, top, phase) {
  const a = Math.atan2(p.z, p.x) + phase, l = 0.5 + 0.1 * Math.sin(a * 3 + 1.1) + 0.11 * Math.sin(a * 5 + 4) + 0.13 * Math.sin(a * 9 + 0.6) + 0.05 * Math.sin(a * 14)
  return p.y - (top - Math.max(0.3, l) * top * 1.08)
}

/** A cone in its brass stand, with whatever has been poured and scattered on it. */
export class Sundae {
  constructor(seed) {
    this.root = new THREE.Group(); this.top = new THREE.Group(); this.top.position.y = RIM; this.root.add(this.top)
    this.seed = seed; this.swirl = new Swirl()
    this.ice = new THREE.Mesh(this.swirl.geometry, iceMaterial())
    this.sauces = Object.fromEntries(SAUCES.map((t, i) => [t.id, new THREE.Mesh(this.swirl.geometry, sauceMaterial(t.sauce, PHASE(i), i * 0.004))]))
    this.bits = Object.fromEntries(Object.entries(dry()).map(([id, d]) => [id, new THREE.InstancedMesh(d.geo, d.mat, d.count)]))
    this.top.add(this.ice, ...Object.values(this.sauces), ...Object.values(this.bits))
    this.stand(brass ??= metal('#c8954a', 0.22))
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false } })
    for (const m of Object.values(this.sauces)) m.castShadow = false
    this.holders = Object.fromEntries(Object.keys(FOOT).map(id => { const g = holder(id); g.visible = false; this.top.add(g); return [id, g] }))
    this.clear()
  }
  stand(brass) {
    const y = RIM - 0.4, r = GRIP.waffle, add = (g, x, yy, z) => { const m = new THREE.Mesh(g, brass); m.position.set(x, yy, z); this.root.add(m); return m }
    this.rings = Object.fromEntries(Object.entries(GRIP).map(([id, w]) => { const m = add(new THREE.TorusGeometry(w, 0.017, 16, 72), 0, y, 0); m.rotation.x = Math.PI / 2; return [id, m] }))
    add(new THREE.CylinderGeometry(0.016, 0.016, y - 0.04, 20), 0, y / 2 + 0.02, -r - 0.09)
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 16), 0, y, -r - 0.045).rotation.x = Math.PI / 2
    add(new THREE.SphereGeometry(0.026, 24, 16), 0, y, -r - 0.09)
    add(new THREE.LatheGeometry([[0.228, 0], [0.235, 0.006], [0.235, 0.026], [0.224, 0.04], [0.2, 0.046], [0, 0.046]].map(p => new THREE.Vector2(...p)), 72), 0, 0, -0.12)
  }
  /** Put a cone or cup in the stand, or null to empty it. */
  hold(id) {
    this.holder = id; for (const k in this.holders) { this.holders[k].visible = k === id; this.rings[k].visible = k === (id ?? 'waffle') }
  }
  clear() {
    this.hold(null); this.flopping = null; this.root.position.y = 0; this.root.rotation.x = 0
    if (this.puddle) this.puddle.visible = this.drops.visible = false
    this.flavors = []; this.toppings = []; this.height = 0; this.tip = 0; this.time = {}
    for (const m of [this.ice, ...Object.values(this.sauces), ...Object.values(this.bits)]) m.visible = false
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
    if (this.sauces[id]) {
      const u = this.sauces[id].material.userData.u
      u.uTop.value = this.swirl.top + 0.01; u.uTall.value = this.swirl.top; this.sauces[id].visible = true
    } else this.scatter(id)
    this.step(0)
  }
  scatter(id) {
    const rnd = seeded(this.seed + id.length * 77 + Math.round(this.height * 1000)), g = this.swirl.geometry, P = g.attributes.position, M = g.attributes.normal, I = g.attributes.aI
    const mesh = this.bits[id], d = dry()[id], want = Math.round(d.count * (0.4 + 0.6 * this.height)), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q2 = new THREE.Quaternion()
    const colors = d.colors, spots = [], others = this.toppings.filter(t => t !== id && this.bits[t]).flatMap(t => this.bits[t].userData.spots)
    for (let tries = 0; spots.length < want && tries < 40000; tries++) {
      const v = Math.floor(rnd() * P.count), ny = M.getY(v)
      if (v > P.count * 0.97 || I.getY(v) < 0.72 || P.getY(v) < 0.02 || ny < -0.12 || rnd() > 0.25 + 0.75 * ny + 0.35 * P.getY(v)) continue
      n.set(M.getX(v), ny, M.getZ(v))
      const at = new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)).addScaledVector(n, d.rise)
      if (spots.some(s => s.at.distanceToSquared(at) < d.gap ** 2) || others.some(s => s.at.distanceToSquared(at) < 0.0009)) continue
      const q = new THREE.Quaternion().setFromUnitVectors(up, n)
      q.multiply(q2.setFromAxisAngle(up, rnd() * 6.28))
      if (d.lie) q.multiply(q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + (rnd() - 0.5) * 0.5))
      spots.push({ at, q, n: n.clone(), deep: SAUCES.map((_, i) => clamp(sauceOver(at, this.swirl.top, PHASE(i)) / 0.05) * (0.007 + i * 0.003 + I.getZ(v) * 0.45)), s: d.size[0] + rnd() * d.size[1], wait: rnd() * SPREAD, spin: rnd() * 9 })
      mesh.setColorAt(spots.length - 1, colors[Math.floor(rnd() * colors.length)])
    }
    mesh.count = spots.length; mesh.instanceColor.needsUpdate = true; mesh.userData.spots = spots; mesh.visible = true
  }
  /** Advance falling toppings. Returns whether anything moved. */
  step(dt) {
    if (this.flopping) return this.flopStep(dt)
    let moved = false
    // sauce first: the others ride on it
    for (const id of [...this.toppings].sort((a, b) => !!this.sauces[b] - !!this.sauces[a])) {
      const was = this.time[id]
      if (was > 2.2 && !(this.bits[id] && SAUCES.some(t => this.time[t.id] - dt < 2.2))) continue
      const t = this.time[id] = was + dt; moved = true
      if (this.sauces[id]) { this.sauces[id].material.userData.u.uFlow.value = 1 - (1 - clamp(t / 1.5)) ** 3; continue }
      const flow = SAUCES.map(t => clamp((this.time[t.id] ?? 0) / 1.2)) // sauce lifts what it flows under
      const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sp = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0.4, 0).normalize(), sc = new THREE.Vector3()
      this.bits[id].userData.spots.forEach((s, i) => {
        const f = clamp((t - s.wait) / FALL), left = 1 - f * f
        p.copy(s.at).addScaledVector(s.n, Math.max(...s.deep.map((d, i) => d * flow[i]))); p.y += left * 1.1; q.copy(s.q).multiply(sp.setFromAxisAngle(ax, left * s.spin))
        sc.setScalar(f > 0 ? s.s : 0); this.bits[id].setMatrixAt(i, m.compose(p, q, sc))
      })
      this.bits[id].instanceMatrix.needsUpdate = true
    }
    return moved
  }
  /** Slip off the cone and flop. step() plays it. */
  flop() {
    if (!this.ice.visible || this.flopping) return
    this.step(3) // whatever was still falling has landed
    if (!this.puddle) {
      const wet = iceMaterial(); wet.roughness = 0.28; wet.clearcoat = 0.8; wet.clearcoatRoughness = 0.12; wet.side = THREE.FrontSide
      this.puddle = new THREE.Mesh(puddleGeometry(), wet); this.drops = new THREE.InstancedMesh(dropGeometry(), wet, DROPS); this.drops.frustumCulled = false
      this.puddle.receiveShadow = this.drops.castShadow = this.drops.receiveShadow = true; this.top.add(this.puddle, this.drops)
    }
    this.puddle.material.userData.set(this.flavors); this.flopping = { t: 0, top: this.swirl.top }
  }
  flopStep(dt) {
    const F = this.flopping; if (F.t > 4.3) return false
    F.t += dt
    const { t, top } = F, f = flopAt(t, top), R = this.swirl.rest, P = this.swirl.pos, v = new THREE.Vector3()
    for (let i = 0; i < R.length; i += 3) { f.bend(v.set(R[i], R[i + 1], R[i + 2])); P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z }
    this.swirl.geometry.attributes.position.needsUpdate = true; this.swirl.geometry.computeVertexNormals()
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), f.turn), one = new THREE.Vector3(), rnd = seeded(this.seed)
    for (const id of this.toppings) if (this.bits[id]) {
      this.bits[id].userData.spots.forEach((s, i) => {
        f.bend(v.copy(s.at)); const loose = rnd(), way = rnd() * 6.283, far = rnd()
        if (loose < 0.4 && f.since > 0) { // some are knocked off and skitter over the counter
          const go = 1 - Math.exp(-f.since * 4), r = (0.25 + 0.4 * far) * go, hop = Math.max(0, Math.sin(Math.min(1, f.since / 0.4) * Math.PI)) * 0.3 * far
          v.x = lerp(v.x, Math.cos(way) * (0.3 + r), go); v.z = lerp(v.z, f.z + Math.sin(way) * (0.3 + r), go); v.y = lerp(v.y, FLOOR + 0.014, go) + hop
        } else v.y += 0.012
        this.bits[id].setMatrixAt(i, m.compose(v, q.copy(tip).multiply(s.q), one.setScalar(s.s)))
      })
      this.bits[id].instanceMatrix.needsUpdate = true
    }
    const wet = f.since > 0; this.puddle.visible = this.drops.visible = wet
    if (wet) {
      this.puddle.position.set(0, FLOOR + 0.001, f.z); this.puddle.scale.set(0.75 + 0.55 * (1 - Math.exp(-f.since * 5)) + 0.25 * f.melt, 1, 0.75 + 0.45 * (1 - Math.exp(-f.since * 5)) + 0.25 * f.melt)
      for (let i = 0; i < DROPS; i++) {
        const a = i / DROPS * 6.283 + rnd() * 0.5, land = 0.22 + rnd() * 0.22, k = Math.min(1, f.since / land), r = 0.3 + (0.3 + 0.42 * rnd()) * k, big = 0.35 + rnd() * 0.75, flat = k < 1 ? 1 : 0.35
        m.compose(v.set(Math.cos(a) * r, FLOOR + 0.004 + Math.sin(k * Math.PI) * 0.34 * land * 2, f.z + Math.sin(a) * r), q.identity(), one.set(big * (2 - flat) * 0.8, big * flat, big * (2 - flat) * 0.8)); this.drops.setMatrixAt(i, m)
      }
      this.drops.instanceMatrix.needsUpdate = true
    }
    if (wet && !F.hit) { F.hit = true; this.onSplat?.() }
    return true
  }
  show(spec) {
    this.clear(); this.hold(spec.holder); this.pour(spec.flavors, spec.height, 1)
    for (const t of spec.toppings) this.addTopping(t)
    this.step(3)
  }
}
