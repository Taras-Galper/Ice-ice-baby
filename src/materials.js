import * as THREE from 'three'
import { FLAVORS } from './rules.js'
import { clamp, fbm, noise, smooth } from './util.js'

export const FLAVOR = Object.fromEntries(FLAVORS.map(f => [f.id, f]))

const GLSL_NOISE = `
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 bumpBy(vec3 n, vec3 p, float h){ // tilt the normal by the screen-space slope of h
 vec3 sx=dFdx(p), sy=dFdy(p); vec3 r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1);
 vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); vec3 t=abs(d)*n-g; float l=length(t); return l>1e-12?t/l:n; }
`

/** Soft-serve. Geometry carries aI = (flavor side, openness to light, groove depth) and aRest, its shape before any flop. */
export function iceMaterial(ids = ['vanilla']) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.5, clearcoat: 0.28, clearcoatRoughness: 0.32, envMapIntensity: 0.85, side: THREE.DoubleSide })
  const u = m.userData.u = {
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uFA: { value: new THREE.Color() }, uFB: { value: new THREE.Color() },
    uFl: { value: new THREE.Vector2() }, uTwist: { value: 0 }, uClip: { value: -99 },
  }
  m.userData.set = list => {
    const a = FLAVOR[list[0]] ?? FLAVORS[0], b = FLAVOR[list[1]] ?? a
    u.uA.value.set(a.color); u.uB.value.set(b.color); u.uFA.value.set(a.fleck); u.uFB.value.set(b.fleck)
    u.uFl.value.set(a.flecks, b.flecks); u.uTwist.value = list.length > 1 ? 1 : 0
  }
  m.userData.set(ids)
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aI, aRest; varying vec3 vI; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=aI; vO=aRest;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vI; varying vec3 vO; uniform vec3 uA,uB,uFA,uFB; uniform vec2 uFl; uniform float uTwist,uClip;${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `
 if(vO.y<uClip) discard;
 float k=uTwist*smoothstep(-.07,.07,vI.x+(n3(vO*26.)-.5)*.3);
 vec3 ice=mix(uA,uB,k);
 vec3 cell=floor(vO*85.); vec3 q=fract(vO*85.)-.5-(vec3(h3(cell),h3(cell+7.),h3(cell+13.))-.5)*.5;
 float fl=step(1.-mix(uFl.x,uFl.y,k)*.5,h3(cell+3.))*smoothstep(.27,.16,length(q));
 ice=mix(ice,mix(uFA,uFB,k),fl*.75);
 ice*=.95+.1*n3(vO*9.);
 float open=vI.y;
 // light that enters ice cream leaves tinted, so shade is more saturated, not just darker
 diffuseColor.rgb=pow(ice,vec3(1.+(1.-open)*.7))*mix(.34,1.,open);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 normal=bumpBy(normal,-vViewPosition,n3(vO*30.)*.0032+n3(vO*120.)*.0009);`)
      .replace('#include <opaque_fragment>', ` outgoingLight+=diffuseColor.rgb*.07;
 #include <opaque_fragment>`)
  }
  return m
}

/** Sauce: the swirl's own surface, puffed out wherever sauce has flowed. */
export function sauceMaterial(color, phase, lift) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.1, alphaToCoverage: true })
  const u = m.userData.u = { uTop: { value: 1 }, uTall: { value: 1 }, uFlow: { value: 0 }, uPhase: { value: phase }, uLift: { value: lift } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    const mask = `uniform float uTop,uTall,uFlow,uPhase,uLift; varying vec3 vO; varying vec3 vI;
float sauceEdge(vec3 p){ float a=atan(p.z,p.x)+uPhase;
 float l=.5+.1*sin(a*3.+1.1)+.11*sin(a*5.+4.)+.13*sin(a*9.+.6)+.05*sin(a*14.);
 return p.y-(uTop-uFlow*max(.3,l)*uTall*1.08); }`
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aI, aRest;${mask}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 vI=aI; vO=aRest; float e=sauceEdge(aRest);
 vec4 at=modelViewMatrix*vec4(position,1.); // thin out where the surface turns away, or far-side drips peek past the outline
 float toward=smoothstep(-.05,.45,dot(normalize(normalMatrix*normal),normalize(-at.xyz)));
 transformed+=normal*toward*(.013*sqrt(clamp(e/.05,0.,1.))+aI.z*.75*clamp(e/.06,0.,1.)+.0015+uLift*step(0.,e))*clamp((uTop-aRest.y)/.05,.05,1.);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${mask}${GLSL_NOISE}`)
      .replace('#include <color_fragment>', ' float e=sauceEdge(vO)+(n3(vO*22.)-.5)*.03; float edge=clamp(e/max(fwidth(e),1e-4)+.5,0.,1.); if(edge<=0.||uFlow<=0.) discard; diffuseColor.a=edge;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 float facing=abs(dot(normal,normalize(vViewPosition))); // screen-space slopes run wild where the surface turns away
 vec3 bumped=bumpBy(normal,-vViewPosition,.013*smoothstep(-.01,.05,e)); if(facing>.3) normal=normalize(mix(normal,bumped,smoothstep(.3,.6,facing)));
 float away=dot(normal,normalize(vViewPosition)); normal=normalize(normal+normalize(vViewPosition)*max(0.,.3-away));`)
      .replace('#include <opaque_fragment>', ` outgoingLight*=mix(.25,1.,vI.y);
 #include <opaque_fragment>`)
  }
  return m
}

