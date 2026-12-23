// How long do different players last? node test/difficulty.mjs
// The players are rough models, for comparing one curve with another; only real games say how it feels.
import { FLAVORS, HOLDERS, LIVES, MAX_FLAVORS, TOPPINGS, makeOrder, match, points } from '../src/rules.js'
import { seeded } from '../src/util.js'

const rnd = seeded(42), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
// see: seconds to take in one detail; slip: chance of losing it anyway; mixup: chance of confusing lookalikes; eye: error in height; tap: seconds per choice
const PLAYERS = {
  newcomer: { see: 0.75, slip: 0.13, mixup: 0.3, eye: 0.15, tap: 2.0 },
  regular: { see: 0.48, slip: 0.06, mixup: 0.13, eye: 0.09, tap: 1.3 },
  expert: { see: 0.3, slip: 0.025, mixup: 0.04, eye: 0.05, tap: 0.8 },
}
const any = list => list[Math.floor(rnd() * list.length)].id
function attempt(o, p) {
  const details = [['holder', o.holder], ...o.flavors.map(f => ['flavors', f]), ['height', o.height], ...o.toppings.map(t => ['toppings', t])]
  const made = { holder: any(HOLDERS), flavors: [], toppings: [], height: 0.3 + rnd() * 0.6 }; let seen = Math.max(0, o.look - 0.35) / p.see
  for (const [k, v] of details) {
    const got = rnd() < Math.min(1, seen--) * (1 - p.slip)
    if (k === 'height') { if (got) made.height = Math.min(1, Math.max(0.05, v + gauss() * p.eye)) }
    else if (k === 'holder') { if (got) made.holder = v }
    else if (k === 'flavors') { const i = FLAVORS.findIndex(f => f.id === v); made.flavors.push(!got ? any(FLAVORS) : rnd() < p.mixup && o.lookalikes !== false ? FLAVORS[(i + 4) % 8].id : v) }
    else if (got) made.toppings.push(v); else if (rnd() < 0.5) made.toppings.push(any(TOPPINGS))
  }
  made.flavors = [...new Set(made.flavors)].slice(0, MAX_FLAVORS); made.toppings = [...new Set(made.toppings)]
  const spent = p.tap * (1 + made.flavors.length) + 0.7 + 4.6 * made.height, left = o.patience - spent - p.tap
  if (left < 0) made.toppings = made.toppings.slice(0, Math.max(0, Math.floor((o.patience - spent) / p.tap))) // ran out: served as it stands
  if (spent > o.patience) made.height *= Math.max(0, 1 - (spent - o.patience) / (4.6 * made.height))
  return { percent: match(o, made).percent, left: Math.max(0, (left - p.tap * made.toppings.length) / o.patience) }
}
const mid = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)]
for (const [name, p] of Object.entries(PLAYERS)) {
  const lasted = [], scores = [], mins = [], first = [0, 0, 0]
  for (let g = 0; g < 1500; g++) {
    let lives = LIVES, n = 0, score = 0, streak = 0, time = 0
    while (lives && n < 200) {
      const o = makeOrder(++n, rnd), r = attempt(o, p); streak = r.percent >= 90 ? streak + 1 : 0
      const pass = o.pass ?? 50; if (r.percent < pass) lives--; if (n <= 3) first[n - 1] += r.percent >= pass
      score += points(r.percent, r.left, streak, pass).total; time += o.look + o.patience * (1 - r.left) + 5.5
    }
    lasted.push(n); scores.push(score); mins.push(time / 60)
  }
  console.log(name.padEnd(9), `orders ${mid(lasted, 0.1)} / ${mid(lasted, 0.5)} / ${mid(lasted, 0.9)}`.padEnd(24), `minutes ${mid(mins, 0.5).toFixed(1)}`.padEnd(14), `score ${mid(scores, 0.5)}`.padEnd(14), `first three passed ${first.map(x => Math.round(x / 15) + '%').join(' ')}`)
}
