// Recursos de uso: modo teste, desfazer/refazer, busca, planejamento, comparação, offline e História do Personagem.
const { test, expect } = require('@playwright/test');
const { openApp, loadCharacter } = require('./helpers');

// Um talento mundano de rank >= 2 com pré-requisito (para o plano ter caminho)
const pickDeepSkill = page => page.evaluate(() => {
  // Nome único (o mesmo talento pode existir em várias trilhas)
  const unique = x => CosData.SKILLS.filter(y => y.name === x.name).length === 1;
  const s = CosData.SKILLS.find(x => x.cls === 'Guerreiro' && x.rank >= 2 && x.deps.length && !x.reqStat && unique(x));
  return { id: s.id, name: s.name, cls: s.cls };
});

test.describe('Recursos de uso', () => {
  test('modo teste deixa subir de nível sem gastar os pontos', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'novo'); // nível 11 com pontos de atributo sobrando
    const level = () => page.evaluate(() => App.state.profile.level);
    expect(await level()).toBe(11);
    await page.click('#lvl-up');
    expect(await level()).toBe(11); // bloqueado: há pontos para gastar
    await page.check('#test-mode');
    await expect(page.locator('#level-section .test-mode-badge')).toBeVisible();
    await page.click('#lvl-up');
    expect(await level()).toBe(12);
    // O quadro do nível novo aparece; "Distribuir" fecha
    await expect(page.locator('#levelup-modal')).toBeVisible();
    await page.click('#levelup-go');
    await expect(page.locator('#levelup-modal')).toHaveCount(0);
    // Fica gravado no navegador, não no personagem
    expect(await page.evaluate(() => localStorage.getItem('cosmere_test_mode'))).toBe('1');
    await page.uncheck('#test-mode');
    await page.click('#lvl-up');
    expect(await level()).toBe(12);
    expect(page.__errors).toEqual([]);
  });

  test('desfazer e refazer (botões e Ctrl+Z / Ctrl+Y)', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    await expect(page.locator('#btn-undo')).toBeDisabled(); // carregar limpa o histórico
    const root = await page.evaluate(() => CosData.SKILLS.find(s => s.cls === 'Agente' && s.rank === 0).id);
    const has = () => page.evaluate(id => App.state.unlockedSkills.has(id), root);
    await page.evaluate(id => App.toggleSkill(CosData.SKILLS.find(s => s.id === id)), root);
    expect(await has()).toBe(true);
    await page.click('#btn-undo');
    expect(await has()).toBe(false);
    await page.click('#btn-redo');
    expect(await has()).toBe(true);
    await page.locator('body').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.keyboard.press('Control+z');
    expect(await has()).toBe(false);
    await page.keyboard.press('Control+y');
    expect(await has()).toBe(true);
    // Trocar de aba não vira passo do histórico e o desfazer mantém a aba aberta
    await page.evaluate(() => { App.state.activeClass = 'Agente'; });
    await page.click('#btn-undo');
    expect(await page.evaluate(() => App.state.activeClass)).toBe('Agente');
    expect(page.__errors).toEqual([]);
  });

  test('busca acha o talento e abre a árvore dele', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    const target = await pickDeepSkill(page);
    // Na visão "Todas" o nó já está na cena (só move a câmera); de outra aba, troca de aba
    await page.locator('#class-tabs .class-tab', { hasText: 'Agente' }).click();
    await expect.poll(() => page.evaluate(() => App.state.activeClass)).toBe('Agente');
    await page.locator('body').click({ position: { x: 700, y: 400 } });
    await page.keyboard.press('/');
    await expect(page.locator('#skill-search')).toHaveClass(/open/);
    await page.fill('#skill-search-input', target.name.slice(0, -1).toLowerCase());
    await expect(page.locator('#skill-search-results .ss-item').first()).toBeVisible();
    // Escolhe o resultado certo pelo nome
    await page.locator('#skill-search-results .ss-item', { hasText: target.name }).first().click();
    await expect(page.locator('#skill-search')).not.toHaveClass(/open/);
    await expect.poll(() => page.evaluate(() => App.state.activeClass)).toBe(target.cls);
    // Sem acento também acha
    await page.click('#btn-search');
    await page.fill('#skill-search-input', 'golpe');
    await expect(page.locator('#skill-search-results li').first()).toBeVisible();
    expect(page.__errors).toEqual([]);
  });

  test('planejamento mostra o caminho e sai do plano quando comprado', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'radiante');
    const target = await pickDeepSkill(page);
    // Pelo botão do modal do talento
    await page.evaluate(id => App.showSkill(CosData.SKILLS.find(s => s.id === id)), target.id);
    await page.click('#modal-plan');
    await expect(page.locator('#modal-plan')).toHaveClass(/on/); // o modal reabre marcado
    await page.keyboard.press('Escape');
    await page.click('#plan-toggle');
    const row = page.locator('#plan-list .plan-row', { hasText: target.name });
    await expect(row).toBeVisible();
    await expect(row.locator('.plan-line.path')).toContainText('Antes:');
    await expect(page.locator('#plan-count')).toHaveText('(1)');
    const a = await page.evaluate(id => {
      const r = Planner.analyze(CosData.SKILLS.find(s => s.id === id));
      return { cost: r.cost, chain: r.chain.map(s => s.id) };
    }, target.id);
    expect(a.cost).toBeGreaterThan(1);
    expect(a.chain[a.chain.length - 1]).toBe(target.id);
    // O plano vai junto no save
    expect(await page.evaluate(() => App.state.profile.planned)).toEqual([target.id]);
    // Comprado: sai do plano
    await page.evaluate(id => { App.state.unlockedSkills.add(id); Planner.render(); }, target.id);
    expect(await page.evaluate(() => App.state.profile.planned)).toEqual([]);
    expect(page.__errors).toEqual([]);
  });

  test('compara o personagem aberto com um save', async ({ page }) => {
    await openApp(page);
    await loadCharacter(page, 'brumoso');
    await loadCharacter(page, 'radiante');
    // Especialidade e armadura vestida no personagem aberto
    await page.evaluate(() => {
      App.state.profile.expertises = [{ name: 'Alethiano', kind: 'cultural' }];
      App.state.profile.gear = [{ id: 'g1', kind: 'armadura', name: 'Couro', deflect: '1', equipped: true }];
    });
    await page.click('#btn-save');
    await page.locator('.sm-cmp-btn[data-id="1001"]').click(); // save do Brumoso
    const modal = page.locator('#compare-modal');
    await expect(modal).toHaveClass(/visible/);
    await expect(modal.locator('thead')).toContainText('Teste Radiante');
    await expect(modal.locator('thead')).toContainText('Teste Brumoso');
    await expect(modal).toContainText('Defesas');
    // Brumoso tem 2 estacas de metais diferentes: Espiritual 10 + 2 + 2 − 4
    const esp = modal.locator('tr', { hasText: 'Espiritual' }).locator('td');
    await expect(esp.nth(1)).toHaveText('10');
    const exp = modal.locator('tr', { hasText: 'Especialidades' }).locator('td');
    await expect(exp.nth(0)).toHaveText('Alethiano');
    await expect(exp.nth(1)).toHaveText('—');
    await expect(modal.locator('tr', { hasText: 'Armadura vestida' }).locator('td').nth(0)).toHaveText('Couro (1)');
    await page.keyboard.press('Escape');
    await expect(modal).not.toHaveClass(/visible/);
    expect(page.__errors).toEqual([]);
  });

  test.describe('offline', () => {
    test.use({ serviceWorkers: 'allow' });
    test('instalável e offline: manifest e service worker', async ({ page }) => {
    await openApp(page);
    const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    const cached = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      // Espera a instalação terminar de guardar o esqueleto
      for (let i = 0; i < 50; i++) {
        if (await caches.match('index.html') && await caches.match('js/app.js')) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return false;
    });
    expect(cached).toBe(true);
    // Primeira visita: o service worker assume sem aviso
    await expect(page.locator('#update-toast')).toHaveCount(0);
    // Com o site já guardado, uma versão nova assumindo mostra o aviso de recarregar
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
    await expect(page.locator('#update-toast')).toBeVisible();
    await page.click('#update-toast [data-a="later"]');
    await expect(page.locator('#update-toast')).toHaveCount(0);
    expect(page.__errors).toEqual([]);
    });
  });
});

