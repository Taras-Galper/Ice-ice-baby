// The game's rules: what can be ordered, how an order is scored. No rendering here.
export const FLAVORS = [
  { id: 'vanilla', name: 'Vanilla', color: '#f3e3bd', fleck: '#3a2616', flecks: 0.10 },
  { id: 'strawberry', name: 'Strawberry', color: '#ea8f9c', fleck: '#a3182c', flecks: 0.22 },
  { id: 'pistachio', name: 'Pistachio', color: '#b3c07a', fleck: '#5d6a28', flecks: 0.24 },
  { id: 'chocolate', name: 'Chocolate', color: '#6b3d27', fleck: '#2c130a', flecks: 0.08 },
]
export const TOPPINGS = [
  { id: 'sprinkles', name: 'Sprinkles' },
  { id: 'nuts', name: 'Nuts' },
  { id: 'sauce', name: 'Choc sauce' },
]
export const LIVES = 3
export const PASS = 50
export const MAX_FLAVORS = 2
const WEIGHTS = { flavors: 45, toppings: 30, height: 25 }
const FREE = 0.04 // height error that still counts as exact
const LOST = 0.45 // height error that scores nothing

const overlap = (a, b) => {
  const all = new Set([...a, ...b])
  return all.size ? a.filter(x => b.includes(x)).length / all.size : 1
}

/** Compare two { flavors, toppings, height } sundaes. height 0 means nothing was poured. */
export function match(order, made) {
  if (!made.height) return { percent: 0, parts: { flavors: 0, toppings: 0, height: 0 }, off: -1 }
  const off = made.height - order.height
  const parts = {
    flavors: overlap(order.flavors, made.flavors),
    // Correctly leaving a plain order plain is not worth free marks.
    toppings: order.toppings.length || made.toppings.length ? overlap(order.toppings, made.toppings) : null,
    height: Math.min(1, Math.max(0, 1 - (Math.abs(off) - FREE) / (LOST - FREE))),
  }
  let sum = 0, total = 0
  for (const k in parts) if (parts[k] !== null) { sum += WEIGHTS[k] * parts[k]; total += WEIGHTS[k] }
  // Only a true match may read 100.
  const raw = 100 * sum / total
  return { percent: raw >= 100 - 1e-9 ? 100 : Math.min(99, Math.round(raw)), parts, off }
}

export const multiplier = streak => Math.min(3, 1 + Math.max(0, streak - 1) * 0.5)

/** Points rise with the square of the match, so precision pays. */
export function points(percent, timeLeft, streak) {
  const m = percent / 100
  const base = Math.round(1000 * m * m)
  const speed = percent >= PASS ? Math.round(100 * m * timeLeft) : 0
  const perfect = percent === 100 ? 500 : 0
  const times = multiplier(streak)
  return { base, speed, perfect, times, total: Math.round((base + speed + perfect) * times) }
}

const pick = (list, n, rnd) => {
  const pool = [...list], out = []
  while (out.length < n) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0].id)
  return out
}

/** Order number n (from 1): what is asked, seconds to look, seconds to make it. */
export function makeOrder(n, rnd = Math.random) {
  const [f, t] = [[1, 0], [1, 1], [2, 0], [2, 1], [1, 2], [2, 2]][n - 1] ?? [rnd() < 0.8 ? 2 : 1, 1 + Math.floor(rnd() * 3)]
  return {
    flavors: pick(FLAVORS, f, rnd),
    toppings: pick(TOPPINGS, t, rnd),
    height: 0.25 + 0.7 * rnd(),
    look: Math.max(1.5, 4 - (n - 1) * 0.25),
    patience: Math.max(12, 25 - (n - 1)),
  }
}
