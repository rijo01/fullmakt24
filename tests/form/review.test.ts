import test from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../../data/templates'
import { buildPaidDocument } from '../../lib/document-data'
import { fillTemplate } from '../pdf/harness'

test('ingen mall rekommenderar sig själv', () => {
  assert.deepEqual(templates.filter(t => t.relatedIds.includes(t.id)).map(t => t.slug),[])
})
for (const [id, term] of [[204,/bank/i],[205,/utfärdare/i],[221,/kronofogden/i],[222,/kreditupplysningsföretag/i]] as const) {
  test('rätt ämne i formulär, reservfrågor och PDF för mall '+id, () => {
    const t = templates.find(t => t.id===id)!
    const fields = t.fields.map(f=>[f.label,f.placeholder,f.helpText].join(' ')).join(' ')
    const faq = JSON.stringify(t.faq)
    assert.match(fields,term)
    assert.match(faq,id===222?/kreditupplysning/i:term)
    assert.doesNotMatch(fields+faq,/Spotify|Google|Apple|dödsfallsintyg|avliden|transaktioner|maxbelopp|engångsbelopp|banklån|Avanza/i)
    const form=fillTemplate(t)
    if(id<210){
      assert.match(fields,/Ange aldrig lösenord/)
      assert.equal(t.fields.find(f=>f.id==='kontoinnehavare_epost')?.required,false)
      assert.equal(t.fields.find(f=>f.id==='ombud_relation')?.required,false)
    }else{
      form.maxbelopp='Sparad begränsning'
      const pdf=buildPaidDocument(t,form,false)
      assert.equal(pdf.fields.find(f=>f.id==='maxbelopp')?.value,'Sparad begränsning')
    }
  })
}
