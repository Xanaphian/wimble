import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

/**
 * iPhone'da oda, profil gibi pencere (modal) olarak açılan ekranlar kök görünümün üstüne çizilir.
 * Seçenek listesi, bildirim ve eşleşme kutlaması onların altında kalmasın diye en üste taşınır.
 * Katman yalnızca gerekince eklenir: pencereden önce eklenmiş bir katman da altta kalırdı.
 */
export function AboveAll({ active, children }: { active: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(active);
  useEffect(() => {
    if (active) return setShown(true);
    // Kapanış animasyonu bitene kadar durur.
    const timer = setTimeout(() => setShown(false), 300);
    return () => clearTimeout(timer);
  }, [active]);
  if (!active && !shown) return null;
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
      <View pointerEvents="box-none" style={{ flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' }}>{children}</View>
    </FullWindowOverlay>
  );
}
