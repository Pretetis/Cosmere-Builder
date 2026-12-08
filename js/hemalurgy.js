// Hemalurgia (Mistborn): estacas cravadas, seus efeitos, a seção da barra
// lateral, a animação da estaca sendo cravada e o visual do site (véu e estacas 3D).
// Depende de CosData, SkillRenderer e ThemedSheet; o estado vem do app.js via init().
const Hemalurgy = (() => {
  let state, isMistbornActive, getDefenses, renderSidebar, notify;

  function init(ctx) {
    ({ state, isMistbornActive, getDefenses, renderSidebar, notify } = ctx);
  }

  // ---- HEMALURGIA ----
  // Estacas só valem com o Mistborn ativo (Mistborn ou Misto)
  function activeSpikes() {
    return isMistbornActive() ? (state.profile.spikes || []) : [];
  }
  // A primeira estaca de cada metal tira 2 da Defesa Espiritual; as repetidas tiram 5
  function spikeSpiritPenalty() {
    const seen = new Set();
    let pen = 0;
    for (const sp of activeSpikes()) { pen += seen.has(sp.metal) ? 5 : 2; seen.add(sp.metal); }
    return pen;
  }
  // Quantas estacas o personagem aguenta: o patamar (máx. 3); no Kandra a Bênção restante ocupa uma vaga
  function spikeLimit() {
    const tier = CosData.LEVEL_TABLE.find(r => r.level === state.profile.level)?.tier || 1;
    return Math.max(0, Math.min(tier, 3) - (state.profile.race === 'kandra' ? 1 : 0));
  }
  // Patamar da recompensa: o do metal, +1 por estaca do mesmo metal que já tiver
  function spikeRewardTier(metal) {
    const info = CosData.HEMALURGY_SPIKES[metal];
    return info ? info.tier + activeSpikes().filter(sp => sp.metal === metal).length : 99;
  }
  function hemalurgyInfo() {
    const spikes = activeSpikes();
    const spiritual = getDefenses().spiritual;
    return { spikes, count: spikes.length, limit: spikeLimit(), penalty: spikeSpiritPenalty(),
      disoriented: spikes.length > 0 && spiritual <= 9, spiritual };
  }
  // Estacas 3D na árvore (cor de cada metal)
  function spikeRenderList() {
    return activeSpikes().map(sp => ({ metal: sp.metal, color: CosData.getMetal(sp.metal)?.color || '#9aa0a8' }));
  }
  function updateHemalurgyLook() {
    if (typeof SkillRenderer !== 'undefined' && SkillRenderer.setSpikes && !_spikeAnimating) SkillRenderer.setSpikes(spikeRenderList());
    const n = Math.min(activeSpikes().length, 3);
    for (let i = 1; i <= 3; i++) document.body.classList.toggle(`hemalurgy-${i}`, n === i);
    document.body.classList.toggle('hemalurgy', n > 0);
    // Rachaduras próprias do personagem (mesma semente da ficha temática)
    const veil = document.getElementById('hemalurgy-veil');
    if (!veil) return;
    const key = n + ':' + state.profile.era + ':' + (state.profile.name || '') + ':' + activeSpikes().map(sp => sp.metal).join(',');
    if (veil.dataset.key === key) return;
    veil.dataset.key = key;
    // Nível 3: o símbolo do Fragmento (Ruína na Era 1, Harmonia na Era 2) surge atrás de tudo
    const shard = String(state.profile.era) === '2' ? 'Harmonia' : 'Ruina';
    veil.innerHTML = n && typeof ThemedSheet !== 'undefined' ? `${n >= 3 ? `<div class="veil-shard ${shard.toLowerCase()}" style="--src:url(svg/Mistborn/Fragmentos/${shard}.svg)"></div>` : ''}<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${
      ThemedSheet.crackPaths({ seed: key, level: n, w: 1600, h: 1000, color: '#ff4a3a', glow: '#ff2a1a', scale: 0.55 })}</svg>` : '';
  }

  // ---- ANIMAÇÃO: ESTACA SENDO CRAVADA ----
  let _spikeAnimating = false;
  function _impactCracks(cx, cy, seed) {
    // Rachaduras que saem do ponto de impacto (mesmo gerador com semente)
    let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const R = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
    let paths = '';
    const n = 9;
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + R() * 0.5, x = cx, y = cy;
      let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const steps = 6 + Math.floor(R() * 6);
      for (let k = 0; k < steps; k++) {
        a += (R() - 0.5) * 0.8;
        const len = 18 + R() * 34;
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
        if (R() < 0.18) {
          let bx = x, by = y, ba = a + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.6);
          let bd = `M${bx.toFixed(1)} ${by.toFixed(1)}`;
          for (let j = 0; j < 3; j++) { ba += (R() - 0.5) * 0.7; bx += Math.cos(ba) * 16; by += Math.sin(ba) * 16; bd += `L${bx.toFixed(1)} ${by.toFixed(1)}`; }
          paths += `<path class="sc-crack thin" d="${bd}" style="--d:${(0.15 + i * 0.03).toFixed(2)}s"/>`;
        }
      }
      paths += `<path class="sc-crack" d="${d}" style="--d:${(i * 0.03).toFixed(2)}s"/>`;
    }
    return paths;
  }

  function _showSpikeAnimation(sp, count) {
    return new Promise(resolve => {
      const m = CosData.getMetal(sp.metal);
      const info = CosData.HEMALURGY_SPIKES[sp.metal] || {};
      const pm = sp.power && CosData.getMetal(sp.power);
      const effect = info.attr ? `+1 ${{ forca: 'Força', intelecto: 'Intelecto', consciencia: 'Consciência', vontade: 'Vontade' }[info.attr]}`
        : pm ? `${info.art === 'allo' ? 'Alomancia' : 'Feruquemia'} de ${pm.name}` : '';
      const shard = String(state.profile.era) === '2' ? 'Harmonia' : 'Ruína';
      const stage = ['', 'Teia espiritual perturbada', 'Teia espiritual fraturada', `À beira de ceder a ${shard}`][Math.min(count, 3)];
      const W = window.innerWidth, H = window.innerHeight, cx = W / 2, cy = H * 0.26;
      const overlay = document.createElement('div');
      overlay.id = 'spike-overlay';
      overlay.style.setProperty('--metal', m ? m.color : '#9aa0a8');
      overlay.innerHTML = `
        <div class="sc-flash"></div>
        <svg class="sc-cracks" viewBox="0 0 ${W} ${H}">${_impactCracks(cx - 13, cy + 190, sp.metal + count + (state.profile.name || ''))}</svg>
        <div class="sc-spike" style="left:${cx}px; top:${cy}px"><i></i></div>
        <div class="sc-text" style="top:${cy + 290}px">
          <div class="sc-metal">Estaca de ${m ? m.name : sp.metal}</div>
          ${effect ? `<div class="sc-effect">${effect}${sp.place ? ` · ${sp.place.replace(/</g, '&lt;')}` : ''}</div>` : ''}
          <div class="sc-stage">${stage}</div>
        </div>`;
      document.body.appendChild(overlay);
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        overlay.classList.add('fade-out');
        setTimeout(() => { overlay.remove(); resolve(); }, 600);
      };
      overlay.addEventListener('click', finish);
      requestAnimationFrame(() => {
        overlay.classList.add('visible');
        setTimeout(() => overlay.classList.add('strike'), 450);     // a estaca cai
        setTimeout(() => overlay.classList.add('impact'), 1000);    // crava: clarão, tremor, rachaduras
        setTimeout(() => overlay.classList.add('words'), 1700);
        setTimeout(() => overlay.classList.add('stage'), 2600);
        setTimeout(finish, 4800);
      });
    });
  }

  // ---- ESTACAS HEMALÚRGICAS (barra lateral) ----
  let _spikeDraft = null;   // { metal, power, place } enquanto o jogador escolhe
  function renderSpikesSection() {
    const sec = document.getElementById('spikes-section');
    const box = document.getElementById('spikes-select');
    if (!sec || !box) return;
    sec.style.display = isMistbornActive() ? '' : 'none';
    if (!isMistbornActive()) return;
    const h = hemalurgyInfo();
    const tier = CosData.LEVEL_TABLE.find(r => r.level === state.profile.level)?.tier || 1;
    const stage = ['', 'Teia espiritual perturbada', 'Teia espiritual fraturada', `À beira de ceder a ${String(state.profile.era) === '2' ? 'Harmonia' : 'Ruína'}`][Math.min(h.count, 3)];
    const effectTxt = sp => {
      const info = CosData.HEMALURGY_SPIKES[sp.metal];
      if (!info) return '';
      if (info.attr) return `+1 ${{ forca: 'Força', intelecto: 'Intelecto', consciencia: 'Consciência', vontade: 'Vontade' }[info.attr] || info.attr}`;
      const pm = sp.power && CosData.getMetal(sp.power);
      return pm ? `${info.art === 'allo' ? 'Alomancia' : 'Feruquemia'} de ${pm.name}` : `Poder ${info.category.toLowerCase()}`;
    };
    const list = h.spikes.map((sp, i) => {
      const m = CosData.getMetal(sp.metal);
      return `<div class="spike-row" style="--metal-color:${m ? m.color : '#999'}">
        <img class="spike-ic" src="svg/Mistborn/Estaca.svg" alt="">
        <div class="spike-txt"><b>${m ? m.name : sp.metal}</b><span>${effectTxt(sp)}${sp.place ? ` · ${sp.place.replace(/</g, '&lt;')}` : ''}</span></div>
        <button class="spike-del" data-i="${i}" title="Remover a estaca">×</button></div>`;
    }).join('');
    const canAdd = h.count < h.limit;
    let form = '';
    if (_spikeDraft) {
      const opts = Object.keys(CosData.HEMALURGY_SPIKES).map(k => {
        const m = CosData.getMetal(k), rt = spikeRewardTier(k);
        return `<option value="${k}" ${_spikeDraft.metal === k ? 'selected' : ''} ${rt > tier ? 'disabled' : ''}>${m ? m.name : k} — ${effectTxt({ metal: k })}${rt > tier ? ` (patamar ${rt})` : ''}</option>`;
      }).join('');
      const powers = CosData.spikePowerOptions(_spikeDraft.metal);
      const art = CosData.HEMALURGY_SPIKES[_spikeDraft.metal]?.art;
      form = `<div class="spike-form">
        <select id="spike-metal"><option value="">Metal da estaca…</option>${opts}</select>
        ${powers.length ? `<select id="spike-power"><option value="">Poder concedido…</option>${powers.map(k =>
          `<option value="${k}" ${_spikeDraft.power === k ? 'selected' : ''}>${art === 'allo' ? 'Alomancia' : 'Feruquemia'} de ${CosData.getMetal(k).name}</option>`).join('')}</select>` : ''}
        <input id="spike-place" type="text" placeholder="Local (ex.: ombro esquerdo)" value="${(_spikeDraft.place || '').replace(/"/g, '&quot;')}">
        <div class="spike-form-btns"><button class="btn primary" id="spike-ok">Cravar</button><button class="btn" id="spike-cancel">Cancelar</button></div>
      </div>`;
    }
    box.innerHTML = `
      ${h.count ? `<div class="spike-stage">${stage}<small>Defesa Espiritual −${h.penalty}${h.disoriented ? ' · <b>Desorientado</b> no início de cada cena' : ''}</small></div>` : ''}
      ${list || '<div class="radiant-placeholder">Nenhuma estaca cravada</div>'}
      ${form || (canAdd ? `<button class="radiant-choose-btn spike-add-btn" id="spike-add">+ Cravar estaca</button>`
        : `<div class="spike-limit">Limite do patamar ${tier}: ${h.limit} estaca${h.limit === 1 ? '' : 's'}${state.profile.race === 'kandra' ? ' (a Bênção ocupa uma vaga)' : ''}</div>`)}`;

    box.querySelectorAll('.spike-del').forEach(b => b.addEventListener('click', () => {
      state.profile.spikes.splice(+b.dataset.i, 1);
      renderSidebar();
    }));
    box.querySelector('#spike-add')?.addEventListener('click', () => { _spikeDraft = { metal: '', power: '', place: '' }; renderSpikesSection(); });
    box.querySelector('#spike-cancel')?.addEventListener('click', () => { _spikeDraft = null; renderSpikesSection(); });
    box.querySelector('#spike-metal')?.addEventListener('change', e => { _spikeDraft.metal = e.target.value; _spikeDraft.power = ''; renderSpikesSection(); });
    box.querySelector('#spike-power')?.addEventListener('change', e => { _spikeDraft.power = e.target.value; });
    box.querySelector('#spike-place')?.addEventListener('input', e => { _spikeDraft.place = e.target.value; });
    box.querySelector('#spike-ok')?.addEventListener('click', () => {
      const d = _spikeDraft;
      if (!d.metal) return notify('Escolha o metal da estaca');
      if (CosData.spikePowerOptions(d.metal).length && !d.power) return notify('Escolha o poder que a estaca concede');
      if (spikeRewardTier(d.metal) > tier) return notify(`Essa estaca é recompensa de patamar ${spikeRewardTier(d.metal)}`);
      const sp = { metal: d.metal, power: d.power || null, place: d.place.trim() };
      state.profile.spikes = [...(state.profile.spikes || []), sp];
      _spikeDraft = null;
      _spikeAnimating = true;
      renderSidebar();
      _showSpikeAnimation(sp, activeSpikes().length).then(() => {
        _spikeAnimating = false;
        // Depois da cena, a estaca desce e fica cravada na árvore
        if (typeof SkillRenderer !== 'undefined' && SkillRenderer.setSpikes) SkillRenderer.setSpikes(spikeRenderList(), activeSpikes().length - 1);
      });
    });
  }

  return {
    init, activeSpikes, spiritPenalty: spikeSpiritPenalty, limit: spikeLimit, rewardTier: spikeRewardTier,
    info: hemalurgyInfo, renderList: spikeRenderList, updateLook: updateHemalurgyLook,
    renderSection: renderSpikesSection,
  };
})();
