// Serverdelen av tratten: kontroll av anropet och räkning i Supabase.
// Nyckeln (SUPABASE_SERVICE_ROLE_KEY) finns bara på servern.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { templates } from '@/data/templates'
import { SITE_URL } from '@/lib/site'
import { KLIENT_STEG, type TrattSteg } from '@/lib/tratt'

/** Högst så här många anrop per minut räknas, totalt för hela webbplatsen. */
export const GRANS_PER_MINUT = 120

const MALLAR = new Set(templates.map(t => t.slug))

/** Kända robotar och automatiska klienter. Webbläsarens identitet sparas aldrig. */
const ROBOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|node-fetch|axios/i

/** Godkänt innehåll, eller null. */
export function parseTratt(body: unknown): { mall: string; steg: TrattSteg } | null {
  if (!body || typeof body !== 'object') return null
  const { mall, steg } = body as Record<string, unknown>
  if (typeof mall !== 'string' || !MALLAR.has(mall)) return null
  if (typeof steg !== 'string' || !(KLIENT_STEG as readonly string[]).includes(steg)) return null
  return { mall, steg: steg as TrattSteg }
}

/**
 * Kommer anropet från vår egen webbplats? Kräver Origin (som webbläsare skickar
 * vid POST) från vår domän, och avvisar Sec-Fetch-Site från andra webbplatser.
 */
export function fromOwnSite(headers: Headers, allowed: string[] = allowedOrigins()): boolean {
  const origin = headers.get('origin')
  if (!origin || !allowed.includes(origin)) return false
  const site = headers.get('sec-fetch-site')
  return !site || site === 'same-origin'
}

export function allowedOrigins(): string[] {
  const list = [new URL(SITE_URL).origin]
  const extra = process.env.NEXT_PUBLIC_SITE_URL
  if (extra) list.push(new URL(extra).origin)
  if (process.env.NODE_ENV !== 'production') list.push('http://localhost:3100', 'http://localhost:3000')
  return [...new Set(list)]
}

export function isRobot(userAgent: string | null): boolean {
  return !userAgent || ROBOT.test(userAgent)
}

let client: SupabaseClient | null | undefined

/** Supabase med servernyckeln, eller null om den inte är konfigurerad. */
export function trattDb(): SupabaseClient | null {
  if (client !== undefined) return client
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
  return client
}
