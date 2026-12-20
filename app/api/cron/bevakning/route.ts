import { timingSafeEqual } from 'node:crypto'
import Stripe from 'stripe'
import { bedom, datum, type Session } from '@/lib/bevakning'

// Daglig bevakning (vercel.json, schedules.bevakning, 07:13 svensk tid). Läser
// Checkout Sessions i Stripe (bara läsning), bedömer larmen i lib/bevakning.ts
// och mejlar via Resend bara om ett larm gäller. Ingen databas.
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

/** Kundernas sessioner de senaste 30 dagarna. Egna tester (metadata.intern) räknas bort. */
async function hamtaSessioner(stripe: Stripe, now: Date): Promise<Session[]> {
  const sessions: Session[] = []
  const since = Math.floor((now.getTime() - 30 * D) / 1000)
  for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
    if (s.metadata?.intern === 'true') continue
    sessions.push({ created: new Date(s.created * 1000), paid: s.payment_status === 'paid' })
  }
  return sessions
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response('Unauthorized', { status: 401 })

  const key = process.env.STRIPE_SECRET_KEY
  if (!key) return Response.json({ ok: false, fel: 'STRIPE_SECRET_KEY saknas' }, { status: 500 })
  const stripe = new Stripe(key, { apiVersion: '2025-02-24.acacia' })
  const now = new Date()
  const { larm, siffror, mejl } = bedom(now, await hamtaSessioner(stripe, now))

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

  // Bara antal och datum: inget om kunderna.
  return Response.json({
    ok: true,
    larm,
    siffror: { ...siffror, senasteKop: siffror.senasteKop ? datum(siffror.senasteKop) : null },
    mejl: mejl?.amne ?? null,
    skickat,
  })
}
