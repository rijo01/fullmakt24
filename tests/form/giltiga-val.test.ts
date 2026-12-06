// Utkast med värden som inte längre finns i en vallista (lib/giltiga-val.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { utanOgiltigaVal } from '../../lib/giltiga-val'

const fields = [
  { id: 'val', options: ['A', 'B'] },
  { id: 'text' },
]

test('värde som inte finns i listan tas bort, giltiga och tomma värden och fritext står kvar', () => {
  assert.deepEqual(utanOgiltigaVal({ val: 'C', text: 'C' }, fields), { text: 'C' })
  assert.deepEqual(utanOgiltigaVal({ val: 'B', text: 'x' }, fields), { val: 'B', text: 'x' })
  assert.deepEqual(utanOgiltigaVal({ val: '' }, fields), { val: '' })
  assert.deepEqual(utanOgiltigaVal({ okant: 'y' }, fields), { okant: 'y' })
})

test('skattedeklaration: den borttagna befogenheten "Lämna och ändra deklaration" töms', () => {
  const t = templates.find(x => x.slug === 'fullmakt-skatt-deklaration')!
  const utkast = { fullmaktsgivare_namn: 'Test Testsson', befogenheter: 'Lämna och ändra deklaration', arstal: '2026' }
  assert.deepEqual(utanOgiltigaVal(utkast, t.fields), { fullmaktsgivare_namn: 'Test Testsson', arstal: '2026' })
  assert.equal(utanOgiltigaVal({ befogenheter: 'Alla ovanstående' }, t.fields).befogenheter, 'Alla ovanstående')
})
