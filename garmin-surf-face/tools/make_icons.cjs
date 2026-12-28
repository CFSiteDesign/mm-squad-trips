// Render the face's icons to PNG at exact pixel sizes for each screen.
// Run from garmin-surf-face/:  node tools/make_icons.cjs   (needs Playwright + Chromium)
// The SVG paths are the same as in mockup/index.html. Each icon is drawn in a
// box of w x h units on the 390 grid, with 2 units of margin on the left, top and
// right and 4 below, so the code places it at (x - 2s, baseline - h*s - 2s).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ACC = '#2bd9ea', W = '#ffffff', G = '#9aa6ab';
const ico = {
  up:(c)=>`<path d="M13 0 L26 17 L0 17 Z" fill="${c}"/><path d="M0 26 q6.5 -6 13 0 t13 0" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>`,
  down:(c)=>`<path d="M0 0 L26 0 L13 17 Z" fill="${c}"/><path d="M0 26 q6.5 -6 13 0 t13 0" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>`,
  steps:(c)=>`<path d="M1 16 L1 9 Q1 6.5 3.4 6.5 L7.2 6.5 L9.4 2.6 L12.6 2.6 Q13.6 7.4 18 9.2 Q21 10.4 21 13 L21 16 Z" fill="${c}"/>`,
  heart:(c)=>`<path d="M9 16 L1.6 8.6 A4.3 4.3 0 0 1 9 2.9 A4.3 4.3 0 0 1 16.4 8.6 Z" fill="${c}"/>`,
  flame:(c)=>`<path d="M8.6 0 C9.2 3.6 13.8 6.4 14.6 10.6 C15.4 15 12.2 18.6 7.6 18.6 C3 18.6 0.2 15.4 0.9 11.4 C1.4 8.6 3.2 7.2 4 4.6 C5.3 6.2 5.8 7.8 5.4 9.6 C7.8 7.6 9.2 4.4 8.6 0 Z" fill="${c}"/><path d="M7.8 10 C8.8 11.8 10.4 12.8 10.4 14.8 A2.8 2.8 0 0 1 4.8 14.8 C4.8 13.2 6.6 12.2 7.8 10 Z" fill="#000"/>`,
  sun:(c)=>`<g stroke="${c}" stroke-width="2" stroke-linecap="round" fill="none"><path d="M1 16 H27"/><path d="M7.5 16 A6.5 6.5 0 0 1 20.5 16 Z" fill="${c}" stroke="none"/><path d="M2.6 10.6 L5 11.8 M25.4 10.6 L23 11.8 M6.6 4.8 L8.3 6.6 M21.4 4.8 L19.7 6.6 M14 0.8 V3.6"/></g>`,
  phoneOff:(c)=>`<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="1.5" width="10" height="16" rx="2.2"/><path d="M7.5 14.2 L10.5 14.2"/><path d="M1 1 L17 18.5" stroke="#000" stroke-width="5"/><path d="M1 1 L17 18.5"/></g>`,
};
// resource id, icon, colour, box w, box h
const ICONS = [
  ['TideUp', 'up', W, 26, 28], ['TideDown', 'down', W, 26, 28],
  ['AodUp', 'up', G, 26, 24], ['AodDown', 'down', G, 26, 24],
  ['Heart', 'heart', ACC, 18, 17], ['Flame', 'flame', ACC, 16, 19],
  ['Sun', 'sun', ACC, 28, 17], ['PhoneOff', 'phoneOff', W, 18, 18],
  ['StepsFlat', 'steps', ACC, 22, 16],   // turned sideways by make_assets.py
];
const RES = {416: 'resources-instinct3amoled50mm', 390: 'resources-instinct3amoled45mm'};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [width, res] of Object.entries(RES)) {
    const s = width / 390;
    const dir = path.join('face', res, 'drawables');
    fs.mkdirSync(dir, { recursive: true });
    for (const [id, name, colour, w, h] of ICONS) {
      const pw = Math.ceil((w + 4) * s), ph = Math.ceil((h + 6) * s);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="-2 -2 ${pw / s} ${ph / s}">${ico[name](colour)}</svg>`;
      await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
      await page.locator('svg').screenshot({ path: path.join(dir, `icon_${id.toLowerCase()}.png`), omitBackground: true });
    }
  }
  await browser.close();
  console.log('icons done');
})();
