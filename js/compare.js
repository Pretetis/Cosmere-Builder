// ============================================================
// Comparar personagens: dois saves (ou o atual e um save) lado a lado.
// Mostra resumo, atributos, Defesas, perícias, especialidades, armas e armaduras
// e talentos (só de um, de ambos).
// Aberto pela tela de Saves (botão "Comparar"). Só lê os dados; não muda nada.
// ============================================================

const Compare = (() => {
  let skillById, races;

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SETTING = { stormlight: 'Stormlight', mistborn: 'Mistborn', misto: 'Misto' };

  function init(ctx) {
    ({ skillById, races } = ctx);
  }

  function info(data) {
    const p = data.profile || {};
    const at = { forca: 0, velocidade: 0, intelecto: 0, vontade: 0, consciencia: 0, presenca: 0, ...(data.attributes || {}) };
    const per = {};
    const add = (src, dict) => {
      for (const [k, v] of Object.entries(src || {})) if (v > 0 && dict[k]) per[dict[k].name] = v;
    };
    add(data.pericias, CosData.PERICIAS);
    add(data.radiantPericias, CosData.PERICIAS_RADIANTES);
    add(data.metalPericias, CosData.PERICIAS_METALICAS);
    // Talento compartilhado entre trilhas conta uma vez (pelo nome)
    const talents = new Map();
    for (const id of data.unlockedSkills || []) {
      const s = skillById(id);
      if (s && !talents.has(s.name)) talents.set(s.name, s.cls);
    }
    // Estacas: a primeira de cada metal tira 2 da Espiritual, as repetidas 5 (só com Mistborn)
    let spikePen = 0;
    if ((p.setting || 'stormlight') !== 'stormlight') {
      const seen = new Set();
      for (const sp of p.spikes || []) { spikePen += seen.has(sp.metal) ? 5 : 2; seen.add(sp.metal); }
    }
    // Especialidades e equipamento (saves antigos não têm: viram listas vazias)
    const exps = (Array.isArray(p.expertises) ? p.expertises : [])
      .filter(e => e && String(e.name || '').trim()).map(e => String(e.name).trim());
    const gear = (Array.isArray(p.gear) ? p.gear : []).filter(g => g && String(g.name || '').trim());
    const worn = gear.find(g => g.kind === 'armadura' && g.equipped);
    return {
      name: p.name || 'Sem nome',
      exps,
      weapons: gear.filter(g => g.kind === 'arma').map(g => String(g.name).trim()),
      armor: worn ? `${String(worn.name).trim()} (${parseInt(worn.deflect, 10) || 0})` : '—',
      level: p.level || 1,
      race: (races[p.race] || races.human).name,
      setting: SETTING[p.setting || 'stormlight'],
      paths: [p.radiantClass, p.metalborn && p.metalborn.path].filter(Boolean).join(' · ') || '—',
      at,
      def: {
        'Física': 10 + at.forca + at.velocidade,
        'Cognitiva': 10 + at.intelecto + at.vontade,
        'Espiritual': 10 + at.consciencia + at.presenca - spikePen,
      },
      per,
      talents,
    };
  }

  // Linha da tabela: realça a diferença
  function row(label, va, vb, numeric = true) {
    let ca = '', cb = '';
    if (numeric && va !== vb) { if (va > vb) ca = 'more'; else cb = 'more'; }
    else if (!numeric && va !== vb) { ca = cb = 'diff'; }
    return `<tr><th>${esc(label)}</th><td class="${ca}">${esc(va)}</td><td class="${cb}">${esc(vb)}</td></tr>`;
  }

  function talentList(names, map) {
    if (!names.length) return '<p class="cmp-empty">—</p>';
    return `<ul class="cmp-talents">${names.sort((x, y) => x.localeCompare(y, 'pt')).map(n =>
      `<li>${esc(n)} <small>${esc(map.get(n))}</small></li>`).join('')}</ul>`;
  }

  function show(a, b) {
    const A = info(a), B = info(b);
    let modal = document.getElementById('compare-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'compare-modal';
      document.body.appendChild(modal);
    }
    const attrs = Object.entries(CosData.ATTRIBUTES);
    const perNames = [...new Set([...Object.keys(A.per), ...Object.keys(B.per)])].sort((x, y) => x.localeCompare(y, 'pt'));
    const onlyA = [...A.talents.keys()].filter(n => !B.talents.has(n));
    const onlyB = [...B.talents.keys()].filter(n => !A.talents.has(n));
    const both = [...A.talents.keys()].filter(n => B.talents.has(n));

    modal.innerHTML = `
      <div class="cmp-backdrop"></div>
      <div class="cmp-content" role="dialog" aria-label="Comparar personagens">
        <div class="cmp-header">
          <span class="cmp-title">Comparar personagens</span>
          <button class="cmp-close" aria-label="Fechar">&times;</button>
        </div>
        <div class="cmp-body">
          <table class="cmp-table">
            <thead><tr><th></th><th>${esc(A.name)}${a._label ? ` <small>${esc(a._label)}</small>` : ''}</th><th>${esc(B.name)}${b._label ? ` <small>${esc(b._label)}</small>` : ''}</th></tr></thead>
            <tbody>
              ${row('Nível', A.level, B.level)}
              ${row('Cenário', A.setting, B.setting, false)}
              ${row('Ancestralidade', A.race, B.race, false)}
              ${row('Ordem / Caminho', A.paths, B.paths, false)}
              ${row('Talentos', A.talents.size, B.talents.size)}
              <tr class="cmp-sep"><th colspan="3">Atributos</th></tr>
              ${attrs.map(([k, v]) => row(`${v.abbr}`, A.at[k], B.at[k])).join('')}
              <tr class="cmp-sep"><th colspan="3">Defesas</th></tr>
              ${Object.keys(A.def).map(k => row(k, A.def[k], B.def[k])).join('')}
              <tr class="cmp-sep"><th colspan="3">Perícias</th></tr>
              ${perNames.length ? perNames.map(n => row(n, A.per[n] || 0, B.per[n] || 0)).join('') : '<tr><td colspan="3" class="cmp-empty">Nenhuma graduação</td></tr>'}
              <tr class="cmp-sep"><th colspan="3">Especialidades e equipamento</th></tr>
              ${row('Especialidades', A.exps.join(', ') || '—', B.exps.join(', ') || '—', false)}
              ${row('Armas', A.weapons.join(', ') || '—', B.weapons.join(', ') || '—', false)}
              ${row('Armadura vestida (Deflexão)', A.armor, B.armor, false)}
            </tbody>
          </table>
          <p class="cmp-note">Defesas sem bônus de talentos ou da Bênção Kandra; a Espiritual já desconta as estacas.</p>
          <div class="cmp-cols">
            <div><h4>Só ${esc(A.name)} (${onlyA.length})</h4>${talentList(onlyA, A.talents)}</div>
            <div><h4>Só ${esc(B.name)} (${onlyB.length})</h4>${talentList(onlyB, B.talents)}</div>
          </div>
          <details class="cmp-both"><summary>Em comum (${both.length})</summary>${talentList(both, A.talents)}</details>
        </div>
      </div>`;
    modal.classList.add('visible');
    const close = () => { modal.classList.remove('visible'); document.removeEventListener('keydown', onEsc); };
    const onEsc = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onEsc);
    modal.querySelector('.cmp-close').addEventListener('click', close);
    modal.querySelector('.cmp-backdrop').addEventListener('click', close);
  }

  return { init, show, info };
})();
