// Borttagna mallar (data/borttagna-mallar.json) svarar 410 Gone, så att Google
// tar bort adresserna ur indexet i stället för att vänta på upprepade 404.
// Gäller /mallar/<valfri kategori>/<slug> och /skapa/<slug>, med eller utan
// query-sträng.

import { NextResponse, type NextRequest } from 'next/server'
import borttagna from './data/borttagna-mallar.json'

const BORTTAGNA = new Set<string>(borttagna.slugs)

const SIDA = `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mallen finns inte längre | Fullmakt24.se</title>
</head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem">
<h1>Mallen finns inte längre</h1>
<p><a href="/mallar">Se alla mallar</a></p>
</body>
</html>`

export function middleware(req: NextRequest) {
  const delar = req.nextUrl.pathname.split('/').filter(Boolean)
  const slug = delar[0] === 'skapa' && delar.length === 2 ? delar[1]
    : delar[0] === 'mallar' && delar.length === 3 ? delar[2]
    : null
  if (!slug || !BORTTAGNA.has(slug)) return NextResponse.next()
  return new NextResponse(SIDA, {
    status: 410,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'public, max-age=3600' },
  })
}

export const config = {
  matcher: ['/skapa/:slug', '/mallar/:category/:slug'],
}
