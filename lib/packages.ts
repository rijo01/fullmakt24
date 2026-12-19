// Pakettyper för köp. Delas mellan checkout-API:t (server) och klientsidor.
// Belopp i öre för Stripe. Inga abonnemang – allt är engångsköp.

export type PackageType = 'single' | 'bilingual' | 'family' | 'estate'

export interface PackageInfo {
  type: PackageType
  name: string
  /** Antal fullmakter/nedladdningar som ingår */
  credits: number
  /** Stripe-belopp i öre */
  amount: number
  /** Pris i kronor (för visning) */
  price: number
  /** Besparing i kronor jämfört med styckpris (99 kr/st) */
  save: number
  /** Kort beskrivning som visas i Stripe-kvittot */
  description: string
}

export const UNIT_PRICE = 99

export const PACKAGES: Record<PackageType, PackageInfo> = {
  single: {
    type: 'single',
    name: 'Enskild fullmakt',
    credits: 1,
    amount: 9900,
    price: 99,
    save: 0,
    description: '1 fullmakt – PDF utan vattenstämpel, klar att signera',
  },
  // Tillval för rese- och barnmallar: samma dokument med en engelsk
  // översättning som extra sida i samma PDF. Den svenska versionen är original.
  bilingual: {
    type: 'bilingual',
    name: 'Fullmakt svenska + engelska',
    credits: 1,
    amount: 14900,
    price: 149,
    save: 0,
    description: '1 tvåspråkig fullmakt – svensk original + engelsk översättning i samma PDF',
  },
  family: {
    type: 'family',
    name: 'Familjepaket',
    credits: 3,
    amount: 24900,
    price: 249,
    save: 48,
    description: '3 valfria fullmakter – PDF utan vattenstämpel, klara att signera',
  },
  estate: {
    type: 'estate',
    name: 'Dödsbo- & anhörigpaket',
    credits: 5,
    amount: 39900,
    price: 399,
    save: 96,
    description: '5 valfria fullmakter – PDF utan vattenstämpel, klara att signera',
  },
}

export function getPackage(type: unknown): PackageInfo {
  if (typeof type === 'string' && type in PACKAGES) {
    return PACKAGES[type as PackageType]
  }
  return PACKAGES.single
}

/**
 * Pakettyper som är knutna till en enskild mall (till skillnad från
 * flerkredit-paketen som köps fristående på prissidan).
 */
export function isTemplatePackage(type: PackageType): boolean {
  return type === 'single' || type === 'bilingual'
}

/* ──────────────────────────────────────────────────────────────────────────
   Paketkrediter (localStorage). Krediterna delas ut först när /betald har
   kontrollerat paketköpet mot Stripe (/api/verify-session). Vid inlösen
   kontrolleras att webbläsaren har en betald paketsession. Antalet kvarvarande
   krediter finns bara här på klienten – det finns ingen databas som räknar dem.
   ────────────────────────────────────────────────────────────────────────── */

// Saldot och händelsen som ändrade det sparas med samma setItem. Om utrymmet
// tar slut har webbläsaren kvar hela föregående tillståndet, inklusive kvitton.
const STATE_KEY = 'package_state_v1'
type State = { credits: number; sessions: string[]; pending: Record<string, number>; refunded: string[] }

function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string' && id.length > 0)
}
function state(): State | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STATE_KEY)
    // Befintliga köp läses från de gamla nycklarna tills första ändringen lyckas.
    const s: State = raw === null ? {
      credits: Number(localStorage.getItem('package_credits') ?? 0),
      sessions: JSON.parse(localStorage.getItem('package_processed_sessions') ?? '[]'),
      pending: JSON.parse(localStorage.getItem('package_pending_credits') ?? '{}'),
      refunded: JSON.parse(localStorage.getItem('package_refunded_credits') ?? '[]'),
    } : JSON.parse(raw)
    if (!s || !Number.isSafeInteger(s.credits) || s.credits < 0 ||
        !ids(s.sessions) || !ids(s.refunded) || !s.pending ||
        typeof s.pending !== 'object' || Array.isArray(s.pending) ||
        Object.values(s.pending).some(n => !Number.isSafeInteger(n) || n <= 0)) return null
    return s
  } catch {
    return null
  }
}

function save(s: State): boolean {
  if (!Number.isSafeInteger(s.credits) || s.credits < 0) return false
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}

export function canStorePackage(): boolean {
  if (!state()) return false
  const key = 'package_probe_v1'
  try {
    localStorage.setItem(key, 'x'.repeat(512))
    const ok = localStorage.getItem(key)?.length === 512
    localStorage.removeItem(key)
    return ok
  } catch {
    return false
  }
}

export function getCredits(): number {
  return state()?.credits ?? 0
}

export function setCredits(n: number): boolean {
  const s = state()
  return !!s && save({ ...s, credits: Math.max(0, Math.floor(n)) })
}

function pending(s: State, slug: string) {
  return Object.prototype.hasOwnProperty.call(s.pending, slug) ? s.pending[slug] : 0
}

function reserve(s: State, slug: string) {
  s.pending = { ...s.pending, [slug]: pending(s, slug) + 1 }
  s.refunded = s.refunded.filter(item => item !== slug)
}

// Från formuläret sker avdrag och reservation tillsammans. Ett misslyckat
// avdrag får aldrig öppna nedladdningssidan.
export function useCredit(slug: string): boolean {
  const s = state()
  if (!s || !slug || s.credits < 1 || !s.sessions.length) return false
  reserve(s, slug)
  s.credits--
  return save(s)
}

export function markCreditPending(slug: string): boolean {
  const s = state()
  if (!s || !slug) return false
  reserve(s, slug)
  return save(s)
}

export function grantPackageCredits(sessionId: string | null, credits: number): 'saved' | 'duplicate' | 'unavailable' {
  const s = state()
  if (!s || !sessionId || !Number.isSafeInteger(credits) || credits <= 0) return 'unavailable'
  if (s.sessions.includes(sessionId)) return 'duplicate'
  s.sessions.push(sessionId)
  s.credits += credits
  return save(s) ? 'saved' : 'unavailable'
}

export function creditWasRefunded(slug: string): boolean {
  return state()?.refunded.includes(slug) ?? false
}

export function settleCreditPending(slug: string): boolean {
  const s = state()
  if (!s) return false
  const n = pending(s, slug)
  if (n > 1) s.pending[slug] = n - 1
  else delete s.pending[slug]
  s.refunded = s.refunded.filter(item => item !== slug)
  return save(s)
}

export function refundPendingCredits(slug: string): number {
  const s = state()
  if (!s) return 0
  const n = pending(s, slug)
  if (n === 0) return 0
  delete s.pending[slug]
  s.credits += n
  if (!s.refunded.includes(slug)) s.refunded.push(slug)
  return save(s) ? n : 0
}

export function getLastPackageSession(): string | null {
  const sessions = state()?.sessions
  return sessions?.[sessions.length - 1] ?? null
}
