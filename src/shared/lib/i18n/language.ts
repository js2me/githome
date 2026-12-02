export const languages = {
  en: 'English',
  ru: 'Русский',
  fr: 'Français',
  'zh-CN': '简体中文',
} as const;

export type Language = keyof typeof languages;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}
