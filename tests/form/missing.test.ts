// Formuläret på /skapa säger vilka obligatoriska fält som saknas (describeMissing):
// samma krav som missingRequiredFields, rätt steg, gruppen i namnet och
// formulärets ordning.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { describeMissing, missingRequiredFields } from '../../lib/document-data'

const bySlug = (slug: string) => {
  const t = templates.find(x => x.slug === slug)
  assert.ok(t, `mallen ${slug} finns`)
  return t
}

test('tomt formulär: alla obligatoriska fält, i formulärets ordning och med rätt steg', () => {
  const t = bySlug('fullmakt-handelsbanken')
  const m = describeMissing(t, {})
  assert.deepEqual(m.map(x => `${x.step} ${x.name}`), [
    '1 Fullmaktsgivare: Fullmaktsgivarens namn',
    '1 Fullmaktsgivare: Personnummer',
    '1 Fullmaktsgivare: Adress',
    '1 Fullmaktshavare: Fullmaktstagarens namn',
    '1 Fullmaktshavare: Personnummer/Org.nr',
    '1 Fullmaktshavare: Relation till fullmaktsgivaren',
    '2 Uppdragsdetaljer: Giltig från',
    '2 Uppdragsdetaljer: Giltig till',
    '2 Uppdragsdetaljer: Specifikt uppdrag/ärende',
  ])
})

test('ifyllda fält och fält med bara mellanslag', () => {
  const t = bySlug('fullmakt-handelsbanken')
  const m = describeMissing(t, { givare_namn: 'A', givare_pnr: '   ', havare_relation: 'Vän', giltig_fran: '2026-11-26' })
  const ids = m.map(x => x.id)
  assert.ok(!ids.includes('givare_namn'))
  assert.ok(ids.includes('givare_pnr'), 'bara mellanslag räknas som tomt')
  assert.ok(!ids.includes('havare_relation'))
  assert.ok(!ids.includes('giltig_fran'))
})

test('samma etikett i två grupper går att skilja åt', () => {
  const t = bySlug('generalfullmakt-privatperson-2026')
  const names = describeMissing(t, {}).map(x => x.name)
  assert.equal(new Set(names).size, names.length, 'inga dubbletter')
})

test('alla mallar: samma fält som missingRequiredFields, och alla har ett steg', () => {
  for (const t of templates) {
    const a = describeMissing(t, {}).map(x => x.id).sort()
    const b = missingRequiredFields(t, {}).map(f => f.id).sort()
    assert.deepEqual(a, b, t.slug)
    for (const x of describeMissing(t, {})) assert.ok(x.step === 1 || x.step === 2, `${t.slug} ${x.id}`)
  }
})

test('helt ifyllt formulär: inget saknas', () => {
  const t = bySlug('fullmakt-handelsbanken')
  const all = Object.fromEntries(t.fields.map(f => [f.id, 'x']))
  assert.deepEqual(describeMissing(t, all), [])
})
