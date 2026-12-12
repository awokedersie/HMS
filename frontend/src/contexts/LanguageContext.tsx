import React, { createContext, useContext, useState, useEffect } from 'react';
import { en } from '../locales/en';
import { am } from '../locales/am';

export type Language = 'en' | 'am';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, defaultText?: string) => string;
  formatCurrency: (amount: number | string) => string;
  formatTriagePriority: (priority: string) => { label: string; amharic: string; full: string };
  formatDate: (date: string | Date) => string;
}

const translations: Record<Language, Record<string, string>> = {
  en,
  am,
};

const STORAGE_KEY = 'hms_language_preference';

const buildTranslate = (lang: Language) => (key: string, defaultText?: string): string => {
  const currentDict = translations[lang] || translations.en;
  if (currentDict[key]) return currentDict[key];
  if (translations.en[key]) return translations.en[key];
  return defaultText || key;
};

const buildFormatCurrency = (lang: Language) => (amount: number | string): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) || 0 : amount;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return lang === 'am' ? `${formatted} ብር` : `ETB ${formatted}`;
};

const buildFormatTriagePriority = (lang: Language) => (priority: string) => {
  const clean = String(priority || '').toLowerCase();
  switch (clean) {
    case 'emergency':
      return {
        label: lang === 'am' ? 'ድንገተኛ' : 'Emergency',
        amharic: 'ድንገተኛ',
        full: 'Emergency (ድንገተኛ)'
      };
    case 'urgent':
      return {
        label: lang === 'am' ? 'አስቸኳይ' : 'Urgent',
        amharic: 'አስቸኳይ',
        full: 'Urgent (አስቸኳይ)'
      };
    case 'routine':
    case 'normal':
    default:
      return {
        label: lang === 'am' ? 'መደበኛ' : 'Routine',
        amharic: 'መደበኛ',
        full: 'Routine (መደበኛ)'
      };
  }
};

const buildFormatDate = (lang: Language) => (date: string | Date): string => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

const DEFAULT_LANGUAGE_CONTEXT: LanguageContextType = {
  language: 'en',
  setLanguage: () => {},
  t: buildTranslate('en'),
  formatCurrency: buildFormatCurrency('en'),
  formatTriagePriority: buildFormatTriagePriority('en'),
  formatDate: buildFormatDate('en'),
};

const LanguageContext = createContext<LanguageContextType>(DEFAULT_LANGUAGE_CONTEXT);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, language);
      document.documentElement.lang = language;
      if (language === 'am') {
        document.body.classList.add('font-amharic');
      } else {
        document.body.classList.remove('font-amharic');
      }
    } catch (_) {}
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
  };

  const t = buildTranslate(language);
  const formatCurrency = buildFormatCurrency(language);
  const formatTriagePriority = buildFormatTriagePriority(language);
  const formatDate = buildFormatDate(language);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        formatCurrency,
        formatTriagePriority,
        formatDate
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  return useContext(LanguageContext) || DEFAULT_LANGUAGE_CONTEXT;
};
