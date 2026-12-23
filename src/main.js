import { FLAVORS, HOLDERS, LIVES, MAX_FLAVORS, TOPPINGS, makeOrder, match, passMark, points } from './rules.js'
import { Shop } from './scene.js'
import { play, pouring, setSound, wake } from './sound.js'
import { clamp, lerp, smooth } from './util.js'

const $ = id => document.getElementById(id), body = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const shop = new Shop($('gl')), { order: theirs, mine } = shop
const DROP = 0.28, FILL = 4.6, CLOSE = 0.42, SLIDE = 0.6, OFF = 3.4 // seconds, except OFF
const saved = { get() { try { return +localStorage.getItem('ice-best') || 0 } catch { return 0 } }, set(v) { try { localStorage.setItem('ice-best', v) } catch {} } }

const s = { phase: 'title', n: 0, score: 0, lives: LIVES, streak: 0, order: null, t: 0, left: 1, holder: null, flavors: [], pour: 'none', p: 0, drop: 0, tip: 0, held: false, shown: 0, tick: 0 }
const nameOf = Object.fromEntries([...HOLDERS, ...FLAVORS, ...TOPPINGS].map(x => [x.id, x.name]))
const list = ids => ids.length ? ids.map(i => nameOf[i]).join(' + ') : 'None'
const say = t => { if ($('say').textContent !== t) $('say').textContent = t }

const buttons = {}
const TRAYS = [[HOLDERS, pickHolder], [FLAVORS, pickFlavor], [TOPPINGS, pickTopping]]
for (const [things, choose] of TRAYS) for (const x of things) {
  const b = buttons[x.id] = document.createElement('button'), l = document.createElement('span')
  b.setAttribute('aria-pressed', 'false'); l.textContent = x.label ?? x.name; b.append(l); $('bowls').append(b)
  b.addEventListener('click', () => choose(x.id))
}
const CONE = '<path d="M10 0a7 7 0 0 1 7 7.5q0 .8-.3 1.5H3.3Q3 8.3 3 7.5A7 7 0 0 1 10 0zM3.6 11h12.8L10 30z"/>'
for (let i = 0; i < LIVES; i++) $('lives').insertAdjacentHTML('beforeend', `<svg viewBox="0 0 20 30">${CONE}</svg>`)

function phase(p) { s.phase = p; s.t = 0; body.dataset.phase = p; shop.stale = true }
function hud() {
  [...$('lives').children].forEach((c, i) => c.classList.toggle('gone', i >= s.lives))
  $('lives').setAttribute('aria-label', `${s.lives} ${s.lives === 1 ? 'miss' : 'misses'} left`)
}
function refresh() {
  const poured = s.pour === 'done', tray = poured ? 2 : s.holder ? 1 : 0
  if (s.phase === 'make') shop.serve(tray)
  TRAYS.forEach(([things], i) => things.forEach(x => { buttons[x.id].hidden = i !== tray }))
  for (const f of FLAVORS) { const on = s.flavors.includes(f.id), b = buttons[f.id]; b.setAttribute('aria-pressed', on); b.setAttribute('aria-disabled', s.pour !== 'none'); shop.spots[f.id].ring.visible = on && s.phase === 'make' }
  for (const t of TOPPINGS) { const on = mine.toppings.includes(t.id), b = buttons[t.id]; b.setAttribute('aria-pressed', on); b.setAttribute('aria-disabled', !poured); shop.spots[t.id].ring.visible = on && s.phase === 'make' }
  const go = $('go'), ready = s.holder && s.flavors.length; go.classList.toggle('serve', poured); go.setAttribute('aria-disabled', !poured && !ready)
  go.lastElementChild.textContent = poured ? 'Serve it' : s.held ? 'Let go to stop' : 'Hold to pour'
  go.firstElementChild.style.transform = 'scaleX(0)'
  $('redo').disabled = !s.holder
  if (s.phase === 'make') say(poured ? 'Add toppings, or serve' : s.flavors.length ? 'Pour it to the right height' : s.holder ? 'Which flavors?' : 'Cone or cup?')
}

