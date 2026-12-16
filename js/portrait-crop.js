// Recorte do retrato: ao escolher uma imagem, o jogador arrasta e dá zoom para
// enquadrar o rosto antes de usar (barra lateral e fichas usam o mesmo retrato).
// PortraitCrop.open(dataUrl) → Promise<dataUrl JPEG 480×600 | null (cancelado)>
const PortraitCrop = (() => {
  const OUT_W = 480, OUT_H = 600;          // proporção 4:5 (retrato)

  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }

  async function open(src) {
    const img = await loadImage(src);
    return new Promise(resolve => {
      const el = document.createElement('div');
      el.className = 'crop-modal';
      el.innerHTML = `
        <div class="crop-card" role="dialog" aria-labelledby="crop-title">
          <h3 id="crop-title">Enquadrar o retrato</h3>
          <p class="crop-hint">Arraste para mover; use o controle, a roda do mouse ou dois dedos para o zoom.</p>
          <div class="crop-stage"><canvas class="crop-canvas" width="${OUT_W}" height="${OUT_H}"></canvas><div class="crop-frame"></div></div>
          <label class="crop-zoom">Zoom <input type="range" min="1" max="4" step="0.01" value="1"></label>
          <div class="crop-actions">
            <button class="btn" data-a="cancel">Cancelar</button>
            <button class="btn" data-a="whole" title="Usar a imagem inteira, sem cortar">Imagem inteira</button>
            <button class="btn primary" data-a="ok">Usar</button>
          </div>
        </div>`;
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add('visible'));
      const canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');
      const range = el.querySelector('input[type=range]');

      // Escala mínima: a imagem cobre o quadro todo
      const cover = Math.max(OUT_W / img.naturalWidth, OUT_H / img.naturalHeight);
      const v = { zoom: 1, x: 0, y: 0 };   // x,y = deslocamento do centro (px da saída)
      const clamp = () => {
        const s = cover * v.zoom;
        const mx = Math.max(0, (img.naturalWidth * s - OUT_W) / 2), my = Math.max(0, (img.naturalHeight * s - OUT_H) / 2);
        v.x = Math.max(-mx, Math.min(mx, v.x));
        v.y = Math.max(-my, Math.min(my, v.y));
      };
      const draw = () => {
        clamp();
        const s = cover * v.zoom, w = img.naturalWidth * s, h = img.naturalHeight * s;
        ctx.fillStyle = '#111'; ctx.fillRect(0, 0, OUT_W, OUT_H);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, (OUT_W - w) / 2 + v.x, (OUT_H - h) / 2 + v.y, w, h);
      };
      draw();

      const scale = () => OUT_W / canvas.getBoundingClientRect().width;   // px na tela → px da saída
      const setZoom = z => { v.zoom = Math.max(1, Math.min(4, z)); range.value = v.zoom; draw(); };
      range.addEventListener('input', () => setZoom(+range.value));
      canvas.addEventListener('wheel', e => { e.preventDefault(); setZoom(v.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });

      // Arrastar (mouse e toque) e pinça com dois dedos
      const pts = new Map();
      let pinch = null;
      canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
      canvas.addEventListener('pointermove', e => {
        const prev = pts.get(e.pointerId);
        if (!prev) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 2) {
          const [a, b] = [...pts.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) setZoom(pinch.zoom * d / pinch.d); else pinch = { d, zoom: v.zoom };
          return;
        }
        const k = scale();
        v.x += (e.clientX - prev.x) * k;
        v.y += (e.clientY - prev.y) * k;
        draw();
      });
      const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);

      const finish = val => { el.remove(); document.removeEventListener('keydown', onKey); resolve(val); };
      const onKey = e => { if (e.key === 'Escape') finish(null); if (e.key === 'Enter') finish(canvas.toDataURL('image/jpeg', 0.85)); };
      document.addEventListener('keydown', onKey);
      el.addEventListener('click', e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'cancel' || e.target === el) finish(null);
        else if (a === 'ok') finish(canvas.toDataURL('image/jpeg', 0.85));
        else if (a === 'whole') finish(whole(img));
      });
    });
  }

  // A imagem inteira, reduzida a no máximo 480 px de lado (como era antes)
  function whole(img) {
    const MAX = OUT_W;
    let w = img.naturalWidth, h = img.naturalHeight;
    if (w > MAX || h > MAX) { const k = MAX / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.85);
  }

  return { open };
})();
