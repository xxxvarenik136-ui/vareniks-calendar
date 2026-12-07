/* Генерирует build/icon.ico из build/icon.svg (sharp + png-to-ico) */
const sharp = require('sharp');
const pngToIco = require('png-to-ico').default;
const fs = require('fs');
const path = require('path');

(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.svg'));
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngs = [];
  for (const s of sizes) {
    pngs.push(await sharp(svg, { density: 300 }).resize(s, s).png().toBuffer());
  }
  const ico = await pngToIco(pngs);
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.ico'), ico);
  // png для трея
  fs.writeFileSync(path.join(__dirname, '..', 'electron', 'tray.png'), pngs[2]);
  console.log('icon.ico written,', ico.length, 'bytes');
})().catch(e => { console.error(e); process.exit(1); });
