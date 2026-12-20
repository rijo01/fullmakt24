/**
 * Cookiefri stegspårning i köpflödet med Vercel Web Analytics.
 *
 * Till skillnad från GA (lib/analytics.ts) sätter Vercel Web Analytics inga
 * kakor och sparar inget på enheten, så händelserna skickas utan samtycke.
 * Därför får de aldrig innehålla personuppgifter: bara mallens slug, paketet,
 * enhetstypen och (för checkout_fel) felmeddelandet från checkout-API:t.
 *
 * Sidadressen som följer med varje sidvisning och händelse rensas på samma
 * sätt som för GA (cleanLocation): sökord, Stripe-sessioner och kvitton
 * skickas aldrig.
 */

import { track } from '@vercel/analytics'
import { cleanLocation } from './analytics'

export const STEG_HANDELSER = [
  'skapa_steg_1',
  'skapa_steg_2',
  'skapa_steg_3',
  'skapa_steg_4',
  'betala_klick',
  'checkout_url_mottagen',
  'checkout_fel',
  'betald_sida_visad',
  'pdf_nedladdad',
] as const

export type StegHandelse = (typeof STEG_HANDELSER)[number]

export type Enhetstyp = 'mobile' | 'desktop'

/** Vercel tar emot högst 255 tecken per egenskap. */
const MAX_LANGD = 255

/** Samma brytpunkt som Tailwinds md: under 768 px räknas som mobil. */
export function enhetstyp(): Enhetstyp {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'desktop'
  return window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop'
}

export interface StegEgenskaper {
  slug: string
  paket: string
  enhetstyp: Enhetstyp
  [extra: string]: string
}

/** Egenskaperna för en händelse. Allt kortas till Vercels maxlängd. */
export function stegEgenskaper(
  slug: string | null | undefined,
  paket: string | null | undefined,
  enhet: Enhetstyp,
  extra: Record<string, string> = {},
): StegEgenskaper {
  const kort = (v: string) => v.slice(0, MAX_LANGD)
  const ut: StegEgenskaper = { slug: kort(slug || 'ingen'), paket: kort(paket || 'okand'), enhetstyp: enhet }
  for (const [k, v] of Object.entries(extra)) ut[k] = kort(v)
  return ut
}

/** Felmeddelande ur ett okänt fel, utan stackspår. */
export function felmeddelande(err: unknown): string {
  if (err instanceof Error) return err.message || err.name
  if (typeof err === 'string') return err
  return 'okant fel'
}

// Händelser som skickas innan <Analytics /> har startat (t.ex. skapa_steg_1,
// som skickas i sidans första effekt). track() skulle slänga dem, och en egen
// window.va-kö skulle skicka dem före beforeSend, alltså med orensad adress.
// De hålls därför här tills inject() har lagt upp window.va; inject registrerar
// beforeSend i samma anrop, så den ligger alltid först i kön.
const vantande: [StegHandelse, StegEgenskaper][] = []
let vantar = false
const MAX_FORSOK = 50 // 50 × 200 ms = 10 s

function tomVantande(forsok = 0): void {
  if (window.va) {
    for (const [namn, egenskaper] of vantande.splice(0)) track(namn, egenskaper)
    vantar = false
    return
  }
  if (forsok >= MAX_FORSOK) {
    vantande.length = 0
    vantar = false
    return
  }
  setTimeout(() => tomVantande(forsok + 1), 200)
}

/** Skickar en händelse. Fel ignoreras: mätningen får aldrig störa köpet. */
export function sparaSteg(
  namn: StegHandelse,
  slug: string | null | undefined,
  paket: string | null | undefined,
  extra: Record<string, string> = {},
): void {
  if (typeof window === 'undefined') return
  try {
    const egenskaper = stegEgenskaper(slug, paket, enhetstyp(), extra)
    if (window.va && !vantar) {
      track(namn, egenskaper)
      return
    }
    vantande.push([namn, egenskaper])
    if (!vantar) {
      vantar = true
      tomVantande()
    }
  } catch {
    /* Mätningen är aldrig viktigare än sidan. */
  }
}

/** beforeSend för <Analytics />: adressen rensas från sökord, sessioner och kvitton. */
export function rensaVercelAdress<T extends { url: string }>(event: T): T {
  try {
    return { ...event, url: cleanLocation(event.url) }
  } catch {
    return event
  }
}
