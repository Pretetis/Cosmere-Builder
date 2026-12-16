// Testes de fumaça: o site abre, carrega personagens e gera as fichas sem erro.
// Cada teste cobre algo que já quebrou ou que é caro de conferir à mão.
const { test, expect } = require('@playwright/test');
const { openApp, loadCharacter, captureDownload } = require('./helpers');

test.describe('Cosmere Builder', () => {
  test('abre sem erros e com os dados dos dois livros', async ({ page }) => {
    await openApp(page);
    const counts = await page.evaluate(() => ({
      skills: CosData.ALL_SKILLS.length,
      radiant: (CosData.RADIANT_SKILLS || []).length,
      metal: CosData.METAL_SKILLS.length,
      mistbornHeroic: CosData.ALL_SKILLS.filter(s => s.book === 'mistborn').length,
    }));
    expect(counts.skills).toBeGreaterThan(100);
    expect(counts.radiant).toBeGreaterThan(50);
    expect(counts.metal).toBeGreaterThan(100);
    expect(counts.mistbornHeroic).toBeGreaterThan(10);
    expect(page.__errors).toEqual([]);
  });

  test('seção Objetivos recolhida não ocupa espaço na barra lateral', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'brumoso');
    const section = page.locator('#goals-section');
    await expect(section).toHaveClass(/collapsed/);
    const h = await page.locator('#goals-list').evaluate(el => el.getBoundingClientRect().height);
    expect(h).toBe(0);
    // Aberta, mostra o objetivo do personagem
    await page.locator('#goals-toggle').click();
    const values = await page.locator('#goals-list input').evaluateAll(els => els.map(e => e.value));
    expect(values).toContain('Encontrar o mentor');
    // O Propósito fica na seção própria
    await page.locator('#identity-toggle').click();
    await expect(page.locator('#goal-purpose')).toHaveValue('Proteger a vila');
  });

  test('personagem Metalnascido com estacas: efeitos e estacas 3D', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'brumoso');
    await expect(page.locator('body')).toHaveClass(/hemalurgy-2/);
    // Cada estaca vai para a árvore do seu metal quando ela está na cena; sem a árvore, fica na raiz
    await page.waitForFunction(() => SkillRenderer.getSpikes().length === 2);
    const before = await page.evaluate(() => SkillRenderer.getSpikes());
    const ferro = before.find(s => s.metal === 'ferro');
    const bronze = before.find(s => s.metal === 'bronze');
    expect(ferro.atTree).toBe(true);
    expect(Math.hypot(ferro.x, ferro.y)).toBeGreaterThan(3);
    expect(bronze.atTree).toBe(false);
    expect(Math.hypot(bronze.x, bronze.y)).toBeLessThan(2);
    // Zoom não muda o tamanho nem o lugar das estacas
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, -1500);
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => SkillRenderer.getSpikes());
    for (const s of after) {
      const b = before.find(x => x.metal === s.metal);
      expect(s.scale).toBeCloseTo(b.scale, 5);
      expect(s.x).toBeCloseTo(b.x, 3);
      expect(s.y).toBeCloseTo(b.y, 3);
    }
    expect(page.__errors).toEqual([]);
  });

  test('ficha em PDF (pdf-lib) sai com as páginas extras', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'brumoso');
    const file = await captureDownload(page, '() => App.exportToSheet()');
    expect(file).not.toBeNull();
    expect(file.name).toMatch(/\.pdf$/);
    const pages = await page.evaluate(async b64 => {
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      return (await PDFLib.PDFDocument.load(bytes)).getPageCount();
    }, file.base64);
    expect(pages).toBeGreaterThanOrEqual(3);
    expect(page.__errors).toEqual([]);
  });

  for (const kind of ['brumoso', 'radiante']) {
    test(`Ficha Temática monta o HTML (${kind})`, async ({ page }) => {
      await openApp(page);
      await loadCharacter(page, kind);
      const html = await page.evaluate(async () => {
        let out = '';
        const fake = { document: { write: h => { out += h; }, close() {}, open() { out = ''; } }, focus() {}, print() {}, close() {} };
        const orig = window.open;
        window.open = () => fake;
        try { await ThemedSheet.open({ autoPrint: false }); } finally { window.open = orig; }
        return out;
      });
      expect(html).toContain(kind === 'brumoso' ? 'Teste Brumoso' : 'Teste Radiante');
      expect(html).toContain('Objetivos');
      if (kind === 'brumoso') {
        expect(html).toContain('Encontrar o mentor');
        expect(html).toContain('Estacas Hemalúrgicas');
      }
      expect(html).not.toMatch(/\bundefined\b|\bNaN\b/);
      expect(page.__errors).toEqual([]);
    });
  }

  test('barra lateral: Tabela Metálica, cravar estaca e marcos de objetivo', async ({ page }) => {
    // Animação da estaca + 3D por software: costuma ficar perto de 60 s em máquina lenta
    test.setTimeout(120000);
    await openApp(page);
    await loadCharacter(page, 'novo');

    // Tabela Metálica: caminho Brumoso → metal Estanho → confirmar
    await page.locator('#metalborn-select .metalborn-choose-btn').click();
    await expect(page.locator('#metal-table')).toHaveClass(/visible/);
    await page.locator('#metal-table .mt-path[data-path="Brumoso"]').click();
    await page.locator('#metal-table .mt-metal[data-art="allo"][data-key="estanho"]').click();
    await page.locator('#metal-table .mt-confirm').click();
    await expect(page.locator('#metal-table')).not.toHaveClass(/visible/);
    await expect(page.locator('#metalborn-select')).toContainText('Brumoso');
    expect(await page.evaluate(() => App.state.profile.metalborn))
      .toMatchObject({ path: 'Brumoso', allo: ['estanho'], feru: [], locked: false });

    // Cravar estaca: escolhe o metal (atributo, sem poder), anima e entra na árvore 3D
    await expect(page.locator('#spikes-section')).toBeVisible();
    await page.locator('#spike-add').click();
    await page.locator('#spike-metal').selectOption('ferro');
    await page.locator('#spike-place').fill('ombro');
    await page.locator('#spike-ok').click();
    await expect(page.locator('#spike-overlay')).toBeVisible();
    // Pula a animação; em máquina lenta ela pode já ter acabado antes do clique
    await page.locator('#spike-overlay').click({ timeout: 5000 }).catch(() => {});
    await expect(page.locator('#spike-overlay')).toHaveCount(0);
    await expect(page.locator('body')).toHaveClass(/hemalurgy-1/);
    await expect(page.locator('#spikes-select .spike-row')).toHaveCount(1);
    await page.waitForFunction(() => SkillRenderer.getSpikes().length === 1);

    // Objetivos: novo objetivo, 3 marcos e concluir
    await page.locator('#goals-toggle').click();
    await page.locator('#goal-add').click();
    await page.locator('#goals-list .goal-row:not(.metal) .goal-name').fill('Achar a casa');
    await page.locator('#goals-list .goal-row:not(.metal) .gm[data-i="2"]').click();
    await page.locator('#goals-list .goal-finish').click();
    const goals = await page.evaluate(() => App.state.profile.goals);
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ name: 'Achar a casa', done: true });
    expect(goals[0].marks.every(m => m.done)).toBe(true);
    expect(page.__errors).toEqual([]);
  });

  test('celular: contraste reforçado e estacas no lugar', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openApp(page);
    await loadCharacter(page, 'brumoso');
    const filter = await page.locator('#viewport canvas').evaluate(c => getComputedStyle(c).filter);
    expect(filter).toContain('brightness');
    await page.waitForFunction(() => SkillRenderer.getSpikes().length === 2);
    const spikes = await page.evaluate(() => SkillRenderer.getSpikes());
    expect(spikes.find(s => s.metal === 'ferro').atTree).toBe(true);
    expect(page.__errors).toEqual([]);
  });

  test('backup de todos os personagens: baixar e restaurar sem duplicar', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'brumoso');
    await loadCharacter(page, 'radiante');
    const file = await captureDownload(page, '() => SavesManager.exportAllSaves()');
    expect(file.name).toMatch(/^cosmere-personagens-\d{4}-\d{2}-\d{2}\.json$/);
    const result = await page.evaluate(async b64 => {
      const text = decodeURIComponent(escape(atob(b64)));
      const data = JSON.parse(text);
      const again = await SavesManager.importSavesFile(new File([text], 'b.json'));
      // Apaga um personagem e restaura do arquivo
      const saves = JSON.parse(localStorage.getItem('cosmere_rpg_saves_v2')).filter(s => s.id !== 1001);
      localStorage.setItem('cosmere_rpg_saves_v2', JSON.stringify(saves));
      const restored = await SavesManager.importSavesFile(new File([text], 'b.json'));
      const ids = JSON.parse(localStorage.getItem('cosmere_rpg_saves_v2')).map(s => s.id).sort();
      return { format: data.format, n: data.saves.length, again, restored, ids, reminder: SavesManager.needsBackupReminder() };
    }, file.base64);
    expect(result).toEqual({ format: 'cosmere-builder-personagens', n: 2, again: 0, restored: 1, ids: [1001, 1002], reminder: false });
  });

  test('lembrete de backup aparece quando o último é antigo', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    await page.evaluate(() => {
      localStorage.setItem('cosmere_last_backup', String(Date.now() - 10 * 864e5));
      SavesManager.showBackupReminder();
    });
    await expect(page.locator('#backup-reminder')).toBeVisible();
    await page.locator('#br-later').click();
    await expect(page.locator('#backup-reminder')).toHaveCount(0);
    expect(await page.evaluate(() => SavesManager.needsBackupReminder())).toBe(false);
  });
});
