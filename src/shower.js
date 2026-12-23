import * as THREE from 'three'
import { RIM, dry } from './sundae.js'
import { clamp, lerp, seeded } from './util.js'

const MOST = 420, G = 7.5
/** Sprinkles that rain on a good match, bounce on the marble and roll off the cones. */
export class Shower {
  constructor(scene) {
    const d = dry().sprinkles
    this.mesh = new THREE.InstancedMesh(d.geo, d.mat, MOST); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const rnd = seeded(8); for (let i = 0; i < MOST; i++) this.mesh.setColorAt(i, d.colors[Math.floor(rnd() * d.colors.length)])
    this.bits = []; scene.add(this.mesh)
  }
  clear() { this.bits = []; this.mesh.visible = false; this.busy = false }
  /** cones: [{ x, top }], top measured above the rim. */
  start(count, cones, over = 1.1) {
    const rnd = Math.random; this.cones = cones; this.clock = 0; this.busy = true
    this.bits = Array.from({ length: Math.min(MOST, count) }, () => ({
      p: new THREE.Vector3((rnd() - 0.5) * 2.3, 3.2 + rnd() * 0.5, rnd() ** 1.4 * 1.5 - 0.35), v: new THREE.Vector3((rnd() - 0.5) * 0.5, -1 - rnd(), (rnd() - 0.5) * 0.4),
      e: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6), w: (rnd() - 0.5) * 22, wait: rnd() * over, rest: false,
    }))
    this.mesh.count = this.bits.length; this.mesh.visible = true
  }
  step(dt) {
    if (!this.busy) return false
    this.clock += dt; this.busy = false
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3()
    this.bits.forEach((b, i) => {
      const on = this.clock > b.wait
      if (!b.rest) {
        this.busy = true
        if (on) {
          b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); b.e.x += b.w * dt; b.e.z += b.w * 0.6 * dt
          for (const c of this.cones) {
            const y = b.p.y - RIM, r = y < 0 ? lerp(0.06, 0.34, clamp(b.p.y / RIM)) : 0.38 * clamp(1 - y / c.top) ** 0.6, dx = b.p.x - c.x, dz = b.p.z, d = Math.hypot(dx, dz) || 1e-4
            if (y < c.top && d < r) { // glance off, outward
              b.p.x = c.x + dx / d * r; b.p.z = dz / d * r; const out = 0.45 + Math.random() * 0.5
              b.v.set(dx / d * out, Math.abs(b.v.y) * 0.22, dz / d * out)
            }
          }
          if (b.p.y < 0.01 && b.v.y < 0 && Math.abs(b.p.z - 0.85) < 2.4) {
            b.p.y = 0.01
            if (b.v.y > -0.7) { b.rest = true; b.e.set(Math.PI / 2, 0, b.e.z) } else { b.v.y *= -0.34; b.v.x = b.v.x * 0.6 + (Math.random() - 0.5) * 0.5; b.v.z = b.v.z * 0.6 + (Math.random() - 0.5) * 0.5; b.w *= 0.6 }
          }
        }
      }
      this.mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.e), on ? one : none))
    })
    this.mesh.instanceMatrix.needsUpdate = true
    return true
  }
}
