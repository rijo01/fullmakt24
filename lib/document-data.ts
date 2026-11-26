// Bygger PDF-generatorns indata från mallen och det kunden fyllt i. Används av
// både förhandsvisningen (/skapa) och den betalda nedladdningen (/betald), så
// att förhandsvisningen visar exakt samma dokument som levereras – bara med
// vattenstämpel.

import { categories, fieldLabelsEn, type Template, type TemplateField } from '@/data/templates'
import type { PdfData } from '@/lib/pdf-generator'
import { buildFramtidsfullmaktData } from '@/lib/framtidsfullmakt-data'

type FormData = Record<string, string | undefined>

function build(t: Template, formData: FormData, bilingual: boolean, watermark: boolean): PdfData {
  const cat = categories.find(c => c.slug === t.categorySlug)
  const base = {
    templateName: t.name,
    documentTitle: t.documentTitle,
    categoryName: cat?.name || '',
    watermark,
  }

  // Framtidsfullmakt (lag 2017:310) har en egen layout med lagstadgade
  // formuleringar. Ömsesidig mall för makar/sambor ger två separata dokument.
  if (t.documentKind === 'framtidsfullmakt') {
    return { ...base, fields: [], framtidsfullmakt: buildFramtidsfullmaktData(t, formData) }
  }

  return {
    ...base,
    // Varje fält följer med sin uttryckliga roll (data/field-roles.ts) och
    // mallens egen etikett. Generatorn placerar värdet enbart utifrån rollen.
    fields: t.fields.map(f => ({
      id: f.id,
      role: f.role,
      key: f.key,
      person: f.person,
      type: f.type,
      label: f.pdfLabel ?? f.label,
      labelEn: f.labelEn ?? fieldLabelsEn[f.id],
      required: !!f.required,
      value: formData[f.id]?.trim() || '',
    })),
    uppdragText: t.uppdragText,
    standardText: t.standardText,
    // Mallens juridiska notis skrivs ut för de tvåspråkiga mallarna, där
    // den har en engelsk motsvarighet på översättningssidan.
    legalInfo: t.bilingual ? t.legalInfo : undefined,
    bilingual,
    en: t.en
      ? {
          templateName: t.en.name,
          documentTitle: t.en.documentTitle,
          categoryName: t.en.category,
          standardText: t.en.standardText,
          legalInfo: t.en.legalInfo,
        }
      : undefined,
  }
}

/**
 * Obligatoriska fält som inte är ifyllda. Formuläret på /skapa släpper inte
 * vidare till betalning förrän listan är tom, och /betald skapar ingen PDF
 * förrän den är tom.
 */
export function missingRequiredFields(t: Template, formData: FormData): TemplateField[] {
  return t.fields.filter(f => f.required && !formData[f.id]?.trim())
}

/** Rubriken för fältets grupp, så som den står i formuläret. */
export function groupTitle(t: Template, group: TemplateField['group']): string {
  if (group === 'givare') return t.groupLabels?.givare || 'Fullmaktsgivare'
  if (group === 'havare') return t.groupLabels?.havare || 'Fullmaktshavare'
  return 'Uppdragsdetaljer'
}

/** Ett obligatoriskt fält som saknas, med det steg det står i och ett namn att visa. */
export interface MissingField {
  id: string
  /** Steg 1 (parterna) eller steg 2 (uppdraget). */
  step: 1 | 2
  /** Gruppens rubrik och fältets etikett, t.ex. "Fullmaktsgivare: Personnummer". */
  name: string
}

/**
 * De obligatoriska fält som saknas, i formulärets ordning. Samma krav som
 * missingRequiredFields; gruppen står med i namnet eftersom flera grupper kan
 * ha fält med samma etikett (t.ex. "Personnummer").
 */
export function describeMissing(t: Template, formData: FormData): MissingField[] {
  const order = { givare: 0, havare: 1, detaljer: 2 } as const
  return missingRequiredFields(t, formData)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => order[a.f.group ?? 'detaljer'] - order[b.f.group ?? 'detaljer'] || a.i - b.i)
    .map(({ f }) => ({
      id: f.id,
      step: f.group === 'detaljer' ? 2 : 1,
      name: `${groupTitle(t, f.group)}: ${f.label}`,
    }))
}

/** Tvåspråkig PDF bara om mallen har en engelsk version. */
const canBeBilingual = (t: Template, bilingual: boolean) => !!(bilingual && t.bilingual && t.en)

/** Den betalda PDF:en. Har aldrig vattenstämpel. */
export function buildPaidDocument(t: Template, formData: FormData, bilingual: boolean): PdfData {
  return build(t, formData, canBeBilingual(t, bilingual), false)
}

/** Förhandsvisningen: samma dokument som den betalda PDF:en, med vattenstämpel. */
export function buildPreviewDocument(t: Template, formData: FormData, bilingual: boolean): PdfData {
  return build(t, formData, canBeBilingual(t, bilingual), true)
}

export function paidFilename(t: Template, bilingual: boolean): string {
  if (t.documentKind === 'framtidsfullmakt') return `framtidsfullmakt-${t.slug}.pdf`
  return `fullmakt-${t.slug}${canBeBilingual(t, bilingual) ? '-sv-en' : ''}.pdf`
}
