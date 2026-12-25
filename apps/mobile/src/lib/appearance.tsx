import { StatusBar } from 'expo-status-bar';
import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { setScheme, type Scheme } from '@/ui/theme';
import { themeStore } from './storage';

export const THEMES = [{ id: 'auto', label: 'Otomatik' }, { id: 'light', label: 'Açık' }, { id: 'dark', label: 'Koyu' }] as const;
export type Theme = (typeof THEMES)[number]['id'];

const Context = createContext<{ theme: Theme; scheme: Scheme; setTheme: (theme: Theme) => void } | null>(null);
export const useAppearance = () => useContext(Context)!;

/** Seçilen temayı uygular. "Otomatik" telefonun ayarını izler. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [theme, setTheme] = useState<Theme>('auto');
  useEffect(() => { void themeStore.get().then((saved) => { if (THEMES.some((t) => t.id === saved)) setTheme(saved as Theme); }); }, []);
  const scheme: Scheme = theme === 'auto' ? (system === 'light' ? 'light' : 'dark') : theme;
  setScheme(scheme);
  return (
    <Context.Provider value={{ theme, scheme, setTheme: (next) => { setTheme(next); void themeStore.set(next); } }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </Context.Provider>
  );
}

/** Renkler çizim anında okunur; tema değişince içindekiler baştan çizilir. */
export const Repaint = ({ children }: { children: ReactNode }) => <Fragment key={useAppearance().scheme}>{children}</Fragment>;
