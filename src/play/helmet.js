// The view out of the helmet: its rim over and beside the glass, and the shield itself, which stops a little short of the chin, so there is clear air under it and round its lower corners.
// The rim is drawn by rim.worker.js, once for every window size, and then only moved about.
/** In a box 1600 by 900, a little smaller than the window (FIT in rim.worker.js). OPENING: what the helmet leaves free; it runs out of the picture at the bottom. GLASS: the shield; its top and the upper part of its sides are behind the helmet. */
const OPENING = 'M-150 900C-60 790 -2 690 8 560C14 380 32 212 86 134C118 90 172 72 262 64L596 38Q622 36 640 44L672 58Q682 62 696 62H904Q918 62 928 58L960 44Q978 36 1004 38L1338 64C1428 72 1482 90 1514 134C1568 212 1586 380 1592 560C1602 690 1660 790 1750 900V1200H-150Z';
const GLASS = 'M0 -60V540C0 640 12 700 44 746C80 798 142 824 256 840C420 860 620 866 800 866C980 866 1180 860 1344 840C1458 824 1520 798 1556 746C1588 700 1600 640 1600 540V-60Z';

const TINT = `<svg viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true"><defs>
    <radialGradient id="glass" cx=".5" cy=".46" r=".62"><stop offset=".5" stop-color="#0d4a2a" stop-opacity=".05"/><stop offset=".86" stop-color="#0d4a2a" stop-opacity=".2"/><stop offset="1" stop-color="#03140b" stop-opacity=".42"/></radialGradient>
    <linearGradient id="gleam" x2="1" y2=".5"><stop offset="0" stop-color="#dcffe8" stop-opacity=".09"/><stop offset="1" stop-color="#dcffe8" stop-opacity="0"/></linearGradient></defs>
  <path d="${GLASS}" fill="url(#glass)"/><path d="M120 150C240 84 420 74 560 70L250 420C170 470 90 400 88 300C88 230 96 180 120 150Z" fill="url(#gleam)"/></svg>`;
/** An outline as 900 points, one after another. */
const points = (d) => { const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); line.setAttribute('d', d); const long = line.getTotalLength(); return Float32Array.from({ length: 1800 }, (_, i) => { const p = line.getPointAtLength(((i >> 1) / 900) * long); return i & 1 ? p.y : p.x; }); };

/** look: { wear (1 as it comes, more for a visor that has been through more), crack }. */
export function createHelmet(box) {
  let look = { wear: 1 };
  box.innerHTML = TINT; box.firstChild.classList.add('glass'); const pen = box.appendChild(document.createElement('canvas')).getContext('bitmaprenderer');
  const round = points(OPENING), brink = points(GLASS);
  const worker = new Worker(new URL('./rim.worker.js', import.meta.url), { type: 'module' }); let asked = '', since = 0;
  worker.onmessage = ({ data: { size, image } }) => { if (size !== asked) return image.close(); pen.canvas.width = image.width; pen.canvas.height = image.height; pen.transferFromImageBitmap(image); };
  worker.onerror = (e) => console.error('The helmet could not be drawn', e.message);
  addEventListener('resize', () => { since = performance.now(); });
  /** Asks for a new rim if the window has changed, and has stopped changing. The old one is stretched to fit until it comes. */
  return { set look(l) { look = l; asked = ''; }, draw() { const size = `${innerWidth}x${innerHeight}`; if (size === asked || !innerWidth || !innerHeight || performance.now() - since < 160) return; asked = size; worker.postMessage({ size, vw: innerWidth, vh: innerHeight, ratio: devicePixelRatio, opening: OPENING, round, brink, wear: look.wear, crack: !!look.crack }); } };
}
