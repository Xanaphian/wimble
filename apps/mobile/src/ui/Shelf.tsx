import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, ScrollView, type ScrollViewInstance } from 'react-native';
import { gutter } from './theme';

/** Yana kayan raf. Bilgisayarda fareyle tutup çekilebilir; çekerken üstüne gelinen kart açılmaz. */
export function Shelf({ gap, children }: { gap: number; children: ReactNode }) {
  const list = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const box = list.current?.getScrollableNode() as unknown as HTMLElement | undefined;
    if (!box) return;
    let from: { x: number; left: number } | null = null;
    let moved = false;
    const down = (e: PointerEvent) => { if (e.pointerType === 'mouse') { from = { x: e.clientX, left: box.scrollLeft }; moved = false; } };
    const move = (e: PointerEvent) => {
      if (!from) return;
      if (Math.abs(e.clientX - from.x) > 5) moved = true;
      if (moved) box.scrollLeft = from.left - (e.clientX - from.x);
    };
    const up = () => { from = null; };
    const click = (e: MouseEvent) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };
    box.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    box.addEventListener('click', click, true);
    return () => {
      box.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      box.removeEventListener('click', click, true);
    };
  }, []);
  return (
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap, paddingHorizontal: gutter }}>{children}</ScrollView>
  );
}
