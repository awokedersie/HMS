import React, { createContext, useContext, useState, useEffect } from 'react';

interface ThemeContextType {
  hue: number;
  saturation: number;
  isDark: boolean;
  setHue: (hue: number) => void;
  setSaturation: (saturation: number) => void;
  setIsDark: (isDark: boolean) => void;
  resetTheme: () => void;
}

const DEFAULT_HUE = 221.2;
const DEFAULT_SATURATION = 83.2;

const DEFAULT_THEME_CONTEXT: ThemeContextType = {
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
    // Enterprise Healthcare Light Mode (#F4F7FA / #FFFFFF / #123B5D) as default
    const migrated = localStorage.getItem('hms-theme-enterprise-v2');
    if (!migrated) {
      localStorage.setItem('hms-theme-enterprise-v2', 'true');
      localStorage.setItem('hms-theme-dark', 'false');
      document.documentElement.classList.remove('dark');
      return false;
    }
    const saved = localStorage.getItem('hms-theme-dark');
    return saved !== null ? saved === 'true' : false;
  });

  // Apply theme configurations to document element
  useEffect(() => {
    document.documentElement.style.setProperty('--theme-hue', String(hue));
    localStorage.setItem('hms-theme-hue', String(hue));
  }, [hue]);

  useEffect(() => {
    document.documentElement.style.setProperty('--theme-saturation', `${saturation}%`);
    localStorage.setItem('hms-theme-saturation', String(saturation));
  }, [saturation]);

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
      document.documentElement.style.backgroundColor = 'hsl(var(--background))';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
      document.documentElement.style.backgroundColor = 'hsl(var(--background))';
    }
    localStorage.setItem('hms-theme-dark', String(isDark));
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

  return (
    <ThemeContext.Provider value={{ hue, saturation, isDark, setHue, setSaturation, setIsDark, resetTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  return useContext(ThemeContext) || DEFAULT_THEME_CONTEXT;
};
