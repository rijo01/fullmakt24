// Ett sparat utkast kan ha ett värde i en vallista som inte längre finns i
// mallen (alternativet har tagits bort eller bytt namn). Formuläret skulle då
// visa ett annat val än det som hamnar i PDF:en. Sådana värden tas bort när
// utkastet läses in, så att kunden väljer på nytt.

import type { TemplateField } from '@/data/templates'

/** Utkastet utan värden som inte finns i fältets lista. Tomma värden och fält utan lista lämnas orörda. */
export function utanOgiltigaVal(
  data: Record<string, string>,
  fields: readonly Pick<TemplateField, 'id' | 'options'>[],
): Record<string, string> {
  const listor = new Map(fields.filter(f => f.options).map(f => [f.id, f.options!]))
  const ut: Record<string, string> = {}
  for (const [id, value] of Object.entries(data)) {
    const options = listor.get(id)
    if (options && value !== '' && !options.includes(value)) continue
    ut[id] = value
  }
  return ut
}
