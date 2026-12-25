// Deneme hesapları için çizilmiş portreler. Gerçek kişilerin fotoğrafı kullanılmaz.

export type Look = {
  skin: string; hair: string; style: 'long' | 'bob' | 'bun' | 'curly' | 'short' | 'fade' | 'wavy' | 'scarf';
  top: string; collar?: 'crew' | 'shirt' | 'turtle'; bg: [string, string, string];
  scene: 'sun' | 'window' | 'arch' | 'waves' | 'plants' | 'tiles';
  beard?: boolean; glasses?: boolean; earrings?: string; tilt?: number;
};

const shade = (hex: string, by: number) =>
  '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by))).toString(16).padStart(2, '0')).join('');

function scenery({ scene, bg: [base, mid, pop] }: Look): string {
  const art = {
    sun: `<circle cx="640" cy="330" r="250" fill="${pop}"/><path d="M0 820 Q250 700 520 790 T900 740 V1200 H0Z" fill="${mid}"/>`,
    window: `<rect x="90" y="110" width="720" height="760" rx="24" fill="${mid}"/><path d="M450 110V870M90 480H810" stroke="${base}" stroke-width="26"/><circle cx="640" cy="290" r="86" fill="${pop}"/>`,
    arch: `<path d="M150 1200V520a300 300 0 0 1 600 0V1200Z" fill="${mid}"/><path d="M230 1200V530a220 220 0 0 1 440 0V1200Z" fill="${pop}"/>`,
    waves: [0, 1, 2, 3, 4].map((i) => `<path d="M-60 ${220 + i * 170} q120 -90 240 0 t240 0 t240 0 t240 0 t240 0" fill="none" stroke="${i % 2 ? pop : mid}" stroke-width="58"/>`).join(''),
    plants: `<rect y="800" width="900" height="400" fill="${mid}"/>` + [[120, -24], [210, 8], [720, -10], [810, 22]].map(([x, r]) =>
      `<g transform="translate(${x} 860) rotate(${r})"><path d="M0 0C-110 -210 -70 -470 0 -640C70 -470 110 -210 0 0Z" fill="${pop}"/><path d="M0 0V-560" stroke="${mid}" stroke-width="9"/></g>`).join(''),
    tiles: Array.from({ length: 48 }, (_, i) => {
      const [x, y] = [(i % 6) * 150, Math.floor(i / 6) * 150];
      return i % 2 === Math.floor(i / 6) % 2 ? `<path d="M${x} ${y}h150a150 150 0 0 1 -150 150Z" fill="${mid}"/>` : `<circle cx="${x + 75}" cy="${y + 75}" r="34" fill="${pop}"/>`;
    }).join(''),
  }[scene];
  return `<rect width="900" height="1200" fill="${base}"/>${art}`;
}

