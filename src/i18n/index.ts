import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { resolveLanguage } from './language'

const namespaces = ['common', 'auth', 'management', 'signing'] as const
const bundles = import.meta.glob('./locales/*/*.json', { eager: true, import: 'default' })
const resources = Object.fromEntries(['en', 'ru'].map((language) => [language,
  Object.fromEntries(namespaces.map((namespace) => [namespace, bundles[`./locales/${language}/${namespace}.json`] ?? {}])),
]))

function updateDocumentLanguage(language: string) {
  document.documentElement.lang = resolveLanguage([language])
}

i18n.on('languageChanged', updateDocumentLanguage)
void i18n.use(initReactI18next).init({
  resources,
  lng: resolveLanguage(navigator.languages),
  fallbackLng: 'en',
  supportedLngs: ['en', 'ru'],
  ns: [...namespaces],
  defaultNS: 'common',
  initAsync: false,
  interpolation: { escapeValue: false },
})

export function getCurrentLanguage() {
  return resolveLanguage([i18n.resolvedLanguage ?? i18n.language])
}

export default i18n
