import sharp from 'sharp';
import { writeFile, rename, unlink } from 'node:fs/promises';

const TEAMS = [
  { code: 'ARK', slug: 'arkansas-razorbacks-logo' },
  { code: 'FLA', slug: 'florida-gators-logo' },
  { code: 'UGA', slug: 'georgia-bulldogs-logo' },
  { code: 'UK', slug: 'kentucky-wildcats-logo' },
  { code: 'LSU', slug: 'lsu-logo' },
  { code: 'MSST', slug: 'mississippi-state-bulldogs-logo' },
  { code: 'MIZ', slug: 'missouri-tigers-logo' },
  { code: 'OLE', slug: 'mississippi-rebels-logo' },
  { code: 'OU', slug: 'oklahoma-sooners-logo' },
  { code: 'SC', slug: 'south-carolina-gamecocks-logo' },
  { code: 'TENN', slug: 'tennessee-volunteers-logo' },
  { code: 'TEX', slug: 'texas-longhorns-logo' },
  { code: 'TAMU', slug: 'texas-am-aggies-logo' },
  { code: 'VAN', slug: 'vanderbilt-commodores-logo' }
];

async function findLogoUrl(slug) {
  const res = await fetch(`https://1000logos.net/${slug}/`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const html = await res.text();
  const matches = [...html.matchAll(/https:\/\/1000logos\.net\/wp-content\/uploads\/[^\s"]+\.(png|jpg|jpeg)/gi)]
    .map(m => m[0])
    .filter(u => !/-\d+x\d+\.(png|jpg|jpeg)$/i.test(u))
    .filter(u => {
      const filename = u.split('/').pop();
      return !/history|evolution|icon-\d|-\d{4}\.(png|jpg|jpeg)$/i.test(filename);
    });
  return matches.find(u => /logo/i.test(u)) || matches[0] || null;
}

async function floodFillTransparent(buffer) {
  const img = sharp(buffer).ensureAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const isWhite = (i) => data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
  const visited = new Uint8Array(width * height);
  const stack = [];
  for (let x = 0; x < width; x++) { stack.push([x, 0]); stack.push([x, height - 1]); }
  for (let y = 0; y < height; y++) { stack.push([0, y]); stack.push([width - 1, y]); }
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const idx = y * width + x;
    if (visited[idx]) continue;
    const i = idx * channels;
    if (!isWhite(i)) continue;
    visited[idx] = 1;
    data[i + 3] = 0;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return sharp(data, { raw: { width, height, channels } }).png().toBuffer();
}

async function main() {
  for (const team of TEAMS) {
    try {
      const logoUrl = await findLogoUrl(team.slug);
      if (!logoUrl) { console.log(`${team.code}: no logo URL found, skipping`); continue; }
      const imgRes = await fetch(logoUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const buffer = Buffer.from(await imgRes.arrayBuffer());
      const transparent = await floodFillTransparent(buffer);
      const outPath = `assets/logos/${team.code}.png`;
      await writeFile(outPath, transparent);
      console.log(`${team.code}: saved from ${logoUrl}`);
    } catch (err) {
      console.log(`${team.code}: failed — ${err.message}`);
    }
  }
}

main();
