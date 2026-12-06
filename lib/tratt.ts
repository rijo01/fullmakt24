// Tratten: vilka steg som räknas, och hur webbläsaren skickar dem.
//
// Webbläsaren skickar bara { mall, steg } till /api/tratt. Inget sparas i
// webbläsaren (ingen kaka, ingen localStorage) och inget som identifierar
// besökaren skickas. Varje steg räknas en gång per sidvisning; det styrs av
// komponenten som anropar (useRef), inte av lagring på enheten.

export const TRATT_STEG = [
  'mallsida', // mallsidan visades
  'skapa_klick', // klick på Skapa på mallsidan
  'steg1', 'steg2', 'steg3', 'steg4', // steg i formuläret på /skapa
  'betala_klick', // klick på Betala med samtycke, anrop till /api/checkout
  'betala_fel', // /api/checkout gav ingen betaladress
  'betalt', // betalt köp (skrivs av bevakningen från Stripe, aldrig av webbläsaren)
] as const

export type TrattSteg = (typeof TRATT_STEG)[number]

/** Steg som webbläsaren får skicka. "betalt" kommer bara från Stripe. */
export const KLIENT_STEG: readonly TrattSteg[] = TRATT_STEG.filter(s => s !== 'betalt')

/** Skickar ett steg. Fel ignoreras: mätningen får aldrig störa köpet. */
export function sendTratt(mall: string, steg: TrattSteg): void {
  if (typeof window === 'undefined') return
  try {
    const body = JSON.stringify({ mall, steg })
    // sendBeacon överlever att sidan lämnas (t.ex. vid klick på Skapa eller Betala).
    if (navigator.sendBeacon?.('/api/tratt', new Blob([body], { type: 'application/json' }))) return
    void fetch('/api/tratt', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {})
  } catch {
    /* Mätningen är aldrig viktigare än sidan. */
  }
}
