// "Giltig från" förifylls med dagens datum i svensk tid (lib/form-defaults.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { formDefaults, todayInSweden } from '../../lib/form-defaults'

test('dagens datum i svensk tid, även nära midnatt och över sommartid', () => {
  assert.equal(todayInSweden(new Date('2026-11-25T22:59:00Z')), '2026-11-25') // 23:59 vintertid
  assert.equal(todayInSweden(new Date('2026-11-25T23:00:00Z')), '2026-11-26') // 00:00 vintertid
  assert.equal(todayInSweden(new Date('2026-06-30T21:59:00Z')), '2026-06-30') // 23:59 sommartid
  assert.equal(todayInSweden(new Date('2026-06-30T22:00:00Z')), '2026-07-01') // 00:00 sommartid
  assert.equal(todayInSweden(new Date('2026-10-25T00:30:00Z')), '2026-10-25') // natten till vintertid
})

test('bara mallar med "Giltig från" får förval, och bara det fältet', () => {
  const med = templates.find(t => t.fields.some(f => f.id === 'giltig_fran'))!
  const utan = templates.find(t => !t.fields.some(f => f.id === 'giltig_fran'))!
  assert.deepEqual(formDefaults(med, '2026-11-26'), { giltig_fran: '2026-11-26' })
  assert.deepEqual(formDefaults(utan, '2026-11-26'), {})
})

test('det besökaren skrivit går före förvalet, även ett tömt fält', () => {
  const t = templates.find(x => x.slug === 'fullmakt-handelsbanken')!
  assert.equal({ ...formDefaults(t, '2026-11-26'), ...{ giltig_fran: '2026-12-01' } }.giltig_fran, '2026-12-01')
  assert.equal({ ...formDefaults(t, '2026-11-26'), ...{ giltig_fran: '' } }.giltig_fran, '')
})
