import test from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { buildPaidDocument } from '../../lib/document-data'
import { fillTemplate } from '../pdf/harness'

test('ingen mall rekommenderar sig själv', () => {
  assert.deepEqual(templates.filter(t => t.relatedIds.includes(t.id)).map(t => t.slug),[])
})
// 204 och 205 (fullmakt-bankapp-tillgang, fullmakt-e-legitimation) togs bort 2026-12-20.
for (const [id, term] of [[221,/kronofogden/i],[222,/kreditupplysningsföretag/i]] as const) {
  test('rätt ämne i formulär, reservfrågor och PDF för mall '+id, () => {
    const t = templates.find(t => t.id===id)!
    const fields = t.fields.map(f=>[f.label,f.placeholder,f.helpText].join(' ')).join(' ')
    const faq = JSON.stringify(t.faq)
    assert.match(fields,term)
    assert.match(faq,id===222?/kreditupplysning/i:term)
    assert.doesNotMatch(fields+faq,/Spotify|Google|Apple|dödsfallsintyg|avliden|transaktioner|maxbelopp|engångsbelopp|banklån|Avanza/i)
    const form=fillTemplate(t)
    form.maxbelopp='Sparad begränsning'
    const pdf=buildPaidDocument(t,form,false)
    assert.equal(pdf.fields.find(f=>f.id==='maxbelopp')?.value,'Sparad begränsning')
  })
}
