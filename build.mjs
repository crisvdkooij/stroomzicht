// Bouwt alles tot losse bestanden zonder externe verzoeken.
//   index.html  het prototype als zelfstandige pagina: hetzelfde bestand gaat naar GitHub Pages en het artifact
//   film.html   de kijkpagina van de promofilm, voor dezelfde website als index.html
import fs from 'node:fs';
import { createRequire } from 'node:module';
import esbuild from 'esbuild';

const url = f => new URL(f, import.meta.url), rd = f => fs.readFileSync(url(f), 'utf8'), wr = (f, s) => fs.writeFileSync(url(f), s);
const require = createRequire(import.meta.url);
const doc = (head, body) => `<!doctype html>\n<html lang="nl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}</head>\n<body>\n${body}</body>\n</html>\n`;

// lettertypen als data-URI, alleen het Latijnse deel
const font = (fam, wght, file) => `@font-face{font-family:"${fam}";font-style:normal;font-weight:${wght};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(require.resolve(file)).toString('base64')}) format("woff2")}`;
const fonts = [
  font('Barlow Semi Condensed', 600, '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2'),
  font('Barlow Semi Condensed', 700, '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2'),
  font('Inter Variable', '100 900', '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
].join('\n');

const js = (await esbuild.build({ entryPoints: [url('src/app.js').pathname], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' })).outputFiles[0].text;
const css = (await esbuild.transform(rd('src/style.css'), { loader: 'css', minify: true })).code;
// "</script" in de data of code zou de pagina afbreken
const page = rd('src/page.html').replace('/*__CSS__*/', () => fonts + '\n' + css).replace('/*__JS__*/', () => js.replace(/<\/(script)/gi, '<\\/$1'));
const [head, body] = page.split('<!--body-->\n');
wr('index.html', doc(head, body));

// filmpagina: dezelfde bron als het artifact, met paden voor de website
const film = rd('promo/pagina.html')
  .replace('src="capaciteitskaart-promo.mp4"', 'src="promo/capaciteitskaart-promo.mp4"')
  .replace('poster="poster.jpg"', 'poster="promo/poster.jpg"')
  .replace(/href="https:\/\/claude\.ai\/artifact\/[^"]+"/, 'href="./"');
const cut = film.indexOf('</style>') + '</style>'.length;
wr('film.html', doc('<style>body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>\n' + film.slice(0, cut) + '\n', film.slice(cut)));
console.log(`index.html ${(fs.statSync(url('index.html')).size / 1024).toFixed(0)} kB`);
