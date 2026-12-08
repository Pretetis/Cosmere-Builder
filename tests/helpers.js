// Ajudantes dos testes: abrir o site limpo e montar personagens sintéticos.
// Os personagens são criados aqui mesmo (nada de fichas de aventuras publicadas).
const { expect } = require('@playwright/test');

// Abre o site com o localStorage vazio e espera os dados do jogo carregarem.
// Guarda os erros de página/console em page.__errors para os testes conferirem.
async function openApp(page) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.__errors.push(m.text() + ' @ ' + ((m.location() || {}).url || '')); });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__cleared')) { localStorage.clear(); sessionStorage.setItem('__cleared', '1'); }
  });
  await page.goto('/index.html');
  // Os módulos são `const` globais (não viram window.X): typeof funciona
  await page.waitForFunction(() => typeof CosData !== 'undefined' && CosData.ALL_SKILLS && CosData.ALL_SKILLS.length > 0
    && CosData.METAL_SKILLS && CosData.METAL_SKILLS.length > 0
    && typeof SavesManager !== 'undefined' && SavesManager.isReady() && typeof App !== 'undefined');
}

// Cria um save no localStorage e carrega o personagem pelo caminho normal do site.
// kind: 'brumoso' (Mistborn, Alomancia de Ferro treinada, estacas, objetivos) ·
//       'novo' (Mistborn sem caminho, estacas nem objetivos) ·
//       'radiante' (Stormlight, Corredor dos Ventos)
async function loadCharacter(page, kind) {
  await page.evaluate(kind => {
    const root = cls => (CosData.getRootMetalSkill(cls) || {}).id;
    const now = new Date().toISOString();
    const base = {
      attributes: { forca: 2, velocidade: 2, intelecto: 2, vontade: 2, consciencia: 2, presenca: 2 },
      pericias: {}, radiantPericias: {}, metalPericias: { alomancia: 2, feruquimia: 0 },
      freeUnlockedSkills: [], singerFreeIds: [], grantedIds: [], spentTalents: 0, activeClass: '_all',
    };
    let save;
    if (kind === 'brumoso') {
      save = { ...base, id: 1001, savedAt: now,
        profile: { name: 'Teste Brumoso', level: 11, race: 'human', setting: 'mistborn', era: 'livre',
          metalborn: { path: 'Brumoso', allo: ['ferro'], feru: [], locked: true },
          spikes: [{ metal: 'ferro', power: null, place: 'ombro' }, { metal: 'bronze', power: 'cobre', place: 'peito' }],
          purpose: 'Proteger a vila', obstacle: 'Desconfia de nobres',
          goals: [{ id: 'g1', name: 'Encontrar o mentor', reward: 'Um aliado', done: false,
            marks: [{ done: true, note: 'Pista no mercado' }, { done: false, note: '' }, { done: false, note: '' }] }],
          metalGoalMarks: {} },
        unlockedSkills: [root('Brumoso'), root('Alomancia de Ferro')].filter(Boolean) };
    } else if (kind === 'novo') {
      // Mistborn sem caminho escolhido, sem estacas nem objetivos
      save = { ...base, id: 1003, savedAt: now,
        profile: { name: 'Teste Novo', level: 11, race: 'human', setting: 'mistborn', era: 'livre' },
        unlockedSkills: [] };
    } else {
      const wr = (CosData.RADIANT_SKILLS || []).find(s => s.cls === 'Corredor dos Ventos' && s.rank === 0);
      save = { ...base, id: 1002, savedAt: now,
        profile: { name: 'Teste Radiante', level: 3, race: 'human', setting: 'stormlight', radiantClass: 'Corredor dos Ventos' },
        unlockedSkills: [wr && wr.id].filter(Boolean) };
    }
    const saves = JSON.parse(localStorage.getItem('cosmere_rpg_saves_v2') || '[]').filter(s => s.id !== save.id);
    saves.push(save);
    localStorage.setItem('cosmere_rpg_saves_v2', JSON.stringify(saves));
    SavesManager.loadSave(save.id);
  }, kind);
  await expect(page.locator('#char-name, #profile-name, input[name="name"]').first()).toBeAttached();
}

// Roda fn interceptando o download (URL.createObjectURL + <a>.click) e devolve o conteúdo
async function captureDownload(page, fnSource) {
  return page.evaluate(async src => {
    let blob = null, name = null;
    const origURL = URL.createObjectURL, origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = b => { blob = b; return origURL.call(URL, b); };
    HTMLAnchorElement.prototype.click = function () { name = this.download; };
    try { await (0, eval)(src)(); } finally { URL.createObjectURL = origURL; HTMLAnchorElement.prototype.click = origClick; }
    if (!blob) return null;
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
    return { name, type: blob.type, size: buf.length, base64: btoa(bin) };
  }, fnSource);
}

module.exports = { openApp, loadCharacter, captureDownload };
