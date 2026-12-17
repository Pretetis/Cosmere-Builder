// ============================================================
// Planejamento: talentos marcados "para depois" (profile.planned = [id]).
// Para cada um mostra o caminho de pré-requisitos que falta, quantos pontos de
// talento ele custa e em que nível o personagem terá pontos para tudo.
// Na árvore 3D os planejados ganham um anel tracejado (SkillRenderer.setMarked).
// Talento comprado sai do plano sozinho.
// ============================================================

const Planner = (() => {
  let state, skillById, findDep, reqLines, talentsLeft, goTo, clsColor, notify, refresh;

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function init(ctx) {
    ({ state, skillById, findDep, reqLines, talentsLeft, goTo, clsColor, notify, refresh } = ctx);
    document.getElementById('plan-toggle')?.addEventListener('click', () => {
      document.getElementById('plan-section')?.classList.toggle('collapsed');
    });
  }

  function list() {
    if (!Array.isArray(state.profile.planned)) state.profile.planned = [];
    return state.profile.planned;
  }

  function isPlanned(id) { return list().includes(id); }

  function toggle(id) {
    const l = list();
    const i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    refresh();
    return i < 0;
  }

  // Talentos que faltam até `skill` (inclusive), pré-requisitos primeiro.
  // Vários pré-requisitos = basta um (talento de interseção): segue o caminho mais
  // curto entre as opções. `seen` evita voltar pelo próprio talento (Extinguir ↔
  // Dois Passos à Frente se pedem um ao outro como alternativa).
  function missingChain(skill, seen = new Set(), out = []) {
    if (!skill || seen.has(skill.id)) return out;
    seen.add(skill.id);
    if (state.unlockedSkills.has(skill.id)) return out;
    const deps = (skill.deps || []).map(d => findDep(skill, d)).filter(Boolean);
    if (deps.length && !deps.some(d => state.unlockedSkills.has(d.id))) {
      let best = null;
      for (const d of deps) {
        if (seen.has(d.id)) continue;
        const sub = missingChain(d, new Set(seen), []);
        if (!best || talentCost(sub) < talentCost(best)) best = sub;
      }
      for (const x of best || []) if (!seen.has(x.id)) { seen.add(x.id); out.push(x); }
    }
    out.push(skill);
    return out;
  }

  const talentCost = chain => chain.filter(s => !s.isPower).length;

  function levelReq(chain) {
    let lv = 0;
    for (const s of chain) if (s.reqStat === 'level' && s.reqVal > lv) lv = s.reqVal;
    return lv;
  }

  // Menor nível em que o personagem tem pontos de talento para `cost` talentos
  function levelFor(cost, minLevel) {
    const cur = state.profile.level;
    const base = CosData.computePointsAtLevel(cur);
    const left = talentsLeft();
    for (let L = Math.max(cur, minLevel || 1); L <= 30; L++) {
      const p = CosData.computePointsAtLevel(L);
      const gain = (p.totalTalents + p.totalFlex) - (base.totalTalents + base.totalFlex);
      if (left + gain >= cost) return L;
    }
    return null;
  }

  // Requisitos que não são talentos (perícia, atributo, Ideal…) ainda não cumpridos
  // "Intimidação +1" e "Intimidação +2" no mesmo caminho: fica só o maior
  function otherReqs(chain) {
    const out = new Map();
    for (const s of chain) {
      const deps = new Set(s.deps || []);
      for (const l of reqLines(s)) {
        if (l.met || l.special || l.dep || deps.has(l.text)) continue;
        const text = l.text.replace(/\s*\(atual:[^)]*\)/, '');
        const m = text.match(/^(.*?)\s*\+(\d+)$/);
        const key = m ? m[1] : text;
        const val = m ? Number(m[2]) : 0;
        if (!out.has(key) || out.get(key).val < val) out.set(key, { text, val });
      }
    }
    return [...out.values()].map(o => o.text);
  }

  function analyze(skill) {
    const chain = missingChain(skill);
    const cost = talentCost(chain);
    const lvReq = levelReq(chain);
    return { chain, cost, level: levelFor(cost, lvReq), others: otherReqs(chain) };
  }

  function render() {
    const l = list();
    // Comprado ou sumiu do cenário: sai do plano
    for (let i = l.length - 1; i >= 0; i--) {
      if (state.unlockedSkills.has(l[i]) || !skillById(l[i])) l.splice(i, 1);
    }
    if (typeof SkillRenderer !== 'undefined' && SkillRenderer.setMarked) SkillRenderer.setMarked(l);

    const box = document.getElementById('plan-list');
    const count = document.getElementById('plan-count');
    if (count) count.textContent = l.length ? `(${l.length})` : '';
    if (!box) return;
    if (!l.length) {
      box.innerHTML = '<p class="plan-hint">Abra um talento na árvore e toque em <b>Planejar</b> para marcá-lo para depois. Aqui aparece o que falta para chegar nele e em que nível você terá os pontos.</p>';
      return;
    }

    const cur = state.profile.level;
    const lvlTxt = lv => (lv == null ? 'pontos não bastam até o nível 30' : lv <= cur ? 'pontos já disponíveis' : `pontos no nível ${lv}`);

    const rows = l.map(id => {
      const s = skillById(id);
      const a = analyze(s);
      const before = a.chain.filter(c => c.id !== s.id).map(c => c.name);
      const ready = a.cost <= 1 && !before.length && !a.others.length && a.level != null && a.level <= cur;
      return `<div class="plan-row${ready ? ' ready' : ''}" style="--plan-color:${clsColor(s.cls)}">
        <button class="plan-name" data-goto="${id}" title="Mostrar na árvore">${esc(s.name)}</button>
        <button class="plan-del" data-del="${id}" title="Tirar do plano">✕</button>
        <div class="plan-tree">${esc(s.cls)}${s.sub && s.sub !== '-' && s.sub !== s.cls ? ` · ${esc(s.sub)}` : ''}</div>
        ${ready ? '<div class="plan-line ok">Pode comprar agora</div>' : `
        <div class="plan-line">${a.cost} talento${a.cost === 1 ? '' : 's'} · ${lvlTxt(a.level)}</div>
        ${before.length ? `<div class="plan-line path">Antes: ${before.map(esc).join(' → ')}</div>` : ''}
        ${a.others.length ? `<div class="plan-line warn">Falta: ${a.others.map(esc).join('; ')}</div>` : ''}`}
      </div>`;
    }).join('');

    // Plano inteiro: une os caminhos (pré-requisito comum conta uma vez só)
    let total = '';
    if (l.length > 1) {
      const seen = new Set(), chain = [];
      for (const id of l) missingChain(skillById(id), seen, chain);
      const cost = talentCost(chain);
      const lv = levelFor(cost, levelReq(chain));
      total = `<div class="plan-total">Plano completo: <b>${cost}</b> talento${cost === 1 ? '' : 's'} · ${lvlTxt(lv)}</div>`;
    }
    box.innerHTML = rows + total + '<p class="plan-note">O nível considera só os pontos de talento e os requisitos de nível; perícias e atributos aparecem em "Falta".</p>';

    box.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => {
      const s = skillById(Number(b.dataset.goto));
      if (s) goTo(s);
    }));
    box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      toggle(Number(b.dataset.del));
      notify('Tirado do plano.');
    }));
  }

  return { init, render, toggle, isPlanned, analyze };
})();
