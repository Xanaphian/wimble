import type { ReactNode } from 'react';

/** iPhone dışında kök bileşenin sonunda çizilen zaten her şeyin üstündedir. */
export const AboveAll = ({ children }: { active: boolean; children: ReactNode }) => children;