function newOrder() {
  s.n++; s.order = makeOrder(s.n); s.tick = s.lamps = 0; s.record = false; empty(); shop.shower.clear(); shop.dim(0, true)
  shop.serve(-1, true); theirs.show(s.order); theirs.root.visible = true; theirs.root.position.x = 0; mine.root.visible = false; shop.dirty()
  shop.look('show'); phase('show'); say(s.n > 1 && s.order.pass > passMark(s.n - 1) ? `Pickier now: match ${s.order.pass}%` : 'Remember this one'); refresh()
}
function empty() { s.holder = null; s.flavors = []; s.pour = 'none'; s.p = s.drop = s.tip = 0; s.held = false; shop.lever = 0; pouring(false); mine.clear(); shop.dirty() }
function pickHolder(id) {
  if (s.phase !== 'make' || s.holder) return
  s.holder = id; mine.hold(id); shop.dirty(); play.tap(); refresh()
}
function pickFlavor(id) {
  if (s.phase !== 'make') return
  if (s.pour !== 'none') return say('Already poured')
  if (s.flavors.includes(id)) s.flavors = s.flavors.filter(f => f !== id)
  else if (s.flavors.length < MAX_FLAVORS) s.flavors.push(id)
  else return say('Two flavors at most')
  play.tap(); refresh()
}
function pickTopping(id) {
  if (s.phase !== 'make') return
  if (s.pour !== 'done') return say('Pour first, then toppings')
  if (mine.toppings.includes(id)) return say('Already on there')
  mine.addTopping(id); play.tap(); if (mine.bits[id]) play.crumbs(); refresh()
}
function hold() {
  if (s.phase !== 'make' || s.held || s.pour !== 'none') return
  if (!s.holder) return say('Pick a cone or cup first')
  if (!s.flavors.length) return say('Pick a flavor first')
  s.held = true; s.pour = 'drop'; shop.lever = 1; pouring(true); navigator.vibrate?.(12); refresh()
}
function release() {
  if (!s.held) return
  s.held = false; shop.lever = 0; pouring(false)
  if (s.p < 0.04) { const f = s.flavors, h = s.holder; empty(); s.flavors = f; s.holder = h; mine.hold(h); refresh(); return say('Keep holding to pour') } // a tap, not a pour
  s.pour = 'close'; refresh()
}
const toppingLine = r => r.parts.toppings === null ? null : ['Toppings', r.parts.toppings === 1 ? list(s.order.toppings) : `Wanted ${list(s.order.toppings).toLowerCase()}`, r.parts.toppings === 1]

function serve(late = false) {
  const made = { holder: s.holder, flavors: s.flavors, toppings: mine.toppings, height: s.pour === 'none' || s.pour === 'drop' ? 0 : s.p }
  s.held = false; shop.lever = 0; pouring(false)
  if (made.height && s.tip < 1) { mine.pour(s.flavors, s.p, 1); s.tip = 1 } else if (!made.height) { mine.clear(); mine.hold(s.holder) }
  const r = match(s.order, made); s.streak = r.percent >= 90 ? s.streak + 1 : 0
  const pts = points(r.percent, late ? 0 : clamp(s.left), s.streak, s.order.pass), miss = r.percent < s.order.pass
  const best = saved.get(); s.score += pts.total; if (miss) s.lives--
  s.last = { ...r, points: pts, made, miss }
  const words = miss && made.height ? `They wanted ${s.order.pass}%` : r.percent === 100 ? 'Perfect match' : r.percent >= 90 ? 'So close to perfect' : r.percent >= 70 ? 'They’ll take it' : miss ? (late && !made.height ? 'Too slow, they left' : 'Not what they ordered') : 'Close enough'
  $('ticket').querySelector('h2').innerHTML = `<b>${r.percent}%</b><span${r.percent === 100 ? ' class="stamp"' : ''}>${words}</span>`
  const off = Math.abs(r.off), way = r.off > 0 ? 'tall' : 'short'
  const rows = [
    ['Cone', r.parts.holder ? nameOf[s.order.holder] : `Wanted ${nameOf[s.order.holder].toLowerCase()}`, r.parts.holder === 1],
    ['Flavors', r.parts.flavors === 1 ? list(s.order.flavors) : `Wanted ${list(s.order.flavors).toLowerCase()}`, r.parts.flavors === 1],
    toppingLine(r),
    ['Height', !made.height ? 'Nothing poured' : r.parts.height === 1 ? 'Spot on' : `${off < 0.12 ? 'A touch' : off < 0.28 ? 'A bit' : 'Way'} too ${way}`, r.parts.height === 1],
  ].filter(Boolean).map(([a, b, ok]) => `<div><dt>${a}</dt><dd${ok ? '' : ' class="bad"'}>${b}</dd></div>`)
  const extra = [pts.perfect && 'perfect +500', pts.speed && `speed +${pts.speed}`, pts.times > 1 && `streak ×${pts.times}`].filter(Boolean).join(', ')
  if (extra) rows.push(`<div><dt>Bonus</dt><dd>${extra[0].toUpperCase() + extra.slice(1)}</dd></div>`)
  rows.push(`<div class="sum"><dt>Points</dt><dd>+${pts.total.toLocaleString('en')}</dd></div>`)
  const over = s.lives <= 0
  if (over) {
    const record = s.record = s.score > best; if (record) saved.set(s.score)
    rows.push(`<div class="sum"><dt>Shop closed</dt><dd>${s.score.toLocaleString('en')} total${record ? ', your best' : ''}</dd></div>`)
  }
  $('ticket').querySelector('dl').innerHTML = rows.join('')
  $('next').textContent = over ? 'Open again' : 'Next order'
  play.bell(); s.act = null; s.beat = 0; s.count = -1; $('verdict').textContent = '0%'; $('verdict').classList.remove('dark')
  phase('reveal'); refresh(); shop.serve(3, true); shop.look('reveal')
  theirs.root.visible = mine.root.visible = true; theirs.root.position.x = OFF; mine.root.position.x = 0; shop.dirty()
}

