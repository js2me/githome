import { observable, runInAction } from '@xmob/core';
import { createInstance } from 'i18next';
import { isLanguage, type Language, languages } from './language';
import en from './locales/en.json';
import fr from './locales/fr.json';
import ru from './locales/ru.json';
import zhCN from './locales/zh-CN.json';

export { type Language, languages } from './language';
export type MessageKey = keyof typeof en;
type PluralKey<S> = S extends `${infer Key}_other` ? Key : never;

const defaultLanguage: Language = 'en';
const storageKey = 'githome.language';
const intlLocales: Record<Language, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  fr: 'fr-FR',
  'zh-CN': 'zh-CN',
};

export function readLanguage(storage?: Pick<Storage, 'getItem'>): Language {
  try {
    const saved = (storage ?? globalThis.localStorage)?.getItem(storageKey);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage can be unavailable, for example in private browsing.
  }
  return defaultLanguage;
}

const language = observable.box<Language>(readLanguage());
const i18n = createInstance();

void i18n.init({
  initAsync: false,
  lng: defaultLanguage,
  fallbackLng: defaultLanguage,
  supportedLngs: Object.keys(languages),
  load: 'currentOnly',
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  resources: {
    en: { translation: en },
    ru: { translation: ru },
    fr: { translation: fr },
    'zh-CN': { translation: zhCN },
  },
});

function updateDocumentLanguage(value: Language) {
  if (typeof document !== 'undefined') document.documentElement.lang = value;
}

updateDocumentLanguage(language.get());

export function getLanguage() {
  return language.get();
}

export function setLanguage(value: string) {
  if (!isLanguage(value)) return;
  try {
    globalThis.localStorage?.setItem(storageKey, value);
  } catch {
    // Still apply the change for this session.
  }
  updateDocumentLanguage(value);
  runInAction(() => language.set(value));
}

export function getLocale() {
  return intlLocales[language.get()];
}

export function t(
  key: MessageKey | PluralKey<MessageKey>,
  values?: Record<string, unknown>,
): string {
  return i18n.t(key, { ...values, lng: language.get() });
}
