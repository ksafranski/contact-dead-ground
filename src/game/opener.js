// The opener, once each time the page is loaded: the word over the ruins, seen in the helmet, and then the menu where it was. opener.worker.js draws the word.
const BARE = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'Tab']);

/** box: what it goes in. done(): it has been seen, or somebody pressed something. Null if there is to be none: where movement is not wanted, or the browser can't draw it. */
export function createOpener(box, done) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !HTMLCanvasElement.prototype.transferControlToOffscreen) return null;
  const layer = document.createElement('div'), canvas = document.createElement('canvas'); layer.className = 'opener'; layer.setAttribute('role', 'img'); layer.setAttribute('aria-label', 'Kontakt: Dead Ground'); layer.append(canvas); box.append(layer);
  const worker = new Worker(new URL('./opener.worker.js', import.meta.url), { type: 'module' }), size = () => ({ w: Math.round(innerWidth * devicePixelRatio), h: Math.round(innerHeight * devicePixelRatio) }), sheet = canvas.transferControlToOffscreen(); let over = false;
  const resized = () => worker.postMessage(size()), finish = () => { if (!over) done(); };
  // What is pressed to get past it does nothing else, however long it is held
  const key = (e) => { if (e.metaKey || e.ctrlKey || e.altKey || BARE.has(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) finish(); }, up = () => { if (over) { removeEventListener('keydown', held, true); removeEventListener('keyup', up, true); } }, held = (e) => { if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); } };
  worker.onmessage = finish; worker.onerror = finish; layer.onpointerdown = finish; addEventListener('keydown', key, true); addEventListener('resize', resized);
  worker.postMessage({ canvas: sheet, ...size() }, [sheet]);
  return {
    finish,
    /** Takes it away, fading. */
    close() {
      if (over) return; over = true; removeEventListener('keydown', key, true); removeEventListener('resize', resized); addEventListener('keydown', held, true); addEventListener('keyup', up, true);
      layer.style.pointerEvents = 'none'; layer.style.opacity = 0; setTimeout(() => { worker.terminate(); layer.remove(); }, 700);
    },
  };
}
