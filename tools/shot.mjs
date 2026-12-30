// Maakt schermafbeeldingen van index.html. Gebruik: node tools/shot.mjs <map> [naam ...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir = '/tmp/shots', ...only] = process.argv.slice(2);
const D = [1440, 900], M = [390, 844];
export const SHOTS = {
  start: [D, ''], bedrijf: [D, 'bedrijf-h5200'], thuis: [D, 'thuis-h5200'], opwek: [D, 'opwek-tbatterij-w10000-h5200'], regio: [D, 'regio'], gemeente: [D, 'regio-g100'], expert: [D, 'expert-mbelasting-u18'], max: [D, 'bedrijf-nketen-mmax-y2031'], jaar: [D, 'opwek-mjaar'], wachtrij: [D, 'wachtrij'], wplek: [D, 'wachtrij-h5200'], wbuurt: [D, 'wachtrij-nls'], wtennet: [D, 'wachtrij-ri-nhs'], wdonker: [D, 'wachtrij-h5200', 'dark'], mwachtrij: [M, 'wachtrij'], mwplek: [M, 'wachtrij-h5200'], knelpunt: [D, 'regio-mknelpunt'], breed: [[1920, 1080], 'bedrijf-w8000-onacht-y2030'],
  donker: [D, 'bedrijf-h5200', 'dark'], laptop: [[1180, 760], 'bedrijf'], tablet: [[820, 1180], 'bedrijf-h5200'], mobiel: [M, ''], mplek: [M, 'bedrijf-h5200'], mdonker: [M, 'thuis-h5200', 'dark'], mregio: [M, 'regio'],
};
const b = await chromium.launch();
for (const [name, [size, hash, scheme = 'light']] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: 'reduce', hasTouch: size === M, isMobile: size === M }), p = await ctx.newPage(), err = [];
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => { if (m.type() === 'error') err.push(m.text()); });
  await p.goto(new URL('../index.html', import.meta.url).href + (hash ? '#' + hash : '')); await p.waitForFunction(() => document.documentElement.dataset.klaar); await p.waitForTimeout(500);
  await p.screenshot({ path: `${dir}/${name}.png` });
  const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log(name, err.length ? err : 'ok', w > 0 ? `te breed: ${w}` : ''); await ctx.close();
}
await b.close();
