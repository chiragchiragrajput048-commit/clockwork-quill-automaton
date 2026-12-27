import fs from 'node:fs';
import path from 'node:path';

/**
 * Packages Vite's production dist/ output into a single self-contained HTML file
 * (`dist/clockwork-automaton-standalone.html`) that embeds all CSS and Three.js JS
 * directly inline so users can open or host a single portable HTML file anywhere.
 */
const distDir = path.resolve(process.cwd(), 'dist');
const htmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(htmlPath)) {
  console.error('dist/index.html not found — run vite build first');
  process.exit(1);
}

let html = fs.readFileSync(htmlPath, 'utf8');

// Inline stylesheet link tags pointing to ./assets/*.css
html = html.replace(
  /<link\s+[^>]*rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/gi,
  (match, href) => {
    const cleanRel = href.replace(/^\.?\//, '');
    const cssFile = path.join(distDir, cleanRel);
    if (!fs.existsSync(cssFile)) return match;
    const cssContent = fs.readFileSync(cssFile, 'utf8');
    return `<style>\n${cssContent}\n</style>`;
  }
);

// Inline module script tags pointing to ./assets/*.js
html = html.replace(
  /<script\s+[^>]*type="module"[^>]*src="([^"]+\.js)"[^>]*><\/script>/gi,
  (match, src) => {
    const cleanRel = src.replace(/^\.?\//, '');
    const jsFile = path.join(distDir, cleanRel);
    if (!fs.existsSync(jsFile)) return match;
    const jsContent = fs.readFileSync(jsFile, 'utf8').replace(/<\/script>/gi, '<\\/script>');
    return `<script type="module">\n${jsContent}\n</script>`;
  }
);

// Remove external manifest/sw assumptions from standalone file while keeping icon inline if SVG exists
const iconSvgPath = path.join(distDir, 'icon.svg');
if (fs.existsSync(iconSvgPath)) {
  const svgB64 = fs.readFileSync(iconSvgPath).toString('base64');
  html = html.replace(
    /<link\s+[^>]*rel="manifest"[^>]*>/gi,
    `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${svgB64}" />`
  );
}

const outPath = path.join(distDir, 'clockwork-automaton-standalone.html');
fs.writeFileSync(outPath, html, 'utf8');
const mb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
console.log(`Built single-file HTML bundle: ${outPath} (${mb} MB)`);
