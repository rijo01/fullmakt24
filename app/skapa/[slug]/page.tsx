'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { templates, categories } from '@/data/templates'
import type { TemplateField } from '@/data/templates'
import { trackEvent } from '@/lib/analytics'
import { sparaSteg, felmeddelande } from '@/lib/stegsparning'
import { getCredits, useCredit, PACKAGES } from '@/lib/packages'
import { describeMissing, type MissingField } from '@/lib/document-data'
import { formDefaults, todayInSweden } from '@/lib/form-defaults'
import { sendTratt } from '@/lib/tratt'
import { landningssida } from '@/lib/landningssida'
import { readDraft, writeDraft, clearDrafts, hasDrafts, purgeOldDrafts, DRAFT_MAX_AGE_DAYS } from '@/lib/drafts'
import { SESSION_ID_RE } from '@/lib/verify-session'
import { ANDRADE_MALLAR, utkastPassar } from '@/lib/slug-alias'
import { utanOgiltigaVal } from '@/lib/giltiga-val'
import DocumentPreview from '@/components/DocumentPreview'
import PreviewSheet from '@/components/PreviewSheet'

/** Sant från 1024 px (Tailwinds lg), där förhandsvisningen visas som sidopanel. */
function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setIsDesktop(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return isDesktop
}

/** Fältets id i sidan, så att etiketten och listan över saknade fält kan peka på det. */
const fieldDomId = (id: string) => `falt-${id}`

