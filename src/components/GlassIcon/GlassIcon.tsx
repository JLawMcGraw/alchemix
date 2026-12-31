import React from 'react';

import type { Glass, GlassKind } from '@/lib/glass';

/** Outline and, fainter, the level of the drink. All stand on the same line at y = 28. */
const SHAPES: Record<GlassKind, { outline: string; detail: string }> = {
  coupe: { outline: 'M5.5 7H26.5C26.5 13 22 16 16 16S5.5 13 5.5 7ZM16 16V28M10.5 28H21.5', detail: 'M6.3 10H25.7' },
  martini: { outline: 'M5 5.5H27L16 17.5ZM16 17.5V28M10.5 28H21.5', detail: 'M8.2 9H23.8' },
  'nick-and-nora': { outline: 'M9.5 5H22.5C23 12.5 20.5 16.5 16 16.5S9 12.5 9.5 5ZM16 16.5V28M11 28H21', detail: 'M9.5 8.5H22.5' },
  flute: { outline: 'M12.5 3H19.5C20.4 12 19.5 19.5 16 19.5S11.6 12 12.5 3ZM16 19.5V28M11.5 28H20.5', detail: 'M12.2 7H19.8' },
  wine: { outline: 'M10 4.5H22C24.2 12 21.8 17.5 16 17.5S7.8 12 10 4.5ZM16 17.5V28M10.5 28H21.5', detail: 'M8.9 10.5H23.1' },
  sour: { outline: 'M11 5H21L20.2 14C19.9 17.5 18.5 19 16 19S12.1 17.5 11.8 14ZM16 19V28M11.5 28H20.5', detail: 'M11.3 8.5H20.7' },
  rocks: { outline: 'M6.5 12H25.5L24 28H8Z', detail: 'M7 16.5H25' },
  highball: { outline: 'M10 4H22L21 28H11Z', detail: 'M10.2 8.5H21.8' },
  pilsner: { outline: 'M9.5 3H22.5L18.3 24H13.7ZM13.7 24L11.5 28H20.5L18.3 24', detail: 'M10.4 7.5H21.6' },
  hurricane: {
    outline: 'M10 3H22C22 8 19.3 9.5 19.6 12.5C22.5 17 21 23.5 16 23.5S9.5 17 12.4 12.5C12.7 9.5 10 8 10 3ZM16 23.5V28M11 28H21',
    detail: 'M10.6 6.5H21.4',
  },
  snifter: { outline: 'M11.5 6H20.5C26 12.5 25.5 22 16 22S6 12.5 11.5 6ZM16 22V28M10.5 28H21.5', detail: 'M7.7 14.5H24.3' },
  julep: { outline: 'M8.5 7H23.5L21.5 28H10.5Z', detail: 'M8.8 10H23.2M10.7 25H21.3' },
  mug: { outline: 'M7 8H21V28H7ZM21 12H22.5A3.5 3.5 0 0 1 26 15.5V19.5A3.5 3.5 0 0 1 22.5 23H21', detail: 'M7 12H21' },
  tiki: {
    outline: 'M9 4H23C24.3 12 24.3 20 22.5 28H9.5C7.7 20 7.7 12 9 4Z',
    detail: 'M8.5 8H23.5M11.5 12.5L14.5 14M20.5 12.5L17.5 14M12 19H20V23H12ZM16 19V23',
  },
  cup: { outline: 'M6 11H22C22 20 19 25 14 25S6 20 6 11ZM21.6 14H23.5A3 3 0 0 1 23.5 20H20.3M10 28H18M14 25V28', detail: 'M6.3 14.5H21.7' },
  bowl: { outline: 'M4 11H28C28 19 23.5 23.5 16 23.5S4 19 4 11ZM13 23.3L11 28H21L19 23.3', detail: 'M4.6 15H27.4' },
  pineapple: {
    outline: 'M9 15C9 12.5 12 11.5 16 11.5S23 12.5 23 15V22C23 26 20 28 16 28S9 26 9 22ZM16 11.5V3M16 11.5C15.5 8 13.5 6 11 5M16 11.5C16.5 8 18.5 6 21 5',
    detail: 'M9 18L18.5 27.5M12.5 12.5L23 22M23 18L13.5 27.5M19.5 12.5L9 22',
  },
  coconut: { outline: 'M5.5 13H26.5C26.5 22 22 28 16 28S5.5 22 5.5 13ZM17 13L20.5 3.5', detail: 'M6.2 17H25.8' },
};

interface GlassIconProps {
  glass: Glass;
  size?: number;
  className?: string;
}

/** A small line drawing of the glass a drink is served in, in the style of the molecule */
export function GlassIcon({ glass, size = 28, className }: GlassIconProps) {
  const { outline, detail } = SHAPES[glass.kind];
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={glass.label}
    >
      <title>{glass.label}</title>
      <path d={outline} />
      <path d={detail} opacity={0.45} />
    </svg>
  );
}
