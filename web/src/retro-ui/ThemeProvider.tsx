import React, { createContext, useContext, useEffect, useState } from 'react';
import './themes/crt.css';
import './themes/win98.css';
import './themes/base.css';

export type RetroTheme = 'crt' | 'win98';

interface ThemeContextValue {
  theme: RetroTheme;
  setTheme: (theme: RetroTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'crt',
  setTheme: () => {},
});

export const ThemeProvider: React.FC<{
  initialTheme?: RetroTheme;
  children: React.ReactNode;
}> = ({ initialTheme = 'crt', children }) => {
  const [theme, setTheme] = useState<RetroTheme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
