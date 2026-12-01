// Scroll-through preview for og:video and og:image. Needs `npm run dev` on :5183.
// Usage: node scripts/og-video.mjs [seconds] [fps] [pEnd]. Records p 0..pEnd, then crossfades back to frame 0 so it loops. Writes public/og/preview.mp4 and public/og/cover.jpg (1200x630).
import puppeteer from 'puppeteer-core';
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const secs = parseFloat(process.argv[2] || '10'), fps = parseInt(process.argv[3] || '24', 10), pEnd = parseFloat(process.argv[4] || '0.36');
const W = 1200, H = 630, N = Math.round(secs * fps);
const tmp = 'notes/shots/og-frames', out = 'public/og';
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true }); mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', `--window-size=${W},${H}`],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
await page.goto('http://localhost:5183/?sun=7', { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 1500));
const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const ease = (x) => x * x * (3 - 2 * x);
for (let i = 0; i < N; i++) {
  const q = pEnd * ease(i / (N - 1));
  await page.evaluate((q) => window.scrollTo(0, q * (document.documentElement.scrollHeight - innerHeight)), q);
  await raf(); await raf();
  await page.screenshot({ path: `${tmp}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
}
await page.evaluate(() => window.scrollTo(0, 0)); await raf(); await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: `${out}/cover.jpg`, type: 'jpeg', quality: 88 });
await browser.close();
const X = 0.8; // loop seam: last X seconds dissolve into the first frame
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${tmp}/f%04d.jpg`,
  '-loop', '1', '-t', String(X + 0.1), '-framerate', String(fps), '-i', `${tmp}/f0000.jpg`,
  '-filter_complex', `[1:v]fps=${fps},format=yuv420p[a];[0:v]format=yuv420p[m];[m][a]xfade=transition=fade:duration=${X}:offset=${(N / fps - X).toFixed(3)},format=yuv420p[v]`,
  '-map', '[v]', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', `${out}/preview.mp4`]);
console.log(`${out}/preview.mp4 ${N} frames`);
