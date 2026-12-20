const { gamla } = require('./data/slug-alias.json')
const borttagna = new Set(require('./data/borttagna-mallar.json').slugs)

// Mallar som bytt slug eller slagits ihop (data/slug-alias.json): 301 i ett
// steg till den nya adressen. /mallar/<valfri kategori>/<gammal> går direkt
// till rätt kategori, och query-strängen (t.ex. ?kvitto=) följer med.
// Borttagna mallar (data/borttagna-mallar.json) omdirigeras inte: de svarar 410
// i middleware.ts, även om slugen finns kvar i slug-alias.json för gamla köp.
const slugRedirects = Object.entries(gamla).filter(([gammal]) => !borttagna.has(gammal)).flatMap(([gammal, { ny, kategori }]) => [
  { source: `/mallar/:category/${gammal}`, destination: `/mallar/${kategori}/${ny}`, statusCode: 301 },
  { source: `/skapa/${gammal}`, destination: `/skapa/${ny}`, statusCode: 301 },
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
