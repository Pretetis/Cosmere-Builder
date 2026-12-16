// Dados pessoais da marca d'água dos livros (nome, e-mail, CPF de quem comprou)
// nunca podem chegar às descrições, ao localStorage nem às fichas.
// Tudo aqui é inventado: CPF falso, nome e e-mail fictícios.
const { test, expect } = require('@playwright/test');
const { openApp, loadCharacter } = require('./helpers');

const FAKE = {
  cpf: '123.456.789-09',
  name: 'Fulano Ciclano Beltrano',
  email: 'fulano.teste@exemplo.com',
};
const leaks = txt => [FAKE.cpf, '12345678909', '123.456', '789-09', FAKE.name, FAKE.email, 'CPF', 'Licenciado para']
  .filter(s => String(txt).includes(s));

test('scrubPersonal tira CPF, e-mail e linha de licença em vários formatos', async ({ page }) => {
  await openApp(page);
  const out = await page.evaluate(F => {
    const s = PdfExtractor.scrubPersonal;
    return [
      s(`Você ganha +2 na defesa. CPF ${F.cpf} O alvo fica Atordoado.`),
      s(`Texto da regra\nLicenciado para ${F.name} (${F.email})\ncontinua aqui.`),
      s(`Regra partida CPF\n123.456\u000e.789-09 no meio.`),
      s(`Número solto 12345678909 e outro 123 456 789-09 aqui.`),
      s(`Licenciado para ${F.name} · ${F.email}`),
      s('Custa 1.000 marcos e dura 2d6 rodadas; alcance 30 metros.'),
    ];
  }, FAKE);
  out.forEach(t => expect(leaks(t)).toEqual([]));
  expect(out[0]).toContain('O alvo fica Atordoado');
  expect(out[1]).toContain('continua aqui');
  // Números de regra continuam intactos
  expect(out[5]).toBe('Custa 1.000 marcos e dura 2d6 rodadas; alcance 30 metros.');
});

test('livro guardado com marca d\'água é limpo ao abrir e não vaza nas fichas', async ({ page }) => {
  await openApp(page);
  await loadCharacter(page, 'radiante');
  // Um livro "antigo" no localStorage, salvo antes da limpeza, com o CPF no meio do texto
  const result = await page.evaluate(async F => {
    const skill = CosData.RADIANT_SKILLS.find(s => App.state.unlockedSkills.has(s.id) && !s.isPower) ||
      CosData.RADIANT_SKILLS.find(s => App.state.unlockedSkills.has(s.id));
    const dirty = `Você canaliza Luz das Tempestades. CPF ${F.cpf} Licenciado para ${F.name} (${F.email})\nO efeito dura uma cena.`;
    localStorage.setItem('cosmere_books_v2', JSON.stringify({
      'stormlight-pt': { book: 'stormlight', lang: 'pt', count: 1, loadedAt: '2026-12-01T00:00:00.000Z',
        descriptions: { [skill.name]: { description: dirty, desc: dirty } },
        basics: { 'fluxo:adesao': { description: dirty } } },
    }));
    PdfExtractor.loadAndApply();
    const stored = localStorage.getItem('cosmere_books_v2');
    let html = '';
    const fake = { document: { write: h => { html += h; }, close() {}, open() { html = ''; } }, focus() {}, print() {}, close() {} };
    const orig = window.open;
    window.open = () => fake;
    try { await ThemedSheet.open({ autoPrint: false }); } finally { window.open = orig; }
    return { stored, desc: skill.description, html, name: skill.name };
  }, FAKE);
  expect(leaks(result.stored)).toEqual([]);
  expect(leaks(result.desc)).toEqual([]);
  expect(result.desc).toContain('O efeito dura uma cena');
  expect(leaks(result.html)).toEqual([]);
  expect(page.__errors).toEqual([]);
});

test('backup de descrições antigo (com marca d\'água) é limpo ao importar', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async F => {
    const dirty = `Regra do talento. CPF ${F.cpf} Licenciado para ${F.name} (${F.email})\nFim da regra.`;
    const payload = { formato: 'cosmere-builder-descricoes', versao: 1, livros: {
      'stormlight-pt': { book: 'stormlight', lang: 'pt', privacy: 99,
        descriptions: { 'Talento Qualquer': { description: dirty } },
        basics: { 'fluxo:adesao': { description: dirty } } } } };
    const file = new File([JSON.stringify(payload)], 'backup.json', { type: 'application/json' });
    await PdfExtractor.importBackup(file);
    return localStorage.getItem('cosmere_books_v2');
  }, FAKE);
  expect(leaks(result)).toEqual([]);
  expect(result).toContain('Fim da regra');
  expect(page.__errors).toEqual([]);
});
