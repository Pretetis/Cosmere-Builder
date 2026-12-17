// Mecânicas e aparência: contas da ficha, especialidades, armas e armaduras,
// subir de nível guiado, remoção em cascata, Primeiro Ideal, efeito de desbloqueio,
// prévia da Ficha Temática, gaveta do celular e recorte do retrato.
// Personagens sintéticos (tests/helpers.js).
const { test, expect } = require('@playwright/test');
const { openApp, loadCharacter } = require('./helpers');

// Monta a Ficha Temática sem abrir janela (devolve o HTML)
const sheetHtml = page => page.evaluate(() => ThemedSheet.buildSheet({ autoPrint: false }));

test.describe('Mecânicas', () => {
  test('contas da ficha: tabela corrigida, carregar, desarmado e Deflexão', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante'); // atributos 2 em tudo
    // Valores pelas contas do app
    const st = await page.evaluate(() => {
      // Velocidade 1 e Força 8; o −/+ do nível só força o redesenho da barra
      App.state.attributes.velocidade = 1; App.state.attributes.forca = 8;
      document.getElementById('lvl-down').click(); document.getElementById('lvl-up').click();
      return document.getElementById('stats-grid').innerText;
    });
    expect(st).toContain('7,5m (5q)');            // era "7q"
    expect(st).toContain('2500kg / 1250kg');       // levantar / carregar
    expect(st).toMatch(/Desarmado\s+2d6/);         // Força 7–8
    expect(st).toMatch(/Deflexão\s+0/);
    expect(page.__errors).toEqual([]);
  });

  test('especialidades: 2 culturais + Intelecto, aviso do que falta e nas fichas', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante'); // Intelecto 2 → 4 especialidades
    await page.click('#expertise-toggle');
    await expect(page.locator('#expertise-count')).toHaveText('(0/4)');
    await page.click('#exp-add');
    await page.locator('.exp-row').last().locator('.exp-name').fill('Alethiano');
    await page.click('#exp-add');
    await page.locator('.exp-row').last().locator('.exp-kind').selectOption('arma');
    await page.locator('.exp-row').last().locator('.exp-name').fill('Lança Longa');
    await page.locator('.exp-row').last().locator('.exp-name').blur();
    await expect(page.locator('#expertise-count')).toHaveText('(2/4)');
    await expect(page.locator('.exp-status')).toContainText('Faltam escolher 2');
    const list = await page.evaluate(() => App.state.profile.expertises);
    expect(list).toEqual([{ name: 'Alethiano', kind: 'cultural' }, { name: 'Lança Longa', kind: 'arma' }]);
    // Mais Intelecto, mais vagas
    await page.evaluate(() => { App.state.attributes.intelecto = 3; Expertises.render(true); });
    await expect(page.locator('#expertise-count')).toHaveText('(2/5)');
    const html = await sheetHtml(page);
    expect(html).toContain('Especialidades');
    expect(html).toContain('Alethiano, Lança Longa <small>(arma)</small>');
    expect(page.__errors).toEqual([]);
  });

  test('armas e armaduras: ataque pela perícia, Deflexão da armadura vestida e ficha', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    await page.click('#gear-toggle');
    await page.click('#gear-add-arma');
    const w = page.locator('.gear-row.arma');
    await w.locator('[data-f=name]').fill('Lança Longa');
    await w.locator('[data-f=dmg]').fill('1d8 afiado');
    await w.locator('[data-f=skill]').selectOption('armamentoPesado');
    await expect(page.locator('.gear-row.arma .gear-attack')).toHaveText('+2'); // 0 graduações + Força 2
    await page.click('#gear-add-armadura');
    const a = page.locator('.gear-row.armadura').first();
    await a.locator('[data-f=name]').fill('Couro');
    await a.locator('[data-f=deflect]').fill('1');
    await a.locator('[data-f=deflect]').blur();
    await expect(page.locator('#stats-grid')).toContainText(/Deflexão\s*1/);
    // Uma segunda armadura vestida tira a primeira
    await page.click('#gear-add-armadura');
    const b = page.locator('.gear-row.armadura').nth(1);
    await b.locator('[data-f=name]').fill('Cota de Malha');
    await b.locator('[data-f=deflect]').fill('2');
    await b.locator('[data-f=deflect]').blur();
    await b.locator('[data-f=equipped]').check();
    const worn = await page.evaluate(() => App.state.profile.gear.filter(g => g.equipped).map(g => g.name));
    expect(worn).toEqual(['Cota de Malha']);
    await expect(page.locator('#stats-grid')).toContainText(/Deflexão\s*2/);
    const html = await sheetHtml(page);
    expect(html).toContain('<b>Lança Longa</b> <span class="atk">+2</span>');
    expect(html).toContain('<span>Deflexão</span><b>2</b>');
    expect(html).toContain('Cota de Malha — Deflexão 2 (vestida)');
    expect(page.__errors).toEqual([]);
  });

  test('subir de nível guiado: o que o nível dá e a lista do que falta', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante'); // nível 3
    await page.check('#test-mode');
    await page.click('#lvl-up');
    const modal = page.locator('#levelup-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Nível 4!');
    await expect(modal).toContainText('graduações de perícia');
    await page.click('#levelup-go');
    const tracker = page.locator('#levelup-tracker');
    await expect(tracker).toContainText('Nível 4: falta distribuir');
    await expect(tracker.locator('.lt-item')).not.toHaveCount(0);
    // Tirando tudo o que falta (saldo zerado), a lista fecha como completa
    await page.evaluate(() => {
      const b = { attr: 0, pericia: 0, talento: 0, flex: 0, expertise: 0 };
      LevelUp.init({ state: App.state, budget: () => b, derivedStats: () => ({}), testMode: () => true, goTo: () => {} });
      LevelUp.refresh();
    });
    await expect(tracker).toContainText('completo');
    expect(page.__errors).toEqual([]);
  });

  test('remover talento leva junto os que dependem dele (com confirmação)', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    const ids = await page.evaluate(async () => {
      App.state.profile.level = 10;
      const unique = x => CosData.SKILLS.filter(y => y.name === x.name).length === 1;
      // Cadeia raiz → filho → neto em que o neto depende só do filho
      for (const cls of CosData.CLASSES) {
        const pool = CosData.SKILLS.filter(s => s.cls === cls);
        const root = pool.find(s => s.rank === 0);
        for (const grand of pool.filter(s => s.deps.length === 1 && !s.reqStat && unique(s))) {
          const child = pool.find(s => s.name === grand.deps[0] && s.rank >= 1 && !s.reqStat && unique(s) && s.deps.length === 1 && s.deps[0] === root.name);
          if (!child) continue;
          await App.toggleSkill(root); await App.toggleSkill(child); await App.toggleSkill(grand);
          return { root: root.id, child: child.id, grand: grand.id, spent: App.state.spentTalents };
        }
      }
      return null;
    });
    expect(ids).not.toBeNull();
    expect(await page.evaluate(i => [i.root, i.child, i.grand].every(id => App.state.unlockedSkills.has(id)), ids)).toBe(true);
    await page.evaluate(id => App.showSkill(CosData.SKILLS.find(s => s.id === id)), ids.child);
    const btn = page.locator('#modal-action');
    await expect(btn).toHaveAttribute('data-cascade', '1');
    await btn.click();
    await expect(page.locator('.confirm-modal')).toBeVisible();
    await page.click('.confirm-modal [data-a="ok"]');
    const after = await page.evaluate(i => ({
      child: App.state.unlockedSkills.has(i.child), grand: App.state.unlockedSkills.has(i.grand),
      root: App.state.unlockedSkills.has(i.root), spent: App.state.spentTalents }), ids);
    expect(after).toEqual({ child: false, grand: false, root: true, spent: ids.spent - 2 });
    expect(page.__errors).toEqual([]);
  });

  test('Primeiro Ideal: Surtos só chegam ao concluir o objetivo', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    // Personagem novo de Ordem: o objetivo começa com o talento Primeiro Ideal (já comprado aqui)
    await page.evaluate(() => {
      App.state.profile.firstIdeal = { marks: 0, done: false };
      App.state.radiantPericias = {};
      document.getElementById('lvl-down').click(); document.getElementById('lvl-up').click();
    });
    await expect(page.locator('#pericias-grid .canone-surge-locked')).toHaveCount(2);
    await page.click('#goals-toggle');
    const card = page.locator('.goal-row.radiant');
    await expect(card).toContainText('Dizer o Primeiro Ideal');
    await card.locator('.gm').nth(2).click();
    await page.click('#goal-speak-ideal');
    await page.waitForFunction(() => App.state.profile.firstIdeal.done && !document.getElementById('radiant-oath-overlay'), null, { timeout: 20000 });
    const surges = await page.evaluate(() => [App.state.radiantPericias.adesao, App.state.radiantPericias.gravitacao]);
    expect(surges).toEqual([1, 1]);
    await expect(page.locator('#pericias-grid .canone-surge-locked')).toHaveCount(0);
    expect(page.__errors).toEqual([]);
  });

  test('efeito de desbloqueio na árvore', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    const ok = await page.evaluate(async () => {
      const root = CosData.SKILLS.find(s => s.cls === 'Agente' && s.rank === 0);
      await App.toggleSkill(root);
      return SkillRenderer.celebrate(root.id);
    });
    expect(ok).toBe(true);
    await page.waitForTimeout(1600); // o efeito termina e se limpa
    expect(page.__errors).toEqual([]);
  });
});