function FormField({ field, value, onChange, invalid }: { field: TemplateField; value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const base = `input-field text-sm${invalid ? ' !border-red-400 ring-1 ring-red-300' : ''}`
  // Kopplar felmeddelandet under fältet till fältet för skärmläsare.
  const a11y = { id: fieldDomId(field.id), 'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? `${fieldDomId(field.id)}-fel` : undefined }
  switch (field.type) {
    case 'textarea':
      return <textarea {...a11y} className={`${base} min-h-[100px] resize-y`} placeholder={field.placeholder} value={value} onChange={e => onChange(e.target.value)} />
    case 'select':
      return (
        <select {...a11y} className={base} value={value} onChange={e => onChange(e.target.value)}>
          <option value="">Välj...</option>
          {field.options?.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      )
    case 'date':
      return <input {...a11y} type="date" className={base} value={value} onChange={e => onChange(e.target.value)} />
    case 'checkbox':
      return (
        <label className="flex items-center gap-3 cursor-pointer">
          <input {...a11y} type="checkbox" checked={value === 'true'} onChange={e => onChange(e.target.checked ? 'true' : '')} className={`w-5 h-5 rounded border-navy-300 text-gold-500 focus:ring-gold-400${invalid ? ' ring-2 ring-red-300' : ''}`} />
          <span className="text-sm text-navy-500">{field.label} {field.required && <span className="text-red-400">*</span>}</span>
        </label>
      )
    default:
      return <input {...a11y} type={field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : 'text'} className={base} placeholder={field.placeholder} value={value} onChange={e => onChange(e.target.value)} />
  }
}

/** Etikett, fält, hjälptext och, när besökaren försökt gå vidare, besked om att fältet saknas. */
function FieldRow({ field, value, onChange, invalid, showOk }: { field: TemplateField; value: string; onChange: (v: string) => void; invalid: boolean; showOk: boolean }) {
  return (
    <div>
      {field.type !== 'checkbox' && (
        <label htmlFor={fieldDomId(field.id)} className="text-sm font-medium text-navy-600 mb-1.5 block">
          {field.label} {field.required && <span className="text-red-400">*</span>}
        </label>
      )}
      <FormField field={field} value={value} onChange={onChange} invalid={invalid} />
      {field.helpText && <p className="text-xs text-navy-400 mt-1">{field.helpText}</p>}
      {invalid && (
        <p id={`${fieldDomId(field.id)}-fel`} className="text-xs text-red-600 mt-1">
          {field.type === 'select' ? 'Välj ett alternativ.' : field.type === 'checkbox' ? 'Kryssa i rutan.' : 'Fyll i fältet.'}
        </p>
      )}
      {showOk && field.required && value.trim() && (
        <div className="flex items-center gap-1 mt-1">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-success"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" stroke="currentColor" strokeWidth="2"/><path d="M22 4L12 14.01l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          <span className="text-xs text-success">OK</span>
        </div>
      )}
    </div>
  )
}

/** Visas ovanför knappen när besökaren försökt gå vidare: vad som saknas, med länk till varje fält. */
function MissingSummary({ items, onPick }: { items: MissingField[]; onPick: (m: MissingField) => void }) {
  if (items.length === 0) return null
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">
        {items.length === 1 ? 'Ett obligatoriskt fält saknas:' : `${items.length} obligatoriska fält saknas:`}
      </p>
      <ul className="mt-2 space-y-1">
        {items.map(m => (
          <li key={m.id}>
            <button type="button" onClick={() => onPick(m)} className="text-left underline hover:text-red-900">
              {m.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function SkapaPage() {
  const params = useParams()
  const router = useRouter()
  const slug = params?.slug as string
  const t = templates.find(tp => tp.slug === slug)
  const [step, setStep] = useState(1)
  // Det besökaren själv har skrivit. Sparas som utkast (lib/drafts.ts).
  const [entered, setFormData] = useState<Record<string, string>>({})
  // Dagens datum i svensk tid, satt i webbläsaren efter första renderingen.
  const [today, setToday] = useState('')
  useEffect(() => setToday(todayInSweden()), [])
  // Formuläret med förvalda värden (t.ex. "Giltig från" = i dag). Ett förval
  // sparas inte som utkast förrän besökaren går vidare till betalning, kredit
  // eller kvitto; det besökaren skrivit, även ett tömt fält, går före förvalet.
  const formData = useMemo(() => ({ ...(t && today ? formDefaults(t, today) : {}), ...entered }), [t, today, entered])
  const [paying, setPaying] = useState(false)
  // Uttryckligt samtycke till direkt leverans och att ångerrätten upphör (2 kap. 11 § 11 distansavtalslagen).
  const [consent, setConsent] = useState(false)
  // Besökaren har tryckt på Betala utan att kryssa i samtycket.
  const [consentError, setConsentError] = useState(false)
  // Steg där besökaren har försökt gå vidare med fält som saknas. Först då
  // markeras fälten, så att ett tomt formulär inte möter besökaren med fel.
  const [triedSteps, setTriedSteps] = useState<Set<number>>(() => new Set())
  // Fält som ska få fokus när steget har visats (efter byte av steg).
  const [focusTarget, setFocusTarget] = useState<string | null>(null)
  const [credits, setCreditsState] = useState(0)
  // Tvåspråkiga mallar kan köpas med engelsk översättning i samma PDF.
  const [packageType, setPackageType] = useState<'single' | 'bilingual'>('single')
  // Förhandsvisningen: sidopanel på desktop, helskärmsvy på mindre skärmar.
  const isDesktop = useIsDesktop()
  const [previewOpen, setPreviewOpen] = useState(false)
  // Finns något utkast i webbläsaren? Styr knappen "Rensa mina uppgifter".
  const [storageError, setStorageError] = useState(false)
  const [hasStored, setHasStored] = useState(false)
  const closePreview = useCallback(() => setPreviewOpen(false), [])

  // Tidigare köpare kan få en rättad PDF utan ny betalning via
  // /skapa/[slug]?kvitto=<checkout_session_id>. Sessionen kontrolleras mot
  // Stripe (betald och samma mall); inga personuppgifter läses därifrån.
  const [receipt, setReceipt] = useState<{ id: string; status: 'checking' | 'ok' | 'fail'; paidType?: 'single' | 'bilingual' } | null>(null)
  // Kvitto för en mall som sedan har slagits ihop eller fått nya fält: det
  // sparade utkastet passar inte formuläret, och köparen fyller i det igen.
  const [mallUppdaterad, setMallUppdaterad] = useState(false)

  useEffect(() => {
    setCreditsState(getCredits())
  }, [])

  // Språkvalet från mallsidan (?sprak=sv-en). Kan ändras i steg 3.
  useEffect(() => {
    if (t?.bilingual && new URLSearchParams(window.location.search).get('sprak') === 'sv-en') setPackageType('bilingual')
  }, [t])

  useEffect(() => {
    if (!slug) return
    const id = new URLSearchParams(window.location.search).get('kvitto') || ''
    if (!id) return
    if (!SESSION_ID_RE.test(id)) {
      setReceipt({ id, status: 'fail' })
      return
    }
    let cancelled = false
    setReceipt({ id, status: 'checking' })
    fetch(`/api/verify-session?session_id=${encodeURIComponent(id)}&slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then(async res => {
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (res.ok && data.ok) {
          const paidType = data.packageType === 'bilingual' ? 'bilingual' : 'single'
          // Språkvalet följer det som betalades.
          setPackageType(paidType)
          // Köpet gällde en mall som sedan bytt slug (kopSlug) eller fått nya fält.
          // Ett utkast från den gamla slugen används om det passar formuläret
          // (rent namnbyte); annars töms formuläret och raden om att mallen
          // har uppdaterats visas.
          const kop = typeof data.kopSlug === 'string' ? data.kopSlug : ''
          const fran = kop && kop !== slug ? kop : null
          if (t && (fran || ANDRADE_MALLAR.includes(slug))) {
            const ids = t.fields.map(f => f.id)
            if (!utkastPassar(readDraft(slug), ids)) {
              const gammalt = fran ? readDraft(fran) : null
              if (gammalt && utkastPassar(gammalt, ids)) setFormData(utanOgiltigaVal(gammalt, t.fields))
              else {
                setFormData({})
                setMallUppdaterad(true)
              }
            }
          }
          setReceipt({ id, status: 'ok', paidType })
        } else {
          setReceipt({ id, status: 'fail' })
        }
      })
      .catch(() => { if (!cancelled) setReceipt({ id, status: 'fail' }) })
    return () => { cancelled = true }
  }, [slug, t])

  // Verifierat kvitto: samma nedladdningssida som efter betalning, som
  // kontrollerar sessionen mot Stripe igen innan PDF:en skapas.
  const handleReceiptDownload = useCallback(() => {
    if (!t || receipt?.status !== 'ok') return
    if (!writeDraft(slug, formData, { touch: true })) {
      setStorageError(true)
      return
    }
    const lang = receipt.paidType === 'bilingual' ? '&lang=bilingual' : ''
    router.push(`/betald?session_id=${encodeURIComponent(receipt.id)}&slug=${slug}${lang}&omleverans=1`)
  }, [t, slug, formData, receipt, router])

  // Använd en paketkredit istället för ny betalning. Drar av en credit,
  // sparar formuläret och går vidare till nedladdningssidan.
  const handleUseCredit = useCallback(() => {
    if (!t) return
    if (!writeDraft(slug, formData, { touch: true })) {
      setStorageError(true)
      return
    }
    if (useCredit(slug)) {
      trackEvent('select_content', { content_type: 'package_credit', item_id: t.slug })
      // Paketkrediter gäller den svenska versionen; tvåspråkig PDF köps separat.
      router.push(`/betald?slug=${slug}&credit=used`)
    } else {
      setCreditsState(getCredits())
      setStorageError(true)
    }
  }, [t, slug, formData, router])

  // Utkastet läses efter att gamla utkast rensats bort (lib/drafts.ts), så att
  // ett utgånget utkast inte läses in och sparas på nytt. Värden som inte
  // längre finns i ett fälts vallista tas bort (lib/giltiga-val.ts).
  useEffect(() => {
    if (typeof window !== 'undefined' && slug) {
      purgeOldDrafts()
      const saved = readDraft(slug)
      if (saved) setFormData(t ? utanOgiltigaVal(saved, t.fields) : saved)
      setHasStored(hasDrafts())
    }
  }, [slug, t])

  useEffect(() => {
    if (typeof window !== 'undefined' && slug && Object.keys(entered).length > 0) {
      const saved = writeDraft(slug, entered)
      setStorageError(!saved)
      if (saved) setHasStored(true)
    }
  }, [entered, slug])

  // Tar bort alla utkast i den här webbläsaren och tömmer formuläret.
  // Formuläret töms i samma steg, annars sparar autosparningen tillbaka det.
  const handleClearDrafts = useCallback(() => {
    if (!window.confirm('Vill du ta bort alla uppgifter du har fyllt i på Fullmakt24 från den här webbläsaren? Det går inte att ångra. Paketkrediter påverkas inte.')) return
    if (!clearDrafts()) {
      alert('Det gick inte att rensa alla utkast. Kontrollera webbplatsdata i webbläsaren.')
      return
    }
    setStorageError(false)
    setFormData({})
    setHasStored(false)
  }, [])

  // Tratten (lib/tratt.ts): varje steg räknas en gång per sidvisning. Inte för
  // kvittolänkar (?kvitto=), som gäller tidigare köp och inte är nya besök i köpflödet.
  const countedSteps = useRef(new Set<number>())
  useEffect(() => {
    if (!t || countedSteps.current.has(step)) return
    if (new URLSearchParams(window.location.search).has('kvitto')) return
    countedSteps.current.add(step)
    sendTratt(t.slug, `steg${step}` as 'steg1' | 'steg2' | 'steg3' | 'steg4')
    sparaSteg(`skapa_steg_${step}` as 'skapa_steg_1' | 'skapa_steg_2' | 'skapa_steg_3' | 'skapa_steg_4', t.slug, t.bilingual && packageType === 'bilingual' ? 'bilingual' : 'single')
  // packageType ska inte räkna om steget; värdet läses när steget visas.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, step])

  // Fokus och skrollning till ett fält när det har ritats ut.
  useEffect(() => {
    if (!focusTarget) return
    const el = document.getElementById(focusTarget)
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el.focus({ preventScroll: true })
    }
    setFocusTarget(null)
  }, [focusTarget, step])

  const handlePayment = useCallback(async () => {
    if (!t) return
    if (!consent) {
      setConsentError(true)
      setFocusTarget('samtycke')
      return
    }
    if (!writeDraft(slug, formData, { touch: true })) {
      setStorageError(true)
      return
    }
    setStorageError(false)
    setPaying(true)
    sendTratt(t.slug, 'betala_klick')

    // Tvåspråkig PDF kan bara väljas för mallar som har en engelsk version.
    const type = t.bilingual && packageType === 'bilingual' ? 'bilingual' : 'single'
    const price = PACKAGES[type].price
    sparaSteg('betala_klick', t.slug, type)

    trackEvent('begin_checkout', {
      currency: 'SEK',
      value: price,
      items: [{ item_id: t.slug, item_name: t.name, item_category: t.category, price, quantity: 1 }],
    })

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateSlug: t.slug,
          templateName: t.name,
          packageType: type,
          consent: true,
          landningssida: landningssida(),
        }),
      })

      const data = await res.json()

      if (data.url) {
        sparaSteg('checkout_url_mottagen', t.slug, type)
        // Utkastet sparas med ny tidsstämpel innan kunden lämnar för Stripe.
        if (!writeDraft(slug, formData, { touch: true })) {
          setStorageError(true)
          return
        }
        window.location.href = data.url
      } else {
        sendTratt(t.slug, 'betala_fel')
        sparaSteg('checkout_fel', t.slug, type, { fel: typeof data.error === 'string' ? data.error : `ingen url (HTTP ${res.status})` })
        alert('Något gick fel. Försök igen.')
      }
    } catch (err) {
      sendTratt(t.slug, 'betala_fel')
      sparaSteg('checkout_fel', t.slug, type, { fel: felmeddelande(err) })
      console.error('Payment error:', err)
      alert('Kunde inte starta betalningen. Försök igen.')
    } finally {
      setPaying(false)
    }
  }, [t, formData, slug, packageType, consent])

  if (!t) {
    return (
      <div className="section-padding py-20 text-center">
        <h1 className="text-2xl font-heading font-bold text-navy-500 mb-4">Mall hittades inte</h1>
        <Link href="/mallar" className="btn-primary">← Tillbaka</Link>
      </div>
    )
  }

  const cat = categories.find(c => c.slug === t.categorySlug)
  const givareFields = t.fields.filter(f => f.group === 'givare')
  const havareFields = t.fields.filter(f => f.group === 'havare')
  const detaljFields = t.fields.filter(f => f.group === 'detaljer')

  const updateField = (id: string, value: string) => {
    setFormData(prev => ({ ...prev, [id]: value }))
  }

  const receiptOk = receipt?.status === 'ok'
  const stepTitles = ['Parter', 'Detaljer', 'Granska', receiptOk ? 'Ladda ner' : 'Betala & Ladda ner']

  // Tvåspråkig PDF är ett tillval; endast svenska är förvalt.
  const isBilingual = !!t.bilingual && packageType === 'bilingual'
  const price = PACKAGES[isBilingual ? 'bilingual' : 'single'].price

  // Samma krav som /betald ställer innan PDF:en skapas (missingRequiredFields).
  // Knapparna går alltid att trycka på; saknas något sägs det i stället för att
  // knappen är grå och tyst.
  const missing = describeMissing(t, formData)
  const missingIds = new Set(missing.map(m => m.id))
  const missingIn = (s: 1 | 2) => missing.filter(m => m.step === s)
  const isInvalid = (f: TemplateField) => missingIds.has(f.id) && triedSteps.has(f.group === 'detaljer' ? 2 : 1)

  /** Går vidare från steg `from`, eller markerar det som saknas (i steg 1 och 2 fram till och med `from`). */
  const goNext = (from: 1 | 2 | 3) => {
    const blocking = missing.filter(m => m.step <= Math.min(from, 2))
    if (blocking.length === 0) {
      setStep(from + 1)
      return
    }
    const first = blocking[0]
    setTriedSteps(prev => new Set([...prev, ...blocking.map(m => m.step)]))
    if (first.step !== step) setStep(first.step)
    setFocusTarget(fieldDomId(first.id))
  }

  /** Länk i listan över saknade fält: till rätt steg och fokus på fältet. */
  const pickMissing = (m: MissingField) => {
    if (m.step !== step) setStep(m.step)
    setFocusTarget(fieldDomId(m.id))
  }

  return (
    <div className="min-h-screen bg-surface">
      {/* Progress bar */}
      <div className="sticky top-16 lg:top-20 z-30 bg-white border-b border-navy-100">
        <div className="section-padding py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">{cat?.icon}</span>
              <h1 className="font-heading font-bold text-navy-500 text-sm lg:text-base truncate">{t.name}</h1>
            </div>
            <Link href={`/mallar/${t.categorySlug}/${t.slug}`} className="text-xs text-navy-400 hover:text-navy-600">← Tillbaka</Link>
          </div>
          <div className="flex gap-2">
            {stepTitles.map((s, i) => (
              <button key={s} onClick={() => i + 1 <= step && setStep(i + 1)} className="flex-1 group">
                <div className={`h-1.5 rounded-full transition-colors ${i + 1 <= step ? 'bg-gold-500' : 'bg-navy-100'}`} />
                <span className={`text-[10px] mt-1 block ${i + 1 === step ? 'text-navy-600 font-semibold' : 'text-navy-300'}`}>{i + 1}. {s}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="section-padding py-8 lg:py-12">
        <div className="max-w-4xl mx-auto">
          <div className="lg:grid lg:grid-cols-[1fr_340px] gap-8">
            <div>
              {storageError && (
                <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  Webbläsaren kunde inte spara uppgifterna. Tillåt lagring för den här sidan eller frigör utrymme. Behåll fliken öppen och försök igen.
                </p>
              )}
              {mallUppdaterad && receipt?.status === 'ok' && (
                <p role="status" className="mb-3 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-600">
                  Mallen har uppdaterats, fyll i uppgifterna igen.
                </p>
              )}
              {receipt && receipt.status !== 'checking' && (
                <div
                  role="status"
                  className={`mb-6 rounded-xl border p-4 text-sm ${receipt.status === 'ok' ? 'bg-success/10 border-success/30 text-navy-600' : 'bg-red-50 border-red-200 text-red-800'}`}
                >
                  {receipt.status === 'ok' ? (
                    <>
                      <strong>Ditt köp är verifierat.</strong> Fyll i uppgifterna igen så får du en rättad PDF. Det kostar ingenting.
                    </>
                  ) : (
                    <>
                      Vi kunde inte verifiera köpet i länken för just den här mallen. Mejla{' '}
                      <a href="mailto:support@fullmakt24.se" className="font-semibold underline">support@fullmakt24.se</a>{' '}
                      och skicka med länken, så hjälper vi dig.
                    </>
                  )}
                </div>
              )}
              {/* Var uppgifterna sparas, och hur de tas bort (lib/drafts.ts). */}
              <div className="mb-6 flex flex-col gap-2 rounded-xl border border-navy-100 bg-white p-4 text-sm text-navy-500 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <p>
                  Uppgifterna sparas bara i den här webbläsaren. Om de inte har ändrats på {DRAFT_MAX_AGE_DAYS} dagar
                  tas de bort nästa gång webbplatsen öppnas i den här webbläsaren, inte dessförinnan. Rensa dem
                  därför när du är klar, särskilt på en delad dator.
                </p>
                {hasStored && (
                  <button type="button" onClick={handleClearDrafts} className="shrink-0 self-start text-left font-semibold text-navy-600 underline hover:text-navy-800 sm:self-center">
                    Rensa mina uppgifter på den här enheten
                  </button>
                )}
              </div>
              {/* Step 1 */}
              {step === 1 && (
                <div className="space-y-8">
                  <div className="card p-6">
                    <h2 className="font-heading font-bold text-navy-500 text-lg mb-1">{t.groupLabels?.givare || 'Fullmaktsgivare'}</h2>
                    <p className="text-sm text-navy-400 mb-6">{t.groupLabels?.givareHelp || 'Den person som ger fullmakten.'}</p>
                    <div className="space-y-4">
                      {givareFields.map(f => (
                        <FieldRow key={f.id} field={f} value={formData[f.id] || ''} onChange={v => updateField(f.id, v)} invalid={isInvalid(f)} showOk />
                      ))}
                    </div>
                  </div>
                  <div className="card p-6">
                    <h2 className="font-heading font-bold text-navy-500 text-lg mb-1">{t.groupLabels?.havare || 'Fullmaktshavare'}</h2>
                    <p className="text-sm text-navy-400 mb-6">{t.groupLabels?.havareHelp || 'Den person som tar emot fullmakten.'}</p>
                    <div className="space-y-4">
                      {havareFields.map(f => (
                        <FieldRow key={f.id} field={f} value={formData[f.id] || ''} onChange={v => updateField(f.id, v)} invalid={isInvalid(f)} showOk />
                      ))}
                    </div>
                  </div>
                  {triedSteps.has(1) && <MissingSummary items={missingIn(1)} onPick={pickMissing} />}
                  <button onClick={() => goNext(1)} className="w-full py-4 rounded-xl font-semibold transition-all btn-primary">
                    Nästa: Specificera uppdraget →
                  </button>
                </div>
              )}

              {/* Step 2 */}
              {step === 2 && (
                <div className="space-y-8">
                  <div className="card p-6">
                    <h2 className="font-heading font-bold text-navy-500 text-lg mb-1">Uppdragsdetaljer</h2>
                    <p className="text-sm text-navy-400 mb-6">Specificera vad fullmakten gäller.</p>
                    <div className="space-y-4">
                      {detaljFields.map(f => (
                        <FieldRow key={f.id} field={f} value={formData[f.id] || ''} onChange={v => updateField(f.id, v)} invalid={isInvalid(f)} showOk={false} />
                      ))}
                    </div>
                  </div>
                  {triedSteps.has(2) && <MissingSummary items={missingIn(2)} onPick={pickMissing} />}
                  <div className="flex gap-3">
                    <button onClick={() => setStep(1)} className="btn-secondary flex-1">← Tillbaka</button>
                    <button onClick={() => goNext(2)} className="flex-1 py-3 rounded-xl font-semibold transition-all btn-primary">
                      Nästa: Granska →
                    </button>
                  </div>
                </div>
              )}

              {/* Step 3: Review */}
              {step === 3 && (
                <div className="space-y-8">
                  <div className="card p-6">
                    <h2 className="font-heading font-bold text-navy-500 text-lg mb-6">Granska ditt dokument</h2>
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-xs font-bold text-navy-400 uppercase tracking-wider mb-3">{t.groupLabels?.givare || 'Fullmaktsgivare'}</h3>
                        <div className="bg-navy-50 rounded-xl p-4 space-y-1">
                          {givareFields.map(f => formData[f.id] && (
                            <div key={f.id} className="flex justify-between text-sm">
                              <span className="text-navy-400">{f.label}:</span>
                              <span className="text-navy-600 font-medium">{formData[f.id]}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-navy-400 uppercase tracking-wider mb-3">{t.groupLabels?.havare || 'Fullmaktshavare'}</h3>
                        <div className="bg-navy-50 rounded-xl p-4 space-y-1">
                          {havareFields.map(f => formData[f.id] && (
                            <div key={f.id} className="flex justify-between text-sm">
                              <span className="text-navy-400">{f.label}:</span>
                              <span className="text-navy-600 font-medium">{formData[f.id]}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-navy-400 uppercase tracking-wider mb-3">Detaljer</h3>
                        <div className="bg-gold-50 rounded-xl p-4 space-y-2 border border-gold-200/50">
                          {detaljFields.map(f => formData[f.id] && (
                            <div key={f.id} className="text-sm">
                              <span className="text-navy-400 block text-xs mb-0.5">{f.label}:</span>
                              <span className="text-navy-600">{formData[f.id]}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                  {/* Förhandsvisning på mindre skärmar (desktop har sidopanelen) */}
                  <button
                    onClick={() => setPreviewOpen(true)}
                    className="lg:hidden w-full flex items-center justify-center gap-2 rounded-xl border-2 border-navy-200 bg-white py-4 font-semibold text-navy-600 hover:border-navy-300"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    Förhandsgranska dokumentet
                  </button>

                  {/* Språkval – endast för mallar som finns som tvåspråkig PDF.
                      Vid verifierat kvitto följer språket det som betalades. */}
                  {t.bilingual && !receiptOk && (
                    <div className="card p-6">
                      <h2 className="font-heading font-bold text-navy-500 text-lg mb-1">Språk</h2>
                      <p className="text-sm text-navy-400 mb-5">
                        Ska du visa upp fullmakten utomlands – för gränskontroll, flygbolag,
                        sjukvård eller hotell? Välj den tvåspråkiga versionen, så följer en
                        engelsk översättning med som extra sida i samma PDF.
                      </p>
                      <div className="space-y-3">
                        {([
                          {
                            value: 'single' as const,
                            title: 'Endast svenska',
                            price: `${PACKAGES.single.price} kr`,
                            desc: 'Den svenska originalversionen som PDF.',
                          },
                          {
                            value: 'bilingual' as const,
                            title: 'Svenska + engelska',
                            price: `${PACKAGES.bilingual.price} kr`,
                            desc: 'Svensk original först, engelsk översättning som extra sida i samma PDF.',
                          },
                        ]).map(opt => (
                          <label
                            key={opt.value}
                            className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-colors ${
                              packageType === opt.value
                                ? 'border-gold-400 bg-gold-50'
                                : 'border-navy-100 hover:border-navy-200'
                            }`}
                          >
                            <input
                              type="radio"
                              name="doc-language"
                              value={opt.value}
                              checked={packageType === opt.value}
                              onChange={() => setPackageType(opt.value)}
                              className="mt-1 w-4 h-4 text-gold-500 focus:ring-gold-400"
                            />
                            <span className="flex-1">
                              <span className="flex items-center justify-between gap-3">
                                <span className="font-semibold text-navy-600 text-sm">{opt.title}</span>
                                <span className="font-heading font-bold text-navy-600 text-sm">{opt.price}</span>
                              </span>
                              <span className="block text-xs text-navy-400 mt-1">{opt.desc}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <p className="text-xs text-navy-400 mt-4">
                        Den svenska versionen är alltid originalet. Översättningen är till för att
                        mottagare utomlands ska kunna läsa dokumentet.
                      </p>
                    </div>
                  )}

                  {t.documentKind === 'framtidsfullmakt' && (
                    <div className="card p-6 border-2 border-gold-200">
                      <h2 className="font-heading font-bold text-navy-500 text-lg mb-2">Så blir framtidsfullmakten giltig</h2>
                      <ul className="text-sm text-navy-500 space-y-1.5 list-disc list-inside">
                        <li>{t.mutual ? 'Var och en skriver under sitt eget dokument' : 'Fullmaktsgivaren skriver under'} i två vittnens samtidiga närvaro. Det är ett lagkrav (4 § lag 2017:310).</li>
                        <li>Vittnena ska känna till att det är en framtidsfullmakt och skriva under bevittningen.</li>
                        <li>Fullmaktshavaren får inte vara vittne, och inte heller fullmaktsgivarens make, sambo, syskon eller släktingar och svågrar i rakt upp- eller nedstigande led.</li>
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button onClick={() => setStep(2)} className="btn-secondary flex-1">← Ändra</button>
                    <button onClick={() => goNext(3)} className="btn-gold flex-1">
                      {receiptOk ? 'Gå vidare →' : 'Bekräfta & Betala →'}
                    </button>
                  </div>
                </div>
              )}

              {/* Step 4: Pay & Download */}
              {step === 4 && receiptOk && (
                <div className="space-y-6">
                  <div className="card p-8 text-center">
                    <h2 className="font-heading font-bold text-navy-500 text-2xl mb-2">Ladda ner din rättade PDF</h2>
                    <p className="text-navy-400 mb-6">
                      Ditt tidigare köp av den här mallen är verifierat, så du betalar inget nu.
                      {receipt?.paidType === 'bilingual' ? ' PDF:en blir tvåspråkig, som i ditt köp.' : ''}
                    </p>
                    {!isDesktop && (
                      <button
                        onClick={() => setPreviewOpen(true)}
                        className="lg:hidden w-full max-w-sm mx-auto mb-4 flex items-center gap-4 rounded-xl border border-navy-200 bg-white p-3 text-left hover:border-navy-300"
                      >
                        <span className="block w-16 shrink-0 overflow-hidden rounded border border-navy-100">
                          <DocumentPreview template={t} formData={formData} bilingual={isBilingual} firstPageOnly className="pointer-events-none" />
                        </span>
                        <span className="flex-1">
                          <span className="block text-sm font-semibold text-navy-600">Förhandsgranska dokumentet</span>
                          <span className="block text-xs text-navy-400 mt-0.5">Se hela fullmakten med dina uppgifter.</span>
                        </span>
                        <span className="text-navy-400" aria-hidden="true">→</span>
                      </button>
                    )}
                    <button onClick={handleReceiptDownload} className="btn-gold w-full max-w-sm mx-auto !py-4 text-lg">
                      Ladda ner rättad PDF →
                    </button>
                  </div>
                  <button onClick={() => setStep(3)} className="btn-secondary w-full">
                    ← Gå tillbaka och ändra
                  </button>
                </div>
              )}

              {step === 4 && !receiptOk && (
                <div className="space-y-6">
                  <div className="card p-8 text-center">
                    <div className="w-16 h-16 bg-navy-50 rounded-full flex items-center justify-center mx-auto mb-6">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-navy-400">
                        <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
                      </svg>
                    </div>
                    <h2 className="font-heading font-bold text-navy-500 text-2xl mb-2">Slutför ditt köp</h2>
                    <p className="text-navy-400 mb-2">Betala tryggt med kort, Apple Pay eller Klarna.</p>

                    {/* Paketkredit tillgänglig – ladda ner utan ny betalning */}
                    {credits > 0 && (
                      <div className="bg-success/10 border border-success/30 rounded-xl p-5 max-w-sm mx-auto mb-6 text-left">
                        <p className="text-sm text-navy-600 mb-3">
                          💳 Du har <strong>{credits}</strong> nedladdningar kvar i ditt paket.
                          Ladda ner den här fullmakten utan ny betalning.
                        </p>
                        <button
                          onClick={handleUseCredit}
                          className="btn-gold w-full !py-3"
                        >
                          Ladda ner med paketkredit →
                        </button>
                        <p className="text-xs text-navy-400 text-center mt-3">
                          {isBilingual
                            ? 'Paketkrediten ger den svenska versionen. Betala nedan för svensk + engelsk PDF.'
                            : 'eller betala styckpris nedan'}
                        </p>
                      </div>
                    )}

                    {storageError && (
                      <p role="alert" className="mb-4 text-sm text-red-800">Betalning och användning av paketkredit pausas tills uppgifterna kan sparas.</p>
                    )}
                    {/* Price */}
                    <div className="bg-navy-50 rounded-xl p-5 max-w-sm mx-auto mb-6 text-left">
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-sm text-navy-500">Fullmakt: {t.name}</span>
                        <span className="text-sm text-navy-500">{PACKAGES.single.price} kr</span>
                      </div>
                      {isBilingual && (
                        <div className="flex justify-between items-center mb-3 text-sm text-navy-500">
                          <span>Engelsk översättning i samma PDF</span>
                          <span>+{PACKAGES.bilingual.price - PACKAGES.single.price} kr</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center pt-3 border-t border-navy-200">
                        <span className="font-semibold text-navy-600">Totalt</span>
                        <span className="text-2xl font-heading font-bold text-navy-600">{price} kr</span>
                      </div>
                      {t.bilingual && (
                        <button
                          onClick={() => setStep(3)}
                          className="mt-3 text-xs text-gold-700 hover:text-gold-800 font-medium"
                        >
                          {isBilingual ? 'Byt till endast svenska' : 'Lägg till engelsk översättning (149 kr)'} →
                        </button>
                      )}
                    </div>

                    {/* Kompakt förhandsvisning ovanför Betala (desktop har sidopanelen) */}
                    {!isDesktop && (
                      <button
                        onClick={() => setPreviewOpen(true)}
                        className="lg:hidden w-full max-w-sm mx-auto mb-4 flex items-center gap-4 rounded-xl border border-navy-200 bg-white p-3 text-left hover:border-navy-300"
                      >
                        <span className="block w-16 shrink-0 overflow-hidden rounded border border-navy-100">
                          <DocumentPreview template={t} formData={formData} bilingual={isBilingual} firstPageOnly className="pointer-events-none" />
                        </span>
                        <span className="flex-1">
                          <span className="block text-sm font-semibold text-navy-600">Förhandsgranska dokumentet</span>
                          <span className="block text-xs text-navy-400 mt-0.5">Se hela fullmakten med dina uppgifter innan du betalar.</span>
                        </span>
                        <span className="text-navy-400" aria-hidden="true">→</span>
                      </button>
                    )}

                    {/* Information före beställning: 11 § lag (2002:562) om elektronisk handel */}
                    <div className="max-w-sm mx-auto mb-4 text-left text-xs text-navy-500 bg-white border border-navy-100 rounded-xl p-4">
                      <p className="font-semibold text-navy-600 mb-2">Så går köpet till</p>
                      <ol className="list-decimal pl-4 space-y-1">
                        <li>Granska dokumentet i förhandsvisningen. Fel rättar du genom att gå tillbaka och ändra innan du betalar.</li>
                        <li>Kryssa i rutan nedan och betala via vår betalningsleverantör Stripe.</li>
                        <li>Direkt efter betalningen laddar du ner PDF:en.</li>
                      </ol>
                      <p className="mt-2">Avtalet ingås på svenska. Vi sparar inte avtalet eller dokumentet hos oss: dina uppgifter finns bara i din webbläsare och betalningen registreras hos Stripe. Spara PDF:en och <Link href="/villkor" target="_blank" className="underline hover:text-navy-700">villkoren</Link> själv.</p>
                    </div>

                    {/* Samtycke: 2 kap. 11 § 11 lag (2005:59) om distansavtal */}
                    <label className={`max-w-sm mx-auto mb-4 flex items-start gap-3 text-left text-sm text-navy-600 cursor-pointer ${consentError && !consent ? 'rounded-xl border border-red-300 bg-red-50 p-3' : ''}`}>
                      <input
                        id="samtycke"
                        type="checkbox"
                        checked={consent}
                        onChange={e => { setConsent(e.target.checked); if (e.target.checked) setConsentError(false) }}
                        required
                        aria-invalid={consentError && !consent ? true : undefined}
                        aria-describedby={consentError && !consent ? 'samtycke-fel' : undefined}
                        className="mt-1 h-4 w-4 shrink-0 accent-gold-600"
                      />
                      <span>
                        Jag samtycker uttryckligen till att leveransen av dokumentet påbörjas direkt efter betalningen och godtar att jag därmed förlorar min ångerrätt.{' '}
                        <Link href="/villkor" target="_blank" className="text-gold-700 underline hover:text-gold-800">Läs villkoren</Link>
                      </span>
                    </label>
                    {consentError && !consent && (
                      <p id="samtycke-fel" role="alert" className="max-w-sm mx-auto -mt-2 mb-4 text-left text-sm text-red-700">
                        Kryssa i rutan ovan för att gå vidare till betalningen.
                      </p>
                    )}

                    <button
                      onClick={handlePayment}
                      disabled={paying}
                      className={`w-full max-w-sm mx-auto !py-4 text-lg ${credits > 0 ? 'btn-secondary' : 'btn-gold'} disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      {paying ? (
                        <span className="flex items-center justify-center gap-2">
                          <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/></svg>
                          Omdirigerar till betalning...
                        </span>
                      ) : (
                        `Betala ${price} kr →`
                      )}
                    </button>

                    {/* Payment methods */}
                    <div className="flex items-center justify-center gap-4 mt-4 text-navy-300">
                      <span className="text-xs">Betala med:</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold bg-navy-50 px-2 py-1 rounded">💳 Kort</span>
                        <span className="text-xs font-semibold bg-navy-50 px-2 py-1 rounded"> Apple Pay</span>
                        <span className="text-xs font-semibold bg-navy-50 px-2 py-1 rounded">Klarna</span>
                      </div>
                    </div>

                    {/* Trust signals */}
                    <div className="flex items-center justify-center gap-4 mt-6 text-xs text-navy-400">
                      <span className="flex items-center gap-1">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="text-success"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="2"/></svg>
                        SSL-krypterad
                      </span>
                      <span className="flex items-center gap-1">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="text-success"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" stroke="currentColor" strokeWidth="2"/><path d="M22 4L12 14.01l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        Säker betalning via Stripe
                      </span>
                    </div>

                    {/* 14 dagars återbetalning – synlig i kassan */}
                    <div className="mt-5 max-w-sm mx-auto bg-success/10 border border-success/30 rounded-xl px-4 py-3 flex items-start gap-2 text-left">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-success shrink-0 mt-0.5"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" stroke="currentColor" strokeWidth="2"/><path d="M22 4L12 14.01l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      <span className="text-xs text-navy-500">
                        <strong className="text-navy-600">14 dagars återbetalning.</strong> Är du inte nöjd med dokumentet får du pengarna tillbaka inom 14 dagar – mejla support@fullmakt24.se med ditt betalnings-ID.
                      </span>
                    </div>

                    {/* Disclaimer – mall, inte juridisk rådgivning */}
                    <p className="mt-4 max-w-sm mx-auto text-[11px] leading-relaxed text-navy-400 text-left">
                      Detta är en mall, inte individuell juridisk rådgivning. Mallen är utformad {t.legalBasisLabel ? t.legalBasisLabel.charAt(0).toLowerCase() + t.legalBasisLabel.slice(1) : 'enligt svensk avtalsrätt'} för vanliga situationer. Vid komplexa eller ovanliga ärenden rekommenderar vi att du kontaktar en jurist.
                    </p>
                  </div>

                  <button onClick={() => setStep(3)} className="btn-secondary w-full">
                    ← Gå tillbaka och ändra
                  </button>
                </div>
              )}
            </div>

            {/* Live preview sidebar */}
            <div className="hidden lg:block">
              <div className="sticky top-40">
                <div className="bg-white rounded-xl border border-navy-200 shadow-lg overflow-hidden">
                  <div className="bg-navy-500 px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Förhandsvisning</span>
                    <span className="text-[10px] text-navy-200">PDF</span>
                  </div>
                  <div className="max-h-[calc(100vh-16rem)] overflow-y-auto bg-navy-50 p-3">
                    {isDesktop && (
                      <DocumentPreview template={t} formData={formData} bilingual={isBilingual} />
                    )}
                  </div>
                </div>

                {/* Price reminder – inte vid verifierat kvitto, då kostar det inget */}
                {!receiptOk && (
                <div className="mt-4 bg-gold-50 border border-gold-200 rounded-xl p-4 text-center">
                  <div className="text-2xl font-heading font-bold text-navy-600 mb-1">{price} kr</div>
                  <div className="text-xs text-gold-700">
                    {isBilingual ? 'Svenska + engelska · Engångsbetalning' : 'Engångsbetalning · Ingen prenumeration'}
                  </div>
                  {t.bilingual && !isBilingual && (
                    <div className="text-[11px] text-navy-400 mt-2">
                      Finns även som tvåspråkig PDF – {PACKAGES.bilingual.price} kr
                    </div>
                  )}
                </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {!isDesktop && (
        <PreviewSheet open={previewOpen} onClose={closePreview} template={t} formData={formData} bilingual={isBilingual} />
      )}
    </div>
  )
}
