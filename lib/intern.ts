// Våra egna tester mot produktion märks så att de kan räknas bort i Stripe,
// i tratten (/api/tratt) och i bevakningen.
//
// Testskripten skickar headern x-fm24-intern med en hemlig token. Token finns
// bara i Vercel (FM24_INTERN_TOKEN, Production) och i nyckelringen på den dator
// som kör testerna. Skripten får bara lägga till headern på anrop till vår egen
// domän, aldrig till Stripe, Google eller andra.

import { timingSafeEqual } from 'node:crypto'

export const INTERN_HEADER = 'x-fm24-intern'

/** Sant om anropet kommer från våra egna tester (rätt token i headern). */
export function isInternRequest(headers: Headers, token: string | undefined = process.env.FM24_INTERN_TOKEN): boolean {
  const got = headers.get(INTERN_HEADER)
  // En kort eller saknad token i miljön betyder att märkningen är avstängd.
  if (!token || token.length < 32 || !got) return false
  const a = Buffer.from(got)
  const b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}
