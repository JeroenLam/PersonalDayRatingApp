// Generates the PWA icons in web/public/icons from the bundled MDI font.
// Run with: node scripts/generate-icons.cjs   (uses the Playwright Chromium)
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'web/public/icons');
const font = path.join(root, 'node_modules/@mdi/font/fonts/materialdesignicons-webfont.woff2');
const css = fs.readFileSync(path.join(root, 'node_modules/@mdi/font/css/materialdesignicons.css'), 'utf8');
const glyph = /\.mdi-notebook-heart-outline::before\s*\{\s*content:\s*"\\([0-9A-F]+)"/i.exec(css)[1];

const BG = '#3f51b5';
const FG = '#ffffff';

/** size: output px; scale: glyph size relative to the canvas; radius: corner radius (0 for maskable). */
const icons = [
  { file: 'icon-192.png', size: 192, scale: 0.62, radius: 0.22 },
  { file: 'icon-512.png', size: 512, scale: 0.62, radius: 0.22 },
  // Maskable icons must keep content inside the central 80% safe zone and fill the canvas.
  { file: 'maskable-512.png', size: 512, scale: 0.5, radius: 0 },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.62, radius: 0 },
  { file: 'favicon-32.png', size: 32, scale: 0.78, radius: 0.2 },
];

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const fontData = fs.readFileSync(font).toString('base64');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const icon of icons) {
    await page.setViewportSize({ width: icon.size, height: icon.size });
    await page.setContent(`<!doctype html><html><head><style>
      @font-face { font-family: mdi; src: url(data:font/woff2;base64,${fontData}) format('woff2'); }
      html, body { margin: 0; background: transparent; }
      div { width: ${icon.size}px; height: ${icon.size}px; display: flex; align-items: center; justify-content: center;
            background: ${BG}; border-radius: ${icon.radius * icon.size}px; }
      span { font-family: mdi; color: ${FG}; font-size: ${icon.scale * icon.size}px; line-height: 1; }
    </style></head><body><div><span>&#x${glyph};</span></div></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(outDir, icon.file), omitBackground: true });
    console.log('wrote', icon.file);
  }
  await browser.close();
})();
