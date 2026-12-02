export type Language = 'en' | 'ru'

export function resolveLanguage(languages: readonly string[]): Language {
  for (const language of languages) {
    const base = language.toLowerCase().split('-')[0]
    if (base === 'en' || base === 'ru') return base
  }
  return 'en'
}
