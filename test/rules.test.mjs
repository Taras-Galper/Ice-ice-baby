import test from 'node:test'
import assert from 'node:assert/strict'
import { TOPPINGS, match, points, makeOrder, multiplier } from '../src/rules.js'

const order = { holder: 'waffle', flavors: ['vanilla', 'chocolate'], toppings: ['nuts'], height: 0.6 }

test('an exact copy is 100%, whatever order the flavors were tapped in', () => {
  assert.equal(match(order, { ...order, flavors: ['chocolate', 'vanilla'] }).percent, 100)
  assert.equal(match(order, { ...order, height: 0.63 }).percent, 100)
})
test('anything less than exact never reads 100%', () => {
  assert.equal(match(order, { ...order, height: 0.642 }).percent, 99)
})
test('the wrong cone costs 15 of 100', () => assert.equal(match(order, { ...order, holder: 'cup' }).percent, 85))
test('nothing poured is 0%', () => assert.equal(match(order, { flavors: ['vanilla'], toppings: [], height: 0 }).percent, 0))
test('a wrong extra costs marks', () => {
  assert.ok(match(order, { ...order, toppings: ['nuts', 'sauce'] }).percent < 100)
  const plain = { holder: 'cup', flavors: ['vanilla'], toppings: [], height: 0.5 }
  assert.ok(match(plain, { ...plain, toppings: ['sauce'] }).percent < 100)
})
test('a plain order gives no free marks for toppings', () => {
  const plain = { holder: 'cup', flavors: ['vanilla'], toppings: [], height: 0.5 }
  assert.ok(match(plain, { holder: 'cup', flavors: ['chocolate'], toppings: [], height: 0.5 }).percent < 50)
})
test('points climb faster than the match', () => {
  assert.equal(points(60, 0, 0).total, 360)
  assert.equal(points(90, 0, 0).total, 810)
  assert.equal(points(100, 0, 0).total, 1500)
  assert.equal(points(0, 1, 0).total, 0)
})
test('the multiplier starts at the second great order and stops at 3', () => {
  assert.deepEqual([0, 1, 2, 3, 50].map(multiplier), [1, 1, 1.5, 2, 3])
})
test('orders stay valid and get harder', () => {
  for (let n = 1; n < 300; n++) {
    const o = makeOrder(n)
    assert.ok(o.flavors.length >= 1 && new Set(o.flavors).size === o.flavors.length)
    assert.ok(new Set(o.toppings).size === o.toppings.length)
    assert.ok(o.height >= 0.25 && o.height <= 0.95 && o.look >= 1.5 && o.patience >= 14)
    assert.ok(o.holder && o.toppings.length <= 3 && o.toppings.filter(id => TOPPINGS.find(t => t.id === id).sauce).length <= 1)
  }
  assert.ok(makeOrder(1).look > makeOrder(9).look)
})
