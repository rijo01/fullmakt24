import { timingSafeEqual } from 'node:crypto'
import Stripe from 'stripe'
import { REGLER, bedom, type Regel, type Session, type Tillstand } from '@/lib/bevakning'
import { todayInSweden } from '@/lib/form-defaults'
import { trattDb } from '@/lib/tratt-server'
import { nySlug } from '@/lib/slug-alias'

// Daglig bevakning (vercel.json, schedules.bevakning). Läser Stripe (bara
// läsning) och tratten, skriver betalda köp per dag och mall till tratten, och
// larmar via Resend.
//
// Inget mejl skickas om inte BEVAKNING_SKICKA=ja och RESEND_API_KEY,
// BEVAKNING_TILL och BEVAKNING_FRAN är satta. Annars loggas bara ämnesraden.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const D = 24 * 60 * 60 * 1000

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const a = Buffer.from(req.headers.get('authorization') ?? '')
  const b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Kundernas sessioner de senaste 30 dagarna, och antal egna tester senaste 7 dagarna. */
async function hamtaSessioner(stripe: Stripe, now: Date) {
  const sessions: (Session & { mall: string })[] = []
  let interna7d = 0
  const since = Math.floor((now.getTime() - 30 * D) / 1000)
  for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
    const created = new Date(s.created * 1000)
    if (s.metadata?.intern === 'true') {
      if (now.getTime() - created.getTime() <= 7 * D) interna7d++
      continue
    }
    sessions.push({
      created,
      paid: s.payment_status === 'paid',
      status: (s.status ?? 'open') as Session['status'],
      // Köp av mallar som sedan bytt slug räknas på den nya (data/slug-alias.json).
      mall: s.metadata?.templateSlug ? nySlug(s.metadata.templateSlug) : '-',
    })
  }
  return { sessions, interna7d }
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response('Unauthorized', { status: 401 })

  const key = process.env.STRIPE_SECRET_KEY
  if (!key) return Response.json({ ok: false, fel: 'STRIPE_SECRET_KEY saknas' }, { status: 500 })
  const stripe = new Stripe(key, { apiVersion: '2025-02-24.acacia' })
  const now = new Date()
  const { sessions, interna7d } = await hamtaSessioner(stripe, now)

  const db = trattDb()
  const dagar = [0, 1, 2].map(i => todayInSweden(new Date(now.getTime() - i * D)))

  // Betalda köp per dag och mall till tratten (de senaste 8 dagarna). Sätter
  // värdet, så att en upprepad körning inte räknar dubbelt.
  if (db) {
    const perDag = new Map<string, number>()
    for (const s of sessions) {
      if (!s.paid || now.getTime() - s.created.getTime() > 8 * D || s.mall === '-') continue
      const k = `${todayInSweden(s.created)}|${s.mall}`
      perDag.set(k, (perDag.get(k) ?? 0) + 1)
    }
    for (const [k, antal] of perDag) {
      const [dag, mall] = k.split('|')
      const { error } = await db.rpc('tratt_satt', { p_dag: dag, p_mall: mall, p_steg: 'betalt', p_intern: false, p_antal: antal })
      if (error) console.error('bevakning: kunde inte skriva betalt', error.code)
    }
  }

  // Tratten för i dag och de två föregående dagarna, utan egna tester.
  let tratt48h: Record<string, number> | null = null
  if (db) {
    const { data, error } = await db.from('tratt_dag').select('steg, antal').in('dag', dagar).eq('intern', false)
    if (!error && data) {
      tratt48h = {}
      for (const r of data as { steg: string; antal: number }[]) tratt48h[r.steg] = (tratt48h[r.steg] ?? 0) + r.antal
    }
  }

  // Förra körningens tillstånd.
  const tidigare = Object.fromEntries(REGLER.map(r => [r, { aktiv: false, sedan: null }])) as Record<Regel, Tillstand>
  if (db) {
    const { data } = await db.from('bevakning_status').select('regel, aktiv, sedan')
    for (const r of (data ?? []) as { regel: Regel; aktiv: boolean; sedan: string | null }[]) {
      if (REGLER.includes(r.regel)) tidigare[r.regel] = { aktiv: r.aktiv, sedan: r.sedan ? new Date(r.sedan) : null }
    }
  }

  const { tillstand, mejl } = bedom({ now, sessions, interna7d, tratt48h, tidigare })

  if (db) {
    const rows = REGLER.map(r => ({ regel: r, aktiv: tillstand[r].aktiv, sedan: tillstand[r].sedan?.toISOString() ?? null, andrad: now.toISOString() }))
    const { error } = await db.from('bevakning_status').upsert(rows)
    if (error) console.error('bevakning: kunde inte spara tillstånd', error.code)
  }

  let skickat = false
  if (mejl) {
    const tillatet = process.env.BEVAKNING_SKICKA === 'ja'
    const { RESEND_API_KEY: resendKey, BEVAKNING_TILL: till, BEVAKNING_FRAN: fran } = process.env
    if (tillatet && resendKey && till && fran) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: fran, to: [till], subject: mejl.amne, text: mejl.text }),
      })
      skickat = res.ok
      if (!res.ok) console.error('bevakning: Resend svarade', res.status)
    } else {
      console.log(`bevakning: skulle skicka "${mejl.amne}" (utskick avstängt)`)
    }
  }

  return Response.json({
    ok: true,
    larm: REGLER.filter(r => tillstand[r].aktiv),
    mejl: mejl?.amne ?? null,
    skickat,
    tratt: tratt48h !== null,
  })
}
