// ============================================================
// Cosmere RPG Skill Tree - Save / Load System
// Módulo autônomo: CRUD localStorage + modal de saves
// Depende de: CosData (global)
// Callbacks obrigatórios via SavesManager.init()
// ============================================================

const SavesManager = (() => {

  const SAVES_KEY = 'cosmere_rpg_saves_v2';
  const MAX_SAVES = 20;
  // Backup de todos os personagens num arquivo só, e o lembrete para fazê-lo
  const BACKUP_FORMAT = 'cosmere-builder-personagens';
  const LAST_BACKUP_KEY = 'cosmere_last_backup';
  const SNOOZE_KEY = 'cosmere_backup_snooze';
  const DAY = 24 * 60 * 60 * 1000;
  const REMIND_AFTER_DAYS = 7;
  const SNOOZE_DAYS = 3;

  let _getSerializedState, _applyState, _notify;

  // Recebe callbacks do app.js para não depender de state diretamente
  function init({ getSerializedState, applyState, notify }) {
    _getSerializedState = getSerializedState;
    _applyState        = applyState;
    _notify            = notify;
  }

  // ---- CRUD ----

  function getSaves() {
    try {
      const raw   = localStorage.getItem(SAVES_KEY);
      const saves = raw ? JSON.parse(raw) : [];

      // Migra save antigo (chave legada) se existir e não houver saves novos ainda
      if (saves.length === 0) {
        const legacy = localStorage.getItem('cosmere_rpg_profile');
        if (legacy) {
          const data     = JSON.parse(legacy);
          const migrated = {
            id:      Date.now(),
            savedAt: new Date().toISOString(),
            summary: buildSaveSummary(data),
            ...data,
          };
          saves.push(migrated);
          localStorage.setItem(SAVES_KEY, JSON.stringify(saves));
          localStorage.removeItem('cosmere_rpg_profile');
        }
      }

      return saves;
    } catch (e) {
      return [];
    }
  }

  function writeSaves(saves) {
    try {
      localStorage.setItem(SAVES_KEY, JSON.stringify(saves));
      return true;
    } catch (e) {
      // Se falhou por quota (imagem muito grande), tenta salvar sem o retrato
      if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
        const trimmed = saves.map(sv => {
          if (!sv.profile?.portrait) return sv;
          return { ...sv, profile: { ...sv.profile, portrait: null } };
        });
        try {
          localStorage.setItem(SAVES_KEY, JSON.stringify(trimmed));
          if (_notify) _notify('Save criado (imagem de aparência omitida — muito grande para o cache)');
          return true;
        } catch (e2) {
          if (_notify) _notify('Erro ao salvar: cache cheio. Exclua saves antigos.');
          return false;
        }
      }
      if (_notify) _notify('Erro ao salvar: ' + e.message);
      return false;
    }
  }

  function buildSaveSummary(data) {
    const p          = data.profile || {};
    const unlockedIds = data.unlockedSkills || [];
    const allSkills  = [...(CosData.ALL_SKILLS || CosData.SKILLS), ...CosData.RADIANT_SKILLS];
    const classes    = [...new Set(
      unlockedIds
        .map(id => { const s = allSkills.find(sk => sk.id === id); return s ? s.cls : null; })
        .filter(c => c && CosData.CLASSES.includes(c))
    )];
    return {
      name:         p.name        || 'Sem Nome',
      level:        p.level       || 1,
      race:         p.race        || 'human',
      radiantClass: p.radiantClass || null,
      metalborn:    p.metalborn ? p.metalborn.path : null,
      setting:      p.setting     || 'stormlight',
      classes,
    };
  }

  function formatSaveDate(isoStr) {
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('pt-BR') + ' ' +
             d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  // ---- MODAL ----

  function showSavesModal() {
    const modal = document.getElementById('saves-modal');
    if (!modal) return;
    renderSavesModal();
    modal.classList.add('visible');
  }

  function hideSavesModal() {
    const modal = document.getElementById('saves-modal');
    if (modal) modal.classList.remove('visible');
  }

  function renderSavesModal() {
    const modal = document.getElementById('saves-modal');
    if (!modal) return;
    const saves = getSaves();

    const slotsHTML = saves.length === 0
      ? `<div class="sm-empty">Nenhum save encontrado.</div>`
      : saves.slice().reverse().map(sv => {
          const s       = sv.summary || {};
          const nameTxt = s.name || 'Sem Nome';
          const lvlTxt  = `Nível ${s.level || 1}`;
          const raceTxt = { singer: 'Cantor', kandra: 'Kandra', koloss: 'Sangue-Koloss' }[s.race] || 'Humano';
          const classTxt = [
            ...(s.classes     || []),
            ...(s.radiantClass ? [s.radiantClass] : []),
            ...(s.metalborn ? [s.metalborn] : []),
          ].join(' · ') || '—';
          const settingTxt = { stormlight: 'Stormlight', mistborn: 'Mistborn', misto: 'Misto' }[s.setting || 'stormlight'];
          const dateTxt = formatSaveDate(sv.savedAt);
          return `
            <div class="sm-slot" data-id="${sv.id}">
              <div class="sm-slot-info">
                <div class="sm-slot-name">${nameTxt}</div>
                <div class="sm-slot-meta">${settingTxt} · ${lvlTxt} · ${raceTxt} · ${classTxt}</div>
                <div class="sm-slot-date">${dateTxt}</div>
              </div>
              <div class="sm-slot-actions">
                <button class="btn primary sm-load-btn" data-id="${sv.id}">Carregar</button>
                <button class="btn sm-replace-btn" data-id="${sv.id}" title="Substituir com o personagem atual">Substituir</button>
                <button class="btn sm-cmp-btn" data-id="${sv.id}" title="Comparar com o personagem aberto agora">Comparar</button>
                <button class="btn danger sm-del-btn" data-id="${sv.id}" title="Excluir">✕</button>
              </div>
            </div>`;
        }).join('');

    modal.innerHTML = `
      <div class="sm-backdrop"></div>
      <div class="sm-content">
        <div class="sm-header">
          <span class="sm-title">Saves</span>
          <button class="sm-close" id="sm-close-btn">&times;</button>
        </div>
        <div class="sm-body">
          <div class="sm-save-btn-row">
            <button class="btn primary" id="sm-save-current">Salvar Personagem Atual</button>
          </div>
          ${slotsHTML}
          <div class="sm-backup-row">
            <button class="btn" id="sm-backup-all"${saves.length ? '' : ' disabled'}>Baixar backup de todos</button>
            <button class="btn" id="sm-backup-restore">Restaurar backup</button>
            <input type="file" id="sm-backup-file" accept=".json,application/json" hidden>
          </div>
          <div class="sm-notice">
            <strong>⚠ Atenção:</strong> Os saves ficam apenas no cache do navegador (localStorage).
            Limpar o histórico ou os dados do site <strong>apagará todos os saves permanentemente</strong>.
            Baixe um backup de vez em quando e guarde o arquivo; ele também leva os personagens para outro aparelho.
            <div class="sm-backup-when">Último backup: ${lastBackupLabel()}</div>
          </div>
        </div>
      </div>
    `;

    modal.querySelector('#sm-close-btn')?.addEventListener('click', hideSavesModal);
    modal.querySelector('.sm-backdrop')?.addEventListener('click', hideSavesModal);

    modal.querySelector('#sm-save-current')?.addEventListener('click', () => {
      const saves = getSaves();
      if (saves.length >= MAX_SAVES) {
        _notify(`Limite de ${MAX_SAVES} saves atingido. Exclua um para continuar.`);
        return;
      }
      const data  = _getSerializedState();
      const entry = {
        id:      Date.now(),
        savedAt: new Date().toISOString(),
        summary: buildSaveSummary(data),
        ...data,
      };
      saves.push(entry);
      writeSaves(saves);
      _notify('Personagem salvo!');
      renderSavesModal();
    });

    modal.querySelector('#sm-backup-all')?.addEventListener('click', () => { exportAllSaves(); renderSavesModal(); });
    const fileInput = modal.querySelector('#sm-backup-file');
    modal.querySelector('#sm-backup-restore')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      await importSavesFile(file);
      renderSavesModal();
    });

    modal.querySelectorAll('.sm-load-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id   = Number(btn.dataset.id);
        const saves = getSaves();
        const sv   = saves.find(s => s.id === id);
        if (!sv) { _notify('Save não encontrado'); return; }
        // Avisa antes: applyState pode emitir um aviso próprio que deve ficar visível
        applyAndPersist(saves, sv);
        hideSavesModal();
      });
    });

    modal.querySelectorAll('.sm-replace-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id     = Number(btn.dataset.id);
        const saves  = getSaves();
        const idx    = saves.findIndex(s => s.id === id);
        if (idx < 0) { _notify('Save não encontrado'); return; }
        const sv     = saves[idx];
        const label  = sv.summary?.name || 'este save';
        if (!confirm(`Substituir "${label}" pelo personagem atual?\nEsta ação não pode ser desfeita.`)) return;
        const data   = _getSerializedState();
        saves[idx]   = {
          id:      sv.id,          // mantém o mesmo id para preservar a posição
          savedAt: new Date().toISOString(),
          summary: buildSaveSummary(data),
          ...data,
        };
        if (writeSaves(saves)) _notify('Save substituído!');
        renderSavesModal();
      });
    });

    // Comparar o personagem aberto com um save (js/compare.js)
    modal.querySelectorAll('.sm-cmp-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const sv = getSaves().find(s => s.id === Number(btn.dataset.id));
        if (!sv || typeof Compare === 'undefined') return;
        Compare.show({ ..._getSerializedState(), _label: 'aberto agora' }, { ...sv, _label: 'save' });
      });
    });

    modal.querySelectorAll('.sm-del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id   = Number(btn.dataset.id);
        const saves = getSaves().filter(s => s.id !== id);
        writeSaves(saves);
        renderSavesModal();
      });
    });
  }

  // ---- BACKUP DE TODOS OS PERSONAGENS ----

  function lastBackupLabel() {
    const t = Number(localStorage.getItem(LAST_BACKUP_KEY)) || 0;
    return t ? formatSaveDate(new Date(t).toISOString()) : 'nunca';
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportAllSaves() {
    const saves = getSaves();
    if (!saves.length) { if (_notify) _notify('Nenhum personagem salvo para o backup.'); return false; }
    const stamp = new Date().toISOString().slice(0, 10);
    download(`cosmere-personagens-${stamp}.json`,
      JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), saves }, null, 1));
    localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
    localStorage.removeItem(SNOOZE_KEY);
    hideBackupReminder();
    if (_notify) _notify(`Backup de ${saves.length} personage${saves.length === 1 ? 'm' : 'ns'} baixado.`);
    return true;
  }

  // Junta os personagens do arquivo aos que já existem: o mesmo save (id e data iguais)
  // não duplica; um save diferente com o mesmo id entra com id novo
  async function importSavesFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); }
    catch (e) { if (_notify) _notify('Arquivo inválido: não é um JSON.'); return 0; }
    const incoming = Array.isArray(data) ? data : (data && data.format === BACKUP_FORMAT ? data.saves : null);
    if (!Array.isArray(incoming)) { if (_notify) _notify('Este arquivo não é um backup de personagens do Cosmere Builder.'); return 0; }
    const saves = getSaves();
    let added = 0, skipped = 0, full = 0, nextId = Date.now();
    for (const sv of incoming) {
      if (!sv || typeof sv !== 'object' || !sv.profile) { skipped++; continue; }
      const same = saves.find(x => x.id === sv.id);
      if (same && same.savedAt === sv.savedAt) { skipped++; continue; }
      if (saves.length >= MAX_SAVES) { full++; continue; }
      const entry = { ...sv, summary: sv.summary || buildSaveSummary(sv) };
      if (same || saves.some(x => x.id === entry.id) || typeof entry.id !== 'number') entry.id = nextId++;
      saves.push(entry);
      added++;
    }
    if (added && !writeSaves(saves)) return 0;
    const parts = [`${added} personage${added === 1 ? 'm' : 'ns'} restaurado${added === 1 ? '' : 's'}`];
    if (skipped) parts.push(`${skipped} já existia${skipped === 1 ? '' : 'm'}`);
    if (full) parts.push(`${full} não coube${full === 1 ? '' : 'ram'} (limite de ${MAX_SAVES})`);
    if (_notify) _notify(parts.join(' · '));
    return added;
  }

  // Lembrete: há personagem salvo depois do último backup, e esse backup tem mais de
  // uma semana (ou nunca foi feito). "Depois" adia por alguns dias.
  function needsBackupReminder(now = Date.now()) {
    const saves = getSaves();
    if (!saves.length) return false;
    const last   = Number(localStorage.getItem(LAST_BACKUP_KEY)) || 0;
    const snooze = Number(localStorage.getItem(SNOOZE_KEY)) || 0;
    if (snooze > now) return false;
    const newest = Math.max(...saves.map(sv => new Date(sv.savedAt || 0).getTime() || 0));
    if (newest <= last) return false;
    if (!last) {
      // Nunca fez backup: espera o personagem mais antigo ter pelo menos um dia
      const oldest = Math.min(...saves.map(sv => new Date(sv.savedAt || 0).getTime() || now));
      return now - oldest >= DAY;
    }
    return now - last >= REMIND_AFTER_DAYS * DAY;
  }

  function hideBackupReminder() {
    document.getElementById('backup-reminder')?.remove();
  }

  function showBackupReminder() {
    if (!needsBackupReminder() || document.getElementById('backup-reminder')) return false;
    const last = Number(localStorage.getItem(LAST_BACKUP_KEY)) || 0;
    const days = last ? Math.floor((Date.now() - last) / DAY) : 0;
    const el = document.createElement('div');
    el.id = 'backup-reminder';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div class="br-text"><strong>Faça um backup dos seus personagens.</strong>
        ${last ? `O último foi há ${days} dias.` : 'Você ainda não baixou nenhum.'}
        Eles ficam só neste navegador: limpar os dados do site apaga tudo.</div>
      <div class="br-actions">
        <button class="btn primary" id="br-now">Baixar backup</button>
        <button class="btn" id="br-later">Depois</button>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('#br-now').addEventListener('click', exportAllSaves);
    el.querySelector('#br-later').addEventListener('click', () => {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * DAY));
      hideBackupReminder();
    });
    return true;
  }

  // ---- ENTRADA RÁPIDA (tela inicial) ----

  // Saves mais recentes primeiro, só com o que o card precisa
  function getRecentSaves(limit = 4) {
    return getSaves()
      .slice()
      .sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0))
      .slice(0, limit)
      .map(sv => ({
        id:        sv.id,
        dateLabel: formatSaveDate(sv.savedAt),
        summary:   sv.summary || buildSaveSummary(sv),
        portrait:  sv.profile?.portrait || null,
      }));
  }

  // Carrega e, se o app corrigiu algo ao abrir (ex.: ponto extra do nível 5), regrava o save
  function applyAndPersist(saves, sv) {
    _notify(`${sv.summary?.name || 'Personagem'} carregado!`);
    _applyState(sv);
    if (sv._attrFixed) {
      delete sv._attrFixed;
      writeSaves(saves);
    }
  }

  function loadSave(id) {
    const saves = getSaves();
    const sv = saves.find(s => s.id === id);
    if (!sv) { _notify('Save não encontrado'); return false; }
    applyAndPersist(saves, sv);
    return true;
  }

  return { init, isReady: () => !!_applyState, showSavesModal, hideSavesModal, getRecentSaves, loadSave,
           exportAllSaves, importSavesFile, needsBackupReminder, showBackupReminder };

})();
