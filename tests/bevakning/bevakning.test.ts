// Bevakningen (lib/bevakning.ts): de två larmen, siffrorna och att inget mejl
// skickas när inget larm gäller.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bedom, type Session } from '../../lib/bevakning'

const NOW = new Date('2026-12-20T06:13:00Z')
const H = 60 * 60 * 1000
/** En session för `tim` timmar sedan. */
const s = (tim: number, paid = false): Session => ({ created: new Date(NOW.getTime() - tim * H), paid })

test('48 timmar utan sessioner: larm, men köp finns inom 7 dagar', () => {
  const r = bedom(NOW, [s(49), s(72, true)])
  assert.deepEqual(r.larm, ['inga_sessioner_48h'])
  assert.equal(r.siffror.sessioner48h, 0)
  assert.equal(r.siffror.betalda7d, 1)
  assert.ok(r.mejl)
  assert.match(r.mejl.amne, /48 timmarna/)
  assert.match(r.mejl.text, /Skapade betalsessioner senaste 48 timmarna: 0/)
  assert.match(r.mejl.text, /Senaste betalda köp: 2026-12-17/)
})

test('7 dagar utan köp: larm, men sessioner finns inom 48 timmar', () => {
  const r = bedom(NOW, [s(2), s(10 * 24, true), s(20 * 24, true)])
  assert.deepEqual(r.larm, ['inget_kop_7d'])
  assert.equal(r.siffror.betalda7d, 0)
  assert.equal(r.siffror.betalda30d, 2)
  assert.ok(r.mejl)
  assert.match(r.mejl.text, /Betalda köp senaste 7 dagarna: 0/)
  assert.match(r.mejl.text, /Betalda köp senaste 30 dagarna: 2/)
  assert.match(r.mejl.text, /Senaste betalda köp: 2026-12-10/)
})

test('båda larmen, och inga köp alls på 30 dagar', () => {
  const r = bedom(NOW, [])
  assert.deepEqual(r.larm, ['inga_sessioner_48h', 'inget_kop_7d'])
  assert.match(r.mejl!.text, /Senaste betalda köp: inget de senaste 30 dagarna/)
})

test('inget larm: inget mejl', () => {
  const r = bedom(NOW, [s(1), s(30, true)])
  assert.deepEqual(r.larm, [])
  assert.equal(r.mejl, null)
  assert.deepEqual({ ...r.siffror, senasteKop: r.siffror.senasteKop?.toISOString() }, {
    sessioner48h: 2, betalda7d: 1, betalda30d: 1, senasteKop: s(30).created.toISOString(),
  })
})

test('gränsen: en session exakt 48 timmar gammal räknas', () => {
  assert.equal(bedom(NOW, [s(48), s(1, true)]).larm.length, 0)
})

test('mejlet innehåller bara antal och datum', () => {
  const text = bedom(NOW, []).mejl!.text
  assert.doesNotMatch(text, /@|cs_(live|test)_|kr\b/)
})
