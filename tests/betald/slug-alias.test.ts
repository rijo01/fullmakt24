// Mallar som bytt slug eller slagits ihop (data/slug-alias.json): gamla köp
// fungerar med den nya slugen, och kopplingen pekar alltid på en befintlig mall.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { GAMLA_SLUGS, ANDRADE_MALLAR, nySlug, utkastPassar } from '../../lib/slug-alias'
import { checkSession } from '../../lib/verify-session'

const bySlug = new Map(templates.map(t => [t.slug, t]))

test('varje gammal slug pekar på en befintlig mall i rätt kategori, utan kedja', () => {
  for (const [gammal, { ny, kategori }] of Object.entries(GAMLA_SLUGS)) {
    assert.ok(!bySlug.has(gammal), `${gammal} finns fortfarande som mall`)
    const t = bySlug.get(ny)
    assert.ok(t, `${gammal} -> ${ny}: mallen finns inte`)
    assert.equal(t.categorySlug, kategori, `${ny}: fel kategori i slug-alias.json`)
    assert.ok(!(ny in GAMLA_SLUGS), `${ny} är själv en gammal slug (kedja)`)
  }
  for (const s of ANDRADE_MALLAR) assert.ok(bySlug.has(s), `${s} finns inte`)
})

test('nySlug: gammal till ny, annars oförändrad', () => {
  assert.equal(nySlug('generell-fullmakt'), 'generalfullmakt-privatperson')
  assert.equal(nySlug('fullmakt-pensionsarenden-2026'), 'fullmakt-pension')
  assert.equal(nySlug('fullmakt-bank'), 'fullmakt-bank')
  assert.equal(nySlug('toString'), 'toString')
})

test('kvitto: ett gammalt köp godtas för den nya mallen men inte för en annan', () => {
  const paid = (slug: string) => ({ payment_status: 'paid', metadata: { packageType: 'single', templateSlug: slug } })
  assert.deepEqual(checkSession(paid('fullmakt-sjukvard'), { kind: 'template', slug: 'fullmakt-sjukvard-behandling' }), { ok: true, packageType: 'single' })
  assert.deepEqual(checkSession(paid('fullmakt-sjukvard-behandling-2026'), { kind: 'template', slug: 'fullmakt-sjukvard-behandling' }), { ok: true, packageType: 'single' })
  // Den gamla slugen i adressen (t.ex. /betald från en Stripe-session som påbörjades före bytet).
  assert.deepEqual(checkSession(paid('generell-fullmakt'), { kind: 'template', slug: 'generell-fullmakt' }), { ok: true, packageType: 'single' })
  assert.deepEqual(checkSession(paid('fullmakt-sjukvard'), { kind: 'template', slug: 'fullmakt-bank' }), { ok: false })
  assert.deepEqual(checkSession({ payment_status: 'paid', metadata: { packageType: 'single' } }, { kind: 'template', slug: 'fullmakt-bank' }), { ok: false })
})

test('utkastPassar: bara om varje sparat fält finns i formuläret', () => {
  assert.equal(utkastPassar({ a: '1', b: '2' }, ['a', 'b', 'c']), true)
  assert.equal(utkastPassar({ a: '1', x: '2' }, ['a', 'b']), false)
  assert.equal(utkastPassar({}, ['a']), false)
  assert.equal(utkastPassar(null, ['a']), false)
})
