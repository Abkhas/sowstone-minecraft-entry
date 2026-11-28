// Checks screenshots/ against the gate's rules: 3 or 4 PNG/JPEG files, each
// at most 256 KiB, long side at most 1280 and short side at least 480.
import { readdirSync, readFileSync, statSync } from 'node:fs';

const dir = process.argv[2] ?? 'screenshots';
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
let bad = 0;
if (names.length < 3 || names.length > 4) {
  console.log(`FAIL: ${names.length} screenshots, need 3 or 4`);
  bad++;
}
for (const name of names) {
  const path = `${dir}/${name}`;
  const size = statSync(path).size;
  const buf = readFileSync(path);
  const png = buf[0] === 0x89 && buf[1] === 0x50;
  const jpg = buf[0] === 0xff && buf[1] === 0xd8;
  const dim = png ? pngSize(buf) : jpg ? jpegSize(buf) : null;
  const okName = NAME.test(name);
  const okSize = size <= 262144;
  const long = dim ? Math.max(dim.w, dim.h) : 0;
  const short = dim ? Math.min(dim.w, dim.h) : 0;
  const okDim = long <= 1280 && short >= 480;
  const ok = (png || jpg) && okName && okSize && okDim;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${png ? 'png' : jpg ? 'jpeg' : '???'} ${dim ? `${dim.w}x${dim.h}` : '?'} ${size} bytes${okName ? '' : ' bad-name'}${okSize ? '' : ' over-256KiB'}${okDim ? '' : ' bad-dimensions'}`);
}
process.exit(bad ? 1 : 0);
