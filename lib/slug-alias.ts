// Mallar som har bytt slug eller slagits ihop (data/slug-alias.json).
//
// Gamla adresser omdirigeras i next.config.js. Här finns det som koden behöver
// för att gamla köp ska fungera: Stripe-sessioner har kvar den slug som gällde
// vid köpet (metadata.templateSlug), och kvittolänkar och /betald kan ha den
// gamla slugen i adressen.

import alias from '../data/slug-alias.json'

export interface SlugAlias {
  ny: string
  kategori: string
}

export const GAMLA_SLUGS: Readonly<Record<string, SlugAlias>> = alias.gamla

/** Mallar som har kvar sin slug men har fått nya fält. */
export const ANDRADE_MALLAR: readonly string[] = alias.andrade

/** Mallens nuvarande slug. En okänd eller redan aktuell slug returneras som den är. */
export function nySlug(slug: string): string {
  return Object.prototype.hasOwnProperty.call(GAMLA_SLUGS, slug) ? GAMLA_SLUGS[slug].ny : slug
}

/**
 * Passar ett sparat utkast mallens nuvarande formulär? Bara om varje sparat
 * fält finns i formuläret. Ett utkast från en sammanslagen mall har andra
 * fält och används då inte.
 */
export function utkastPassar(draft: Record<string, string> | null, faltIds: readonly string[]): boolean {
  if (!draft) return false
  const keys = Object.keys(draft)
  return keys.length > 0 && keys.every(k => faltIds.includes(k))
}
