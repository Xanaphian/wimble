import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { StatusBar } from '@/ui/StatusBar';
import { setScheme, type Scheme } from '@/ui/theme';
import { isDemo } from './api';
import { glassStore, themeStore } from './storage';

export const THEMES = [{ id: 'auto', label: 'Otomatik' }, { id: 'light', label: 'Açık' }, { id: 'dark', label: 'Koyu' }] as const;
export type Theme = (typeof THEMES)[number]['id'];

const Context = createContext<{ theme: Theme; scheme: Scheme; setTheme: (theme: Theme) => void; /** Deneme: düğmeler ve alt menü camdan. */ glass: boolean; setGlass: (on: boolean) => void } | null>(null);
export const useAppearance = () => useContext(Context)!;

/** Seçilen temayı uygular. "Otomatik" telefonun ayarını izler. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [theme, setTheme] = useState<Theme>('auto');
  useEffect(() => { void themeStore.get().then((saved) => { if (THEMES.some((t) => t.id === saved)) setTheme(saved as Theme); }); }, []);
  const [glass, setGlass] = useState(isDemo);
  useEffect(() => { void glassStore.get().then((saved) => { if (saved) setGlass(saved === '1'); }); }, []);
  // Önizlemede çerçevenin yanındaki tuş da aynı ayarı değiştirir.
  useEffect(() => {
    if (!isDemo || Platform.OS !== 'web') return;
    const hear = (e: MessageEvent) => { if (e.source === window.parent && typeof e.data?.glass === 'boolean') setGlass(e.data.glass); };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, []);
  useEffect(() => { if (isDemo && Platform.OS === 'web') document.documentElement.dataset.glass = String(glass); }, [glass]);
  const scheme: Scheme = theme === 'auto' ? (system === 'light' ? 'light' : 'dark') : theme;
  setScheme(scheme);
  return (
    <Context.Provider value={{ theme, scheme, setTheme: (next) => { setTheme(next); void themeStore.set(next); }, glass, setGlass: (on) => { setGlass(on); void glassStore.set(on); } }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </Context.Provider>
  );
}

/** Cam deneme görünümü açık mı? */
export const useGlass = () => useAppearance().glass;

/** Renkler çizim anında okunur; tema değişince içindekiler baştan çizilir. */
export const Repaint = ({ children }: { children: ReactNode }) => <Fragment key={useAppearance().scheme}>{children}</Fragment>;
