import React, { createContext, useContext, useEffect } from 'react';
import { en } from '../locales/en';

export type Language = 'en' | 'am';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, defaultText?: string) => string;
  formatCurrency: (amount: number | string) => string;
  formatTriagePriority: (priority: string) => { label: string; amharic: string; full: string };
  formatDate: (date: string | Date) => string;
}

const STORAGE_KEY = 'hms_language_preference';

const enDict: Record<string, string> = en;

const translateEn = (key: string, defaultText?: string): string => {
  if (enDict[key]) return enDict[key];
  return defaultText || key;
};

const formatCurrencyEn = (amount: number | string): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) || 0 : amount;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `ETB ${formatted}`;
};

const formatTriagePriorityEn = (priority: string) => {
  const clean = String(priority || '').toLowerCase();
  switch (clean) {
    case 'emergency':
      return {
        label: 'Emergency',
        amharic: '',
        full: 'Emergency'
      };
    case 'urgent':
      return {
        label: 'Urgent',
        amharic: '',
        full: 'Urgent'
      };
    case 'routine':
    case 'normal':
    default:
      return {
        label: 'Routine',
        amharic: '',
        full: 'Routine'
      };
  }
};

const formatDateEn = (date: string | Date): string => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

const DEFAULT_LANGUAGE_CONTEXT: LanguageContextType = {
  language: 'en',
  setLanguage: () => {},
  t: translateEn,
  formatCurrency: formatCurrencyEn,
  formatTriagePriority: formatTriagePriorityEn,
  formatDate: formatDateEn,
};

const LanguageContext = createContext<LanguageContextType>(DEFAULT_LANGUAGE_CONTEXT);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, 'en');
      document.documentElement.lang = 'en';
      document.body.classList.remove('font-amharic');
    } catch (_) {}
  }, []);

  const setLanguage = () => {};

  return (
    <LanguageContext.Provider
      value={{
        language: 'en',
        setLanguage,
        t: translateEn,
        formatCurrency: formatCurrencyEn,
        formatTriagePriority: formatTriagePriorityEn,
        formatDate: formatDateEn
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  return useContext(LanguageContext) || DEFAULT_LANGUAGE_CONTEXT;
};
