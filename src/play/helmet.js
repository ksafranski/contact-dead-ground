// The inside of the helmet around the visor. The rim itself is drawn by rim.worker.js, once for every window size, and then only moved about.
/** The opening, in a box 1600 by 900. FIT: how much of the window it takes up. */
const OPENING = 'M22 440C20 300 34 178 84 106C112 66 168 46 262 38L640 20Q664 19 676 28L700 44Q708 49 722 49L878 49Q892 49 900 44L924 28Q936 19 960 20L1338 38C1432 46 1488 66 1516 106C1566 178 1580 300 1578 440C1576 590 1556 720 1500 792C1472 828 1424 846 1350 852L1090 872Q1060 874 1040 864L1000 846Q984 839 962 839L638 839Q616 839 600 846L560 864Q540 874 510 872L250 852C176 846 128 828 100 792C44 720 24 590 22 440Z';

const TINT = `<svg viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true"><defs>
    <radialGradient id="glass" cx=".5" cy=".46" r=".62"><stop offset=".62" stop-color="#0d4a2a" stop-opacity="0"/><stop offset=".9" stop-color="#0d4a2a" stop-opacity=".16"/><stop offset="1" stop-color="#03140b" stop-opacity=".4"/></radialGradient>
    <linearGradient id="gleam" x2="1" y2=".5"><stop offset="0" stop-color="#dcffe8" stop-opacity=".08"/><stop offset="1" stop-color="#dcffe8" stop-opacity="0"/></linearGradient></defs>
  <path d="${OPENING}" fill="url(#glass)"/><path d="M120 150C240 84 420 74 560 70L250 420C170 470 90 400 88 300C88 230 96 180 120 150Z" fill="url(#gleam)"/></svg>`;


/** look: { wear (1 as it comes, more for a visor that has been through more), crack }. */
export function createHelmet(box) {
  let look = { wear: 1 };
  box.innerHTML = TINT; box.firstChild.classList.add('glass'); const pen = box.appendChild(document.createElement('canvas')).getContext('bitmaprenderer');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); line.setAttribute('d', OPENING); const long = line.getTotalLength(), round = Float32Array.from({ length: 1800 }, (_, i) => { const p = line.getPointAtLength(((i >> 1) / 900) * long); return i & 1 ? p.y : p.x; });
  const worker = new Worker(new URL('./rim.worker.js', import.meta.url), { type: 'module' }); let asked = '', since = 0;
  worker.onmessage = ({ data: { size, image } }) => { if (size !== asked) return image.close(); pen.canvas.width = image.width; pen.canvas.height = image.height; pen.transferFromImageBitmap(image); };
  worker.onerror = (e) => console.error('The helmet could not be drawn', e.message);
  addEventListener('resize', () => { since = performance.now(); });
  /** Asks for a new rim if the window has changed, and has stopped changing. The old one is stretched to fit until it comes. */
  return { set look(l) { look = l; asked = ''; }, draw() { const size = `${innerWidth}x${innerHeight}`; if (size === asked || !innerWidth || !innerHeight || performance.now() - since < 160) return; asked = size; worker.postMessage({ size, vw: innerWidth, vh: innerHeight, ratio: devicePixelRatio, opening: OPENING, round, wear: look.wear, crack: !!look.crack }); } };
}