function hairBack({ style, hair }: Look): string {
  const dark = shade(hair, 0.78);
  switch (style) {
    case 'long': return `<path d="M262 520C240 250 350 190 450 190S660 250 638 520C640 700 690 830 670 960H230C210 830 260 700 262 520Z" fill="${dark}"/>`;
    case 'wavy': return `<path d="M258 500C230 250 350 180 450 180S670 250 642 500C700 580 640 640 690 730S640 880 610 900H290C260 880 160 820 210 730S200 580 258 500Z" fill="${dark}"/>`;
    case 'bob': return `<path d="M250 520C230 260 340 190 450 190S670 260 650 520V700Q650 740 600 740H300Q250 740 250 700Z" fill="${dark}"/>`;
    case 'bun': return `<circle cx="450" cy="175" r="92" fill="${dark}"/><path d="M276 520C250 270 350 215 450 215S650 270 624 520Z" fill="${dark}"/>`;
    case 'curly': return [[290, 360, 105], [340, 260, 110], [450, 215, 120], [560, 260, 110], [610, 360, 105], [270, 480, 95], [630, 480, 95], [285, 590, 80], [615, 590, 80]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${dark}"/>`).join('');
    default: return '';
  }
}

function hairFront({ style, hair }: Look): string {
  switch (style) {
    case 'long': return `<path d="M284 500C270 290 360 226 450 226S630 290 616 500C600 420 560 360 470 330C430 390 330 410 284 500Z" fill="${hair}"/>`;
    case 'wavy': return `<path d="M280 510C262 290 350 222 450 222S638 290 620 510C616 430 570 390 540 330C470 400 320 390 280 510Z" fill="${hair}"/>`;
    case 'bob': return `<path d="M278 520C262 290 350 226 450 226S638 290 622 520C616 470 610 430 600 400H300C290 430 284 470 278 520Z" fill="${hair}"/>`;
    case 'bun': return `<path d="M284 490C270 300 360 232 450 232S630 300 616 490C590 390 530 340 450 340S310 390 284 490Z" fill="${hair}"/>`;
    case 'curly': return [[330, 350, 62], [400, 305, 66], [480, 300, 66], [560, 340, 62]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${hair}"/>`).join('');
    case 'short': return `<path d="M280 480C250 300 320 200 470 200C600 200 650 290 620 480C610 420 600 390 580 360C500 370 420 350 370 320C340 370 300 400 280 480Z" fill="${hair}"/>`;
    case 'fade': return `<path d="M288 450C270 290 350 214 450 214S630 290 612 450C604 400 590 370 570 345H330C310 370 296 400 288 450Z" fill="${hair}"/>`;
    case 'scarf': return `<path d="M250 560C210 270 340 180 450 180S690 270 650 560C660 760 760 860 740 1000H160C140 860 240 760 250 560ZM450 300C350 300 306 390 306 500C306 640 370 730 450 730S594 640 594 500C594 390 550 300 450 300Z" fill-rule="evenodd" fill="${hair}"/><path d="M300 700Q450 860 640 690" fill="none" stroke="${shade(hair, 0.85)}" stroke-width="14"/>`;
  }
}

export function portrait(look: Look, zoom = 1): string {
  const { skin, hair, top, beard, glasses, earrings, collar = 'crew', style, tilt = 0 } = look;
  const [low, ink] = [shade(skin, 0.86), '#2a0a18'];
  const body = `<path d="M90 1200C100 960 220 880 370 850H530C680 880 800 960 810 1200Z" fill="${top}"/>`;
  const neck = `<path d="M378 680V850Q450 930 522 850V680Z" fill="${low}"/>`;
  const necks = {
    crew: `<path d="M362 850Q450 960 538 850" fill="none" stroke="${shade(top, 0.82)}" stroke-width="20"/>`,
    shirt: `<path d="M362 838L450 960L320 990ZM538 838L450 960L580 990Z" fill="${shade(top, 1.14)}"/><path d="M450 960V1200" stroke="${shade(top, 0.82)}" stroke-width="8"/>`,
    turtle: `<path d="M366 780H534V880Q450 930 366 880Z" fill="${shade(top, 0.88)}"/>`,
  }[collar];
  const ears = style === 'scarf' ? '' : `<circle cx="288" cy="520" r="36" fill="${low}"/><circle cx="612" cy="520" r="36" fill="${low}"/>`;
  const face = `<path d="M290 470C290 330 360 270 450 270S610 330 610 470C610 640 540 740 450 740S290 640 290 470Z" fill="${skin}"/>`;
  const beardArt = beard ? `<path d="M290 500C292 660 360 752 450 752S608 660 610 500C596 580 560 606 530 600Q450 572 370 600C340 606 304 580 290 500ZM404 640Q450 672 496 640Q450 622 404 640Z" fill-rule="evenodd" fill="${hair}"/>` : '';
  const features = `
    <g fill="none" stroke="${ink}" stroke-linecap="round">
      <path d="M340 446q36 -22 70 -4M490 442q36 -18 70 4" stroke="${shade(hair, 0.7)}" stroke-width="13"/>
      <path d="M452 500q-22 56 4 62" stroke="${shade(skin, 0.7)}" stroke-width="9"/>
      <path d="M402 636Q450 684 498 636" stroke-width="10"/>
    </g>
    <circle cx="378" cy="500" r="13" fill="${ink}"/><circle cx="524" cy="500" r="13" fill="${ink}"/>
    <circle cx="346" cy="580" r="34" fill="#e8527a" opacity=".22"/><circle cx="554" cy="580" r="34" fill="#e8527a" opacity=".22"/>`;
  const specs = glasses ? `<g fill="#ffffff22" stroke="${ink}" stroke-width="10"><circle cx="376" cy="502" r="56"/><circle cx="526" cy="502" r="56"/><path d="M432 496q19 -14 38 0" fill="none"/></g>` : '';
  const drops = earrings ? `<circle cx="284" cy="578" r="17" fill="${earrings}"/><circle cx="616" cy="578" r="17" fill="${earrings}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200">${scenery(look)}
    <g transform="translate(450 1200) scale(${1.12 * zoom}) translate(-450 -1200)">
      ${style === 'scarf' ? '' : hairBack(look)}${body}${neck}${necks}
      <g transform="rotate(${tilt} 450 760)">${ears}${face}${beardArt}${features}${hairFront(look)}${specs}${drops}</g>
    </g></svg>`;
}
