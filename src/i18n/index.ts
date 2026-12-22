import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getSetting, setSetting } from '../db/settings';
import en from './en.json';
import es from './es.json';

export const SUPPORTED_LANGUAGES = ['es', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
const FALLBACK_LANGUAGE: SupportedLanguage = 'en';
const LANGUAGE_SETTING_KEY = 'language';

function isSupportedLanguage(value: string): value is SupportedLanguage {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

function detectDeviceLanguage(): SupportedLanguage {
  const deviceLanguage = Localization.getLocales()[0]?.languageCode ?? FALLBACK_LANGUAGE;
  return isSupportedLanguage(deviceLanguage) ? deviceLanguage : FALLBACK_LANGUAGE;
}

i18n.use(initReactI18next).init({
  resources: {
    es: { translation: es },
    en: { translation: en },
  },
  lng: detectDeviceLanguage(),
  fallbackLng: FALLBACK_LANGUAGE,
  interpolation: { escapeValue: false },
});

/** Applies a language chosen in Settings, overriding the device's own locale. */
export async function getLanguageOverride(): Promise<SupportedLanguage | null> {
  const stored = await getSetting(LANGUAGE_SETTING_KEY);
  return stored && isSupportedLanguage(stored) ? stored : null;
}

export async function setLanguageOverride(language: SupportedLanguage | null): Promise<void> {
  if (language) {
    await setSetting(LANGUAGE_SETTING_KEY, language);
    await i18n.changeLanguage(language);
  } else {
    await setSetting(LANGUAGE_SETTING_KEY, '');
    await i18n.changeLanguage(detectDeviceLanguage());
  }
}

/** Call once at startup: applies a previously chosen language override, if any. */
export async function applyStoredLanguageOverride(): Promise<void> {
  const override = await getLanguageOverride();
  if (override) await i18n.changeLanguage(override);
}

export default i18n;
