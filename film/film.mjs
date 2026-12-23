// Films a short square clip of the real game, frame by frame, with its own sounds. CUT=short (12 s) or CUT=long (16 s).
// node film/film.mjs <out dir> stills 0.5,3.2     a few frames to look at
// node film/film.mjs <out dir> part 0 180         frames 0 to 179 (parts can run side by side)
// node film/film.mjs <out dir> sound              the game's own sounds, as sound.wav
// The orders are chosen and the taps scripted; steps where time runs faster than real play are listed in `warp`: from, to, how many times faster.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const [dir, mode, a, b] = process.argv.slice(2), FPS = 30
const CUT = {
  short: {
    secs: 12, n: 2, score: 1310, order: { flavors: ['strawberry'], toppings: ['sprinkles'], height: 0.42 }, show: 1.35, finger: [1.9, 6.7],
    T: { cone: 2.2, one: 2.95, pour: 3.4, stop: 5.2, bits: 5.7, serve: 6.5, cut: 9.15, end: 10.75 },
    warp: [[1.35, 1.9, 1.4], [3.4, 5.3, 1.4], [5.3, 7.7, 1.25], [7.7, 9.15, 1.2], [9.15, 10.75, 1.2]], caps: [[0, 1.4, 'Look\nhard.'], [1.9, 4.1, 'Now make\nit again.'], [4.3, 6.4, 'From\nmemory.']],
  },
  long: {
    secs: 16, n: 6, score: 4120, order: { flavors: ['strawberry', 'vanilla'], toppings: ['sprinkles', 'sauce'], height: 0.6 }, show: 1.7, finger: [2.4, 9.1],
    T: { cone: 2.8, one: 3.6, two: 4.05, pour: 4.5, stop: 6.8, sauce: 7.4, bits: 7.9, serve: 8.9, cut: 12.1, end: 14.2 },
    warp: [[1.7, 2.4, 1.1], [4.5, 6.85, 1.5], [6.85, 8.9, 1.1], [8.9, 10.15, 1.2]], caps: [[0, 1.75, 'Look\nhard.'], [2.4, 5.2, 'Now make\nit again.'], [5.4, 8.8, 'From\nmemory.']],
  },
}[process.env.CUT ?? 'short'], FRAMES = CUT.secs * FPS
const picks = mode === 'stills' ? a.split(',').map(t => Math.round(t * FPS)) : null, from = mode === 'part' ? +a : 0, to = mode === 'part' ? +b : mode === 'sound' ? FRAMES : Math.max(...picks) + 1
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await browser.newPage({ viewport: { width: 720, height: 720 }, deviceScaleFactor: 1.5 }); p.on('pageerror', e => console.log('ERR', e.message))
await p.addInitScript(secs => {
  let n = 7; Math.random = () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  window.filmTime = 0 // the game's sounds are laid onto an offline track at film time
  window.AudioContext = class extends OfflineAudioContext { constructor() { super(1, 48000 * secs, 48000); Object.defineProperty(this, 'currentTime', { get: () => window.filmTime }); Object.defineProperty(this, 'state', { get: () => 'running' }); window.track = this }
    createGain() { const g = super.createGain(); if (window.hush) g.connect = () => g; return g } }
}, CUT.secs)
await p.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname + '#still'); await p.waitForFunction('window.scene3d'); await p.evaluate(() => document.fonts.ready)
await p.evaluate(({ T, warp: WARP, caps: CAPS, order, n: first, score: had, show: shown, finger: [F0, F1] }) => {
  const { state: s, shop, step, draw } = scene3d, $ = id => document.getElementById(id), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), S = x => (x = clamp(x), x * x * (3 - 2 * x))
  document.body.insertAdjacentHTML('beforeend', `<style>
    .cap{position:fixed;left:40px;top:172px;font-size:58px;line-height:1.02;font-weight:700;letter-spacing:-.035em;white-space:pre;text-shadow:0 2px 24px #000a;pointer-events:none}
    #finger{position:fixed;left:0;top:0;width:58px;height:58px;margin:-29px;border-radius:50%;background:#ffffff4d;border:3px solid #fff;box-shadow:0 3px 14px #0007;pointer-events:none}
    #end{position:fixed;inset:0;background:linear-gradient(#0b1412b0,#0b1412ee 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none}
    #end b{font-size:104px;line-height:1;letter-spacing:-.045em}#end i{font-style:normal;font-size:34px;margin:20px 0 38px;font-weight:600}#end u{text-decoration:none;font-size:41px;font-weight:700;color:#2a1d14;background:#e9bd74;border-radius:16px;padding:17px 26px 19px}
  </style><div class="cap"></div><div id="finger"></div><div id="end"><b>Ice Ice Baby</b><i>Free in your browser</i><u>taftaras.com/ice-ice-baby</u></div>`)
  const cap = document.querySelector('.cap'), finger = $('finger'), end = $('end'), chip = name => [...document.querySelectorAll('#bowls button')].find(b => b.textContent === name)
  const go = n => $('go').dispatchEvent(n === 'click' ? new MouseEvent('click', { bubbles: true }) : new PointerEvent(n, { pointerId: 1, button: 0, bubbles: true }))
  const stage = (n, order, score = 0) => { s.n = n; Object.assign(s.order, order); s.score = s.shown = score; $('score').firstElementChild.textContent = score.toLocaleString('en'); shop.order.show(s.order); shop.dirty() }
  const FIRST = { holder: 'waffle', look: 4.6, patience: 21, pass: 50, ...order }
  const ACTS = [ // seconds, what happens
    [0, () => { $('start').click(); stage(first, FIRST, had); s.t = FIRST.look - shown; shop.look('show', true) }],
    [T.cone, () => chip('Waffle').click()], [T.one, () => chip('Strawberry').click()], ...(T.two ? [[T.two, () => chip('Vanilla').click()]] : []),
    [T.pour, () => go('pointerdown')], ...(T.sauce ? [[T.sauce, () => chip('Choc sauce').click()]] : []), [T.bits, () => chip('Sprinkles').click()], [T.serve, () => { go('pointerdown'); go('pointerup'); go('click') }],
    [T.cut, () => { // cut: another order, badly remembered, made off camera and in silence
      window.hush = true
      s.streak = 0; s.phase = 'judge'; s.t = 9; $('next').click(); stage(9, { holder: 'waffle', flavors: ['strawberry', 'vanilla'], toppings: ['sprinkles'], height: 0.55, pass: 60, look: 5, patience: 22 }, 7430)
      for (let i = 0; i < 400 && s.phase !== 'make'; i++) step(0.05)
      chip('Cup').click(); for (let i = 0; i < 40; i++) step(0.05); chip('Mint chip').click(); chip('Coffee').click(); go('pointerdown'); while (s.p < 0.95) step(0.05); go('pointerup'); go('click'); for (let i = 0; i < 20; i++) step(0.05)
      chip('Nuts').click(); for (let i = 0; i < 40; i++) step(0.05); go('pointerdown'); go('pointerup'); go('click'); while (s.t < 1.72) step(0.04)
      window.hush = false; s.ends = 99 // stay on the puddle until the end card
    }],
  ]
  const PATH = [[F0, null], [T.cone, () => chip('Waffle')], [T.cone + 0.15, () => chip('Waffle')], [T.one, () => chip('Strawberry')], T.two && [T.two, () => chip('Vanilla')], [T.pour, () => $('go')], [T.stop, () => $('go')],
    T.sauce && [T.sauce, () => chip('Choc sauce')], [T.bits, () => chip('Sprinkles')], [T.bits + 0.12, () => chip('Sprinkles')], [T.serve - 0.05, () => $('go')], [F1, null]].filter(Boolean), TAPS = [T.cone, T.one, T.two, T.sauce, T.bits, T.serve].filter(Boolean)
  const at = el => { const r = (typeof el === 'function' ? el() : null)?.getBoundingClientRect(); return r && r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null }
  const seen = new Set(); let last = -1, let_go = false, pos = [420, 640]
  window.film = (f, show) => {
    const t = f / 30; window.filmTime = t
    for (const [w, act] of ACTS) if (w > last && w <= t + 1e-6) act()
    last = t + 1e-6
    const k = WARP.find(w => t >= w[0] && t < w[1])?.[2] ?? 1, n = Math.ceil(k); for (let i = 0; i < n; i++) step(k / 30 / n)
    if (s.held && s.p >= order.height && !let_go) { let_go = true; go('pointerup'); go('click') }
    if (show) draw()
    for (const m of document.getAnimations()) { if (!seen.has(m)) { seen.add(m); m.pause(); m.currentTime = 0 } else { const e = m.effect.getComputedTiming().endTime; if (m.currentTime + 33.3 >= e) m.finish(); else m.currentTime += 33.3 } }
    if (!show) return
    const c = CAPS.find(c => t >= c[0] && t < c[1]); cap.textContent = c ? c[2] : ''; if (c) { const i = c[0] ? S((t - c[0]) / 0.18) : 1; cap.style.opacity = Math.min(i, S((c[1] - t) / 0.15)); cap.style.transform = `translateY(${(1 - i) * 14}px)` }
    const i = PATH.findIndex(k => k[0] > t), on = i > 0; finger.style.display = on ? '' : 'none'
    if (on) {
      const [t0, A] = PATH[i - 1], [t1, B] = PATH[i], q = S((t - t0) / Math.min(t1 - t0, 0.45) - Math.max(0, (t1 - t0 - 0.45) / 0.45)), pa = at(A) ?? pos, pb = at(B) ?? pa
      const x = pa[0] + (pb[0] - pa[0]) * q, y = pa[1] + (pb[1] - pa[1]) * q; if (at(A)) pos = pa
      const near = Math.min(...TAPS.map(w => Math.abs(t - w))), press = s.held ? 1 : S(1 - near / 0.12)
      finger.style.transform = `translate(${x}px,${y}px) scale(${1 - 0.25 * press})`; finger.style.background = `rgba(255,255,255,${0.3 + 0.35 * press})`; finger.style.opacity = Math.min(S((t - F0) / 0.15), S((F1 - t) / 0.12))
    }
    const e = S((t - T.end) / 0.22); end.style.display = e ? '' : 'none'; end.style.opacity = e
    return [t.toFixed(2), s.phase, s.p.toFixed(2), s.act, s.last?.percent].join(' ')
  }
}, CUT)
for (let f = 0; f < to; f++) {
  const show = mode !== 'sound' && (picks ? picks.includes(f) : f >= from || f === from - 2 || f === from - 1)
  const said = await p.evaluate(([f, s]) => film(f, s), [f, show])
  if (picks?.includes(f)) { console.log(said); await p.screenshot({ path: `${dir}/still${f}.png` }) }
  else if (mode === 'part' && f >= from) await p.screenshot({ path: `${dir}/f${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 96 })
}
if (mode === 'sound') {
  const pcm = await p.evaluate(async () => { const d = (await track.startRendering()).getChannelData(0), o = new Int16Array(d.length); let peak = 0; for (const x of d) peak = Math.max(peak, Math.abs(x)); const k = 0.8 / peak; d.forEach((x, i) => { o[i] = x * k * 32767 }); console.log(peak); let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) })
  fs.writeFileSync(`${dir}/sound.raw`, Buffer.from(pcm, 'base64'))
}
await browser.close()
