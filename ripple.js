/* Click empty space with a mouse and the page behaves like a pond seen from straight above:
   a raindrop lands, a few small rings spread and cross any others, all drawn as 1-bit dithered pixels behind the content. */
{
  const mouse = matchMedia('(hover:hover) and (pointer:fine)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const CELL = 2;
  const SOLID = 'a,button,input,textarea,label,summary,video,.strip,.tile,.receipt,.menu,.toast';
  const BAYER = Array.from({ length: 64 }, (_, i) => { // 8 x 8 ordered dither, like the artwork
    let n = 0;
    for (let b = 0, x = i & 7, y = i >> 3; b < 3; b++) n = n * 4 + (((x >> b & 1) ^ (y >> b & 1)) * 2 + (y >> b & 1));
    return 0.07 + ((n + 0.5) / 64) * 0.88;
  });
  const LIFE = 1.3, SPEED = 25, WAVE = 9, TAIL = 18, POWER = 2.3; // seconds, then cells

  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'pond';
  document.body.prepend(canvas);

  let W = 0, H = 0, high, slopeX, slopeY, image, ink, frame = 0;
  let rings = [], box;
  const size = () => {
    const w = Math.ceil(innerWidth / CELL), h = Math.ceil(innerHeight / CELL);
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;
    canvas.style.width = w * CELL + 'px'; canvas.style.height = h * CELL + 'px';
    [high, slopeX, slopeY] = [0, 0, 0].map(() => new Float32Array(w * h));
    image = ctx.createImageData(w, h); ink = new Uint32Array(image.data.buffer);
  };

  const height = new Float32Array(1024), slope = new Float32Array(1024); // one ring's profile, 4 samples per cell
  const addRing = (g, now, ox, oy) => {
    const t = (now - g.born) / 1000, age = calm.matches ? 0.7 : t, fade = 1 - t / LIFE;
    const front = 2 + SPEED * age, reach = Math.min(255, Math.ceil(front)), power = POWER * fade ** 0.8;
    for (let i = 0; i <= reach * 4; i++) {
      const d = i / 4, behind = front - d;
      const env = behind < 0 ? 0 : power * Math.min(1, behind / 2) * Math.exp(-behind / TAIL), a = (behind / WAVE) * 2 * Math.PI;
      height[i] = Math.sin(a) * env; slope[i] = Math.cos(a) * env;
    }
    const cx = g.x - ox, cy = g.y - oy, x0 = Math.max(0, Math.ceil(cx - reach)), x1 = Math.min(W - 1, Math.floor(cx + reach));
    const y0 = Math.max(0, Math.ceil(cy - reach)), y1 = Math.min(H - 1, Math.floor(cy + reach));
    box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x1), Math.max(box[3], y1)];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0, p = y * W + x0; x <= x1; x++, p++) {
        const dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= reach) continue;
        const i = (d * 4) | 0, k = d ? slope[i] / d : 0;
        high[p] += height[i]; slopeX[p] += dx * k; slopeY[p] += dy * k;
      }
    }
  };

  const draw = (now) => {
    size();
    const ox = Math.round(scrollX / CELL), oy = Math.round(scrollY / CELL);
    high.fill(0); slopeX.fill(0); slopeY.fill(0); ink.fill(0); box = [W, H, -1, -1];
    rings = rings.filter((g) => now - g.born < LIFE * 1000);
    rings.forEach((g) => addRing(g, now, ox, oy));
    for (let y = box[1]; y <= box[3]; y++) for (let x = box[0], p = y * W + x; x <= box[2]; x++, p++) {
      // crests read dark, and more so on the side facing away from a light at the top left
      const v = high[p] * 0.55 + (slopeX[p] + slopeY[p]) * 0.35;
      ink[p] = v > BAYER[(y & 7) * 8 + (x & 7)] ? 0xff000000 : 0;
    }
    ctx.putImageData(image, 0, 0);
    frame = rings.length ? requestAnimationFrame(draw) : 0;
  };

  const drop = (px, py) => {
    if (rings.length > 40) rings.shift();
    rings.push({ x: (px + scrollX) / CELL, y: (py + scrollY) / CELL, born: performance.now() });
    frame ||= requestAnimationFrame(draw);
  };

  document.addEventListener('mousedown', (e) => {
    if (e.button || !mouse.matches || e.target.closest?.(SOLID) || e.clientX >= document.documentElement.clientWidth) return;
    if (e.detail > 1) e.preventDefault(); // quick clicks should ripple, not select text
    drop(e.clientX, e.clientY);
  });
}
