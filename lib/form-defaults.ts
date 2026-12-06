// Förvalda värden i formuläret på /skapa.

import type { Template } from '@/data/templates'

/** Dagens datum i svensk tid som ÅÅÅÅ-MM-DD, samma format som ett datumfält. */
export function todayInSweden(now: Date = new Date()): string {
  // sv-SE skriver datum som ÅÅÅÅ-MM-DD.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** Förval för mallen: "Giltig från" är dagens datum, om mallen har fältet. */
export function formDefaults(t: Template, today: string): Record<string, string> {
  return t.fields.some(f => f.id === 'giltig_fran') ? { giltig_fran: today } : {}
}
