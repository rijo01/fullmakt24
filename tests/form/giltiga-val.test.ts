// Utkast med värden som inte längre finns i en vallista (lib/giltiga-val.ts),
// och att tomma och trasiga utkast inte ger fel.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { utanOgiltigaVal } from '../../lib/giltiga-val'
import { readDraft, type DraftStorage } from '../../lib/drafts'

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

test('datumfält och andra fält utan vallista lämnas orörda', () => {
  const med = [...fields, { id: 'datum' }]
  assert.deepEqual(utanOgiltigaVal({ datum: '2026-12-06', text: 'fritt' }, med), { datum: '2026-12-06', text: 'fritt' })
  const t = templates.find(x => x.fields.some(f => f.type === 'date'))!
  const datum = t.fields.find(f => f.type === 'date')!
  assert.equal(datum.options, undefined)
  assert.equal(utanOgiltigaVal({ [datum.id]: '2026-12-06' }, t.fields)[datum.id], '2026-12-06')
})

test('flera vallistor: giltiga val behålls, bara de ogiltiga tas bort', () => {
  const tva = [{ id: 'forsta', options: ['A', 'B'] }, { id: 'andra', options: ['X', 'Y'] }, { id: 'tredje', options: ['1', '2'] }]
  assert.deepEqual(utanOgiltigaVal({ forsta: 'B', andra: 'Z', tredje: '1' }, tva), { forsta: 'B', tredje: '1' })
})

test('tomt utkast ger tomt resultat utan fel', () => {
  assert.deepEqual(utanOgiltigaVal({}, fields), {})
  assert.deepEqual(utanOgiltigaVal({}, []), {})
})

test('trasigt sparat utkast läses som null, så att formuläret aldrig rensar det', () => {
  const map = new Map([['draft_trasig', '{inte json'], ['draft_lista', '[1,2]'], ['draft_fel', JSON.stringify({ v: 1, savedAt: 'igår', data: {} })]])
  const st: DraftStorage = {
    get length() { return map.size },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v) },
    removeItem: k => { map.delete(k) },
  }
  for (const slug of ['trasig', 'lista', 'fel', 'saknas']) assert.equal(readDraft(slug, st), null, slug)
})
