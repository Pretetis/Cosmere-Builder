// Armas e Armaduras: seção da barra lateral com o equipamento que entra nas contas.
// profile.gear = [{ id, kind: 'arma' | 'armadura', name, skill, dmg, range, traits, deflect, equipped }]
// Os números vêm do jogador (tabelas do cap. 7 do livro); a armadura vestida dá a
// Deflexão e a arma mostra o bônus de ataque pela perícia escolhida. O resto do
// equipamento continua como texto livre em "História do Personagem".
const Gear = (() => {
  let state, effectiveAttributes, onChange = () => {};

  function init(ctx) {
    ({ state, effectiveAttributes } = ctx);
    if (ctx.onChange) onChange = ctx.onChange;
  }

  const esc = t => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const WEAPON_SKILLS = ['armamentoLeve', 'armamentoPesado', 'atletismo'];
  const newId = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function normalize(list) {
    return (Array.isArray(list) ? list : []).filter(g => g && (g.kind === 'arma' || g.kind === 'armadura')).map(g => ({
      id: g.id || newId(),
      kind: g.kind,
      name: String(g.name || ''),
      skill: WEAPON_SKILLS.includes(g.skill) ? g.skill : 'armamentoLeve',
      dmg: String(g.dmg || ''),
      range: String(g.range || ''),
      traits: String(g.traits || ''),
      deflect: Math.max(0, Math.min(10, parseInt(g.deflect, 10) || 0)),
      equipped: !!g.equipped,
    }));
  }

  function skillTotal(key) {
    const info = CosData.PERICIAS[key];
    if (!info) return 0;
    return (state.pericias[key] || 0) + (effectiveAttributes()[info.attr] || 0);
  }

  const signed = n => (n >= 0 ? '+' : '') + n;
  // Assinatura do que está desenhado (inclui o ataque, que muda com perícia/atributo):
  // a seção só se refaz quando algo mudou por fora; digitar não refaz
  let lastSig = '';
  const sig = () => JSON.stringify([normalize(state.profile.gear), WEAPON_SKILLS.map(skillTotal),
    typeof Expertises !== 'undefined' ? Expertises.chosen() : [], CosData.getSetting()]);

  // Para as fichas: armas com bônus de ataque e armaduras
  function weapons() {
    return normalize(state.profile.gear).filter(g => g.kind === 'arma' && g.name.trim()).map(g => ({
      ...g, attack: signed(skillTotal(g.skill)), skillName: CosData.PERICIAS[g.skill]?.name || '',
      expert: typeof Expertises !== 'undefined' && Expertises.has('arma', g.name),
    }));
  }
  function armor() {
    return normalize(state.profile.gear).filter(g => g.kind === 'armadura' && g.name.trim()).map(g => ({
      ...g, expert: typeof Expertises !== 'undefined' && Expertises.has('armadura', g.name),
    }));
  }

  // force: redesenha mesmo com um campo da seção em foco (ações da própria seção)
  function render(force = false) {
    const box = document.getElementById('gear-list');
    if (!box) return;
    const p = state.profile;
    p.gear = normalize(p.gear);
    const cnt = document.getElementById('gear-count');
    if (cnt) cnt.textContent = p.gear.length ? `(${p.gear.length})` : '';
    if (!force && box.dataset.ready && sig() === lastSig) return;
    box.dataset.ready = '1';
    const setting = CosData.getSetting();
    const weaponSug = CosData.expertiseSuggestions('arma', setting).filter(n => !/^(Ataques|Armas Impro)/.test(n));
    const armorSug = CosData.expertiseSuggestions('armadura', setting);

    const row = g => g.kind === 'arma' ? `
      <div class="gear-row arma" data-id="${g.id}">
        <div class="gear-top">
          <span class="gear-kind">Arma</span>
          <input type="text" class="gear-f" data-f="name" value="${esc(g.name)}" list="gear-sug-arma" placeholder="Nome (ex.: Lança Longa)">
          <button class="gear-del" title="Remover">×</button>
        </div>
        <div class="gear-grid">
          <label>Perícia<select class="gear-f" data-f="skill">${WEAPON_SKILLS.map(k => `<option value="${k}"${k === g.skill ? ' selected' : ''}>${CosData.PERICIAS[k].name}</option>`).join('')}</select></label>
          <label>Ataque<b class="gear-attack">${signed(skillTotal(g.skill))}</b></label>
          <label>Dano<input type="text" class="gear-f" data-f="dmg" value="${esc(g.dmg)}" placeholder="1d8 afiado"></label>
          <label>Distância<input type="text" class="gear-f" data-f="range" value="${esc(g.range)}" placeholder="Corpo a corpo"></label>
          <label class="wide">Traços<input type="text" class="gear-f" data-f="traits" value="${esc(g.traits)}" placeholder="Duas Mãos, Defensiva…"></label>
        </div>
        ${typeof Expertises !== 'undefined' && Expertises.has('arma', g.name) ? '<div class="gear-expert">Especialista: vale o traço de perito</div>' : ''}
      </div>` : `
      <div class="gear-row armadura${g.equipped ? ' worn' : ''}" data-id="${g.id}">
        <div class="gear-top">
          <span class="gear-kind">Armadura</span>
          <input type="text" class="gear-f" data-f="name" value="${esc(g.name)}" list="gear-sug-armadura" placeholder="Nome (ex.: Couro)">
          <button class="gear-del" title="Remover">×</button>
        </div>
        <div class="gear-grid">
          <label>Deflexão<input type="number" class="gear-f" data-f="deflect" min="0" max="10" value="${g.deflect}"></label>
          <label class="gear-wear"><input type="checkbox" class="gear-f" data-f="equipped"${g.equipped ? ' checked' : ''}> Vestida</label>
          <label class="wide">Traços<input type="text" class="gear-f" data-f="traits" value="${esc(g.traits)}" placeholder="Desajeitada [3], Apresentável…"></label>
        </div>
        ${typeof Expertises !== 'undefined' && Expertises.has('armadura', g.name) ? '<div class="gear-expert">Especialista: vale o traço de perito</div>' : ''}
      </div>`;

    box.innerHTML = `
      <p class="exp-hint">A armadura vestida dá a Deflexão (só uma vale por vez). O ataque é a perícia escolhida + o atributo dela.</p>
      ${p.gear.map(row).join('') || '<div class="radiant-placeholder">Nada ainda</div>'}
      <div class="exp-actions">
        <button class="radiant-choose-btn" id="gear-add-arma">+ Arma</button>
        <button class="radiant-choose-btn" id="gear-add-armadura">+ Armadura</button>
      </div>
      <datalist id="gear-sug-arma">${weaponSug.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <datalist id="gear-sug-armadura">${armorSug.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;

    lastSig = sig();
    const itemOf = el => p.gear.find(g => g.id === el.closest('.gear-row').dataset.id);
    box.querySelectorAll('.gear-f').forEach(el => {
      const f = el.dataset.f;
      if (el.type === 'text') {
        el.addEventListener('input', () => { itemOf(el)[f] = el.value; lastSig = sig(); });
        el.addEventListener('change', () => {
          if (f !== 'name') return;
          // Selo de especialista atualizado no lugar (sem refazer a seção)
          const row = el.closest('.gear-row'), g = itemOf(el);
          const expert = typeof Expertises !== 'undefined' && Expertises.has(g.kind, g.name);
          let tag = row.querySelector('.gear-expert');
          if (expert && !tag) { tag = document.createElement('div'); tag.className = 'gear-expert'; tag.textContent = 'Especialista: vale o traço de perito'; row.appendChild(tag); }
          if (!expert && tag) tag.remove();
          onChange();
        });
        return;
      }
      el.addEventListener('change', () => {
        const g = itemOf(el);
        if (f === 'equipped') {
          // Só uma armadura vestida por vez
          if (el.checked) p.gear.forEach(o => { if (o.kind === 'armadura') o.equipped = false; });
          g.equipped = el.checked;
        } else if (f === 'deflect') {
          g.deflect = Math.max(0, Math.min(10, parseInt(el.value, 10) || 0));
        } else {
          g[f] = el.value;
        }
        render(true); onChange();
      });
    });
    box.querySelectorAll('.gear-del').forEach(el => el.addEventListener('click', () => {
      const g = itemOf(el);
      if (g.name && !confirm(`Remover "${g.name}"?`)) return;
      p.gear = p.gear.filter(o => o !== g); render(true); onChange();
    }));
    const add = kind => {
      const wornAlready = p.gear.some(g => g.kind === 'armadura' && g.equipped);
      p.gear.push(normalize([{ kind, equipped: kind === 'armadura' && !wornAlready }])[0]);
      render(true); onChange();
      box.querySelector('.gear-row:last-of-type input[data-f="name"]')?.focus();
    };
    box.querySelector('#gear-add-arma').addEventListener('click', () => add('arma'));
    box.querySelector('#gear-add-armadura').addEventListener('click', () => add('armadura'));
  }

  return { init, render, normalize, weapons, armor };
})();
