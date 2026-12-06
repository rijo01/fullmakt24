import { NextRequest } from 'next/server'
import { todayInSweden } from '@/lib/form-defaults'
import { isInternRequest } from '@/lib/intern'
import { GRANS_PER_MINUT, fromOwnSite, isRobot, parseTratt, trattDb } from '@/lib/tratt-server'

// Räknar ett steg i köpflödet: { mall, steg } per dag i svensk tid.
// Sparar ingen IP, inget id och inget formulärinnehåll (se lib/tratt.ts).
// Svarar alltid 204 utom vid fel ursprung, så att svaret inte avslöjar något.

export const dynamic = 'force-dynamic'

const empty = (status = 204) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  if (!fromOwnSite(req.headers)) return empty(403)
  const intern = isInternRequest(req.headers)
  // Våra egna tester körs i headless-webbläsare; de räknas, men som interna.
  if (!intern && isRobot(req.headers.get('user-agent'))) return empty()

  const text = await req.text().catch(() => '')
  if (text.length > 300) return empty()
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return empty()
  }
  const parsed = parseTratt(body)
  if (!parsed) return empty()

  const db = trattDb()
  if (!db) return empty()
  const { error } = await db.rpc('tratt_rakna', {
    p_dag: todayInSweden(),
    p_mall: parsed.mall,
    p_steg: parsed.steg,
    p_intern: intern,
    p_grans: GRANS_PER_MINUT,
  })
  if (error) console.error('tratt: kunde inte räkna', error.code)
  return empty()
}
