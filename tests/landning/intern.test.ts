// Märkning av våra egna tester (lib/intern.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isInternRequest, INTERN_HEADER } from '../../lib/intern'

const TOKEN = 'a'.repeat(64)
const h = (v?: string) => new Headers(v === undefined ? {} : { [INTERN_HEADER]: v })

test('rätt token ger intern', () => {
  assert.equal(isInternRequest(h(TOKEN), TOKEN), true)
})

test('fel, saknad eller kortare token ger inte intern', () => {
  assert.equal(isInternRequest(h('b'.repeat(64)), TOKEN), false)
  assert.equal(isInternRequest(h(), TOKEN), false)
  assert.equal(isInternRequest(h(TOKEN.slice(1)), TOKEN), false)
  assert.equal(isInternRequest(h(''), TOKEN), false)
})

test('utan token i miljön, eller med för kort token, är märkningen avstängd', () => {
  assert.equal(isInternRequest(h(TOKEN), undefined), false)
  assert.equal(isInternRequest(h('kort'), 'kort'), false)
})
