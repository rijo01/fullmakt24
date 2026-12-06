'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { templates, categories, getTemplatesByCategory } from '@/data/templates'
import type { TemplateContent } from '@/lib/template-seo'
import { PACKAGES } from '@/lib/packages'
import { SITE_URL } from '@/lib/site'
import { sendTratt } from '@/lib/tratt'

// FAQ-svar i mall-JSON får innehålla länkar som [text](https://…). De visas som
// riktiga <a>-länkar i FAQ-listan och som "text (url)" i FAQPage-schemat.
// Länkar till fullmakt24.se blir relativa och öppnas i samma flik; externa
// länkar öppnas i ny flik.
const FAQ_LINK_RE = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g
const EGEN_HOST = /^https:\/\/(www\.)?fullmakt24\.se(?=\/|$)/

function faqPlainText(text: string): string {
  return text.replace(FAQ_LINK_RE, '$1 ($2)')
}

function renderFaqAnswer(text: string) {
  const parts: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(FAQ_LINK_RE)) {
    const idx = m.index ?? 0
    if (idx > last) parts.push(text.slice(last, idx))
    const intern = EGEN_HOST.test(m[2])
    parts.push(
      intern ? (
        <a key={idx} href={m[2].replace(EGEN_HOST, '') || '/'} className="text-gold-600 underline hover:text-gold-700">
          {m[1]}
        </a>
      ) : (
        <a key={idx} href={m[2]} target="_blank" rel="noopener" className="text-gold-600 underline hover:text-gold-700">
          {m[1]}
        </a>
      ),
    )
    last = idx + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

type Lang = 'single' | 'bilingual'

/** Val mellan svensk och tvåspråkig PDF, med totalpris, innan ifyllningen. */
function LanguageChoice({ name, lang, onChange }: { name: string; lang: Lang; onChange: (l: Lang) => void }) {
  const options: { value: Lang; title: string; desc: string }[] = [
    { value: 'single', title: 'Svenska', desc: 'PDF på svenska.' },
    { value: 'bilingual', title: 'Svenska + engelska', desc: 'Svensk original och engelsk översättning i samma PDF.' },
  ]
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-navy-600 mb-2">Välj språk</legend>
      {options.map(o => (
        <label
          key={o.value}
          className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${lang === o.value ? 'border-gold-400 bg-gold-50' : 'border-navy-100 hover:border-navy-200'}`}
        >
          <input type="radio" name={name} value={o.value} checked={lang === o.value} onChange={() => onChange(o.value)} className="mt-1 accent-gold-500" />
          <span className="flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-navy-600">{o.title}</span>
              <span className="text-sm font-bold text-navy-600">{PACKAGES[o.value].price} kr</span>
            </span>
            <span className="block text-xs text-navy-400 mt-0.5">{o.desc}</span>
          </span>
        </label>
      ))}
      <p className="text-sm text-navy-600 pt-1">
        Totalt: <strong>{PACKAGES[lang].price} kr</strong> <span className="text-xs text-navy-400">· engångsbetalning, du kan ändra valet i steg 3</span>
      </p>
    </fieldset>
  )
}

// seoContent läses på servern (page.tsx) och skickas hit, så att den synliga
// FAQ:n och FAQPage-schemat byggs från exakt samma lista redan i server-HTML:en.
export default function TemplateDetail({ slug, seoContent }: { slug: string; seoContent: TemplateContent | null }) {
  const t = templates.find(tp => tp.slug === slug)
  const [lang, setLang] = useState<Lang>('single')
  // Tratten (lib/tratt.ts): mallsidan räknas en gång per sidvisning.
  const counted = useRef(false)
  useEffect(() => {
    if (!t || counted.current) return
    counted.current = true
    sendTratt(t.slug, 'mallsida')
  }, [t])

  if (!t) {
    return (
      <div className="section-padding py-20 text-center">
        <h1 className="text-2xl font-heading font-bold text-navy-500 mb-4">Mall hittades inte</h1>
        <Link href="/mallar" className="btn-primary">← Tillbaka till mallar</Link>
      </div>
    )
  }

  const cat = categories.find(c => c.slug === t.categorySlug)
  // Språkvalet följer med till /skapa, där det kan ändras i steg 3.
  const skapaHref = `/skapa/${t.slug}${t.bilingual && lang === 'bilingual' ? '?sprak=sv-en' : ''}`
  const related = getTemplatesByCategory(t.categorySlug).filter(r => r.id !== t.id).slice(0, 4)
  const baseFaqs = (seoContent?.content?.faq || t?.faq || []) as Array<Record<string, string>>
  // Tvåspråkiga mallar får en egen fråga om engelsk version – både i listan och
  // i FAQ-schemat, eftersom "fullmakt på engelska" är en vanlig sökfras.
  const allFaqs = t?.bilingual
    ? [
        ...baseFaqs.filter(f => !/engelska/i.test(('question' in f ? f.question : f.q) || '')),
        {
          question: 'Kan jag få fullmakten på engelska?',
          answer: `Ja. ${t.name} finns som tvåspråkig PDF för 149 kr: den svenska originalversionen först och en engelsk översättning som extra sida i samma dokument. Du väljer språk innan du fyller i, och kan ändra valet i steg 3 när du skapar dokumentet. Det är den versionen du vill ha om handlingen ska visas upp för gränskontroll, flygbolag, sjukvård eller hotell utomlands.`,
        },
      ]
    : baseFaqs

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Hem', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Mallar', item: `${SITE_URL}/mallar` },
      { '@type': 'ListItem', position: 3, name: cat?.name || '', item: `${SITE_URL}/mallar?category=${t.categorySlug}` },
      { '@type': 'ListItem', position: 4, name: t.name, item: `${SITE_URL}/mallar/${t.categorySlug}/${t.slug}` },
    ],
  }

  const faqSchema = allFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: allFaqs.map(f => ({
      '@type': 'Question',
      name: ('question' in f ? f.question : f.q) as string,
      acceptedAnswer: { '@type': 'Answer', text: faqPlainText(('answer' in f ? f.answer : f.a) as string) },
    })),
  } : null

  // Produkten är en digital PDF som levereras direkt efter betalning: ingen
  // frakt och ingen fysisk retur. Beskrivningen byggs här i stället för att
  // hämtas från malltexten, så att schemat inte påstår något om mottagare.
  const productUrl = `${SITE_URL}/mallar/${t.categorySlug}/${t.slug}`
  const offer = (name: string, price: number) => ({
    '@type': 'Offer',
    name,
    price: String(price),
    priceCurrency: 'SEK',
    availability: 'https://schema.org/InStock',
    url: productUrl,
    seller: { '@type': 'Organization', name: 'Fullmakt24.se' },
  })
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: t.name,
    description: `${t.name} – mall som du fyller i på webbplatsen och laddar ner som PDF direkt efter betalning.${t.bilingual ? ' Finns som PDF på svenska eller på svenska och engelska.' : ''}`,
    category: t.category,
    image: `${SITE_URL}/og-image.png`,
    sku: `mall-${t.id}`,
    brand: { '@type': 'Brand', name: 'Fullmakt24.se' },
    offers: t.bilingual
      ? [offer('PDF på svenska', PACKAGES.single.price), offer('PDF på svenska och engelska', PACKAGES.bilingual.price)]
      : offer('PDF', PACKAGES.single.price),
  }

  return (
    <div className="section-padding py-10 lg:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
      {faqSchema && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      )}
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-navy-400 mb-8 flex-wrap">
        <Link href="/" className="hover:text-navy-600">Hem</Link><span>/</span>
        <Link href="/mallar" className="hover:text-navy-600">Mallar</Link><span>/</span>
        <Link href={`/mallar?category=${t.categorySlug}`} className="hover:text-navy-600">{cat?.name}</Link><span>/</span>
        <span className="text-navy-600 font-medium truncate">{t.name}</span>
      </nav>

      <div className="lg:grid lg:grid-cols-[1fr_380px] gap-12">
        {/* Main */}
        <div>
          <div className="flex items-center gap-3 mb-4">
            <span className="text-3xl">{cat?.icon}</span>
          </div>

          <h1 className="text-3xl lg:text-4xl font-heading font-bold text-navy-500 mb-4">
            {seoContent?.seo?.h1 || t.name}
          </h1>

          {t.bilingual && (
            <div className="lg:hidden card p-4 mb-6">
              <LanguageChoice name="sprak-mobil" lang={lang} onChange={setLang} />
            </div>
          )}

          {/* Steps indicator */}
          <div className="flex items-center gap-4 mb-10 p-4 bg-navy-50 rounded-xl">
            {['Fyll i', 'Granska', 'Ladda ner'].map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-navy-200 text-navy-600 text-xs font-bold flex items-center justify-center">{i + 1}</div>
                <span className="text-sm font-medium text-navy-500">{s}</span>
                {i < 2 && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-navy-300 ml-2"><path d="M9 18l6-6-6-6"/></svg>}
              </div>
            ))}
          </div>

          {/* ═══ SEO CONTENT: Introduction ═══ */}
          {seoContent?.content?.introduction ? (
            <div className="card p-6 mb-8">
              <h2 className="font-heading font-bold text-navy-500 text-xl mb-4">Vad är {t.name.charAt(0).toLowerCase() + t.name.slice(1)}?</h2>
              {seoContent?.content?.introduction?.split('\n').filter(Boolean).map((p, i) => (
                <p key={i} className="text-navy-500 leading-relaxed mb-3 last:mb-0">{renderFaqAnswer(p)}</p>
              ))}
            </div>
          ) : (
            <div className="card p-6 mb-8">
              <h2 className="font-heading font-bold text-navy-500 text-xl mb-3">Vad används denna fullmakt för?</h2>
              <p className="text-navy-400 leading-relaxed">{t.longDescription}</p>
            </div>
          )}

          {/* ═══ SEO CONTENT: Legal validity ═══ */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 mb-8">
            <div className="flex items-start gap-3">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-emerald-600 shrink-0 mt-0.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="1.5"/><path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              <div>
                <h3 className="font-semibold text-emerald-800 mb-2">Juridisk giltighet</h3>
                <p className="text-sm text-emerald-700 leading-relaxed">
                  {renderFaqAnswer(seoContent?.content?.legalValidity || t?.legalInfo || '')}
                </p>
              </div>
            </div>
          </div>

          {/* ═══ SEO CONTENT: How-to guide ═══ */}
          {seoContent?.content?.howToGuide && (
            <div className="card p-6 mb-8">
              <h2 className="font-heading font-bold text-navy-500 text-xl mb-4">Så fyller du i fullmakten – steg för steg</h2>
              <div className="space-y-4">
                {seoContent?.content?.howToGuide?.split('\n').filter(Boolean).map((step, i) => (
                  <div key={i} className="flex gap-3">
                    {step.match(/^Steg \d/) && (
                      <div className="w-7 h-7 bg-gold-100 text-gold-700 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {i + 1}
                      </div>
                    )}
                    <p className="text-navy-500 text-sm leading-relaxed">
                      {step.replace(/^Steg \d:\s*/, '')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ═══ SEO CONTENT: Common mistakes ═══ */}
          {seoContent?.content?.commonMistakes && (
            <div className="card p-6 mb-8 border-l-4 border-gold-400">
              <h2 className="font-heading font-bold text-navy-500 text-xl mb-4">⚠️ Vanliga misstag att undvika</h2>
              <div className="space-y-3">
                {seoContent?.content?.commonMistakes?.split('\n').filter(Boolean).map((mistake, i) => (
                  <p key={i} className="text-navy-500 text-sm leading-relaxed">{mistake}</p>
                ))}
              </div>
            </div>
          )}

          {/* ═══ FAQ ═══
              Svaren ligger alltid i HTML:en från servern (<details>), stängda tills
              man klickar. Samma name gör att en fråga i taget är öppen, som förut. */}
          <div className="mb-8">
            <h2 className="font-heading font-bold text-navy-500 text-xl mb-4">Vanliga frågor</h2>
            <div className="card overflow-hidden">
              {allFaqs.map((f, i) => {
                const q = 'question' in f ? f.question : f.q
                const a = 'answer' in f ? f.answer : f.a
                return (
                  <details key={i} name="mall-faq" className="group/faq border-b border-navy-50 last:border-0">
                    <summary className="group w-full flex items-center justify-between p-5 text-left cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                      <span className="font-medium text-navy-600 pr-4 text-sm group-hover:text-gold-600 transition-colors">{q}</span>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="text-navy-300 shrink-0 transition-transform group-open/faq:rotate-180"><path d="M6 9l6 6 6-6"/></svg>
                    </summary>
                    <div className="px-5 pb-5 text-sm text-navy-400 leading-relaxed -mt-2">{renderFaqAnswer(a)}</div>
                  </details>
                )
              })}
            </div>
          </div>

          {/* ═══ Internal links from SEO content ═══ */}
          {seoContent?.internalLinks && seoContent.internalLinks.length > 0 && (
            <div className="mb-8">
              <h3 className="font-heading font-bold text-navy-500 text-lg mb-3">Relaterade fullmakter</h3>
              <div className="flex flex-wrap gap-2">
                {seoContent?.internalLinks?.map(link => (
                  <Link key={link.href} href={link.href} className="px-4 py-2 bg-navy-50 text-navy-600 rounded-lg text-sm font-medium hover:bg-gold-50 hover:text-gold-700 transition-colors">
                    {link.text} →
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Related templates from data */}
          {related.length > 0 && (
            <div>
              <h2 className="font-heading font-bold text-navy-500 text-xl mb-4">Fler mallar i {cat?.name}</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {related.map(r => (
                  <Link key={r.id} href={`/mallar/${r.categorySlug}/${r.slug}`} className="card-interactive p-4 group">
                    <h3 className="font-heading font-bold text-navy-600 text-sm group-hover:text-gold-600 transition-colors mb-1">{r.name}</h3>
                    <p className="text-xs text-navy-400 line-clamp-2">{r.description}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar CTA */}
        <div className="hidden lg:block">
          <div className="sticky top-24 space-y-6">
            <div className="card p-6 border-gold-200 border-2">
              <h3 className="font-heading font-bold text-navy-500 text-lg mb-3">Skapa denna fullmakt</h3>
              <p className="text-sm text-navy-400 mb-6">Fyll i dina uppgifter och ladda ner som PDF direkt. Det tar bara 3 minuter.</p>
              {t.bilingual && (
                <div className="mb-5">
                  <LanguageChoice name="sprak-desktop" lang={lang} onChange={setLang} />
                </div>
              )}
              <Link href={skapaHref} onClick={() => sendTratt(t.slug, 'skapa_klick')} className="btn-gold w-full text-center">
                Skapa nu →
              </Link>
              <div className="mt-4 space-y-2 text-xs text-navy-400">
                {[t.legalBasisLabel ?? 'Enligt svensk avtalsrätt', 'Klar på 3 minuter', 'Ladda ner som PDF'].map(item => (
                  <div key={item} className="flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-success"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" stroke="currentColor" strokeWidth="2"/><path d="M22 4L12 14.01l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    {item}
                  </div>
                ))}
              </div>
              {!t.bilingual && (
                <div className="mt-5 pt-4 border-t border-navy-100">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-navy-400">Pris:</span>
                    <span className="font-bold text-navy-600">{PACKAGES.single.price} kr</span>
                  </div>
                </div>
              )}

              {/* Paketbanner – diskret tips om paketpris */}
              <Link
                href="/priser"
                className="mt-4 block rounded-xl bg-navy-50 hover:bg-navy-100 transition-colors p-3 text-xs text-navy-500"
              >
                💡 Behöver du flera fullmakter? <span className="font-semibold text-navy-600">Familjepaket 3 st för 249 kr</span> →
              </Link>
            </div>

            {/* SEO keywords as tags */}
            {seoContent?.seo?.keywords && (
              <div className="bg-navy-50 rounded-xl p-5">
                <div className="text-xs font-semibold text-navy-500 mb-3">Relaterade sökord</div>
                <div className="flex flex-wrap gap-1.5">
                  {seoContent?.seo?.keywords?.map(kw => (
                    <span key={kw} className="px-2 py-1 bg-white text-navy-400 rounded text-[10px]">{kw}</span>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-navy-50 rounded-xl p-5 text-center">
              <div className="text-sm font-medium text-navy-500 mb-1">Behöver du hjälp?</div>
              <p className="text-xs text-navy-400 mb-3">Vår support hjälper dig gärna.</p>
              <a href="mailto:support@fullmakt24.se" className="text-xs font-semibold text-gold-600 hover:text-gold-700">support@fullmakt24.se</a>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile sticky CTA */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 p-4 bg-white/90 backdrop-blur-xl border-t border-navy-100 z-40">
        <Link href={skapaHref} onClick={() => sendTratt(t.slug, 'skapa_klick')} className="btn-gold w-full text-center">
          {t.bilingual ? `Skapa – ${PACKAGES[lang].price} kr →` : `Skapa ${t.name} →`}
        </Link>
      </div>
    </div>
  )
}