test('Histórico, Propósito, Obstáculo e Equipamento: perfil, barra lateral e Ficha Temática', async ({ page }) => {
  await openApp(page);
  await loadCharacter(page, 'radiante');
  // Histórico pelo modal do perfil (o mesmo campo da criação)
  await page.locator('#btn-edit-profile').click();
  await page.locator('#pm-background-input').fill('Cresceu num vilarejo de pescadores.\nServiu dois anos na guarda.');
  await page.locator('#pm-confirm-btn').click();
  expect(await page.evaluate(() => App.state.profile.background)).toContain('Serviu dois anos');
  await page.locator('#identity-toggle').click();
  await expect(page.locator('#char-background')).toHaveValue(/vilarejo de pescadores/);
  await page.locator('#goal-purpose').fill('Proteger a família');
  await page.locator('#goal-obstacle').fill('Medo de altura');
  await page.locator('#char-equipment').fill('Lança\nUniforme\n\nKit de primeiros socorros');
  await expect(page.locator('#identity-count')).toHaveText('(3 itens)');
  const prof = await page.evaluate(() => App.state.profile);
  expect(prof.purpose).toBe('Proteger a família');
  expect(prof.equipment.split('\n').filter(Boolean)).toHaveLength(3);
  // Objetivos não repete os campos
  await expect(page.locator('#goals-list #goal-purpose')).toHaveCount(0);

  const html = await page.evaluate(async () => {
    let out = '';
    const fake = { document: { write: h => { out += h; }, close() {}, open() { out = ''; } }, focus() {}, print() {}, close() {} };
    const orig = window.open;
    window.open = () => fake;
    try { await ThemedSheet.open({ autoPrint: false }); } finally { window.open = orig; }
    return out;
  });
  expect(html).toContain('Propósito e Obstáculo');
  expect(html).toContain('Proteger a família');
  expect(html).toContain('Medo de altura');
  expect(html).toContain('<div class="eq">Kit de primeiros socorros</div>');
  expect(html).toContain('Histórico e Anotações');
  expect(html).toContain('<p>Serviu dois anos na guarda.</p>');
  if (process.env.SHEET_SHOT) {
    const sheet = await page.context().newPage();
    await sheet.setContent(html, { waitUntil: 'load' });
    await sheet.waitForTimeout(800);
    await sheet.locator('#p2').screenshot({ path: process.env.SHEET_SHOT });
    await sheet.close();
  }
  expect(page.__errors).toEqual([]);
});
