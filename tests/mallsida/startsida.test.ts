// Startsidans FAQ: varje svar ska finnas i server-HTML:en (inte bara efter ett
// klick), med samma text som i FAQPage-schemat. Renderar HomePage på samma sätt
// som servern gör. useRouter kräver Next:s router-kontext, så en tom router
// skickas in; den används bara när man söker.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import HomePage from '../../app/HomePage'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' }
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, e) => ENTITIES[e])
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const text = (s: string) => norm(unescape(s.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')))

const ingenRouter = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} }

function rendera(): string {
  return renderToString(createElement(AppRouterContext.Provider, { value: ingenRouter as never }, createElement(HomePage)))
}

function faqIHtml(html: string): { fraga: string; svar: string }[] {
  const utanScript = html.replace(/<script[\s\S]*?<\/script>/g, '')
  return [...utanScript.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)].map(m => {
    const [, summary = '', rest = ''] = m[1].match(/<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*)/) ?? []
    return { fraga: text(summary), svar: text(rest) }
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

test('startsidan: varje FAQ-svar finns i server-HTML:en och stämmer med FAQPage-schemat', () => {
  const html = rendera()
  const schema = faqISchema(html)
  assert.ok(schema.length > 0, 'inget FAQPage-schema')
  assert.deepEqual(faqIHtml(html), schema)
})

test('startsidan: svaren är stängda från början', () => {
  const html = rendera()
  assert.ok(/<details[^>]*>/.test(html))
  assert.ok(!/<details[^>]*\bopen\b/.test(html), 'en fråga är öppen från början')
})
