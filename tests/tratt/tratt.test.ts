// Tratten (/api/tratt): bara kända mallar och steg, bara från vår egen webbplats,
// inga robotar, och "betalt" kan aldrig skickas från webbläsaren.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromOwnSite, isRobot, parseTratt } from '../../lib/tratt-server'
import { KLIENT_STEG, TRATT_STEG } from '../../lib/tratt'

const SITE = ['https://fullmakt24.se']
const h = (o: Record<string, string>) => new Headers(o)

test('godkänt innehåll: känd mall och steg', () => {
  assert.deepEqual(parseTratt({ mall: 'fullmakt-handelsbanken', steg: 'steg2' }), { mall: 'fullmakt-handelsbanken', steg: 'steg2' })
})

test('avvisas: okänd mall, okänt steg, betalt, fel typ', () => {
  assert.equal(parseTratt({ mall: 'finns-inte', steg: 'steg1' }), null)
  assert.equal(parseTratt({ mall: 'fullmakt-handelsbanken', steg: 'steg9' }), null)
  assert.equal(parseTratt({ mall: 'fullmakt-handelsbanken', steg: 'betalt' }), null, 'betalt kommer bara från Stripe')
  assert.equal(parseTratt({ mall: 1, steg: 'steg1' }), null)
  assert.equal(parseTratt(null), null)
  assert.equal(parseTratt('fullmakt-handelsbanken'), null)
})

test('bara våra egna fält följer med (inget annat sparas)', () => {
  const r = parseTratt({ mall: 'fullmakt-handelsbanken', steg: 'steg1', namn: 'x', ip: '1.2.3.4' })
  assert.deepEqual(Object.keys(r!).sort(), ['mall', 'steg'])
})

test('ursprung: bara vår domän', () => {
  assert.equal(fromOwnSite(h({ origin: 'https://fullmakt24.se', 'sec-fetch-site': 'same-origin' }), SITE), true)
  assert.equal(fromOwnSite(h({ origin: 'https://fullmakt24.se' }), SITE), true, 'äldre webbläsare utan Sec-Fetch-Site')
  assert.equal(fromOwnSite(h({}), SITE), false, 'utan Origin')
  assert.equal(fromOwnSite(h({ origin: 'https://example.com' }), SITE), false)
  assert.equal(fromOwnSite(h({ origin: 'https://www.fullmakt24.se' }), SITE), false, 'www skickas om till fullmakt24.se innan sidan visas')
  assert.equal(fromOwnSite(h({ origin: 'https://fullmakt24.se', 'sec-fetch-site': 'cross-site' }), SITE), false)
})

test('robotar och klienter utan webbläsaridentitet räknas inte', () => {
  assert.equal(isRobot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true)
  assert.equal(isRobot('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0 Safari/537.36'), true)
  assert.equal(isRobot('curl/8.7.1'), true)
  assert.equal(isRobot(null), true)
  assert.equal(isRobot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), false)
})

test('stegen i webbläsaren är alla utom betalt', () => {
  assert.deepEqual([...KLIENT_STEG], TRATT_STEG.filter(s => s !== 'betalt'))
})
