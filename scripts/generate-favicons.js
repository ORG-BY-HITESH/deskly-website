#!/usr/bin/env node
/**
 * generate-favicons.js (npm run generate:favicons)
 *
 * Makes the website's icons from brand/deskly-icon.svg, Deskly's app icon: the
 * phoenix leaf in white on an Ultramarine (#3B3FF5) tile. It's a copy of
 * brand/phoenix-leaf/icon.svg in the app's repository; copy it here again if the
 * app icon changes, then run this.
 *
 * Output → public/
 *   favicon.ico                16, 32 and 48 px (PNG images inside an .ico)
 *   favicon-32x32.png
 *   apple-touch-icon.png       180 px, square (iOS rounds the corners itself)
 *   android-chrome-192x192.png, android-chrome-512x512.png (site.webmanifest)
 *   assets/icon.svg            the logo in the header, the footer and the sign-in pages
 *
 * The social preview image (public/og-logo.png and its copy og-image.png,
 * 1200 × 630) is scripts/og-image.html rendered at that size in Chrome, with the
 * site running so its font loads.
 */

const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public');
const SOURCE = path.join(ROOT, 'brand', 'deskly-icon.svg');
const BLUE = '#3B3FF5';

const svg = fs.readFileSync(SOURCE, 'utf8');
const paths = [...svg.matchAll(/<path\b[^>]*\/>/g)].map((m) => m[0]);
if (paths.length !== 2) throw new Error(`Expected 2 paths (tile, leaf) in ${SOURCE}, found ${paths.length}`);
const [, leaf] = paths;

/** The icon as it is: the leaf on the rounded tile, transparent corners. */
const tileSvg = svg.replace(/<!--[\s\S]*?-->\s*/g, '');

/**
 * The same drawing with whole-number coordinates for the logo pages load: a
 * third smaller, and the difference (under a thousandth of the icon's width)
 * can't be seen at the sizes the site shows it.
 */
const compactSvg = tileSvg
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/ d="([^"]+)"/g, (m, d) => ` d="${d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n))))
        .replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').replace(/ ?([MLCZHVQSTA]) ?/gi, '$1')}"`)
    .replace(/\s+width="2048" height="2048"/, '');

/** The leaf on a full square of blue, for iOS (it rounds the corners itself). */
const squareSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2048 2048"><rect width="2048" height="2048" fill="${BLUE}"/>${leaf}</svg>`;

const png = (source, size) => sharp(Buffer.from(source), { density: 72 * (size / 2048) * 8 })
    .resize(size, size)
    .png({ compressionLevel: 9, palette: size <= 64 })
    .toBuffer();

/** An .ico holding PNG images (supported by every browser, and Windows since Vista). */
function ico(images) {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    let offset = 6 + 16 * images.length;
    const entries = images.map(({ size, data }) => {
        const e = Buffer.alloc(16);
        e.writeUInt8(size >= 256 ? 0 : size, 0);
        e.writeUInt8(size >= 256 ? 0 : size, 1);
        e.writeUInt8(0, 2);
        e.writeUInt8(0, 3);
        e.writeUInt16LE(1, 4);
        e.writeUInt16LE(32, 6);
        e.writeUInt32LE(data.length, 8);
        e.writeUInt32LE(offset, 12);
        offset += data.length;
        return e;
    });
    return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

async function write(rel, data) {
    const file = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    console.log(`  ✓ ${rel} (${Math.round(data.length / 102.4) / 10} KB)`);
}

(async () => {
    await write('assets/icon.svg', Buffer.from(compactSvg));
    await write('favicon.ico', ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(tileSvg, size) })))));
    await write('favicon-32x32.png', await png(tileSvg, 32));
    await write('apple-touch-icon.png', await png(squareSvg, 180));
    await write('android-chrome-192x192.png', await png(tileSvg, 192));
    await write('android-chrome-512x512.png', await png(tileSvg, 512));
    console.log('\nIcons written to public/.');
})().catch((err) => { console.error(err); process.exit(1); });
