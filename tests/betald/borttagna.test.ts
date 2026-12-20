// Borttagna mallar (data/borttagna-mallar.json): finns inte bland mallarna,
// omdirigeras inte och svarar 410 i middleware.ts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { templates } from '../../data/templates'
import borttagna from '../../data/borttagna-mallar.json'
import alias from '../../data/slug-alias.json'

const require = createRequire(import.meta.url)

test('borttagna mallar finns inte bland mallarna och inte i någon relatedIds', () => {
  const slugs = new Set(templates.map(t => t.slug))
  for (const s of borttagna.slugs) assert.ok(!slugs.has(s), `${s} finns fortfarande som mall`)
  // id 204 och 205 var fullmakt-bankapp-tillgang och fullmakt-e-legitimation.
  for (const t of templates) for (const id of [204, 205]) assert.ok(!t.relatedIds.includes(id), `${t.slug}: relatedIds ${id}`)
})

test('borttagna mallar omdirigeras inte i next.config.js', async () => {
  const config = require('../../next.config.js')
  const redirects: { source: string }[] = await config.redirects()
  for (const s of borttagna.slugs) {
    assert.ok(!redirects.some(r => r.source.endsWith(`/${s}`)), `${s} omdirigeras fortfarande`)
  }
})

test('alla omdirigeringar från slug-alias.json ger 301', async () => {
  const config = require('../../next.config.js')
  const redirects: { source: string; statusCode?: number }[] = await config.redirects()
  const gamla = Object.keys(alias.gamla)
  const slugRedirects = redirects.filter(r => gamla.some(g => r.source === `/skapa/${g}` || r.source === `/mallar/:category/${g}`))
  assert.ok(slugRedirects.length > 0)
  for (const r of slugRedirects) assert.equal(r.statusCode, 301, r.source)
})
