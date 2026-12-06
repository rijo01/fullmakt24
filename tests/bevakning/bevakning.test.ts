// Bevakningen (lib/bevakning.ts): reglerna, tillståndet och larmets innehåll.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bedom, MIN_MALLSIDOR_48H, type Session, type Underlag } from '../../lib/bevakning'

const NOW = new Date('2026-11-26T06:13:00Z') // 07:13 svensk tid
const H = 3600_000
const ago = (h: number) => new Date(NOW.getTime() - h * H)
const s = (h: number, paid = false, status: Session['status'] = paid ? 'complete' : 'expired'): Session => ({ created: ago(h), paid, status })
const lugnt = { inga_sessioner_48h: { aktiv: false, sedan: null }, inget_kop_7d: { aktiv: false, sedan: null } }
const u = (o: Partial<Underlag>): Underlag => ({ now: NOW, sessions: [], interna7d: 0, tratt48h: { mallsida: 50 }, tidigare: lugnt, ...o })

test('allt normalt: inget mejl', () => {
  const r = bedom(u({ sessions: [s(5), s(30, true)] }))
  assert.equal(r.mejl, null)
  assert.equal(r.tillstand.inga_sessioner_48h.aktiv, false)
  assert.equal(r.tillstand.inget_kop_7d.aktiv, false)
})

test('48 timmar utan session och minst 20 mallsidor: larm', () => {
  const r = bedom(u({ sessions: [s(49), s(100, true)], tratt48h: { mallsida: MIN_MALLSIDOR_48H } }))
  assert.equal(r.tillstand.inga_sessioner_48h.aktiv, true)
  assert.match(r.mejl!.amne, /inga betalsessioner på 48 timmar/)
})

test('48 timmar utan session men för lite trafik: inget larm', () => {
  const r = bedom(u({ sessions: [s(49), s(100, true)], tratt48h: { mallsida: MIN_MALLSIDOR_48H - 1 } }))
  assert.equal(r.tillstand.inga_sessioner_48h.aktiv, false)
  assert.equal(r.mejl, null)
})

test('7 dagar utan betalt köp: larm, även om sessioner skapas', () => {
  const r = bedom(u({ sessions: [s(2), s(20), s(7 * 24 + 1, true)] }))
  assert.equal(r.tillstand.inget_kop_7d.aktiv, true)
  assert.equal(r.tillstand.inga_sessioner_48h.aktiv, false)
  assert.equal(r.mejl!.amne, 'Fullmakt24: inget betalt köp på 7 dagar')
})

test('pågående larm behåller "sedan", och nytt mejl skickas varje dag', () => {
  const sedan = new Date('2026-11-24T06:13:00Z')
  const r = bedom(u({ sessions: [], tidigare: { ...lugnt, inget_kop_7d: { aktiv: true, sedan } } }))
  assert.equal(r.tillstand.inget_kop_7d.sedan?.toISOString(), sedan.toISOString())
  assert.ok(r.mejl)
})

test('villkoret upphör: ett återställt-mejl', () => {
  const r = bedom(u({ sessions: [s(3, true)], tidigare: { ...lugnt, inget_kop_7d: { aktiv: true, sedan: ago(48) } } }))
  assert.equal(r.tillstand.inget_kop_7d.aktiv, false)
  assert.equal(r.mejl!.amne, 'Fullmakt24: återställt – inget betalt köp på 7 dagar')
})

test('tratten saknas: 48-timmarsregeln varken larmar eller återställs', () => {
  const r1 = bedom(u({ sessions: [s(100, true), s(60)], tratt48h: null }))
  assert.equal(r1.tillstand.inga_sessioner_48h.aktiv, false)
  const r2 = bedom(u({ sessions: [s(100, true), s(60)], tratt48h: null, tidigare: { ...lugnt, inga_sessioner_48h: { aktiv: true, sedan: ago(30) } } }))
  assert.equal(r2.tillstand.inga_sessioner_48h.aktiv, true)
  assert.match(r2.mejl!.text, /Tratten: saknas/)
})

test('larmet innehåller inga kunduppgifter eller sessions-id', () => {
  const r = bedom(u({ sessions: [s(49), s(8 * 24, true)], interna7d: 4, tratt48h: { mallsida: 140, skapa_klick: 22, steg1: 20, steg4: 5 } }))
  const text = r.mejl!.amne + '\n' + r.mejl!.text
  assert.doesNotMatch(text, /@|cs_(live|test)_|pi_/)
  assert.match(text, /mallsida 140 · Skapa 22 · steg 1 20/)
  assert.match(text, /egna tester: 4/)
  console.log('\n--- Exempel på larm ---\n' + r.mejl!.amne + '\n\n' + r.mejl!.text + '\n---')
})
