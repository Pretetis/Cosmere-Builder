// Objetivos e Marcos (cap. 8 do livro): seção recolhível da barra lateral com
// objetivos pessoais e os objetivos Metalnascidos; também a seção
// "História do Personagem" (Histórico, Propósito, Obstáculo e Equipamento).
// O estado vem do app.js via init().
const Goals = (() => {
  let state, isMistbornActive, toggleAndRefresh, notify, firstIdealRoot = () => null, speakFirstIdeal = async () => false, clsColor = () => null;

  function init(ctx) {
    ({ state, isMistbornActive, toggleAndRefresh, notify } = ctx);
    if (ctx.firstIdealRoot) firstIdealRoot = ctx.firstIdealRoot;
    if (ctx.speakFirstIdeal) speakFirstIdeal = ctx.speakFirstIdeal;
    if (ctx.clsColor) clsColor = ctx.clsColor;
  }

  // Objetivo Radiante "Dizer o Primeiro Ideal": começa com o talento Primeiro Ideal;
  // ao concluir, os dois Surtos da Ordem chegam (null = save antigo, já liberados)
  function radiantGoal() {
    const p = state.profile, fi = p.firstIdeal;
    if (!p.radiantClass || !fi) return null;
    const root = firstIdealRoot();
    const rootOn = !!(root && state.unlockedSkills.has(root.id));
    return { cls: p.radiantClass, fi, root, status: fi.done ? 'done' : rootOn ? 'active' : 'locked' };
  }

  // ---- OBJETIVOS E MARCOS (cap. 8 do livro) ----
  // Cada objetivo tem 3 marcos de história, marcados quando o Mestre diz que o
  // personagem avançou; com os 3 o jogador pode concluí-lo e recebe a recompensa
  // combinada. Os objetivos Metalnascidos ("Treinar seu Poder" / "Construir sua
  // Mentemetal") vêm do talento-chave: ao concluí-los o poder fica completo.
  const GOAL_MARKS = 3;
  let _goalNotesOpen = null;   // id do objetivo com as anotações dos marcos abertas
  const escAttr = t => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

  function normalizeGoals(list) {
    return (Array.isArray(list) ? list : []).map(g => ({
      id: g.id || ('g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      name: g.name || '',
      reward: g.reward || '',
      done: !!g.done,
      marks: Array.from({ length: GOAL_MARKS }, (_, i) => ({ done: !!g.marks?.[i]?.done, note: g.marks?.[i]?.note || '' })),
    }));
  }

  // Objetivos Metalnascidos do personagem: um por Arte acessível (pares contam juntos)
  function metalGoals() {
    const mb = state.profile.metalborn;
    if (!isMistbornActive() || !mb) return [];
    const key = CosData.getRootMetalSkill(mb.path);
    const keyOn = !!(key && state.unlockedSkills.has(key.id));
    const out = [];
    for (const art of ['allo', 'feru']) {
      for (const k of mb[art] || []) {
        const metal = CosData.getMetal(k);
        if (!metal || !metal[art]) continue;
        const tree = metal[art].tree;
        const root = CosData.getRootMetalSkill(tree);
        const trained = keyOn && ((root && state.unlockedSkills.has(root.id)) || (art === 'allo' && k === 'atium'));
        out.push({ art, metal, tree, root, status: !keyOn ? 'locked' : trained ? 'trained' : 'nascent' });
      }
    }
    return out;
  }

  // ---- HISTÓRICO, PROPÓSITO, OBSTÁCULO E EQUIPAMENTO ----
  // Seção própria da barra lateral; o equipamento é texto livre, um item por linha.
  function equipmentList(p) {
    return String(p.equipment || '').split(/\r?\n/).map(t => t.trim()).filter(Boolean);
  }

  function renderIdentitySection() {
    const box = document.getElementById('identity-list');
    if (!box) return;
    const p = state.profile;
    const cnt = document.getElementById('identity-count');
    const n = equipmentList(p).length;
    if (cnt) cnt.textContent = n ? `(${n} ${n === 1 ? 'item' : 'itens'})` : '';
    // Não redesenha enquanto o jogador digita aqui (o foco ficaria perdido)
    if (box.contains(document.activeElement) && box.dataset.ready) return;
    box.dataset.ready = '1';
    box.innerHTML = `
      <div class="goals-base">
        <label>Histórico e experiências<textarea id="char-background" rows="4" placeholder="De onde veio, o que viveu, em que trabalhou...">${escAttr(p.background)}</textarea></label>
        <label>Propósito<textarea id="goal-purpose" rows="2" placeholder="O que move o personagem (ex.: Salvar os outros)">${escAttr(p.purpose)}</textarea></label>
        <label>Obstáculo<textarea id="goal-obstacle" rows="2" placeholder="O que o atrapalha (ex.: Desconfia de todos)">${escAttr(p.obstacle)}</textarea></label>
        <label>Equipamento<textarea id="char-equipment" rows="5" placeholder="Um item por linha (ex.: Lança, Uniforme, Kit de primeiros socorros)">${escAttr(p.equipment)}</textarea></label>
      </div>`;
    box.querySelector('#char-background').addEventListener('input', e => { p.background = e.target.value; });
    box.querySelector('#goal-purpose').addEventListener('input', e => { p.purpose = e.target.value; });
    box.querySelector('#goal-obstacle').addEventListener('input', e => { p.obstacle = e.target.value; });
    box.querySelector('#char-equipment').addEventListener('input', e => {
      p.equipment = e.target.value;
      const k = equipmentList(p).length;
      if (cnt) cnt.textContent = k ? `(${k} ${k === 1 ? 'item' : 'itens'})` : '';
    });
  }

  function renderGoalsSection() {
    renderIdentitySection();
    const box = document.getElementById('goals-list');
    if (!box) return;
    const p = state.profile;
    p.goals = normalizeGoals(p.goals);
    if (!p.metalGoalMarks) p.metalGoalMarks = {};
    const mg = metalGoals();
    const active = p.goals.filter(g => !g.done), done = p.goals.filter(g => g.done);
    const marksOf = g => g.marks.filter(m => m.done).length;

    const rg = radiantGoal();
    const cnt = document.getElementById('goals-count');
    const open = active.length + mg.filter(t => t.status === 'nascent').length + (rg && rg.status === 'active' ? 1 : 0);
    if (cnt) cnt.textContent = open ? `(${open})` : '';

    const diamonds = (n, attrs = '', notes = []) => Array.from({ length: GOAL_MARKS }, (_, i) =>
      `<button class="gm${i < n ? ' on' : ''}${notes[i] ? ' has-note' : ''}" data-i="${i}" ${attrs} title="${escAttr(notes[i] || `Marco ${i + 1}`)}"></button>`).join('');

    const metalHtml = mg.map(t => {
      const n = t.status === 'trained' ? GOAL_MARKS : Math.min(GOAL_MARKS, p.metalGoalMarks[t.tree] || 0);
      const goalName = t.art === 'feru' ? 'Construir sua Mentemetal' : 'Treinar seu Poder';
      const reward = t.status === 'trained' ? 'Concluído: poder completo e árvore de talentos liberados.'
        : t.status === 'locked' ? 'Começa ao comprar o talento-chave do caminho.'
        : `<b>Recompensa:</b> ${t.art === 'feru' ? 'a Mentemetal pronta — ' : ''}o poder completo de ${escAttr(t.metal.name)} e a árvore de talentos.`;
      return `<div class="goal-row metal ${t.status === 'trained' ? 'done' : ''}" style="--metal-color:${t.metal.color || 'var(--accent-gold)'}">
        <div class="goal-top"><div class="goal-title">${goalName}<small>${escAttr(t.tree)}</small></div>
          ${t.status === 'trained' ? '<span class="goal-done-tag">Concluído</span>' : ''}</div>
        <div class="goal-marks"><span>Marcos</span>${diamonds(n, `data-tree="${escAttr(t.tree)}" ${t.status !== 'nascent' ? 'disabled' : ''}`)}</div>
        <div class="goal-reward-txt">${reward}</div>
        ${t.status === 'nascent' && n >= GOAL_MARKS && t.root ? `<div class="goal-actions"><button class="btn primary" data-train="${t.root.id}">Concluir e treinar o poder</button></div>` : ''}
      </div>`;
    }).join('');

    const radiantHtml = !rg ? '' : (() => {
      const n = rg.status === 'done' ? GOAL_MARKS : Math.min(GOAL_MARKS, rg.fi.marks || 0);
      const reward = rg.status === 'done' ? 'Concluído: os dois Surtos da Ordem estão liberados.'
        : rg.status === 'locked' ? 'Começa ao comprar o talento Primeiro Ideal (nível 2).'
        : '<b>Recompensa:</b> os dois Surtos da sua Ordem (1 graduação em cada).';
      return `<div class="goal-row radiant ${rg.status === 'done' ? 'done' : ''}" style="--metal-color:${clsColor(rg.cls) || 'var(--accent-gold)'}">
        <div class="goal-top"><div class="goal-title">Dizer o Primeiro Ideal<small>${escAttr(rg.cls)}</small></div>
          ${rg.status === 'done' ? '<span class="goal-done-tag">Concluído</span>' : ''}</div>
        <div class="goal-marks"><span>Marcos</span>${diamonds(n, `data-ideal="1" ${rg.status !== 'active' ? 'disabled' : ''}`)}</div>
        <div class="goal-reward-txt">${reward}</div>
        ${rg.status === 'active' && n >= GOAL_MARKS ? '<div class="goal-actions"><button class="btn primary" id="goal-speak-ideal">Dizer o Primeiro Ideal</button></div>' : ''}
      </div>`;
    })();

    const goalHtml = g => {
      const n = marksOf(g), open = _goalNotesOpen === g.id;
      return `<div class="goal-row${g.done ? ' done' : ''}" data-id="${g.id}">
        <div class="goal-top">
          <input type="text" class="goal-name" value="${escAttr(g.name)}" placeholder="Objetivo (ex.: Derrotar um oponente forte)">
          ${g.done ? '<span class="goal-done-tag">Concluído</span>' : ''}
          <button class="goal-del" title="Remover o objetivo">×</button>
        </div>
        <div class="goal-marks"><span>Marcos</span>${diamonds(n, g.done ? 'disabled' : '', g.marks.map(m => m.note))}
          <button class="goal-notes-btn">${open ? 'fechar' : 'o que aconteceu?'}</button></div>
        ${open ? `<div class="goal-notes">${g.marks.map((m, i) => `<label>Marco ${i + 1}<textarea class="goal-note" data-i="${i}" rows="2" placeholder="O que o personagem fez para avançar">${escAttr(m.note)}</textarea></label>`).join('')}</div>` : ''}
        <input type="text" class="goal-reward" value="${escAttr(g.reward)}" placeholder="Recompensa combinada com o Mestre">
        ${!g.done && n >= GOAL_MARKS ? '<div class="goal-actions"><button class="btn primary goal-finish">Concluir objetivo</button></div>' : ''}
        ${g.done ? '<div class="goal-actions"><button class="btn goal-reopen">Reabrir</button></div>' : ''}
      </div>`;
    };

    box.innerHTML = `
      <p class="goals-hint">Combine os objetivos com o Mestre. Cada avanço na história marca um marco; com os três, você pode concluir o objetivo e receber a recompensa.</p>
      ${rg ? `<div class="goals-sub">Objetivo Radiante</div>${radiantHtml}` : ''}
      ${mg.length ? `<div class="goals-sub">Objetivos Metalnascidos</div>${metalHtml}` : ''}
      <div class="goals-sub">Objetivos pessoais</div>
      ${active.map(goalHtml).join('') || '<div class="radiant-placeholder">Nenhum objetivo ainda</div>'}
      <button class="radiant-choose-btn goal-add-btn" id="goal-add">+ Novo objetivo</button>
      ${done.length ? `<details class="goals-done-list"${done.some(g => g.id === _goalNotesOpen) ? ' open' : ''}><summary>Concluídos (${done.length})</summary>${done.map(goalHtml).join('')}</details>` : ''}`;

    const goalOf = el => p.goals.find(g => g.id === el.closest('.goal-row')?.dataset.id);
    // Textos: atualizam o estado sem redesenhar (o foco fica no campo)
    box.querySelectorAll('.goal-name').forEach(el => el.addEventListener('input', () => { goalOf(el).name = el.value; }));
    box.querySelectorAll('.goal-reward').forEach(el => el.addEventListener('input', () => { goalOf(el).reward = el.value; }));
    box.querySelectorAll('.goal-note').forEach(el => el.addEventListener('input', () => {
      goalOf(el).marks[+el.dataset.i].note = el.value;
      const d = el.closest('.goal-row').querySelector(`.gm[data-i="${el.dataset.i}"]`);
      if (d) { d.classList.toggle('has-note', !!el.value.trim()); d.title = el.value || `Marco ${+el.dataset.i + 1}`; }
    }));
    // Marcos: clicar no losango N marca até ele; clicar no último marcado desmarca
    box.querySelectorAll('.gm').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.i;
      if (b.dataset.ideal) {
        const cur = p.firstIdeal.marks || 0;
        p.firstIdeal.marks = cur === i + 1 ? i : i + 1;
      } else if (b.dataset.tree) {
        const cur = p.metalGoalMarks[b.dataset.tree] || 0;
        p.metalGoalMarks[b.dataset.tree] = cur === i + 1 ? i : i + 1;
      } else {
        const g = goalOf(b); if (!g) return;
        const cur = marksOf(g), n = cur === i + 1 ? i : i + 1;
        g.marks.forEach((m, j) => { m.done = j < n; });
      }
      renderGoalsSection();
    }));
    box.querySelectorAll('.goal-notes-btn').forEach(b => b.addEventListener('click', () => {
      const id = goalOf(b)?.id; _goalNotesOpen = _goalNotesOpen === id ? null : id; renderGoalsSection();
    }));
    box.querySelectorAll('.goal-del').forEach(b => b.addEventListener('click', () => {
      const g = goalOf(b);
      if (g && (g.name || marksOf(g)) && !confirm(`Remover o objetivo "${g.name || 'sem nome'}"?`)) return;
      p.goals = p.goals.filter(x => x !== g); renderGoalsSection();
    }));
    box.querySelectorAll('.goal-finish').forEach(b => b.addEventListener('click', () => {
      const g = goalOf(b); g.done = true;
      notify(g.reward ? `Objetivo concluído! Recompensa: ${g.reward}` : 'Objetivo concluído! Combine a recompensa com o Mestre.');
      renderGoalsSection();
    }));
    box.querySelectorAll('.goal-reopen').forEach(b => b.addEventListener('click', () => { goalOf(b).done = false; renderGoalsSection(); }));
    box.querySelector('#goal-add').addEventListener('click', () => {
      const g = normalizeGoals([{}])[0];
      p.goals.push(g); renderGoalsSection();
      box.querySelector(`.goal-row[data-id="${g.id}"] .goal-name`)?.focus();
    });
    box.querySelector('#goal-speak-ideal')?.addEventListener('click', () => speakFirstIdeal());
    box.querySelectorAll('[data-train]').forEach(b => b.addEventListener('click', async () => {
      const root = metalGoals().find(t => t.root && t.root.id === +b.dataset.train)?.root;
      if (root && await toggleAndRefresh(root)) notify(`Objetivo concluído: ${root.cls} completa`);
    }));
  }

  return { init, render: renderGoalsSection, normalize: normalizeGoals, metalGoals, radiantGoal, equipmentList };
})();