// The reveal: both cones side by side, the match counts up, then the ice cream itself reacts.
const COUNTED = 1.5, PAUSE = 0.35 // the match is known; a moment to compare before anything flops
const topOf = c => c.ice.visible ? c.swirl.top : 0.02
function react() {
  const { percent, miss, made } = s.last, cones = [{ x: -0.47, top: topOf(mine) }, { x: 0.47, top: topOf(theirs) }]
  $('verdict').textContent = percent + '%'; hud(); $('score').lastElementChild.textContent = s.streak > 1 ? `×${s.last.points.times}` : ''
  s.act = percent === 100 ? 'perfect' : miss ? (made.height ? 'flop' : 'empty') : percent >= 90 ? 'great' : 'fine'
  s.ends = COUNTED + ({ perfect: 2.3, great: 1.5, fine: 0.8, flop: 2.15, empty: 1 })[s.act] + (s.lives <= 0 ? 1.4 : 0)
  if (s.act === 'perfect') { const n = 260 + 40 * s.streak; play.flourish(); if (!calm) { shop.shower.start(n, cones); shop.sweep = 0; play.rain(n) } }
  else if (s.act === 'great') { const n = 50 + 45 * s.streak; play.chime(); if (!calm) { shop.shower.start(n, cones, 0.6); play.rain(n) } }
  else if (s.act === 'fine') play.tap()
  else shop.dim(0.35)
  if (s.act === 'empty' || (s.act === 'flop' && calm)) play.bad() // otherwise the splat says it
}
mine.onSplat = () => { play.splat(); play.bad(); navigator.vibrate?.(35) }
function reveal() {
  const t = s.t - COUNTED, k = smooth(0.4, 1, s.t / COUNTED) // the last few points come slowest
  if (t < 0) {
    const n = Math.round(s.last.percent * (1 - (1 - k) ** 2)); if (n !== s.count) { if (Math.floor(n / 6) !== Math.floor(s.count / 6) && n) play.count(n / 100); s.count = n; $('verdict').textContent = n + '%' }
    return
  }
  if (!s.act) react()
  const hop = (at, len, high) => { const x = (t - at) / len; return x > 0 && x < 1 ? Math.sin(x * Math.PI) * high : 0 }
  if (!calm) {
    if (s.act === 'perfect' || s.act === 'great') { mine.root.position.y = hop(0, 0.34, 0.16) + hop(0.38, 0.26, 0.07); if (s.act === 'perfect') theirs.root.position.y = hop(0.16, 0.34, 0.13) + hop(0.54, 0.26, 0.05); shop.dirty() }
    if (s.act === 'fine') { mine.root.rotation.x = hop(0, 0.3, 0.09) + hop(0.34, 0.26, 0.05); shop.dirty() }
    if (s.act === 'empty') { mine.root.rotation.z = t < 0.8 ? Math.sin(t * 24) * 0.05 * (1 - t / 0.8) : 0; shop.dirty() }
    if (s.act === 'flop' && t > PAUSE && s.beat === 0) { s.beat = 1; mine.flop(); play.slip() }
  }
  if (s.lives <= 0) { // closing: the lights go out one at a time
    const out = clamp(Math.floor((t - (s.ends - COUNTED - 1.4)) / 0.4) + 1, 0, 3); if (out && out !== s.lamps) { s.lamps = out; shop.dim(out); $('verdict').classList.add('dark'); play.click() }
  }
  if (s.t >= s.ends) ticket()
}
function ticket() {
  mine.root.position.y = theirs.root.position.y = 0; mine.root.rotation.x = mine.root.rotation.z = 0; shop.dirty()
  const over = s.lives <= 0
  if (over) shop.dim(3); if (over && s.record && !calm) { shop.shower.start(280, [{ x: -0.47, top: mine.flopping ? 0.02 : topOf(mine) }, { x: 0.47, top: topOf(theirs) }]); play.flourish() }
  phase(over ? 'over' : 'judge'); shop.look('judge')
  if (!shop.still) $('next').focus({ preventScroll: true, focusVisible: false })
}
function skip() { // straight to the ticket, with everything where it would have ended up
  if (s.phase !== 'reveal' || s.t < 0.3) return
  mine.root.position.x = -0.47; theirs.root.position.x = 0.47
  if (!s.act) react()
  if (s.act === 'flop' && !calm) { mine.flop(); if (mine.flopping.t < 1.6) mine.step(1.6 - mine.flopping.t) }
  ticket()
}
addEventListener('pointerdown', e => { if (!e.target.closest?.('#sound')) skip() }); addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && s.phase === 'reveal') { e.preventDefault(); skip() } })
function begin() {
  wake(); Object.assign(s, { n: 0, score: 0, lives: LIVES, streak: 0, shown: 0 }); $('score').firstElementChild.textContent = 0; $('score').lastElementChild.textContent = ''
  hud(); newOrder()
}

