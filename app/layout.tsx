import type { Metadata } from 'next'
import './globals.css'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { Samtycke } from '@/components/Samtycke'
import { DraftCleanup } from '@/components/DraftCleanup'
import { Landningssida } from '@/components/Landningssida'
import { VercelAnalytics } from '@/components/VercelAnalytics'
import { templates } from '@/data/templates'
import { baseOpenGraph } from '@/lib/og'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  // Relativa canonical-adresser i sidornas metadata löses mot den här basen.
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Fullmakt24.se – Din fullmakt klar på 3 minuter',
    // Enda stället där varumärket läggs till. Undersidornas titlar ska inte
    // själva sluta med "Fullmakt24.se" (då blev det dubbelt), och sidor där
    // varumärket redan står i titeln använder title.absolute.
    template: '%s | Fullmakt24.se',
  },
  description: `${templates.length} mallar för fullmakter och medgivanden, utformade enligt svensk avtalsrätt. Anpassade för svenska förhållanden. Klara att skriva ut och skriva under.`,
  keywords: ['fullmakt', 'medgivande', 'fullmakt mall', 'fullmakt barn', 'fullmakt bank', 'juridiskt dokument', 'Sverige'],
  authors: [{ name: 'Fullmakt24.se' }],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32', type: 'image/x-icon' },
      { url: '/icon.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-icon.png',
  },
  // Utan og:url, så att ingen sida ärver startsidans adress (se lib/og.ts).
  openGraph: baseOpenGraph,
  twitter: {
    card: 'summary_large_image',
    title: 'Fullmakt24.se – Din fullmakt klar på 3 minuter',
    description: 'Över 200 mallar för fullmakter och medgivanden, utformade enligt svensk avtalsrätt.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-video-preview': -1, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  // Ingen canonical här: den ärvs av alla sidor som inte sätter en egen, och
  // pekade därför tidigare på startsidan från t.ex. /mallar och /priser. Varje
  // indexerbar sida sätter sin egen självrefererande canonical.
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv" className="scroll-smooth">
      <body className="min-h-screen flex flex-col bg-surface text-ink antialiased">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        {/* Google Analytics laddas bara efter godkänt samtycke (lib/analytics.ts). */}
        <Samtycke />
        {/* Utkast som inte ändrats på 30 dagar tas bort (lib/drafts.ts). */}
        <DraftCleanup />
        {/* Besökets första sida, följer med köpet till Stripe (lib/landningssida.ts). */}
        <Landningssida />
        {/* Cookiefri stegspårning i köpflödet (lib/stegsparning.ts). */}
        <VercelAnalytics />
      </body>
    </html>
  )
}
