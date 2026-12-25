// Naphian cam: ince ışıklı kenar, yumuşak gölge, Chromium'da kenarlarda arkayı büken, renkleri hafifçe ayıran mercek.
import { useLayoutEffect, useRef, type CSSProperties } from 'react';

const css = `
:root{--g-top:rgba(255,255,255,.10);--g-bot:rgba(255,255,255,.035);
 --g-rim-a:rgba(255,255,255,.95);--g-rim-b:rgba(255,255,255,.24);--g-rim-c:rgba(255,255,255,.1);--g-rim-d:rgba(255,255,255,.62);
 --g-in:inset 0 1px 1px -.5px rgba(255,255,255,.4),inset 0 0 14px -3px rgba(255,255,255,.3),inset 0 -10px 14px -10px rgba(255,255,255,.32);
 --g-sh:0 1px 2px rgba(0,0,0,.22),0 10px 26px -8px rgba(0,0,0,.45);--g-hair:rgba(0,0,0,.18);--g-fx:blur(5px) saturate(1.3)}
:root[data-scheme=light]{--g-top:rgba(255,255,255,.44);--g-bot:rgba(255,255,255,.16);
 --g-rim-a:#fff;--g-rim-b:rgba(255,255,255,.7);--g-rim-c:rgba(255,255,255,.45);--g-rim-d:#fff;
 --g-in:inset 0 0 14px -2px rgba(255,255,255,.85),inset 0 -10px 14px -10px #fff,inset 0 -1px 2px -1px rgba(40,40,90,.28);
 --g-sh:0 1px 2px rgba(40,40,80,.08),0 12px 32px -12px rgba(60,50,110,.4);--g-hair:rgba(40,40,80,.16);--g-fx:blur(5px) saturate(1.2)}
.gl{position:absolute;inset:0;z-index:-1;isolation:isolate;pointer-events:none;box-shadow:0 0 0 .5px var(--g-hair),var(--g-sh)}
.gl>.lz{position:absolute;inset:0;border-radius:inherit;z-index:-2;box-shadow:var(--g-in);
 background:linear-gradient(180deg,var(--g-top),var(--g-bot)),var(--tint);-webkit-backdrop-filter:var(--g-fx);backdrop-filter:var(--g-fx)}
.gl.tinted>.lz{background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.03)),var(--tint)}
.gl.lens>.lz{backdrop-filter:var(--lens) saturate(1.3)}
.gl.frost>.lz{-webkit-backdrop-filter:blur(16px) saturate(1.6);backdrop-filter:blur(16px) saturate(1.6)}
.gl::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.25px;z-index:-1;
 background:linear-gradient(to bottom right,var(--g-rim-a) 0%,var(--g-rim-b) 28%,var(--g-rim-c) 55%,var(--g-rim-d) 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.gl::after{content:"";position:absolute;inset:0;border-radius:inherit;z-index:-1;opacity:0;
 background:radial-gradient(90% 90% at var(--mx,50%) var(--my,50%),rgba(255,255,255,.3),transparent 70%);transition:opacity .4s cubic-bezier(.2,.8,.2,1)}
[role=button]:active .gl::after{opacity:1;transition:opacity .06s}
@media (prefers-reduced-motion:reduce){.gl::after{transition:none}}`;

const made = new Set<string>();
let defs: SVGSVGElement | undefined;
let ready = false;
/** Yalnızca Chromium arka plana SVG süzgeci uygular; ötekilerde düz bulanıklık kalır. */
const lensWorks = typeof navigator !== 'undefined' && 'userAgentData' in navigator;

function setUp() {
  if (ready) return;
  ready = true;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  document.addEventListener('pointerdown', (e) => {
    const box = (e.target as Element).closest?.('[role=button]')?.querySelector<HTMLElement>('.gl');
    if (!box) return;
    const r = box.getBoundingClientRect();
    box.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    box.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
  }, true);
}

/** Her noktanın kenara uzaklığına göre ne kadar kayacağını yazan resim. */
function lensMap(w: number, h: number, r: number, rim: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const px = i + 0.5 - w / 2;
    const py = j + 0.5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - r);
    const qy = Math.abs(py) - (h / 2 - r);
    let edge: number, nx = 0, ny = 0;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); edge = r - l; nx = qx / l; ny = qy / l; }
    else if (qx > qy) { edge = r - qx; nx = 1; }
    else { edge = r - qy; ny = 1; }
    const t = edge > -1 && edge < rim ? 1 - Math.max(0, edge) / rim : 0;
    const m = t * t * t * 0.6 + t * t * 0.4;
    image.data.set([Math.round(128 - 127 * nx * (Math.sign(px) || 1) * m), Math.round(128 - 127 * ny * (Math.sign(py) || 1) * m), 128, 255], (j * w + i) * 4);
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

function lens(w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2);
  const id = `lz${w}x${h}r${Math.round(r)}`;
  if (!made.has(id)) {
    made.add(id);
    if (!defs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      defs.setAttribute('width', '0');
      defs.setAttribute('height', '0');
      defs.style.position = 'absolute';
      document.body.appendChild(defs);
    }
    const rim = Math.min(20, Math.max(9, h * 0.36));
    defs.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="1.3" edgeMode="duplicate" result="b"/>
      <feImage href="${lensMap(w, h, r, rim)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>
      ${[['r', 2.5, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0'], ['g', 2.3, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0'], ['v', 2.1, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0']].map(([id, k, only]) => `<feDisplacementMap in="b" in2="m" scale="${Math.round(rim * +k!)}" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="d" values="${only}" result="${id}"/>`).join('')}
      <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="v" mode="screen"/></filter>`);
  }
  return `url(#${id})`;
}

export function Glass({ radius, tint, frost }: { radius: number; tint?: string; frost?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  setUp();
  useLayoutEffect(() => {
    const el = box.current!;
    if (!lensWorks || frost) return;
    const fit = () => {
      if (!el.offsetWidth || !el.offsetHeight) return;
      el.style.setProperty('--lens', lens(el.offsetWidth, el.offsetHeight, radius));
      el.classList.add('lens');
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [radius, frost]);
  // Sınıf adı React'te sabit değil: mercek kurulunca `lens` eklenir, `tinted` değişince yeniden kurulur.
  return <div key={tint ? 'tinted' : 'clear'} ref={box} className={`gl${tint ? ' tinted' : ''}${frost ? ' frost' : ''}`} style={{ borderRadius: radius, '--tint': tint ?? 'transparent' } as CSSProperties}><b className="lz" /></div>;
}

export const DomeBlur = ({ top, r, width, height }: { top: number; r: number; width: number; height: number }) => (
  <div style={{ position: 'absolute', left: 0, bottom: 0, width, height, overflow: 'hidden', pointerEvents: 'none' }}>
    <div style={{ position: 'absolute', left: width / 2 - r, top, width: r * 2, height: r * 2, borderRadius: '50%', backdropFilter: 'blur(10px) saturate(1.5)', WebkitBackdropFilter: 'blur(10px) saturate(1.5)' }} />
  </div>
);
export const canBlur = true;
