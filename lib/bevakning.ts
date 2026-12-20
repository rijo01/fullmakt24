// Bevakningen: har köpen stannat av? Ren logik utan anrop, så att den kan
// testas. Hämtningen från Stripe och utskicket sker i
// app/api/cron/bevakning/route.ts. Inget sparas mellan körningarna: varje
// körning bedömer läget från Stripe på nytt.
//
// Larmet innehåller bara antal och datum. Aldrig namn, e-post, belopp per
// kund, mallnamn eller sessions-id.

export const REGLER = ['inga_sessioner_48h', 'inget_kop_7d'] as const
export type Regel = (typeof REGLER)[number]

const H = 60 * 60 * 1000
const D = 24 * H

/** En betalsession från Stripe, utan något om kunden. Egna tester är borträknade. */
export interface Session {
  created: Date
  paid: boolean
}

export interface Siffror {
  sessioner48h: number
  betalda7d: number
  betalda30d: number
  /** Senaste betalda köp bland sessionerna (de senaste 30 dagarna), annars null. */
  senasteKop: Date | null
}

export interface Resultat {
  larm: Regel[]
  siffror: Siffror
  /** null betyder inget mejl. */
  mejl: { amne: string; text: string } | null
}

const RUBRIK: Record<Regel, string> = {
  inga_sessioner_48h: 'inga skapade betalsessioner de senaste 48 timmarna',
  inget_kop_7d: 'inga betalda köp de senaste 7 dagarna',
}

/** Datum i svensk tid, t.ex. 2026-12-18. */
export const datum = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(d)

/** sessions ska täcka minst de senaste 30 dagarna. */
export function bedom(now: Date, sessions: Session[]): Resultat {
  const t = now.getTime()
  const inom = (s: Session, ms: number) => t - s.created.getTime() <= ms
  const betalda = sessions.filter(s => s.paid)
  const siffror: Siffror = {
    sessioner48h: sessions.filter(s => inom(s, 48 * H)).length,
    betalda7d: betalda.filter(s => inom(s, 7 * D)).length,
    betalda30d: betalda.filter(s => inom(s, 30 * D)).length,
    senasteKop: betalda.reduce<Date | null>((m, s) => (!m || s.created > m ? s.created : m), null),
  }

  const larm = REGLER.filter(r => (r === 'inga_sessioner_48h' ? siffror.sessioner48h === 0 : siffror.betalda7d === 0))
  if (larm.length === 0) return { larm, siffror, mejl: null }

  const text = [
    ...larm.map(r => `LARM: ${RUBRIK[r]}.`),
    '',
    `Skapade betalsessioner senaste 48 timmarna: ${siffror.sessioner48h}`,
    `Betalda köp senaste 7 dagarna: ${siffror.betalda7d}`,
    `Betalda köp senaste 30 dagarna: ${siffror.betalda30d}`,
    `Senaste betalda köp: ${siffror.senasteKop ? datum(siffror.senasteKop) : 'inget de senaste 30 dagarna'}`,
    '',
    'Egna tester är borträknade. Stripe: https://dashboard.stripe.com/checkout/sessions',
  ].join('\n')

  return { larm, siffror, mejl: { amne: `Fullmakt24: ${larm.map(r => RUBRIK[r]).join(' och ')}`, text } }
}
