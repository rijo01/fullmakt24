const { gamla } = require('./data/slug-alias.json')

// Mallar som bytt slug eller slagits ihop (data/slug-alias.json): 308 i ett
// steg till den nya adressen. /mallar/<valfri kategori>/<gammal> går direkt
// till rätt kategori, och query-strängen (t.ex. ?kvitto=) följer med.
const slugRedirects = Object.entries(gamla).flatMap(([gammal, { ny, kategori }]) => [
  { source: `/mallar/:category/${gammal}`, destination: `/mallar/${kategori}/${ny}`, permanent: true },
  { source: `/skapa/${gammal}`, destination: `/skapa/${ny}`, permanent: true },
])

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next.js 15 strömmar annars title, canonical och robots in i <body> för alla
  // utom en lista med "begränsade" robotar, där Googlebot inte ingår. Google
  // ignorerar rel=canonical i <body>. Med /.*/ hamnar metadata i <head> för alla.
  htmlLimitedBots: /.*/,
  async redirects() {
    return [
      // Mallen medgivande-organdonation togs bort 2026-11-02 (önskemål om
      // organdonation anmäls i Socialstyrelsens donationsregister).
      // permanent: true ger statuskod 308.
      {
        source: '/mallar/vard-omsorg/medgivande-organdonation',
        destination: '/mallar?category=vard-omsorg',
        permanent: true,
      },
      {
        source: '/skapa/medgivande-organdonation',
        destination: '/mallar?category=vard-omsorg',
        permanent: true,
      },
      ...slugRedirects,
    ]
  },
}

module.exports = nextConfig
