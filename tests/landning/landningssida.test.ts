import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OKAND, landningssida, noteraLandningssida, rensaLandningssida } from '../../lib/landningssida'

test('rensaLandningssida behåller bara sökvägen', () => {
  assert.equal(rensaLandningssida('/mallar/foraldrar-barn/resefullmakt-barn-eu'), '/mallar/foraldrar-barn/resefullmakt-barn-eu')
  assert.equal(rensaLandningssida('/'), '/')
  assert.equal(rensaLandningssida('/mallar?search=personnummer'), '/mallar')
  assert.equal(rensaLandningssida('/betald?session_id=cs_live_abc#x'), '/betald')
})

test('rensaLandningssida avvisar allt annat', () => {
  for (const v of [undefined, null, 42, '', 'mallar', 'https://example.com/', '/Mallar', '/å', '/a b', '/' + 'a'.repeat(120)]) {
    assert.equal(rensaLandningssida(v), OKAND, String(v))
  }
})

test('landningssida är den första noterade sidan', () => {
  assert.equal(landningssida(), OKAND)
  noteraLandningssida('/blogg/fullmakt-bank')
  noteraLandningssida('/skapa/fullmakt-bank')
  assert.equal(landningssida(), '/blogg/fullmakt-bank')
})
