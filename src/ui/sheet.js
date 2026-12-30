// sheet.js — op een telefoon schuift het paneel als blad over de kaart: laag, half of vol.
export function createSheet({ blad, grip, kop, app, small, onChange }) {
  let stand = 'laag', y = 0, drag = null, gesleept = -1e4;
  const hoog = () => blad.offsetHeight, laag = () => { const t = blad.querySelector('.tabs'); return t.offsetTop + t.offsetHeight; };
  const doel = s => s === 'vol' ? 0 : s === 'half' ? Math.max(0, hoog() - Math.max(laag() + 120, app.clientHeight * 0.54)) : Math.max(0, hoog() - laag());
  const zicht = () => small.matches ? hoog() - y : 0;
  function zet(v) { y = v; blad.style.setProperty('--y', v + 'px'); blad.style.setProperty('--onder', v + 'px'); app.style.setProperty('--zicht', zicht() + 'px'); }
  function place() { if (!small.matches) { app.style.removeProperty('--zicht'); return; } zet(doel(stand)); }
  function open(s, minstens) {
    const orde = { laag: 0, half: 1, vol: 2 }; if (minstens && orde[stand] >= orde[s]) s = stand; stand = s; if (!small.matches) return;
    place(); grip.setAttribute('aria-label', stand === 'vol' ? 'Paneel verkleinen' : 'Paneel vergroten'); onChange(zicht());
  }
  const start = e => { if (!small.matches || e.button) return; drag = { y0: e.clientY, y: y, t: performance.now(), vy: 0, last: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = e => { if (!drag) return; const d = e.clientY - drag.y0; if (!drag.moved && Math.abs(d) < 5) return; drag.moved = true; blad.classList.add('sleept'); const t = performance.now(); drag.vy = (e.clientY - drag.last) / Math.max(1, t - drag.t); drag.last = e.clientY; drag.t = t; zet(Math.max(0, Math.min(doel('laag'), drag.y + d))); };
  const end = () => {
    if (!drag) return; const g = drag; drag = null; blad.classList.remove('sleept');
    if (!g.moved) return; gesleept = performance.now();
    const naar = y + g.vy * 180, best = ['laag', 'half', 'vol'].sort((a, b) => Math.abs(doel(a) - naar) - Math.abs(doel(b) - naar))[0]; open(best);
  };
  for (const el of [grip, kop]) { el.addEventListener('pointerdown', start); el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
  // pas bij de klik reageren, niet al bij loslaten: anders raakt de klik wat er onder het verschoven blad ligt
  for (const el of [grip, kop]) el.addEventListener('click', () => { if (small.matches && performance.now() - gesleept > 350) open({ laag: 'half', half: 'vol', vol: 'laag' }[stand]); });
  return { open, place, zicht, stand: () => stand };
}
