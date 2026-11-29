// DOM-free multi-language state manager exposing useLanguage().target() and template formatting.

import { zhTW } from './zh-TW.ts';
import type { TranslationSchema } from './zh-TW.ts';
import { en } from './en.ts';

export type SupportedLocale = 'zh-TW' | 'en';
export type LocaleListener = (locale: SupportedLocale) => void;

const LOCALE_MAP: Record<SupportedLocale, TranslationSchema> = {
  'zh-TW': zhTW,
  en,
};

let currentLocale: SupportedLocale = 'zh-TW';
const listeners = new Set<LocaleListener>();

export interface LanguageController {
  readonly getLocale: () => SupportedLocale;
  readonly setLocale: (locale: SupportedLocale) => void;
  readonly target: () => TranslationSchema;
  readonly subscribe: (listener: LocaleListener) => () => void;
}

const controller: LanguageController = {
  getLocale: () => currentLocale,
  setLocale: (locale: SupportedLocale) => {
    if (locale === currentLocale) {
      return;
    }
    currentLocale = locale;
    for (const listener of listeners) {
      listener(currentLocale);
    }
  },
  target: () => LOCALE_MAP[currentLocale],
  subscribe: (listener: LocaleListener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Replaces `{key}` placeholders in a localized template string. */
export function formatMessage(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

export function useLanguage(): LanguageController {
  return controller;
}
