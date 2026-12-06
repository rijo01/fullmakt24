// Landningssidan: den första sidan i besöket (t.ex. /mallar/<kategori>/<slug>
// eller /blogg/<slug>). Följer med köpet till Stripe som metadata, så att varje
// betalt köp har mallens slug och sidan besökaren kom in på.
//
// Bara sökvägen sparas, aldrig query-strängen (den kan innehålla sökord eller
// sessions-id). Värdet hålls i minnet i webbläsaren, inte i kaka eller
// localStorage. Det överlever navigering inom sajten (Next.js-länkar) men inte
// en omladdning; då blir den omladdade sidan landningssida.

/** Värdet när landningssidan inte är känd eller inte godtas. */
export const OKAND = 'okand'

const PATH_RE = /^\/[a-z0-9/-]{0,119}$/

/** Godkänd sökväg utan query och #-del, annars OKAND. Används även på servern. */
export function rensaLandningssida(value: unknown): string {
  if (typeof value !== 'string') return OKAND
  const path = value.split(/[?#]/)[0]
  return PATH_RE.test(path) ? path : OKAND
}

let landning: string | null = null

/** Sparar besökets första sida. Senare anrop ändrar inget. */
export function noteraLandningssida(path: string): void {
  if (landning === null) landning = rensaLandningssida(path)
}

export function landningssida(): string {
  return landning ?? OKAND
}
