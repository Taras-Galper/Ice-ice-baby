// node test/play.mjs [rounds|endings]
// Plays the built page in a phone-sized browser with real pointer input, stepping the clock by hand.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
setTimeout(() => { console.error('took too long'); process.exit(1) }, 60000)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true }), errors = []
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
await p.goto(new URL('../dist/index.html', import.meta.url).href + '#still'); await p.waitForFunction('window.scene3d')
await p.evaluate(() => { scene3d.shop.resize(innerWidth, innerHeight, 0.25) }) // the picture is not what is tested here
const part = process.argv[2] ?? 'rounds'
const run = (sec, dt = 0.05) => p.evaluate(([sec, dt]) => { for (let t = 0; t < sec - 1e-6; t += dt) scene3d.step(dt) }, [sec, dt])
const draw = () => p.evaluate(() => scene3d.draw())
const get = f => p.evaluate(f), state = () => get(() => { const { order, last, ...s } = scene3d.state; return { ...s, order, last } })
const tap = async name => { if (name === 'Next order' || name === 'Open again') await p.waitForTimeout(450); return tapNow(name) } // let the ticket finish sliding in
const tapNow = name => p.getByRole('button', { name, exact: true }).click({ force: true, timeout: 4000 }) // force: some taps are meant to be refused
const press = async () => { const r = await p.locator('#go').boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down() }
const ticket = async () => { for (let i = 0; i < 80 && (await state()).phase === 'reveal'; i++) await run(0.1); assert.match((await state()).phase, /judge|over/) }
const serve = async () => { await tap('Serve it'); assert.equal((await state()).phase, 'reveal') }
const names = await get(() => Object.fromEntries([...document.querySelectorAll('#bowls button')].map((b, i) => [[...Object.keys(scene3d.shop.spots), ...scene3d.shop.stations.flatMap(s => Object.keys(s.wells))][i], b.textContent])))
const toMake = async () => { await run((await state()).order.look + 0.1); await run(0.8); assert.equal((await state()).phase, 'make'); await draw() }
const copy = async o => {
  await tap(names[o.holder]); for (const f of o.flavors) await tap(names[f])
  await press(); await run(0.3); await get(() => { const s = scene3d.state; while (s.p < s.order.height - 0.012) scene3d.step(0.05) }); await p.mouse.up(); await run(0.6)
  for (const t of o.toppings) await tap(names[t])
  await run(0.3)
}

await tap('Open the shop'); assert.equal((await state()).phase, 'show')
await toMake()
if (part === 'rounds') {
// guard rails
assert.equal(await p.locator('#bowls button:visible').count(), 4)
await press(); await p.mouse.up(); assert.equal((await state()).pour, 'none')
await tap('Cup'); assert.equal(await p.locator('#bowls button:visible').count(), 8); await run(0.5); await draw()
await tap('Vanilla'); await press(); await run(0.1); await p.mouse.up(); assert.equal((await state()).pour, 'none', 'a quick tap wastes nothing'); assert.equal((await state()).holder, 'cup')
await press(); await run(1); await p.mouse.up(); await run(0.6); assert.equal((await state()).pour, 'done'); assert.equal((await state()).phase, 'make', 'letting go must not serve')
await tap('Start this cone over'); assert.equal((await state()).pour, 'none')
// three exact copies in a row
let before = 0
for (let n = 1; n <= 3; n++) {
  const { order } = await state(); await copy(order); await serve(); assert.equal(await p.textContent('#score b'), before.toLocaleString('en'), 'no spoilers'); await run(1.6); assert.equal((await state()).act, 'perfect'); assert.ok(await get(() => scene3d.shop.shower.bits.length) > 250); await ticket()
  const s = await state(); assert.equal(s.last.percent, 100, JSON.stringify(s.last)); assert.equal(s.streak, n); assert.ok(s.score >= before + 1500); before = s.score
  await run(1); await tap('Next order'); await toMake()
}
} else {
// holding on past the top stops by itself
await tap('Wafer'); await tap('Chocolate'); await press(); await run(6); let s = await state(); assert.equal(s.p, 1); assert.equal(s.pour, 'done'); assert.equal(s.phase, 'make'); await p.mouse.up(); assert.equal((await state()).phase, 'make')
await serve(); await run(0.4); await p.mouse.click(180, 300); assert.equal((await state()).phase, 'judge', 'a tap skips'); await run(0.5); await tap('Next order')
assert.equal(await get(() => scene3d.shop.shower.bits.length + !!scene3d.shop.mine.flopping), 0, 'swept up for the next order')
// customers left waiting end the game
for (let i = 0; i < 4 && (await state()).phase !== 'over'; i++) { await toMake(); await run((await state()).order.patience + 0.1, 0.1); await ticket(); if ((await state()).phase === 'judge') { await run(0.5); await tap('Next order') } }
s = await state(); assert.equal(s.phase, 'over'); assert.equal(s.lives, 0)
const best = await get(() => +localStorage.getItem('ice-best')); assert.equal(best, s.score)
await run(0.5); await tap('Open again'); s = await state(); assert.deepEqual([s.score, s.lives, s.n, s.phase], [0, 3, 1, 'show'])
// time out in the middle of a pour: it is served as it stands
await toMake(); await tap('Waffle'); await tap('Vanilla'); await run((await state()).order.patience - 1.2); await press(); await run(2); s = await state(); assert.equal(s.phase, 'reveal'); assert.ok(s.last.made.height > 0); await p.mouse.up(); await ticket()
// a miss: the ice cream ends up on the counter
await run(1); await tap('Next order'); await toMake()
const { order } = await state(); await tap(names[Object.keys(names).slice(0, 4).find(h => h !== order.holder)]); await tap(names[Object.keys(names).slice(4, 12).find(f => !order.flavors.includes(f))]); await press(); await run(1.4); await p.mouse.up(); await run(0.6); await tap('Nuts'); await serve(); await run(6)
s = await state(); assert.ok(s.last.miss && s.act === 'flop'); const lie = await get(() => { const { pos, top } = scene3d.shop.mine.swirl; let hi = -9, bad = 0; for (let i = 1; i < pos.length; i += 3) { hi = Math.max(hi, pos[i]); bad += !Number.isFinite(pos[i]) } return { hi, bad } }); assert.equal(lie.bad, 0); assert.ok(lie.hi < -0.7, 'flat on the marble: ' + lie.hi)
}
console.log('flop frame ms', await get(() => { const m = scene3d.shop.mine; if (!m.ice.visible) return '-'; m.flopping = { t: 1, top: m.swirl.top }; const t = performance.now(); for (let i = 0; i < 40; i++) m.flopStep(1 / 60); return ((performance.now() - t) / 40).toFixed(1) }))
console.log('shape() ms', await get(() => { const t = performance.now(); for (let i = 0; i < 40; i++) scene3d.shop.mine.swirl.shape(0.7, 1); return ((performance.now() - t) / 40).toFixed(1) }))
assert.deepEqual(errors, []); console.log(part + ': played through, no errors'); await b.close(); process.exit()
