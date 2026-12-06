// Bevakningen: bedömer om köpen har stannat av och skriver larmet.
// Ren logik utan anrop, så att den kan testas. Hämtning från Stripe och
// Supabase och utskick sker i app/api/cron/bevakning/route.ts.
//
// Larmet innehåller bara antal, tider och mallnamn (slug). Aldrig namn,
// e-post, belopp per kund eller sessions-id.

export const REGLER = ['inga_sessioner_48h', 'inget_kop_7d'] as const
export type Regel = (typeof REGLER)[number]

/** Minst så här många visade mallsidor på 48 timmar för att avsaknad av betalsessioner ska larma. */
export const MIN_MALLSIDOR_48H = 20

const H = 60 * 60 * 1000
const D = 24 * H

/** En betalsession från Stripe, utan något om kunden. */
export interface Session {
  created: Date
  paid: boolean
  status: 'open' | 'complete' | 'expired'
}

export interface Tillstand {
  aktiv: boolean
  sedan: Date | null
}

export interface Underlag {
  now: Date
  /** Kundernas sessioner (våra egna tester borträknade), minst de senaste 30 dagarna. */
  sessions: Session[]
  /** Antal egna tester de senaste 7 dagarna, bara för information. */
  interna7d: number
  /** Tratten, summerad för i dag och de två föregående dagarna (svensk tid). null om den saknas. */
  tratt48h: Record<string, number> | null
  /** Tillståndet från förra körningen. */
  tidigare: Record<Regel, Tillstand>
}

export interface Resultat {
  tillstand: Record<Regel, Tillstand>
  /** null betyder inget mejl i dag. */
  mejl: { amne: string; text: string } | null
}

const tid = (d: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d)

function sedanText(ms: number): string {
  const dygn = Math.floor(ms / D)
  const tim = Math.floor((ms % D) / H)
  return dygn > 0 ? `${dygn} dygn ${tim} tim` : `${tim} tim`
}

const RUBRIK: Record<Regel, string> = {
  inga_sessioner_48h: 'inga betalsessioner på 48 timmar',
  inget_kop_7d: 'inget betalt köp på 7 dagar',
}

const TRATT_RAD: [string, string][] = [
  ['mallsida', 'mallsida'], ['skapa_klick', 'Skapa'], ['steg1', 'steg 1'], ['steg2', 'steg 2'],
  ['steg3', 'steg 3'], ['steg4', 'steg 4'], ['betala_klick', 'Betala'], ['betala_fel', 'betalningsfel'],
]

export function bedom(u: Underlag): Resultat {
  const t = u.now.getTime()
  const senaste = (list: Session[]) => list.reduce<Date | null>((m, s) => (!m || s.created > m ? s.created : m), null)
  const sista48h = u.sessions.filter(s => t - s.created.getTime() <= 48 * H)
  const betalda = u.sessions.filter(s => s.paid)
  const betalda7d = betalda.filter(s => t - s.created.getTime() <= 7 * D)
  const mallsidor = u.tratt48h ? (u.tratt48h.mallsida ?? 0) : null

  const nu: Record<Regel, boolean> = {
    inga_sessioner_48h: sista48h.length === 0 && mallsidor !== null && mallsidor >= MIN_MALLSIDOR_48H,
    inget_kop_7d: betalda7d.length === 0,
  }

  // Utan tratten går 48-timmarsregeln inte att bedöma: tillståndet behålls som
  // det var, så att ett avbrott hos Supabase varken larmar eller "återställer".
  const okand = new Set<Regel>(mallsidor === null ? ['inga_sessioner_48h'] : [])
  if (okand.has('inga_sessioner_48h')) nu.inga_sessioner_48h = u.tidigare.inga_sessioner_48h.aktiv && sista48h.length === 0

  const tillstand = {} as Record<Regel, Tillstand>
  for (const r of REGLER) {
    const var_ = u.tidigare[r]
    tillstand[r] = nu[r] ? { aktiv: true, sedan: var_.aktiv && var_.sedan ? var_.sedan : u.now } : { aktiv: false, sedan: null }
  }

  const aktiva = REGLER.filter(r => nu[r])
  const atergatt = REGLER.filter(r => !nu[r] && u.tidigare[r].aktiv)
  if (aktiva.length === 0 && atergatt.length === 0) return { tillstand, mejl: null }

  const amne = aktiva.length > 0
    ? `Fullmakt24: ${aktiva.map(r => RUBRIK[r]).join(' och ')}`
    : `Fullmakt24: återställt – ${atergatt.map(r => RUBRIK[r]).join(' och ')}`

  const rader: string[] = []
  for (const r of aktiva) rader.push(`LARM: ${RUBRIK[r]} (pågår sedan ${tid(tillstand[r].sedan!)})`)
  for (const r of atergatt) rader.push(`Återställt: ${RUBRIK[r]}`)
  rader.push('')

  const sSenast = senaste(u.sessions)
  const kSenast = senaste(betalda)
  rader.push(`Senaste betalsession: ${sSenast ? `${tid(sSenast)} (för ${sedanText(t - sSenast.getTime())} sedan)` : 'ingen de senaste 30 dagarna'}`)
  rader.push(`Senaste betalda köp:  ${kSenast ? `${tid(kSenast)} (för ${sedanText(t - kSenast.getTime())} sedan)` : 'inget de senaste 30 dagarna'}`)
  rader.push('')

  const sju = u.sessions.filter(s => t - s.created.getTime() <= 7 * D)
  rader.push('Senaste 7 dagarna (egna tester borträknade):')
  rader.push(`  skapade sessioner ${sju.length}, betalda ${sju.filter(s => s.paid).length}, utgångna ${sju.filter(s => s.status === 'expired').length}, öppna ${sju.filter(s => s.status === 'open').length}`)
  rader.push(`  egna tester: ${u.interna7d}`)
  rader.push('')

  if (u.tratt48h) {
    rader.push('Tratten i dag och de två föregående dagarna:')
    rader.push('  ' + TRATT_RAD.map(([k, namn]) => `${namn} ${u.tratt48h![k] ?? 0}`).join(' · '))
  } else {
    rader.push('Tratten: saknas (Supabase svarade inte). Regeln om 48 timmar kunde inte bedömas.')
  }
  rader.push('')
  rader.push('Stripe: https://dashboard.stripe.com/checkout/sessions')
  rader.push('Vercel: https://vercel.com/rickards-projects-741176ef/fullmakt24/logs')

  return { tillstand, mejl: { amne, text: rader.join('\n') } }
}