test.describe('Aparência', () => {
  test('prévia da Ficha Temática dentro do site', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    await page.click('#btn-themed-sheet');
    const prev = page.locator('#sheet-preview');
    await expect(prev).toHaveClass(/ready/, { timeout: 15000 });
    await expect(prev.locator('.sp-page')).not.toHaveCount(0);
    expect(await prev.locator('.sp-page').last().textContent()).toBe('Estatísticas');
    const name = await page.frameLocator('#sheet-preview .sp-frame').locator('.name').first().textContent();
    expect(name).toBe('Teste Radiante');
    await page.click('#sp-close');
    await expect(prev).toHaveCount(0);
    expect(page.__errors).toEqual([]);
  });

  test('Ficha Temática de personagem sem Ordem nem poder metálico', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'novo'); // sem Ordem e sem caminho Metalnascido
    expect(await page.evaluate(() => !App.state.profile.radiantOrder && !(App.state.profile.metalborn || {}).path)).toBe(true);
    const html = await sheetHtml(page);
    expect(html).toContain('Especialidades');
    await page.click('#btn-themed-sheet');
    await expect(page.locator('#sheet-preview')).toHaveClass(/ready/, { timeout: 15000 });
    expect(page.__errors).toEqual([]);
  });

  test('celular: barra lateral vira gaveta com abas', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openApp(page);
    await loadCharacter(page, 'radiante');
    await expect(page.locator('body')).toHaveClass(/has-drawer/);
    await page.click('#sidebar-reopen');
    await expect(page.locator('#drawer-tabs .drawer-tab')).toHaveCount(6);
    await expect(page.locator('#character-section')).toBeVisible();
    await expect(page.locator('#pericias-section')).toBeHidden();
    await page.click('.drawer-tab[data-tab="per"]');
    await expect(page.locator('#pericias-section')).toBeVisible();
    await expect(page.locator('#character-section')).toBeHidden();
    // A gaveta não cobre a tela toda: a árvore aparece em cima
    const top = await page.locator('#sidebar').evaluate(el => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThan(100);
    expect(page.__errors).toEqual([]);
  });

  test('recorte do retrato devolve 480×600', async ({ page }) => {
    await openApp(page);
    const size = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 500;
      c.getContext('2d').fillRect(0, 0, 900, 500);
      const p = PortraitCrop.open(c.toDataURL());
      await new Promise(r => setTimeout(r, 100));
      document.querySelector('.crop-modal [data-a="ok"]').click();
      const out = await p;
      const img = new Image(); await new Promise(r => { img.onload = r; img.src = out; });
      return [img.naturalWidth, img.naturalHeight, out.slice(0, 15)];
    });
    expect(size).toEqual([480, 600, 'data:image/jpeg']);
    expect(page.__errors).toEqual([]);
  });
});
