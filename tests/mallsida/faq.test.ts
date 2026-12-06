// Mallsidornas FAQ: varje svar ska finnas i server-HTML:en (inte bara efter ett
// klick), med samma text som i FAQPage-schemat, och länkar i svaren ska vara
// riktiga <a>-länkar. Renderar TemplateDetail på samma sätt som servern gör,
// med mallens JSON från public/content/mallar.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { templates } from '../../data/templates'
import { loadTemplateContent } from '../../lib/template-seo'
import { SITE_URL } from '../../lib/site'
import TemplateDetail from '../../app/mallar/[category]/[slug]/TemplateDetail'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' }
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, e) => ENTITIES[e])
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

interface Faq { fraga: string; svar: string; lankar: { href: string; target: string | null; rel: string | null }[] }

/** FAQ-posterna i HTML:en, med länkar skrivna som "text (absolut url)" som i schemat. */
function faqIHtml(html: string): Faq[] {
  const utanScript = html.replace(/<script[\s\S]*?<\/script>/g, '')
  return [...utanScript.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)].map(m => {
    const [, summary = '', rest = ''] = m[1].match(/<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*)/) ?? []
    const lankar: Faq['lankar'] = []
    const svar = rest.replace(/<a ([^>]*)>([\s\S]*?)<\/a>/g, (_, attrs: string, text: string) => {
      const attr = (n: string) => attrs.match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? null
      const href = unescape(attr('href') ?? '')
      lankar.push({ href, target: attr('target'), rel: attr('rel') })
      return `${text} (${href.startsWith('/') ? SITE_URL + href : href})`
    })
    return {
      fraga: norm(unescape(summary.replace(/<[^>]+>/g, ''))),
      svar: norm(unescape(svar.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ''))),
      lankar,
    }
  })
}

function faqISchema(html: string): { fraga: string; svar: string }[] {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const data = JSON.parse(m[1])
    if (data['@type'] === 'FAQPage') {
      return data.mainEntity.map((q: { name: string; acceptedAnswer: { text: string } }) => ({ fraga: norm(q.name), svar: norm(q.acceptedAnswer.text) }))
    }
  }
  return []
}

async function rendera(slug: string): Promise<string> {
  return renderToString(createElement(TemplateDetail, { slug, seoContent: await loadTemplateContent(slug) }))
}

test('varje mallsida: varje FAQ-svar finns i server-HTML:en och stämmer med FAQPage-schemat', async () => {
  let antal = 0
  for (const t of templates) {
    const html = await rendera(t.slug)
    const schema = faqISchema(html)
    const synlig = faqIHtml(html)
    assert.ok(schema.length > 0, `${t.slug}: inget FAQPage-schema`)
    assert.deepEqual(synlig.map(f => ({ fraga: f.fraga, svar: f.svar })), schema, t.slug)
    antal += schema.length
  }
  assert.ok(antal > templates.length, `bara ${antal} FAQ-svar för ${templates.length} mallar`)
})

test('skattemallen: länken till Skatteverket är en riktig <a> som öppnas i ny flik med rel="noopener"', async () => {
  const faq = faqIHtml(await rendera('fullmakt-skatt-deklaration'))
  const lank = faq.flatMap(f => f.lankar).find(l => l.href.startsWith('https://www.skatteverket.se/'))
  assert.ok(lank, 'ingen länk till skatteverket.se i FAQ:n')
  assert.equal(lank.target, '_blank')
  assert.equal(lank.rel, 'noopener')
})

test('hyresrätt: länken till fullmakt24.se blir relativ och öppnas i samma flik', async () => {
  const faq = faqIHtml(await rendera('fullmakt-hyresratt-overlatelse'))
  const lank = faq.flatMap(f => f.lankar).find(l => l.href === '/fullmakt-salja-bostadsratt')
  assert.ok(lank, 'ingen relativ länk till /fullmakt-salja-bostadsratt')
  assert.equal(lank.target, null)
})

test('svaren är stängda från början', async () => {
  const html = await rendera('fullmakt-bank')
  assert.ok(/<details[^>]*>/.test(html))
  assert.ok(!/<details[^>]*\bopen\b/.test(html), 'en fråga är öppen från början')
})