function canvasPair(w, h, fn) {
  const c = document.createElement('canvas'), b = document.createElement('canvas')
  c.width = b.width = w; c.height = b.height = h
  const g = c.getContext('2d'), k = b.getContext('2d'), gi = g.createImageData(w, h), ki = k.createImageData(w, h)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const [r, gg, bl, height, rough] = fn(x / w, y / h)
    gi.data[i] = r; gi.data[i + 1] = gg; gi.data[i + 2] = bl; gi.data[i + 3] = 255
    // red: height for the bump map, green: roughness
    ki.data[i] = height * 255; ki.data[i + 1] = rough * 255; ki.data[i + 3] = 255
  }
  g.putImageData(gi, 0, 0); k.putImageData(ki, 0, 0)
  const map = new THREE.CanvasTexture(c), data = new THREE.CanvasTexture(b)
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = data.anisotropy = 8
  return { map, data }
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Raised grid of a waffle iron, laid out flat before the cone is rolled. */
export function waffleHeight(theta, rho, sinHalf) {
  const al = (theta - Math.PI) * sinHalf + Math.PI / 4, X = rho * Math.cos(al) * 8.6, Y = rho * Math.sin(al) * 8.6
  const line = v => { const f = Math.abs(v - Math.round(v)); return 1 - smooth(0.06, 0.24, f) }
  return Math.max(line(X), line(Y))
}
export function waffleMaterial(sinHalf, slant) {
  const { map, data } = canvasPair(1024, 512, (u, v) => {
    const th = u * Math.PI * 2, rho = v * slant, r = waffleHeight(th, rho, sinHalf)
    const x = Math.cos(th) * 3, z = Math.sin(th) * 3
    const blot = fbm(x + v * 5 + 9, z + v * 4), grain = noise(u * 420, v * 260)
    let c = mix3([222, 160, 86], [168, 98, 42], clamp(r * 0.62 + (blot - 0.47) * 1.5))
    c = mix3(c, [118, 62, 25], clamp(smooth(0.55, 0.72, blot) * 0.5 + smooth(0.25, 0, v) * 0.35 + smooth(0.965, 1, v) * 0.45))
    const s = 0.93 + grain * 0.12, bub = noise(u * 130, v * 70) > 0.82 ? 0.25 : 0
    return [c[0] * s, c[1] * s, c[2] * s, clamp(0.45 + r * 0.2 + grain * 0.22 - bub), 0.62 + 0.25 * grain - r * 0.08]
  })
  map.wrapS = data.wrapS = THREE.RepeatWrapping
  return new THREE.MeshPhysicalMaterial({ map, bumpMap: data, bumpScale: 1.6, roughnessMap: data, roughness: 1, sheen: 0.25, sheenColor: new THREE.Color('#ffc27a'), envMapIntensity: 0.6, side: THREE.DoubleSide })
}

