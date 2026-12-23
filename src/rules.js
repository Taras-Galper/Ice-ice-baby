// The game's rules: what can be ordered, how an order is scored. No rendering here.
export const HOLDERS = [
  { id: 'waffle', name: 'Waffle cone', label: 'Waffle' },
  { id: 'dipped', name: 'Dipped cone', label: 'Dipped' },
  { id: 'wafer', name: 'Wafer cone', label: 'Wafer' },
  { id: 'cup', name: 'Paper cup', label: 'Cup' },
]
// The second four are lookalikes of the first four, in the same order.
export const FLAVORS = [
  { id: 'vanilla', name: 'Vanilla', color: '#f3e3bd', fleck: '#3a2616', flecks: 0.10 },
  { id: 'strawberry', name: 'Strawberry', color: '#ea8f9c', fleck: '#a3182c', flecks: 0.22 },
  { id: 'pistachio', name: 'Pistachio', color: '#b3c07a', fleck: '#5d6a28', flecks: 0.24 },
  { id: 'chocolate', name: 'Chocolate', color: '#6b3d27', fleck: '#2c130a', flecks: 0.08 },
  { id: 'banana', name: 'Banana', color: '#f0d169', fleck: '#6b4a1c', flecks: 0.07 },
  { id: 'cherry', name: 'Cherry', color: '#bf4256', fleck: '#5a0a1c', flecks: 0.2 },
  { id: 'mint', name: 'Mint chip', color: '#a5dcc4', fleck: '#2a140c', flecks: 0.5 },
  { id: 'coffee', name: 'Coffee', color: '#b08560', fleck: '#4a2a16', flecks: 0.16 },
]
const EASY_FLAVORS = 4
export const TOPPINGS = [
  { id: 'sprinkles', name: 'Sprinkles' },
  { id: 'nuts', name: 'Nuts' },
  { id: 'chips', name: 'Choc chips' },
  { id: 'cookie', name: 'Cookie crumbs', label: 'Cookie' },
  { id: 'mallows', name: 'Marshmallows', label: 'Mallows' },
  { id: 'sauce', name: 'Choc sauce', sauce: '#2b1109' },
  { id: 'caramel', name: 'Caramel sauce', label: 'Caramel', sauce: '#a4540f' },
  { id: 'berry', name: 'Berry sauce', sauce: '#8a0f22' },
]
export const LIVES = 3
export const MAX_FLAVORS = 2
const WEIGHTS = { holder: 15, flavors: 40, toppings: 25, height: 20 }
const FREE = 0.04 // height error that still counts as exact
const LOST = 0.45 // height error that scores nothing

const overlap = (a, b) => {
  const all = new Set([...a, ...b])
  return all.size ? a.filter(x => b.includes(x)).length / all.size : 1
}

/** Compare two { holder, flavors, toppings, height } sundaes. height 0 means nothing was poured. */
export function match(order, made) {
  if (!made.height) return { percent: 0, parts: { holder: 0, flavors: 0, toppings: 0, height: 0 }, off: -1 }
  const off = made.height - order.height
  const parts = {
    holder: order.holder === made.holder ? 1 : 0,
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
export function points(percent, timeLeft, streak, pass = 50) {
  const m = percent / 100
  const base = Math.round(1000 * m * m)
  const speed = percent >= pass ? Math.round(100 * m * timeLeft) : 0
  const perfect = percent === 100 ? 500 : 0
  const times = multiplier(streak)
  return { base, speed, perfect, times, total: Math.round((base + speed + perfect) * times) }
}

const pick = (list, n, rnd) => {
  const pool = [...list], out = []
  while (out.length < n) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0].id)
  return out
}

// [flavors, toppings] for each order. After the opening, five orders repeat; the last of each five is a breather.
const OPENING = [[1, 0], [1, 1], [2, 0], [2, 1], [1, 2]]
const ROUND = [[2, 2], [2, 1], [2, 2], [2, 3], [1, 1]]
/** Customers get pickier: the match an order needs. */
export const passMark = n => n <= 3 ? 40 : n <= 6 ? 50 : n <= 10 ? 60 : n <= 14 ? 70 : n <= 18 ? 80 : 90

/** Order number n (from 1): what is asked, the match it needs, seconds to look, seconds to make it. */
export function makeOrder(n, rnd = Math.random) {
  const [f, t] = OPENING[n - 1] ?? ROUND[(n - 6) % 5]
  const dry = TOPPINGS.filter(x => !x.sauce), wet = TOPPINGS.filter(x => x.sauce)
  const poured = t && rnd() < 0.55 ? 1 : 0 // one sauce at most: two would hide each other
  let flavors = pick(n < 4 ? FLAVORS.slice(0, EASY_FLAVORS) : FLAVORS, f, rnd) // lookalikes join at the fourth order
  if (f === 2 && n > 10 && rnd() < 0.3) { const i = Math.floor(rnd() * EASY_FLAVORS); flavors = [FLAVORS[i].id, FLAVORS[i + EASY_FLAVORS].id] } // later, both of a pair at once
  const height = n <= 3 ? 0.35 + 0.5 * rnd() : 0.25 + 0.7 * rnd()
  // Time follows the order: more to see or a taller pour gets longer, while the pace itself quickens.
  const late = Math.min(1, (n - 1) / 15), ease = late ** 0.55
  const work = 1.2 + 1.1 * f + (0.7 + 4.6 * height) + 1.2 * t
  return {
    holder: pick(HOLDERS, 1, rnd)[0], flavors, height,
    toppings: [...pick(dry, t - poured, rnd), ...pick(wet, poured, rnd)],
    pass: passMark(n),
    look: 1 + (2 + f + t) * (1 - 0.83 * ease),
    patience: 4 + work * (2.4 - 1.2 * ease),
  }
}
