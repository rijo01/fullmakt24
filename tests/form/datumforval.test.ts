// Datumförvalet hela vägen till PDF:en: besökaren rör aldrig "Giltig från",
// går till betalning, och utkastet som /betald läser har dagens datum, så att
// PDF:en skapas med det datumet.
//
// Stegen följer app/skapa/[slug]/page.tsx och app/betald/page.tsx:
//  - formuläret är förvalen plus det besökaren skrivit (formData, rad ~126);
//  - autosparningen skriver bara det besökaren skrivit (entered);
//  - vid betalning, kredit och kvitto skrivs formData med touch;
//  - /betald läser utkastet, kräver alla obligatoriska fält och skapar PDF:en.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { formDefaults, todayInSweden } from '../../lib/form-defaults'
import { readDraft, writeDraft, type DraftStorage } from '../../lib/drafts'
import { missingRequiredFields, buildPaidDocument } from '../../lib/document-data'
import { generatePdf, formatDate } from '../../lib/pdf-generator'
import { fillTemplate, pdfTextItems } from '../pdf/harness'

function mem(): DraftStorage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v) },
    removeItem: k => { map.delete(k) },
  }
}

test('"Giltig från" orörd: utkastet som /betald läser har dagens datum och PDF:en skapas', async () => {
  const t = templates.find(x => x.slug === 'fullmakt-handelsbanken')!
  assert.ok(t.fields.some(f => f.id === 'giltig_fran' && f.required), 'mallen ska ha ett obligatoriskt "Giltig från"')

  const now = new Date('2026-12-06T10:00:00Z')
  const today = todayInSweden(now)
  const st = mem()

  // Besökaren fyller i allt utom "Giltig från".
  const { giltig_fran: _orort, ...entered } = fillTemplate(t)
  assert.equal('giltig_fran' in entered, false)

  // Autosparningen skriver bara det besökaren skrivit: inget förval i utkastet än.
  writeDraft(t.slug, entered, { now: now.getTime() }, st)
  assert.equal(readDraft(t.slug, st)?.giltig_fran, undefined)

  // Formuläret som besökaren ser, och som kontrolleras före betalning.
  const formData = { ...formDefaults(t, today), ...entered }
  assert.deepEqual(missingRequiredFields(t, formData), [])

  // Går till betalning: formData skrivs med touch.
  writeDraft(t.slug, formData, { touch: true, now: now.getTime() }, st)

  // /betald läser utkastet.
  const draft = readDraft(t.slug, st)
  assert.ok(draft, 'inget utkast för /betald')
  assert.equal(draft.giltig_fran, today)
  assert.deepEqual(missingRequiredFields(t, draft), [], '/betald skulle stoppa PDF:en')

  // PDF:en skapas och har dagens datum.
  const pdf = generatePdf(buildPaidDocument(t, draft, false))
  const text = (await pdfTextItems(pdf.output('arraybuffer'))).flat().join(' ').replace(/\s+/g, ' ')
  assert.ok(text.includes(formatDate(today, 'sv')), `dagens datum (${formatDate(today, 'sv')}) saknas i PDF:en`)
})
