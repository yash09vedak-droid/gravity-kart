// v1.79.0: looks through a finished CrazyGames build for things their rules forbid. `npm run pack` stops when this finds any.
// It reads files only; how the game looks and plays still needs their preview tool.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const BANNED = [
  [/requestFullscreen/i, 'our own fullscreen button (CrazyGames has its own)'],
  [/Add to Home Screen/, 'the "Add to Home Screen" tip'],
  [/ontouchstart|maxTouchPoints/, 'guessing a phone from touch support (use the SDK device type)'],
  [/fonts\.(googleapis|gstatic)\.com/, 'fonts loaded from Google'],
  [/onrender\.com/, 'a link to our own website or server'],
  [/pad\.html/, 'the phone controller page on our own website'],
  [/play\.google\.com|apps\.apple\.com/, 'an app store link'],
];
const ADS = [/Watch an ad/, 'an ad button (ads are off in Basic Launch, so it would do nothing)'];

export async function listFiles(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) out.push(...await listFiles(p, base)); else out.push(path.relative(base, p)); }
  return out;
}
export async function checkBuild(dir, { ads = false, server = '' } = {}) {
  const bad = [], files = await listFiles(dir); let bytes = 0;
  for (const f of files) {
    bytes += (await stat(path.join(dir, f))).size; if (!/\.(js|html|css|json)$/.test(f)) continue;
    let s = await readFile(path.join(dir, f), 'utf8');
    if (server) { if (s.includes(server + '/')) bad.push(`${f}: a link to a page on our own website`); s = s.split(server).join(''); } // v1.81.0: the address of the friends' rooms is allowed, pages there are not
    for (const [re, why] of ads ? BANNED : [...BANNED, ADS]) if (re.test(s)) bad.push(`${f}: ${why}`);
    if (f === 'index.html') {
      if (!/sdk\.crazygames\.com\/crazygames-sdk-v3\.js/.test(s)) bad.push('index.html: the CrazyGames SDK is missing');
      for (const m of s.matchAll(/<(?:script|link)[^>]+(?:src|href)="(\/[^"]*)"/g)) bad.push(`index.html: ${m[1]} is not a relative path`);
    }
  }
  if (!files.includes('index.html')) bad.push('index.html is not at the top of the folder');
  if (files.length > 1500) bad.push(`${files.length} files (limit 1,500)`);
  if (bytes > 250 * 1048576) bad.push(`${(bytes / 1048576).toFixed(0)} MB (limit 250 MB)`);
  return bad;
}
