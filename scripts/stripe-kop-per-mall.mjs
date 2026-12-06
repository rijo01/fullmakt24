#!/usr/bin/env node
// Betalda köp per mall och landningssida, direkt från Stripe.
//
// Skriptet LÄSER bara (list-anrop) och skriver bara antal och summor till
// terminalen: mallens slug, landningssida (metadata.landningssida, se
// lib/landningssida.ts), antal köp och belopp. Inga namn, e-postadresser eller
// sessions-id. Våra egna tester (metadata.intern) räknas inte.
//
// Kör med en restricted key som har "Read" på Checkout Sessions:
//
//   STRIPE_KEY=rk_live_... node scripts/stripe-kop-per-mall.mjs
//
// Valfritt:
//   DAGAR=30     bara de senaste N dagarna (standard 90)

import Stripe from 'stripe'
import alias from '../data/slug-alias.json' with { type: 'json' }

const key = process.env.STRIPE_KEY
if (!key) {
  console.error('Sätt STRIPE_KEY till en restricted key med läsrättighet på Checkout Sessions.')
  process.exit(1)
}
if (!key.startsWith('rk_')) {
  console.error('Använd en restricted key (rk_live_…) med enbart läsrättigheter, inte en hemlig nyckel.')
  process.exit(1)
}

const dagar = Number(process.env.DAGAR || 90)
if (!Number.isInteger(dagar) || dagar < 1) {
  console.error('DAGAR måste vara ett heltal större än 0.')
  process.exit(1)
}

const stripe = new Stripe(key, { apiVersion: '2025-02-24.acacia' })
const since = Math.floor(Date.now() / 1000) - dagar * 24 * 60 * 60

const perMall = new Map() // mall -> { antal, ore, landning: Map<sida, antal> }
let totalt = 0
let interna = 0

for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
  if (s.payment_status !== 'paid') continue
  if (s.metadata?.intern === 'true') {
    interna++
    continue
  }
  const meta = s.metadata || {}
  // Köp av mallar som sedan bytt slug räknas på den nya (data/slug-alias.json).
  const mall = meta.templateSlug ? (alias.gamla[meta.templateSlug]?.ny ?? meta.templateSlug) : `paket:${meta.packageType || 'okänt'}`
  // Köp från före landningssidan infördes saknar fältet.
  const sida = meta.landningssida || '(saknas)'
  const rad = perMall.get(mall) || { antal: 0, ore: 0, landning: new Map() }
  rad.antal++
  rad.ore += s.amount_total || 0
  rad.landning.set(sida, (rad.landning.get(sida) || 0) + 1)
  perMall.set(mall, rad)
  totalt++
}

console.log(`Betalda köp de senaste ${dagar} dagarna: ${totalt} (egna tester borträknade: ${interna})\n`)
const rader = [...perMall.entries()].sort((a, b) => b[1].antal - a[1].antal)
for (const [mall, rad] of rader) {
  console.log(`${String(rad.antal).padStart(4)}  ${(rad.ore / 100).toFixed(0).padStart(6)} kr  ${mall}`)
  for (const [sida, n] of [...rad.landning.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`${' '.repeat(18)}${String(n).padStart(4)}  från ${sida}`)
  }
}
