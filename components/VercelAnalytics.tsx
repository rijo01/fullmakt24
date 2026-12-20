'use client'

// Vercel Web Analytics: cookiefri, ingen lagring på enheten. Adressen rensas
// innan den skickas (lib/stegsparning.ts).
import { Analytics } from '@vercel/analytics/next'
import { rensaVercelAdress } from '@/lib/stegsparning'

export function VercelAnalytics() {
  return <Analytics beforeSend={rensaVercelAdress} />
}
