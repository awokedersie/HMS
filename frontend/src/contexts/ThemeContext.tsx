import React, { createContext, useContext, useState, useEffect } from 'react';

export type BrandThemeId = 'blue';

export interface BrandThemeDefinition {
  id: BrandThemeId;
  name: string;
  swatch: string;
  hue: number;
  saturation: number;
  chartColors: [string, string, string, string, string, string];
}

const DEFAULT_HUE = 222;
const DEFAULT_SATURATION = 60;

export const HEALTHCARE_BLUE_THEME: BrandThemeDefinition = {
  id: 'blue',
  name: 'Healthcare Blue',
  swatch: '#315CC4',
  hue: DEFAULT_HUE,
  saturation: DEFAULT_SATURATION,
  chartColors: ['#315CC4', '#5A80DB', '#91ADEB', '#64748B', '#0EA5E9', '#10B981'],
};

interface ThemeContextType {
  brand: BrandThemeId;
  brandConfig: BrandThemeDefinition;
  hue: number;
  saturation: number;
  isDark: boolean;
  setHue: (hue: number) => void;
  setSaturation: (saturation: number) => void;
  setIsDark: (isDark: boolean) => void;
  resetTheme: () => void;
}

const DEFAULT_THEME_CONTEXT: ThemeContextType = {
  brand: 'blue',
  brandConfig: HEALTHCARE_BLUE_THEME,
  hue: DEFAULT_HUE,
  saturation: DEFAULT_SATURATION,
  isDark: false,
  setHue: () => {},
  setSaturation: () => {},
  setIsDark: () => {},
  resetTheme: () => {},
};

const ThemeContext = createContext<ThemeContextType>(DEFAULT_THEME_CONTEXT);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hue, setHueState] = useState<number>(() => {
    const saved = localStorage.getItem('hms-theme-hue');
    return saved ? parseFloat(saved) : DEFAULT_HUE;
  });

  const [saturation, setSaturationState] = useState<number>(() => {
    const saved = localStorage.getItem('hms-theme-saturation');
    return saved ? parseFloat(saved) : DEFAULT_SATURATION;
  });

  const [isDark, setIsDarkState] = useState<boolean>(() => {
    const migrated = localStorage.getItem('hms-theme-brand-v4');
    if (!migrated) {
      localStorage.setItem('hms-theme-brand-v4', 'true');
      localStorage.setItem('hms-theme-dark', 'false');
      localStorage.setItem('hms-theme-hue', String(DEFAULT_HUE));
      localStorage.setItem('hms-theme-saturation', String(DEFAULT_SATURATION));
      document.documentElement.classList.remove('dark');
      return false;
    }
    const saved = localStorage.getItem('hms-theme-dark');
    return saved !== null ? saved === 'true' : false;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-brand', 'blue');
    document.documentElement.style.setProperty('--theme-hue', String(hue));
    document.documentElement.style.setProperty('--theme-saturation', `${saturation}%`);
    localStorage.setItem('hms-theme-brand', 'blue');
    localStorage.setItem('hms-theme-hue', String(hue));
    localStorage.setItem('hms-theme-saturation', String(saturation));
  }, [hue, saturation]);

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
    document.documentElement.style.backgroundColor = 'hsl(var(--background))';
    localStorage.setItem('hms-theme-dark', String(isDark));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0a1222' : HEALTHCARE_BLUE_THEME.swatch);
    }
  }, [isDark]);

  const setHue = (h: number) => setHueState(h);
  const setSaturation = (s: number) => setSaturationState(s);
  const setIsDark = (d: boolean) => setIsDarkState(d);

  const resetTheme = () => {
    setHueState(DEFAULT_HUE);
    setSaturationState(DEFAULT_SATURATION);
    setIsDarkState(false);
    document.documentElement.classList.remove('dark');
  };

  const dynamicChartColors: [string, string, string, string, string, string] = [
    `hsl(${hue}, ${saturation}%, 49%)`,
    `hsl(${hue}, ${Math.max(25, saturation - 12)}%, 64%)`,
    `hsl(${hue}, ${Math.max(20, saturation - 20)}%, 76%)`,
    '#64748B',
    '#0EA5E9',
    '#10B981',
  ];

  return (
    <ThemeContext.Provider
      value={{
        brand: 'blue',
        brandConfig: {
          ...HEALTHCARE_BLUE_THEME,
          hue,
          saturation,
          chartColors: dynamicChartColors,
        },
        hue,
        saturation,
        isDark,
        setHue,
        setSaturation,
        setIsDark,
        resetTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  return useContext(ThemeContext) || DEFAULT_THEME_CONTEXT;
};
