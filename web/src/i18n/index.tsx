import React, { createContext, useContext, useState } from 'react';
import en from './locales/en.json';
import it from './locales/it.json';

export type Language = 'en' | 'it';

const dictionaries: Record<Language, Record<string, unknown>> = { en, it };

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (k) => k,
});

function lookup(dict: Record<string, unknown>, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split('.')) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

export const I18nProvider: React.FC<{
  initialLang?: Language;
  children: React.ReactNode;
}> = ({ initialLang = 'en', children }) => {
  const [lang, setLang] = useState<Language>(initialLang);

  const t = (key: string): string => {
    return lookup(dictionaries[lang], key) ?? lookup(dictionaries.en, key) ?? key;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