/** Squares pressed into a plain wafer cone; u runs round it, y down from the rim. */
export const waferHeight = (u, y) => {
  const line = v => { const f = Math.abs(v - Math.round(v)); return 1 - smooth(0.05, 0.16, f) }
  if (y > -0.05) return 0.9
  return y > -0.29 ? Math.max(line(u * 28), line((y + 0.05) / 0.12)) : y < -0.35 ? Math.max(line(u * 16), line((y + 0.35) / 0.115)) : 0.9
}
export function waferMaterial(tall) {
  const { map, data } = canvasPair(1024, 512, (u, v) => {
    const y = -tall * (1 - v), h = waferHeight(u, -tall * v), x = Math.cos(u * 6.2832) * 3, z = Math.sin(u * 6.2832) * 3, g = noise(u * 480, v * 260)
    let c = mix3([232, 186, 118], [216, 160, 88], clamp((1 - h) * 0.5 + (fbm(x + 5, z + v * 3) - 0.47) * 1.6))
    c = mix3(c, [176, 112, 52], clamp(smooth(0.035, 0, v) * 0.5 + smooth(0.6, 0.75, fbm(x * 2, z * 2 + v * 5)) * 0.4))
    const s = 0.95 + g * 0.08; return [c[0] * s, c[1] * s, c[2] * s, clamp(0.4 + h * 0.3 + g * 0.18), 0.7 + g * 0.2]
  })
  map.flipY = data.flipY = false; map.wrapS = data.wrapS = THREE.RepeatWrapping
  return new THREE.MeshPhysicalMaterial({ map, bumpMap: data, bumpScale: 1.2, roughnessMap: data, roughness: 1, envMapIntensity: 0.6, side: THREE.DoubleSide })
}
/** Coated paper with printed stripes. */
export function paperMaterial() {
  const { map, data } = canvasPair(1024, 64, (u, v) => {
    const f = Math.abs(((u * 22) % 1) - 0.5), red = 1 - smooth(0.235, 0.25, f), g = noise(u * 300, v * 40), seam = 1 - 0.18 * smooth(0.003, 0, Math.abs(u - 0.62))
    const c = mix3([246, 239, 226], [196, 48, 42], red); return [c[0] * seam, c[1] * seam, c[2] * seam, 0.5, 0.36 + g * 0.12]
  })
  map.wrapS = data.wrapS = THREE.RepeatWrapping
  return new THREE.MeshPhysicalMaterial({ map, roughnessMap: data, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 0.7 })
}
export function marbleMaterial() {
  const { map, data } = canvasPair(1024, 1024, (u, v) => {
    const x = u * 5, y = v * 5, wx = fbm(x + 3, y + 8, 5) * 2.4, wy = fbm(x + 30, y + 1, 5) * 2.4
    const vein = Math.pow(1 - Math.abs(2 * fbm(x * 0.7 + wx, y * 0.7 + wy, 5) - 0.94), 26)
    const thin = Math.pow(1 - Math.abs(2 * fbm(x * 1.7 + wy + 40, y * 1.7 + wx, 4) - 0.9), 60)
    let c = mix3([226, 227, 226], [198, 201, 203], fbm(x * 0.8 + 11, y * 0.8, 4))
    c = mix3(c, [104, 108, 112], clamp(vein * 0.6)); c = mix3(c, [140, 134, 124], clamp(thin * 0.45))
    return [...c, 0.5, 0.18 + vein * 0.12 + noise(u * 90, v * 90) * 0.05]
  })
  map.wrapS = map.wrapT = data.wrapS = data.wrapT = THREE.MirroredRepeatWrapping
  map.repeat.set(2.4, 1); data.repeat.set(2.4, 1)
  return new THREE.MeshPhysicalMaterial({ map, roughnessMap: data, roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.75 })
}

/** Brushed sheet steel; the grain runs left to right. */
export function steelMaterial() {
  const { map, data } = canvasPair(512, 512, (u, v) => {
    const grain = noise(u * 5, v * 420) * 0.6 + noise(u * 16 + 40, v * 512) * 0.4, wear = fbm(u * 3 + 2, v * 3 + 7, 3)
    const c = 176 + grain * 26 + wear * 14; return [c, c * 0.992, c * 0.975, grain, 0.34 + grain * 0.16 + wear * 0.08]
  })
  for (const t of [map, data]) { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(0.7, 0.7) }
  return new THREE.MeshPhysicalMaterial({ map, bumpMap: data, bumpScale: 0.35, roughnessMap: data, roughness: 1, metalness: 0.85, envMapIntensity: 1.1 })
}
export const metal = (color, roughness) => new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, envMapIntensity: 1.15 })
