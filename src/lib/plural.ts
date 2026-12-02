/** "1 conversación" / "3 conversaciones". */
export function plural(n: number, singular: string, pluralForm: string): string {
  return `${n.toLocaleString('es-ES')} ${n === 1 ? singular : pluralForm}`
}
