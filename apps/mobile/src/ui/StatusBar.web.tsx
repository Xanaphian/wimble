import { useLayoutEffect } from 'react';

type Style = 'light' | 'dark';
const stack: { style: Style }[] = [];

/** Tarayıcıda çubuk yoktur. Son açılanın rengi sayfaya yazılır, önizlemedeki telefon çerçevesi oradan okur. */
export function StatusBar({ style }: { style: Style }) {
  useLayoutEffect(() => {
    const mine = { style };
    stack.push(mine);
    const write = () => {
      const last = stack.at(-1);
      // İlk açılan temanınkidir; alttaki çizgi hep ona uyar.
      if (last) Object.assign(document.documentElement.dataset, { bar: last.style, scheme: stack[0]!.style === 'light' ? 'dark' : 'light' });
    };
    write();
    return () => { stack.splice(stack.indexOf(mine), 1); write(); };
  }, [style]);
  return null;
}