$('start').addEventListener('click', begin)
$('next').addEventListener('click', () => { if (s.t < 0.35) return; wake(); s.phase === 'over' ? begin() : s.phase === 'judge' && newOrder() })
$('redo').addEventListener('click', () => { if (s.phase === 'make') { empty(); play.tap(); refresh() } })
$('sound').addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); wake(); setSound(on) })
let poured // whether this press began as a pour, so letting go never also serves
$('go').addEventListener('pointerdown', e => { if (e.button) return; poured = s.pour !== 'done'; try { e.currentTarget.setPointerCapture(e.pointerId) } catch {} hold() })
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('go').addEventListener(n, release)
$('go').addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { poured = s.pour !== 'done'; if (poured) { e.preventDefault(); hold() } } else if (e.repeat) e.preventDefault() })
$('go').addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') release() })
$('go').addEventListener('click', () => { if (!poured && s.phase === 'make' && s.pour === 'done') serve(); poured = false })
addEventListener('blur', release); addEventListener('contextmenu', e => e.preventDefault())

const ease = t => smooth(0, 1, clamp(t))
function step(dt) {
  s.t += dt
  if (s.phase === 'show') {
    s.left = 1 - s.t / s.order.look
    const sec = Math.ceil(s.order.look - s.t); if (sec !== s.tick && s.t > 0.2) { s.tick = sec; if (sec > 0 && sec < 4) play.tick() }
    if (s.left <= 0) { phase('swap'); say(''); shop.look('make'); shop.serve(0); mine.root.visible = true; mine.root.position.x = -OFF }
  } else if (s.phase === 'swap') {
    const t = ease(s.t / SLIDE); theirs.root.position.x = OFF * t; mine.root.position.x = -OFF * (1 - t); shop.dirty()
    if (s.t >= Math.max(SLIDE, 0.76)) { theirs.root.visible = false; mine.root.position.x = 0; s.left = 1; phase('make'); refresh() }
  } else if (s.phase === 'make') {
    s.left = 1 - s.t / s.order.patience
    if (s.pour === 'drop') { s.drop += dt / DROP; if (s.drop >= 1) s.pour = 'fill'; mine.pour(s.flavors, 0, 0, clamp(s.drop)); shop.dirty() }
    else if (s.pour === 'fill') { s.p = Math.min(1, s.p + dt / FILL); mine.pour(s.flavors, s.p, 0); shop.dirty(); if (s.p >= 1) release() }
    else if (s.pour === 'close') { s.tip = Math.min(1, s.tip + dt / CLOSE); mine.pour(s.flavors, s.p, ease(s.tip)); shop.dirty(); if (s.tip >= 1) { s.pour = 'done'; refresh() } }
    if (s.left <= 0) serve(true)
  } else if (s.phase === 'reveal') {
    const t = ease(s.t / SLIDE), x = 0.47; if (mine.root.position.x !== -x) { mine.root.position.x = t >= 1 ? -x : -x * t; theirs.root.position.x = OFF + (x - OFF) * t; shop.dirty() }
    reveal()
  } else if (s.phase === 'title') theirs.root.rotation.y = calm ? 0 : Math.sin(shop.time * 0.35) * 0.5, calm || shop.dirty()
  if (s.phase !== 'title') theirs.root.rotation.y = 0
  if (s.shown !== s.score && !(s.phase === 'reveal' && !s.act)) { // no spoilers
    s.shown = Math.min(s.score, s.shown + Math.max(1, Math.ceil((s.score - s.shown) * Math.min(1, dt * 7)))); $('score').firstElementChild.textContent = s.shown.toLocaleString('en') }
  // a perfect match hangs in the air for a moment
  shop.step(s.phase === 'reveal' && s.act === 'perfect' ? dt * lerp(0.4, 1, smooth(0.3, 1.1, s.t - COUNTED)) : dt)
}
let layout = ''
function draw() {
  shop.draw()
  $('clock').firstElementChild.style.transform = `scaleX(${clamp(s.left)})`; $('clock').classList.toggle('low', s.phase === 'make' && s.left < 0.25)
  $('bowls').classList.toggle('sliding', shop.trayAt !== shop.tray)
  const key = [s.phase, s.phase === 'make' && shop.tray, shop.w, shop.h, shop.blend].join()
  if (s.phase === 'make' && key !== layout) for (const id in buttons) {
    const { x, y, r } = shop.locate(id), b = buttons[id].style, d = Math.max(48, r * 2)
    b.left = x + 'px'; b.top = y + 'px'; b.width = b.height = d + 'px'; b.setProperty('--drop', r * 0.62 + 'px')
  }
  if (['reveal', 'judge', 'over'].includes(s.phase) && key !== layout) $('names').style.width = 2 * (shop.across(0.47) - shop.across(-0.47)) + 'px'
  layout = key
}

