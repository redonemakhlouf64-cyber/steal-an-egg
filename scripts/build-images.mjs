/**
 * Builds the optimized web assets from the archived reference originals.
 *
 * Source of truth: reference/assets/originals (verbatim downloads from the
 * public reference website, see docs/ASSET_INVENTORY.md).
 * Output: public/assets/{images,logos,icons}
 *
 * Run with: npm run assets:build
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const originals = path.join(root, 'reference/assets/originals');
const outImages = path.join(root, 'public/assets/images');
const outLogos = path.join(root, 'public/assets/logos');
const outIcons = path.join(root, 'public/assets/icons');

const catalog = JSON.parse(await fs.readFile(path.join(root, 'src/data/catalog.json'), 'utf8'));
const SIZES = [320, 640];
const LOGO_ORIGINAL = 'IMG-2939.png';

async function toWebp(source, destination, width, quality) {
  const info = await sharp(source)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality, effort: 5, alphaQuality: 95, smartSubsample: true })
    .toFile(destination);
  return info.size;
}

let total = 0;
for (const item of catalog) {
  const source = path.join(originals, item.originalFilename);
  for (const width of SIZES) {
    const destination = path.join(outImages, `${item.slug}-${width}.webp`);
    total += await toWebp(source, destination, width, width === 320 ? 78 : 84);
  }
}

// Brand cover artwork (hero logo / Open Graph image)
for (const width of SIZES) {
  const destination = path.join(outLogos, `steal-an-egg-cover-${width}.webp`);
  total += await toWebp(path.join(originals, LOGO_ORIGINAL), destination, width, width === 320 ? 82 : 86);
}

// App icons are rasterised from the vector emblem in public/assets/icons/icon.svg
const iconSvg = await fs.readFile(path.join(outIcons, 'icon.svg'));
const iconPngSizes = [
  ['favicon-32.png', 32],
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
];
for (const [name, size] of iconPngSizes) {
  await sharp(iconSvg, { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(outIcons, name));
}

console.log(
  `Built ${catalog.length} reward images at ${SIZES.join('w + ')}w, 2 logo sizes and ${iconPngSizes.length} icons ` +
    `(~${(total / 1024).toFixed(0)} KB of WebP output).`,
);
