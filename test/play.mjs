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
const names = await get(() => Object.fromEntries([...document.querySelectorAll('#bowls button')].map((b, i) => [Object.keys(scene3d.shop.spots)[i], b.textContent])))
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
  const { order } = await state(); await copy(order); await tap('Serve it')
  const s = await state(); assert.equal(s.last.percent, 100, JSON.stringify(s.last)); assert.equal(s.streak, n); assert.ok(s.score >= before + 1500); before = s.score
  await run(1); await tap('Next order'); await toMake()
}
} else {
// holding on past the top stops by itself
await tap('Wafer'); await tap('Chocolate'); await press(); await run(6); let s = await state(); assert.equal(s.p, 1); assert.equal(s.pour, 'done'); assert.equal(s.phase, 'make'); await p.mouse.up(); assert.equal((await state()).phase, 'make')
await tap('Serve it'); await run(0.5); await tap('Next order')
// customers left waiting end the game
for (let i = 0; i < 4 && (await state()).phase !== 'over'; i++) { await toMake(); await run(30, 0.1); if ((await state()).phase === 'judge') { await run(0.5); await tap('Next order') } }
s = await state(); assert.equal(s.phase, 'over'); assert.equal(s.lives, 0)
const best = await get(() => +localStorage.getItem('ice-best')); assert.equal(best, s.score)
await run(0.5); await tap('Open again'); s = await state(); assert.deepEqual([s.score, s.lives, s.n, s.phase], [0, 3, 1, 'show'])
// time out in the middle of a pour: it is served as it stands
await toMake(); await tap('Waffle'); await tap('Vanilla'); await run(28); await press(); await run(2); s = await state(); assert.equal(s.phase, 'judge'); assert.ok(s.last.made.height > 0); await p.mouse.up()
}
console.log('shape() ms', await get(() => { const t = performance.now(); for (let i = 0; i < 40; i++) scene3d.shop.mine.swirl.shape(0.7, 1); return ((performance.now() - t) / 40).toFixed(1) }))
assert.deepEqual(errors, []); console.log(part + ': played through, no errors'); await b.close(); process.exit()
