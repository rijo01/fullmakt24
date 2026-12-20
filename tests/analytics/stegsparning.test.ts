// Stegspårningen (lib/stegsparning.ts) skickas utan samtycke och får därför
// aldrig innehålla personuppgifter: bara slug, paket, enhetstyp och felmeddelande.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stegEgenskaper, rensaVercelAdress, felmeddelande, STEG_HANDELSER } from '../../lib/stegsparning'

test('egenskaperna är exakt slug, paket och enhetstyp', () => {
  assert.deepEqual(stegEgenskaper('fullmakt-bank', 'single', 'mobile'), { slug: 'fullmakt-bank', paket: 'single', enhetstyp: 'mobile' })
})

test('saknad slug eller paket får ett fast värde', () => {
  assert.deepEqual(stegEgenskaper(null, undefined, 'desktop'), { slug: 'ingen', paket: 'okand', enhetstyp: 'desktop' })
})

test('långa felmeddelanden kortas till 255 tecken', () => {
  const e = stegEgenskaper('fullmakt-bank', 'single', 'desktop', { fel: 'x'.repeat(400) })
  assert.equal(e.fel.length, 255)
})

test('felmeddelande ur Error, sträng och okänt värde', () => {
  assert.equal(felmeddelande(new Error('Failed to fetch')), 'Failed to fetch')
  assert.equal(felmeddelande('nej'), 'nej')
  assert.equal(felmeddelande({ a: 1 }), 'okant fel')
})

test('adressen till Vercel rensas från sökord, sessioner och kvitton', () => {
  assert.equal(rensaVercelAdress({ type: 'pageview', url: 'https://fullmakt24.se/mallar?search=anna%2019800101-1234' }).url, 'https://fullmakt24.se/mallar')
  assert.equal(
    rensaVercelAdress({ type: 'event', url: 'https://fullmakt24.se/betald?session_id=cs_live_abc&slug=fullmakt-bank' }).url,
    'https://fullmakt24.se/betald')
  assert.equal(rensaVercelAdress({ type: 'pageview', url: 'https://fullmakt24.se/skapa/fullmakt-bank?kvitto=cs_live_abc' }).url, 'https://fullmakt24.se/skapa/fullmakt-bank')
})

test('alla nio händelser finns', () => {
  assert.deepEqual([...STEG_HANDELSER], [
    'skapa_steg_1', 'skapa_steg_2', 'skapa_steg_3', 'skapa_steg_4',
    'betala_klick', 'checkout_url_mottagen', 'checkout_fel', 'betald_sida_visad', 'pdf_nedladdad',
  ])
})