const params = location.hash, MAX = Math.min(devicePixelRatio || 1, 2); let ratio = MAX
const fit = () => shop.resize(innerWidth, innerHeight, ratio)
addEventListener('resize', () => { fit(); if (shop.still) draw() })
fit()
theirs.show({ holder: 'dipped', flavors: ['strawberry', 'vanilla'], toppings: ['nuts', 'sauce'], height: 0.72 }); shop.look('show', true); hud()
const best = saved.get(); $('best').textContent = best ? `Your best: ${best.toLocaleString('en')}` : ''
$('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); release() })
$('gl').addEventListener('webglcontextrestored', () => { location.reload() })

window.scene3d = { step, draw, state: s, shop }
shop.still = params === '#still'
if (shop.still) draw()
else {
  let last = 0, slow = 0, ms = 16
  const meter = params === '#fps' && body.appendChild(Object.assign(document.createElement('pre'), { style: 'position:fixed;left:8px;bottom:0;font-size:12px;pointer-events:none' }))
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame)
    const real = last ? now - last : 16; last = now
    if (document.hidden) return
    step(Math.min(0.05, real / 1000)); draw()
    if (real < 250) ms += (real - ms) * 0.04
    slow = ms > 24 ? slow + 1 : 0
    if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); slow = 0; ms = 18; fit() } // soften the picture before dropping frames
    if (meter) meter.textContent = `${Math.round(1000 / ms)} fps  ${ms.toFixed(1)} ms  x${ratio}  ${shop.renderer.info.render.triangles} tris`
  })
}
