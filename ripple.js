/* Click empty space with a mouse and the page behaves like a pond seen from straight above:
   droplets fly out, rings spread and cross each other, all drawn as 1-bit dithered pixels behind the content. */
{
  const mouse = matchMedia('(hover:hover) and (pointer:fine)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const CELL = 2;
  const SOLID = 'a,button,input,textarea,label,summary,video,.strip,.tile,.receipt,.menu,.toast';
  const BAYER = Array.from({ length: 64 }, (_, i) => { // 8 x 8 ordered dither, like the artwork
    let n = 0;
    for (let b = 0, x = i & 7, y = i >> 3; b < 3; b++) n = n * 4 + (((x >> b & 1) ^ (y >> b & 1)) * 2 + (y >> b & 1));
    return 0.07 + ((n + 0.5) / 64) * 0.88;
  });
  const SPLASH = { life: 3.2, speed: 66, wave: 21, tail: 62, power: 1.75 }, DROP = { life: 1.3, speed: 36, wave: 10, tail: 16, power: 1.1 };

  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'pond';
  document.body.prepend(canvas);

  let W = 0, H = 0, high, slopeX, slopeY, image, ink, frame = 0;
  let rings = [], drops = [], box;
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
    const t = (now - g.born) / 1000, age = calm.matches ? 0.9 : t, fade = 1 - t / g.life;
    const front = 2 + g.speed * age, reach = Math.min(255, Math.ceil(front)), power = g.power * fade ** 1.1;
    for (let i = 0; i <= reach * 4; i++) {
      const d = i / 4, behind = front - d;
      const env = behind < 0 ? 0 : power * Math.min(1, behind / 5) * Math.exp(-behind / g.tail) / (1 + d / 260), a = (behind / g.wave) * 2 * Math.PI;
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
    drops = drops.filter((d) => {
      if (now < d.born + d.air) return true;
      rings.push({ ...DROP, power: DROP.power * d.size / 4, x: d.x + d.dx, y: d.y + d.dy, born: now });
      return false;
    });
    rings = rings.filter((g) => now - g.born < g.life * 1000);
    rings.forEach((g) => addRing(g, now, ox, oy));
    for (let y = box[1]; y <= box[3]; y++) for (let x = box[0], p = y * W + x; x <= box[2]; x++, p++) {
      // crests read dark, and more so on the side facing away from a light at the top left
      const v = high[p] * 0.55 + (slopeX[p] + slopeY[p]) * 0.35;
      ink[p] = v > BAYER[(y & 7) * 8 + (x & 7)] ? 0xff000000 : 0;
    }
    drops.forEach((d) => { // nearer the eye at the top of the arc, so bigger
      const k = (now - d.born) / d.air, s = Math.round(1 + d.size * Math.sin(k * Math.PI)), cx = Math.round(d.x + d.dx * k - ox - s / 2), cy = Math.round(d.y + d.dy * k - oy - s / 2);
      for (let y = Math.max(0, cy); y < Math.min(H, cy + s); y++) for (let x = Math.max(0, cx); x < Math.min(W, cx + s); x++) {
        const corner = s > 2 && (x === cx || x === cx + s - 1) && (y === cy || y === cy + s - 1);
        if (!corner) ink[y * W + x] = 0xff000000;
      }
    });
    ctx.putImageData(image, 0, 0);
    frame = rings.length || drops.length ? requestAnimationFrame(draw) : 0;
  };

  const splash = (px, py) => {
    const x = (px + scrollX) / CELL, y = (py + scrollY) / CELL, born = performance.now();
    if (rings.length > 40) rings.splice(0, rings.length - 40);
    if (calm.matches) rings.push({ ...SPLASH, life: 0.8, x, y, born });
    else {
      rings.push({ ...SPLASH, x, y, born });
      const n = 12 + Math.floor(Math.random() * 6), turn = Math.random() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = turn + ((i + Math.random() * 0.7) / n) * 6.28, far = 20 + Math.random() ** 1.5 * 52;
        drops.push({ x, y, dx: Math.cos(a) * far, dy: Math.sin(a) * far, size: 2 + Math.floor(Math.random() * 4), air: 260 + far * 6, born });
      }
    }
    frame ||= requestAnimationFrame(draw);
  };

  document.addEventListener('mousedown', (e) => {
    if (e.button || !mouse.matches || e.target.closest?.(SOLID) || e.clientX >= document.documentElement.clientWidth) return;
    if (e.detail > 1) e.preventDefault(); // quick clicks should splash, not select text
    splash(e.clientX, e.clientY);
  });
}
