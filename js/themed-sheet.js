// ============================================================
// Cosmere RPG Skill Tree - Ficha Temática
// Monta a ficha em HTML (tema por Ordem Radiante) numa janela nova
// e abre a impressão do navegador para salvar como PDF.
// Depende de: CosData, PdfExtractor, ActivationIcons (globais)
// Callbacks obrigatórios via ThemedSheet.init()
// ============================================================

const ThemedSheet = (() => {

  let _getState, _getDerivedStats, _getBasicAbilities = () => [], _notify = () => {};

  function init({ getState, getDerivedStats, getBasicAbilities, notify }) {
    _getState = getState;
    _getDerivedStats = getDerivedStats;
    if (getBasicAbilities) _getBasicAbilities = getBasicAbilities;
    if (notify) _notify = notify;
  }

  // ---- TEMAS ----
  // order: cor principal · order2: brilho · ink: tom escuro · soft: fundo claro
  // spren: nome do espreno no livro (Talentos de Vínculo com ...)
  const THEMES = {
    'Corredor dos Ventos':      { glyph: 'svg/Windrunners_glyph.svg',   order: '#1f5fa8', order2: '#5ab0e6', ink: '#0e2f57', soft: '#dbe9f6', spren: 'Espreno de Honra' },
    'Rompe-Céu':                { glyph: 'svg/Skybreakers_glyph.svg',   order: '#9a6a12', order2: '#e0b04a', ink: '#4a3207', soft: '#f4e6c6', spren: 'Grão-espreno' },
    'Pulverizador':             { glyph: 'svg/Dustbringers_glyph.svg',  order: '#b3261e', order2: '#e8772e', ink: '#5c120d', soft: '#f6ddd3', spren: 'Espreno de Cinzas' },
    'Dançarino de Precipícios': { glyph: 'svg/Edgedancers_glyph.svg',   order: '#138a62', order2: '#4fc79a', ink: '#08422e', soft: '#d5efe5', spren: 'Espreno de Cultura' },
    'Sentinela da Verdade':     { glyph: 'svg/Truthwatchers_glyph.svg', order: '#127e78', order2: '#46c2b8', ink: '#083d3a', soft: '#d3eeeb', spren: 'Espreno de Névoa' },
    'Teceluz':                  { glyph: 'svg/Lightweavers_glyph.svg',  order: '#9a3e9c', order2: '#d98ad9', ink: '#4a1a4b', soft: '#f3dcf2', spren: 'Críptico' },
    'Alternauta':               { glyph: 'svg/elsecallers_glyph.svg',   order: '#4f5968', order2: '#9aa6b5', ink: '#232932', soft: '#e3e7ec', spren: 'Espreno de Tinta' },
    'Plasmador':                { glyph: 'svg/Willshapers_glyph.svg',   order: '#6d3fb0', order2: '#a77de0', ink: '#33195a', soft: '#e8ddf6', spren: 'Espreno de Luz' },
    'Guardião das Pedras':      { glyph: 'svg/Stonewards_glyph.svg',    order: '#8a5a2b', order2: '#c48a52', ink: '#42290f', soft: '#efe0cf', spren: 'Espreno Rochoso' },
  };
  // Personagem sem Ordem: tema neutro com o símbolo da cosmere
  const NEUTRAL = { glyph: 'svg/Cosmere_symbol.svg', order: '#3f4a66', order2: '#8b96b8', ink: '#1c2335', soft: '#dfe3ee' };

  // Scadrial: sem poder metálico, tons de cinza e cinzas
  const SCADRIAL = { glyph: 'svg/mundos/scadrial.svg', order: '#5a5048', order2: '#a3968a', ink: '#2a231e', soft: '#ebe5de', paper: '#f5f2ec' };

  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + rgbOf(a).map((v, i) =>
    Math.round(v + (rgbOf(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  // Cor de tinta legível a partir da cor do metal (alguns metais são quase brancos)
  const metalInk = c => mix(c, '#1d1b19', 0.4);

  // Símbolo do metal: o alomântico (Metals/) ou o feruquímico de Terris (Feruquemia/)
  const metalSvg = (metal, art) => art === 'feru' ? metal.svg.replace('/Metals/', '/Feruquemia/') : metal.svg;
  // Fragmento que fala com quem tem estacas: Ruína na Era 1 (e na livre), Harmonia na Era 2
  const SHARDS = {
    ruina:    { name: 'Ruína',    glyph: 'svg/Mistborn/Fragmentos/Ruina.svg',    color: '#7a1010' },
    harmonia: { name: 'Harmonia', glyph: 'svg/Mistborn/Fragmentos/Harmonia.svg', color: '#7a5a12' },
  };
  const shardFor = era => (era === 2 || era === '2') ? SHARDS.harmonia : SHARDS.ruina;

  // Mesmo matiz do metal com outra luminosidade: as cores dos metais são claras demais para o papel
  function shade(hex, light, satBoost = 1.25) {
    const [r, g, b] = rgbOf(hex).map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const l0 = (max + min) / 2;
    let h = 0, s = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    s = Math.min(1, s * satBoost);
    const c = (1 - Math.abs(2 * light - 1)) * s, x = c * (1 - Math.abs((h % 2 + 2) % 2 - 1)), m = light - c / 2;
    const [r1, g1, b1] = h < 0 ? [c, 0, x] : h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
    return '#' + [r1, g1, b1].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }

  // Paleta da ficha a partir do metal principal (e do segundo, no Duplonato)
  function metalPalette(primary, secondary, glyph, art) {
    return {
      ...SCADRIAL,
      glyph: glyph || metalSvg(primary, art),
      order: shade(primary.color, 0.36),
      order2: shade((secondary || primary).color, 0.62),
      ink: shade(primary.color, 0.17),
      soft: shade(primary.color, 0.9, 1),
      paper: shade(primary.color, 0.965, 0.6),
    };
  }


  // ---- HEMALURGIA: rachaduras e manchas ----
  // Gerador com semente (o mesmo personagem sempre racha do mesmo jeito)
  function rng(seedStr) {
    let h = 1779033703 ^ String(seedStr).length;
    for (const ch of String(seedStr)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
    return () => {
      h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  // Rachaduras que nascem das bordas e avançam para dentro, com galhos; level 1..3
  function crackPaths({ seed, level, w, h, color = '#5a0d0d', glow = '#b3261e', scale = 1 }) {
    if (!level) return '';
    const R = rng(seed);
    const count = [0, 3, 6, 9][level];
    const unit = Math.min(w, h) / 34 * scale;
    const out = [];
    const walk = (x, y, ang, steps, width, depth) => {
      const pts = [[x, y]];
      for (let i = 0; i < steps; i++) {
        ang += (R() - 0.5) * 0.9;
        const len = unit * (0.5 + R() * 0.9);
        x += Math.cos(ang) * len; y += Math.sin(ang) * len;
        pts.push([x, y]);
        if (depth < 2 && R() < 0.16 + level * 0.04) walk(x, y, ang + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.6), Math.max(2, Math.round(steps * 0.45)), width * 0.55, depth + 1);
      }
      const d = 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L');
      out.push(`<path d="${d}" stroke="${glow}" stroke-opacity="${0.06 + level * 0.03}" stroke-width="${(width * 3).toFixed(2)}"/>`,
               `<path d="${d}" stroke="${color}" stroke-opacity="${0.32 + level * 0.1}" stroke-width="${width.toFixed(2)}"/>`);
    };
    for (let k = 0; k < count; k++) {
      const side = Math.floor(R() * 4);
      const t = 0.08 + R() * 0.84;
      const [x, y, a] = side === 0 ? [t * w, 0, Math.PI / 2] : side === 1 ? [w, t * h, Math.PI] : side === 2 ? [t * w, h, -Math.PI / 2] : [0, t * h, 0];
      walk(x, y, a + (R() - 0.5) * 0.9, 3 + level * 2 + Math.floor(R() * 3), unit * (0.04 + level * 0.016), 0);
    }
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</g>`;
  }
  // Manchas de ferrugem/sangue espalhadas pela página
  function stainCircles({ seed, level, w, h }) {
    if (!level) return '';
    const R = rng(seed + ':m');
    const n = [0, 2, 4, 7][level];
    let out = '';
    for (let i = 0; i < n; i++) {
      const r = Math.min(w, h) * (0.04 + R() * 0.1);
      out += `<circle cx="${(R() * w).toFixed(1)}" cy="${(R() * h).toFixed(1)}" r="${r.toFixed(1)}" fill="url(#hs)" opacity="${(0.25 + level * 0.15).toFixed(2)}"/>`;
    }
    return `<defs><radialGradient id="hs"><stop offset="0" stop-color="#7a1810" stop-opacity=".22"/><stop offset=".6" stop-color="#8a2a14" stop-opacity=".1"/><stop offset="1" stop-color="#8a2a14" stop-opacity="0"/></radialGradient></defs>${out}`;
  }
  // Tema puxado para o vermelho de Ruína conforme o número de estacas
  function corruptTheme(theme, level) {
    if (!level) return theme;
    const t = [0, 0.22, 0.42, 0.62][level];
    return { ...theme, order: mix(theme.order, '#8b1a1a', t), order2: mix(theme.order2, '#c0392b', t),
      ink: mix(theme.ink, '#3a0808', t * 0.8), soft: mix(theme.soft, '#ecd2ca', t),
      paper: mix(theme.paper || '#faf6ee', '#ead8cb', t * 0.75) };
  }
  const SPIKE_STAGE = ['', 'Teia espiritual perturbada', 'Teia espiritual fraturada', 'À beira de ceder a um Fragmento'];

  // ---- IDEAIS: a ficha se enche de Luz das Tempestades a cada Ideal (0 = Ordem escolhida, nenhum jurado) ----
  const IDEAL_STAGE = ['Esfera apagada', 'Primeira centelha', 'A Luz desperta', 'O espreno se manifesta', 'Armadura Fractal'];
  // 0–1: cores frias e apagadas, como uma esfera sem Luz; do 2º em diante a cor da Ordem aparece inteira
  function infuseTheme(theme, il) {
    if (il == null || il >= 2) return theme;
    const t = il === 0 ? 0.6 : 0.3;
    return { ...theme, order: mix(theme.order, '#6c7076', t), order2: mix(theme.order2, '#a9adb2', t),
      ink: mix(theme.ink, '#2a2c30', t * 0.5), soft: mix(theme.soft, '#e6e6e4', t),
      paper: mix(theme.paper || '#faf6ee', '#f1f1ef', t) };
  }
  // Fitas de luz do espreno girando em volta do brasão (sempre o mesmo desenho para o mesmo personagem)
  function sprenRibbons(seed, il) {
    const R = rng(seed + ':spren');
    const n = il >= 3 ? 3 : 2;
    let out = '';
    for (let k = 0; k < n; k++) {
      // só do lado esquerdo do brasão (de baixo, passando pela esquerda, até o alto), para não cobrir o nome
      const a0 = Math.PI * (0.5 + R() * 0.25), span = Math.PI * (0.65 + R() * 0.4), r0 = 16.5 + R() * 2.5;
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const a = a0 + span * i / 24, r = r0 + Math.sin(i / 24 * Math.PI * (2 + k)) * 2.2;
        pts.push([20 + Math.cos(a) * r, 20 + Math.sin(a) * r]);
      }
      const d = 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L');
      out += `<path class="rb-glow" d="${d}"/><path class="rb" d="${d}" stroke-width="${(0.35 + k * 0.12).toFixed(2)}"/>`;
      const e = pts[pts.length - 1];
      out += `<circle class="rb-tip" cx="${e[0].toFixed(2)}" cy="${e[1].toFixed(2)}" r="${(0.55 + R() * 0.35).toFixed(2)}"/>`;
    }
    return `<svg class="spren-rb${il >= 3 ? ' vivid' : ''}" viewBox="0 0 40 40">${out}</svg>`;
  }
  // Espada Fractal: lâmina longa e levemente curva, guarda em asas e o glifo da Ordem gravado na base (ponta à direita)
  const shardblade = glyphUrl => `<svg class="blade" viewBox="0 0 600 44" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="bl-sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--order-soft)"/><stop offset=".42" stop-color="#ffffff"/><stop offset=".58" stop-color="var(--order-soft)"/><stop offset="1" stop-color="var(--order-2)"/></linearGradient></defs>
    <path class="bl-body" d="M128 14.5 C 250 12.5, 430 15, 556 20.6 L 597 22 L 556 23.4 C 430 29, 250 31.5, 128 29.5 Z"/>
    <path class="bl-flare" d="M128 14.5 C 134 6, 146 3.5, 156 7 C 162 4, 172 4.5, 178 9 C 184 7.5, 192 9, 196 12.8 C 170 13.2, 150 13.8, 128 14.5 Z"/>
    <path class="bl-flare" d="M128 29.5 C 136 35, 146 37, 154 34.5 C 160 33, 166 31.8, 170 30.6 C 156 30.2, 142 29.9, 128 29.5 Z"/>
    <path class="bl-fuller" d="M140 22 C 280 21.6, 420 21.8, 540 22"/>
    <path class="bl-guard" d="M128 22 C 121 11, 112 3, 100 1 C 107 8, 110 15, 108 22 C 110 29, 107 36, 100 43 C 112 41, 121 33, 128 22 Z"/>
    <circle class="bl-knot" cx="117" cy="22" r="4.6"/>
    <rect class="bl-grip" x="46" y="18" width="62" height="8" rx="2.5"/>
    <path class="bl-wrap" d="M54 18 L60 26 M66 18 L72 26 M78 18 L84 26 M90 18 L96 26"/>
    <path class="bl-pommel" d="M22 22 L34 13.5 L46 22 L34 30.5 Z"/><circle class="bl-gem" cx="34" cy="22" r="3"/>
    ${glyphUrl ? `<foreignObject x="200" y="14" width="18" height="16"><div xmlns="http://www.w3.org/1999/xhtml" class="glyph bl-sigil" style="--src:url(${glyphUrl})"></div></foreignObject>` : ''}
  </svg>`;
  // Armadura Fractal: placas sobrepostas nos cantos e nas bordas da página (viewBox da página A4)
  function shardplateFrame(il) {
    const corner = `<g class="pl" transform="scale(.5)">
      <path d="M0 0H46L40 6H6V40L0 46Z"/><path d="M8 8H34L29 13H13V29L8 34Z" class="pl-2"/>
      <path d="M15 15H24L20 19H19V20L15 24Z" class="pl-3"/><circle cx="3" cy="3" r="1" class="rv"/><circle cx="42" cy="3" r=".8" class="rv"/><circle cx="3" cy="42" r=".8" class="rv"/></g>`;
    return `<svg class="plate-frame p${il}" viewBox="0 0 210 297" preserveAspectRatio="none">
      <rect class="seam" x="2.2" y="2.2" width="205.6" height="292.6" rx="1.5"/>
      ${corner}<g transform="translate(210 0) scale(-1 1)">${corner}</g>
      <g transform="translate(0 297) scale(1 -1)">${corner}</g><g transform="translate(210 297) scale(-1 -1)">${corner}</g></svg>`;
  }

  // Decide o tema e o tipo de ficha: radiant · metal · scadrial · neutral
  function themeFor(state) {
    const p = state.profile;
    if (p.radiantClass && THEMES[p.radiantClass]) return { mode: 'radiant', theme: THEMES[p.radiantClass] };
    const mb = p.metalborn;
    if (mb && mb.path && CosData.METALBORN_PATHS[mb.path]) {
      // Metal principal: o primeiro treinado (Nascido da Bruma/Feruquemista treinam aos poucos) ou o primeiro escolhido
      const trees = metalTrees(state);
      const main = trees.find(t => t.status === 'trained') || trees[0];
      if (!main) return { mode: 'metal', theme: SCADRIAL };
      const fullTable = CosData.METALBORN_PATHS[mb.path].allo === 'all' || CosData.METALBORN_PATHS[mb.path].feru === 'all';
      const second = mb.path === 'Duplonato' ? (trees.find(t => t.art === 'feru') || {}).metal : null;
      return { mode: 'metal', theme: metalPalette(main.metal, second, fullTable ? SCADRIAL.glyph : null, main.art) };
    }
    const scadrian = p.setting === 'mistborn' || p.race === 'kandra' || p.race === 'koloss';
    return { mode: scadrian ? 'scadrial' : 'neutral', theme: scadrian ? SCADRIAL : NEUTRAL };
  }

  const CATEGORY_ORDER = ['Físico', 'Mental', 'Cognitivo', 'Espiritual', 'Aprimoramento', 'Temporal', 'Híbrido', 'Divino'];
  const CATEGORY_LABEL = { 'Físico': 'Físicos', 'Mental': 'Mentais', 'Aprimoramento': 'Aprimora­mento', 'Temporal': 'Temporais', 'Divino': 'Divino',
    'Cognitivo': 'Cogni­tivos', 'Espiritual': 'Espiri­tuais', 'Híbrido': 'Híbridos' };

  const SURGE_GLYPH = {
    abrasao: 'svg/Abrasion_Surge-glyph.svg',     adesao: 'svg/Adhesion_Surge-glyph.svg',
    coesao: 'svg/Cohesion_Surge-glyph.svg',      divisao: 'svg/Division_Surge-glyph.svg',
    gravitacao: 'svg/Gravitation_Surge-glyph.svg', iluminacao: 'svg/Illumination_Surge-glyph.svg',
    progressao: 'svg/Progression_Surge-glyph.svg', tensao: 'svg/Tension_Surge-glyph.svg',
    transformacao: 'svg/Transformation_Surge-glyph.svg', transporte: 'svg/Transportation_Surge-glyph.svg',
  };

  const RACE_LABEL = { human: 'Humano', singer: 'Cantor', kandra: 'Kandra', koloss: 'Sangue-Koloss' };
  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Texto do livro → parágrafos HTML (o texto vem do PDF do próprio usuário)
  // Última barreira contra a marca d'água do livro (nome, e-mail, CPF de quem comprou)
  const safeText = txt => (typeof PdfExtractor !== 'undefined' && PdfExtractor.scrubPersonal ? PdfExtractor.scrubPersonal(String(txt || '')) : String(txt || ''));
  const paras = txt => safeText(txt).trim().split(/\n\s*\n/)
    .map(p => `<p>${esc(p.replace(/\s*\n\s*/g, ' '))}</p>`).join('');

  // Quadro de baixo da pág. 2: o histórico do personagem (texto do jogador) e as
  // pautas de anotações no espaço que sobra. Texto longo fica menor; o quadro
  // nunca passa de ~62 mm para não empurrar o resto da página.
  function notesCardHtml(p, baseMm) {
    const bg = String(p.background || '').trim();
    if (!bg) return `<div class="card" style="margin-top:3mm;padding:2.5mm 3mm"><h2>Anotações</h2><div class="lines" style="height:${baseMm}mm"></div></div>`;
    const len = bg.length;
    const pt = len > 1400 ? 6 : len > 700 ? 6.6 : 7.2;
    const perLine = Math.round(125 * 7.2 / pt);
    const lines = bg.split(/\n+/).reduce((n, par) => n + Math.max(1, Math.ceil(par.length / perLine)), 0);
    const textMm = Math.min(52, lines * pt * 0.47);
    const rest = Math.max(11.2, baseMm - textMm);
    return `<div class="card notes-bg" style="margin-top:3mm;padding:2.5mm 3mm"><h2>Histórico e Anotações</h2>
      <div class="bg-text" style="font-size:${pt}pt">${bg.split(/\n+/).map(par => `<p>${esc(par)}</p>`).join('')}</div>
      <div class="lines" style="height:${rest.toFixed(1)}mm"></div></div>`;
  }

  const firstSentence = (txt, max = 170) => {
    const t = safeText(txt).replace(/\s+/g, ' ').trim();
    const m = t.match(/^.{20,}?[.!?](\s|$)/);
    const s = m ? m[0].trim() : t;
    return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
  };

  const dots = (n, total = 5) =>
    `<span class="dots">${Array.from({ length: total }, (_, i) => `<i class="dot${i < n ? ' on' : ''}"></i>`).join('')}</span>`;

  const sign = n => (n >= 0 ? '+' : '') + n;

  let _oaths = null;
  async function loadOaths() {
    if (_oaths) return _oaths;
    try { _oaths = await (await fetch('data/br_oaths.json')).json(); } catch (e) { _oaths = []; }
    return _oaths;
  }
  // "Dançarino dos Precipícios" no JSON × "Dançarino de Precipícios" nos dados
  const normCls = s => String(s || '').toLowerCase().replace(/\b(de|dos|das|da|do)\b/g, '').replace(/\s+/g, ' ').trim();

  // ---- COLETA DOS DADOS ----

  function collectTalents(state) {
    const pools = [...CosData.SKILLS, ...(CosData.RADIANT_SKILLS || []),
                   ...(CosData.ADDITIONAL_SKILLS || []), ...(CosData.METAL_SKILLS || [])];
    const byId = new Map(pools.map(s => [s.id, s]));
    const radiantCls = state.profile.radiantClass;
    const byName = new Map();
    for (const id of state.unlockedSkills) {
      if (state.singerFreeIds && state.singerFreeIds.has(id)) continue;
      const s = byId.get(id);
      if (!s || s.isPower) continue;
      const prev = byName.get(s.name);
      // Mesmo talento em várias árvores: fica o da Ordem
      if (!prev || (s.cls === radiantCls && prev.cls !== radiantCls)) byName.set(s.name, s);
    }
    return [...byName.values()];
  }

  function talentTag(skill, radiantCls) {
    if (skill.cls === radiantCls) {
      const surgeKey = Object.keys(CosData.PERICIAS_RADIANTES)
        .find(k => CosData.PERICIAS_RADIANTES[k].name === skill.sub);
      if (surgeKey) return { label: skill.sub, glyph: SURGE_GLYPH[surgeKey], bond: false };
      return { label: 'Vínculo', glyph: 'order', bond: true };
    }
    if (skill.pool === 'art') {
      const metal = CosData.getMetalOfTree(skill.cls);
      const art = CosData.getArtOfTree(skill.cls);
      if (metal) return { label: `${metal.name} · ${art === 'feru' ? 'Feruq.' : 'Alom.'}`, glyph: metalSvg(metal, art), color: metalInk(metal.color), bond: false };
    }
    if (skill.pool === 'path') return { label: skill.cls, glyph: 'order', bond: true };
    return { label: skill.cls, glyph: null, bond: false };
  }

  // Árvores de Arte Metálica do personagem, com o estado de cada poder
  function metalTrees(state) {
    return CosData.metalTreeStatus(state.profile, state.unlockedSkills);
  }
  const STATUS_LABEL = { locked: 'Aguardando talento-chave', nascent: 'Nascente', trained: 'Treinado' };

  function idealTrack(state, radiantCls) {
    const pool = (CosData.RADIANT_SKILLS || []).filter(s => s.cls === radiantCls);
    const root = pool.find(s => s.rank === 0);
    const named = n => pool.find(s => s.name.startsWith(n));
    const list = [root, named('Segundo Ideal'), named('Terceiro Ideal'), named('Quarto Ideal')];
    const out = list.map(s => ({
      on: !!(s && state.unlockedSkills.has(s.id)),
      level: s && s.reqStat === 'level' ? s.reqVal : null,
    }));
    return out;
  }
  // Quantos Ideais seguidos o Radiante já jurou (0–4); null para quem não tem Ordem
  function idealLevel(state) {
    const cls = state.profile.radiantClass;
    if (!cls || !THEMES[cls]) return null;
    const track = idealTrack(state, cls);
    const n = track.findIndex(i => !i.on);
    return n === -1 ? track.length : n;
  }


  // ---- PÁGINA DE ESTATÍSTICAS ----
  // Radar de atributos, radar das trilhas e mapa de todas as árvores (como na ficha padrão), nas cores do tema
  const CLASS_INK = { 'Agente': '#1f8a4c', 'Emissário': '#b07d06', 'Caçador': '#bf3a2e', 'Líder': '#2462b0',
    'Erudito': '#5b45b0', 'Guerreiro': '#c4621a', 'Cantor': '#b0532f', 'Kandra': '#2f8a6c', 'Sangue-Koloss': '#3d5fa8',
    'Brumoso': '#4f7fae', 'Nascido da Bruma': '#56677e', 'Feruquemista': '#9a6a2c', 'Ferroso': '#a4652f', 'Duplonato': '#6a62a8' };
  const SHORT = { 'Corredor dos Ventos': 'Corredor', 'Dançarino de Precipícios': 'Dançarino', 'Sentinela da Verdade': 'Sentinela',
    'Guardião das Pedras': 'Guardião', 'Nascido da Bruma': 'N. da Bruma' };
  const treeLabel = cls => {
    const m = CosData.getMetalOfTree(cls);
    if (m) return `${m.name} (${CosData.getArtOfTree(cls) === 'feru' ? 'Feruq.' : 'Alom.'})`;
    return SHORT[cls] || cls;
  };
  const treeColor = cls => {
    if (THEMES[cls]) return THEMES[cls].order;
    const m = CosData.getMetalOfTree(cls);
    if (m) return shade(m.color, 0.4);
    return CLASS_INK[cls] || '#6b625a';
  };
  const f1 = n => n.toFixed(2);

  function radarSvg(labels, values, max, color, title) {
    const W = 88, H = 78, cx = W / 2, cy = H / 2 + 3, R = 23, N = labels.length;
    const ang = i => Math.PI / 2 - 2 * Math.PI * i / N;
    const pt = (i, r) => [cx + Math.cos(ang(i)) * r, cy - Math.sin(ang(i)) * r];
    const inner = R * 0.12, rad = v => inner + Math.min(v / max, 1) * (R - inner);
    const poly = rs => rs.map((r, i) => pt(i, r).map(f1).join(',')).join(' ');
    const rings = [0.25, 0.5, 0.75, 1].map(f => `<polygon points="${poly(labels.map(() => inner + f * (R - inner)))}" class="rg"/>`).join('');
    const spokes = labels.map((_, i) => { const [x1, y1] = pt(i, inner), [x2, y2] = pt(i, R); return `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" class="rg"/>`; }).join('');
    const rs = values.map(rad);
    const dotsS = rs.map((r, i) => { const [x, y] = pt(i, r); return `<circle cx="${f1(x)}" cy="${f1(y)}" r=".9" fill="${color}"/>`; }).join('');
    const lbls = labels.map((l, i) => {
      const [x, y] = pt(i, R + 5.5), c = Math.cos(ang(i));
      const anchor = Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end';
      return `<text x="${f1(x)}" y="${f1(y + 1)}" text-anchor="${anchor}" class="rl">${esc(l[0])}</text>` +
        (l[1] != null ? `<text x="${f1(x)}" y="${f1(y + 3.8)}" text-anchor="${anchor}" class="rv">${esc(l[1])}</text>` : '');
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="radar"><text x="${cx}" y="4" text-anchor="middle" class="rt">${esc(title)}</text>
      ${rings}${spokes}<polygon points="${poly(rs)}" fill="${color}" fill-opacity=".2" stroke="${color}" stroke-width=".6"/>${dotsS}${lbls}</svg>`;
  }

  function statsPageHtml(state, theme, base, radiantCls, trees, footer, layer = '') {
    const p = state.profile, a = state.attributes, has = id => state.unlockedSkills.has(id);
    const entries = [];
    const add = (cls, g) => { if (g && g.skills && g.skills.length) entries.push({ cls, skills: g.skills }); };
    CosData.CLASSES.forEach(c => add(c, CosData.buildGraph(c)));
    if (radiantCls) add(radiantCls, CosData.buildRadiantGraph(radiantCls));
    (CosData.ADDITIONAL_CLASSES || []).forEach(c => {
      const g = CosData.buildAdditionalGraph(c);
      if (g.skills.some(s => has(s.id))) add(c, g);
    });
    const mbPath = p.metalborn && p.metalborn.path;
    if (mbPath) add(mbPath, CosData.buildMetalGraph(mbPath));
    // Artes Metálicas: só as árvores em que o personagem já tem algo (senão o Nascido da Bruma vira 16 fatias vazias)
    trees.forEach(t => { const g = CosData.buildMetalGraph(t.tree); if (g.skills.some(s => has(s.id) && !s.isPower) || t.status === 'trained') add(t.tree, g); });

    // Radares
    const attrVals = ['forca', 'velocidade', 'intelecto', 'vontade', 'consciencia', 'presenca'].map(k => a[k] || 0);
    const attrRadar = radarSvg(['FOR', 'VEL', 'INT', 'VON', 'CON', 'PRE'].map((l, i) => [l, attrVals[i]]), attrVals,
      Math.max(5, ...attrVals), theme.order, 'Atributos');
    const main = entries.filter(e => !CosData.getMetalOfTree(e.cls));
    const prog = main.map(e => { const n = e.skills.filter(s => has(s.id)).length; return { e, n, t: e.skills.length }; });
    const pathRadar = radarSvg(prog.map(x => [treeLabel(x.e.cls), `${x.n}/${x.t}`]), prog.map(x => x.n / (x.t || 1) * 10), 10,
      theme.order2 === theme.order ? theme.order : mix(theme.order, theme.order2, 0.35), 'Trilhas');

    // Mapa: cada árvore numa fatia, nós por patamar do centro para fora
    const S = 186, cx = S / 2, cy = S / 2, rootR = S * 0.085, outerR = S * 0.39, N = entries.length;
    const sectH = Math.PI / N * 0.8;
    const pos = {}, lines = [], nodes = [], labels = [];
    entries.forEach((e, idx) => {
      const ac = Math.PI / 2 - 2 * Math.PI * idx / N;
      const color = treeColor(e.cls);
      const byName = new Map(e.skills.map(s => [s.name, s]));
      const root = e.skills.find(s => s.rank === 0) || e.skills.find(s => !s.deps.length);
      const maxR = Math.max(1, ...e.skills.map(s => s.rank || 0));
      const angOf = {}, tgt = {};
      if (root) { pos[root.id] = [cx + Math.cos(ac) * rootR, cy - Math.sin(ac) * rootR]; angOf[root.id] = ac; }
      for (let r = 1; r <= maxR; r++) {
        const ns = e.skills.filter(s => s !== root && (s.rank || 1) === r);
        ns.forEach(n => {
          const ps = n.deps.map(d => byName.get(d)).filter(q => q && angOf[q.id] != null);
          tgt[n.id] = ps.length ? ps.reduce((sum, q) => sum + angOf[q.id], 0) / ps.length : ac;
        });
        ns.sort((x, y) => tgt[x.id] - tgt[y.id]);
        ns.forEach((n, i) => {
          const t = ns.length > 1 ? i / (ns.length - 1) - 0.5 : 0;
          const ang = ac + t * sectH * 2;
          let rr = rootR + r / maxR * (outerR - rootR);
          if (ns.length > 2) rr += i % 2 ? -1.2 : 1.2;
          angOf[n.id] = ang;
          pos[n.id] = [cx + Math.cos(ang) * rr, cy - Math.sin(ang) * rr];
        });
      }
      // Sem pré-requisito na própria árvore: liga ao nó raiz (como no 3D)
      const parentsOf = s => {
        const ps = s.deps.map(d => byName.get(d)).filter(Boolean);
        return ps.length || s === root || !root ? ps : [root];
      };
      e.skills.forEach(s => parentsOf(s).forEach(q => {
        if (!pos[q.id] || !pos[s.id]) return;
        const on = has(s.id) && has(q.id);
        lines.push(`<line x1="${f1(pos[q.id][0])}" y1="${f1(pos[q.id][1])}" x2="${f1(pos[s.id][0])}" y2="${f1(pos[s.id][1])}" ${on ? `stroke="${color}" stroke-width=".55"` : 'class="off"'}/>`);
      }));
      e.skills.forEach(s => {
        if (!pos[s.id]) return;
        const r = s === root ? 1.7 : 0.95;
        nodes.push(has(s.id) ? `<circle cx="${f1(pos[s.id][0])}" cy="${f1(pos[s.id][1])}" r="${r}" fill="${color}"/>`
          : `<circle cx="${f1(pos[s.id][0])}" cy="${f1(pos[s.id][1])}" r="${r}" class="nd"/>`);
      });
      const n = e.skills.filter(s => has(s.id)).length;
      const lx = cx + Math.cos(ac) * (outerR + 6), ly = cy - Math.sin(ac) * (outerR + 6);
      const c = Math.cos(ac), anchor = Math.abs(c) < 0.25 ? 'middle' : c > 0 ? 'start' : 'end';
      labels.push(`<text x="${f1(lx)}" y="${f1(ly)}" text-anchor="${anchor}" class="ml" fill="${color}">${esc(treeLabel(e.cls))}</text>
        <text x="${f1(lx)}" y="${f1(ly + 3.2)}" text-anchor="${anchor}" class="mv">${n}/${e.skills.length}</text>`);
    });
    const rings = [rootR, (rootR + outerR) / 2, outerR].map(r => `<circle cx="${cx}" cy="${cy}" r="${f1(r)}" class="ring"/>`).join('');
    const total = collectTalents(state).length;

    return `
<section class="page stats" id="p-stats">
  <div class="watermark wm-2 glyph" style="--src:url(${base}${theme.glyph})"></div>${layer}
  <h2>Estatísticas</h2>
  <div class="st-sub">${esc(p.name || 'Personagem')} · Nível ${p.level} · ${total} talento${total === 1 ? '' : 's'} · ${entries.filter(e => e.skills.some(s => has(s.id))).length} árvore(s) com progresso</div>
  <div class="radars"><div class="card">${attrRadar}</div><div class="card">${pathRadar}</div></div>
  <h2>Mapa de Habilidades</h2>
  <div class="card map">
    <svg viewBox="0 0 ${S} ${S}" class="mandala">${rings}${lines.join('')}${nodes.join('')}${labels.join('')}</svg>
    <div class="map-center glyph" style="--src:url(${base}${theme.glyph})"></div>
  </div>
  <div class="foot"><span>Cosmere Builder · ficha não oficial</span><span class="pg">${esc(footer)}</span></div>
</section>`;
  }

  // ---- HTML ----

  function buildHtml(ctx) {
    const { state, stats, theme, oath, base } = ctx;
    const p = state.profile, a = state.attributes;
    const radiantCls = p.radiantClass && THEMES[p.radiantClass] ? p.radiantClass : null;
    const tier = (CosData.LEVEL_TABLE.find(r => r.level === p.level) || {}).tier || 1;
    const def = {
      physical: 10 + a.forca + a.velocidade,
      cognitive: 10 + a.intelecto + a.vontade,
      spiritual: 10 + a.consciencia + a.presenca - ((state.hemalurgy && state.hemalurgy.penalty) || 0),
    };
    // Hemalurgia: a ficha racha e escurece conforme as estacas (1 a 3)
    const hemo = state.hemalurgy || { count: 0, spikes: [], penalty: 0 };
    const hl = Math.min(hemo.count, 3);
    const shard = shardFor(p.era);
    const seedBase = (p.name || 'personagem') + ':' + hemo.spikes.map(sp => sp.metal).join(',');
    // Ideais (Radiantes): 0 = Ordem sem Ideal jurado … 4 = Quarto Ideal; as estacas sufocam a Luz
    const il = ctx.il;
    const lightK = Math.max(0.15, 1 - hl * 0.28).toFixed(2);
    const hemaLayer0 = key => hl ? `<svg class="hema-layer" viewBox="0 0 210 297" preserveAspectRatio="none">${stainCircles({ seed: seedBase + key, level: hl, w: 210, h: 297 })}${crackPaths({ seed: seedBase + key, level: hl, w: 210, h: 297 })}</svg>` : '';
    const hemaLayer = key => hemaLayer0(key) + (il >= 4 ? `<div class="light-wash"></div>${shardplateFrame(il)}` : '');

    // Trilhas mundanas com talento comprado
    const talents = collectTalents(state);
    const paths = [...new Set(talents.map(s => s.cls).filter(c => CosData.CLASSES.includes(c)))];
    if (p.ancestryClass && !paths.includes(p.ancestryClass)) paths.unshift(p.ancestryClass);

    // Perícias por atributo
    const groups = {};
    for (const [key, info] of Object.entries(CosData.PERICIAS)) {
      (groups[info.attr] = groups[info.attr] || []).push({ name: info.name, rank: state.pericias[key] || 0, attr: info.attr });
    }
    // As perícias Investidas já aparecem nos cartões/tabela de metais; aqui só se não houver metais
    if (!metalTrees(state).length) for (const [key, info] of Object.entries(CosData.PERICIAS_METALICAS || {})) {
      const rank = (state.metalPericias || {})[key] || 0;
      if (rank > 0) (groups._inv = groups._inv || []).push({ name: info.name, rank, attr: info.attr });
    }
    const attrOrder = ['forca', 'velocidade', 'intelecto', 'vontade', 'consciencia', 'presenca'];
    const attrName = { forca: 'Força', velocidade: 'Velocidade', intelecto: 'Intelecto', vontade: 'Vontade', consciencia: 'Consciência', presenca: 'Presença' };
    const skillsHtml = [...attrOrder, '_inv'].filter(k => groups[k]).map(k => `
      <div class="sk-group"><div class="gh">${k === '_inv' ? 'Investidas' : attrName[k]}</div>
        ${groups[k].map(s => `<div class="sk"><span>${esc(s.name)}</span>${dots(s.rank)}<span class="mod">${sign(s.rank + (a[s.attr] || 0))}</span></div>`).join('')}
      </div>`).join('');

    // Surtos e habilidades básicas
    const basics = _getBasicAbilities();
    const surgeKeys = radiantCls ? (CosData.RADIANT_CLASS_PERICIAS[radiantCls] || []) : [];
    const surgesHtml = surgeKeys.map(key => {
      const info = CosData.PERICIAS_RADIANTES[key];
      const rank = state.radiantPericias[key] || 0;
      const has = basics.some(b => b.id === `fluxo:${key}`);
      const found = has && PdfExtractor.getBasicAbility(`fluxo:${key}`);
      const basicTxt = !has ? 'Disponível com graduação 1 ou mais neste surto.'
        : found ? esc(firstSentence(found.description)) + ' <em>(ver detalhes)</em>'
        : 'Carregue o livro (PDF) no site para trazer a descrição.';
      const act = found && found.activation && window.ActivationIcons ? ActivationIcons.icon(found.activation) : '';
      return `
        <div class="card surge">
          <div class="top">
            <div class="sg"><div class="glyph" style="--src:url(${base}${SURGE_GLYPH[key]})"></div></div>
            <div><div class="nm">${esc(info.name)}</div><div class="meta">${attrName[info.attr]}</div></div>
          </div>
          <div class="row">${dots(rank)}<span class="modbox">${sign(rank + (a[info.attr] || 0))}</span></div>
          <div class="basic"><b>Habilidade básica ${act}</b> ${basicTxt}</div>
        </div>`;
    }).join('');

    // ---- Metais (Mistborn) ----
    const isMetal = ctx.mode === 'metal';
    const scad = ctx.mode === 'metal' || ctx.mode === 'scadrial';
    const mbPath = p.metalborn && p.metalborn.path;
    const trees = metalTrees(state);
    const mbKey = mbPath && CosData.getRootMetalSkill(mbPath);
    const keyOn = !!(mbKey && state.unlockedSkills.has(mbKey.id));
    const artSkill = art => {
      const k = art === 'feru' ? 'feruquimia' : 'alomancia';
      const info = CosData.PERICIAS_METALICAS[k];
      const rank = (state.metalPericias || {})[k] || 0;
      return { info, rank, mod: rank + (a[info.attr] || 0) };
    };
    const metalGlyph = (m, cls = '', art = 'allo') =>
      `<div class="mg ${cls}${art === 'feru' ? ' feru' : ''}" style="--mc:${metalInk(m.color)};--ms:${mix(m.color, '#ffffff', 0.55)}"><div class="glyph" style="--src:url(${base}${metalSvg(m, art)})"></div></div>`;
    const metalSnippet = t => {
      if (t.status === 'locked') return 'Liberada com o talento-chave Metalnascido.';
      if (t.status === 'nascent') return 'Poder nascente: só efeitos narrativos pequenos até concluir o objetivo Metalnascido.';
      const f = PdfExtractor.getBasicAbility(`${t.art}:${t.metal.key}`);
      return f ? esc(firstSentence(f.description, 150)) + ' <em>(ver detalhes)</em>'
               : 'Carregue o livro (PDF) no site para trazer a descrição.';
    };
    const metalCardsHtml = trees.map(t => {
      const sk = artSkill(t.art);
      const who = t.art === 'allo' ? t.info.misting : t.info.ferring;
      const traits = (t.art === 'allo' ? [t.info.category, t.info.pushPull, t.info.intExt] : [t.info.category, t.info.alloy]).filter(Boolean).join(' · ');
      return `
        <div class="card surge metal">
          <div class="top">${metalGlyph(t.metal, '', t.art)}
            <div><div class="nm">${esc(t.metal.name)}</div><div class="meta">${esc(who)} · ${esc(t.info.effect)}</div></div></div>
          <div class="row"><span class="mlabel">${esc(sk.info.name)}</span>${dots(sk.rank)}<span class="modbox">${sign(sk.mod)}</span></div>
          <div class="mstate"><span class="st-tag ${t.status}">${STATUS_LABEL[t.status]}</span><span class="cat">${esc(traits)}</span></div>
          ${t.art === 'feru' ? `<div class="store"><span>Mentemetal</span>${'<i></i>'.repeat(10)}</div>` : ''}
          <div class="basic${t.art === 'feru' ? ' short' : ''}">${metalSnippet(t)}</div>
        </div>`;
    }).join('');
    // Tabela dos Metais: Nascido da Bruma, Feruquemista e quem tem mais de dois poderes
    const metalTableHtml = () => {
      const arts = [...new Set(trees.map(t => t.art))];
      const dense = trees.length > 6;   // muitos metais: 4 por linha, só o nome
      const skillRow = arts.map(art => {
        const sk = artSkill(art);
        return `<div class="mt-skill"><b>${esc(sk.info.name)}</b>${dots(sk.rank)}<span class="modbox">${sign(sk.mod)}</span></div>`;
      }).join('');
      const byCat = {};
      for (const t of trees) (byCat[t.info.category || 'Divino'] = byCat[t.info.category || 'Divino'] || []).push(t);
      const cats = [...CATEGORY_ORDER.filter(c => byCat[c]), ...Object.keys(byCat).filter(c => !CATEGORY_ORDER.includes(c))];
      return `
        <div class="card mtable">
          <div class="mt-skills">${skillRow}</div>
          ${cats.map(c => `
          <div class="mt-row"><div class="mt-cat">${esc(CATEGORY_LABEL[c] || c)}</div>
            <div class="mt-chips${dense ? ' four' : ''}">${byCat[c].map(t => `
              <div class="mchip ${t.status}">${metalGlyph(t.metal, 'sm', t.art)}
                <div class="mc-t"><b>${esc(t.metal.name)}${arts.length > 1 ? ` <em>${t.art === 'feru' ? 'F' : 'A'}</em>` : ''}</b>${dense ? '' : `<small>${esc(t.info.effect)}</small>`}</div>
                <i class="mark ${t.status}"></i></div>`).join('')}
            </div></div>`).join('')}
          <div class="mt-legend"><span><i class="mark trained"></i>Treinado</span><span><i class="mark nascent"></i>Nascente</span><span><i class="mark locked"></i>Aguardando talento-chave</span></div>
        </div>`;
    };
    const metalSectionHtml = !isMetal || !trees.length ? ''
      : trees.length <= 2 ? `<h2>Metais</h2><div class="surges${trees.length === 1 ? ' one' : ''}">${metalCardsHtml}</div>`
      : `<h2>Tabela dos Metais</h2>${metalTableHtml()}`;

    // Talentos (lista curta) e detalhes
    // Ordem: Vínculo / caminho Metalnascido, surtos / Artes Metálicas, depois as trilhas mundanas
    const group = s => {
      const t = talentTag(s, radiantCls);
      return t.bond ? 0 : (s.cls === radiantCls || s.pool === 'art') ? 1 : 2;
    };
    const sorted = talents.slice().sort((x, y) =>
      group(x) - group(y) || (group(x) === 1 ? String(x.sub).localeCompare(String(y.sub)) : 0)
      || String(x.cls).localeCompare(String(y.cls)) || x.rank - y.rank || x.name.localeCompare(y.name));
    const iconFor = tag => tag.glyph === 'order' ? `<i class="ic glyph" style="--src:url(${base}${theme.glyph})"></i>`
      : tag.glyph ? `<i class="ic glyph" style="--src:url(${base}${tag.glyph})${tag.color ? `;color:${tag.color}` : ''}"></i>`
      : `<i class="ic bullet"></i>`;
    const listHtml = sorted.map(s => {
      const tag = talentTag(s, radiantCls);
      return `<div class="tl">${iconFor(tag)}<span>${esc(s.name)}</span><span class="tag${tag.bond ? ' v' : ''}">${esc(tag.label)}</span></div>`;
    }).join('') || '<div class="empty">Nenhum talento ainda.</div>';

    // Nascentes sem exemplo no livro viram um item só (senão o Feruquemista repete o mesmo texto 15 vezes)
    const NASCENT_TXT = '<p>Poder nascente: até concluir o objetivo Metalnascido, só efeitos narrativos pequenos, a critério do Mestre.</p>';
    const plainNascent = basics.filter(b => b.nascent && !PdfExtractor.getBasicAbility(`nascente:${b.id}`));
    const basicDetails = basics.filter(b => !(plainNascent.length > 1 && plainNascent.includes(b))).map(b => {
      const found = PdfExtractor.getBasicAbility(b.id);
      let body;
      if (b.nascent) {
        const ex = PdfExtractor.getBasicAbility(`nascente:${b.id}`);
        body = NASCENT_TXT + (ex ? paras('Exemplo: ' + ex.description) : '');
      } else body = found ? paras(found.description) : '<p class="miss">Carregue o livro (PDF) no site para trazer a descrição.</p>';
      const act = found && found.activation && window.ActivationIcons ? ActivationIcons.icon(found.activation) : '';
      return `<div class="tdesc basic-d"><div class="h">${esc(b.name)}${b.nascent ? ' (nascente)' : ''} <small>Habilidade básica ${act}</small></div>${body}</div>`;
    });
    if (plainNascent.length > 1) basicDetails.push(`<div class="tdesc basic-d"><div class="h">Poderes nascentes <small>Habilidade básica</small></div>
      <p><b>${plainNascent.map(b => esc(b.name.replace(/^(Alomancia|Feruquemia|Feruquimia) de /, ''))).join(', ')}.</b></p>${NASCENT_TXT}</div>`);
    const talentDetails = sorted.map(s => {
      const tag = talentTag(s, radiantCls);
      const act = s.activation && window.ActivationIcons ? ActivationIcons.icon(s.activation) : '';
      const body = s.description ? paras(s.description)
        : s.desc ? paras(s.desc) : '<p class="miss">Carregue o livro (PDF) no site para trazer a descrição.</p>';
      return `<div class="tdesc"><div class="h">${esc(s.name)} <small>${esc(tag.label)} ${act}</small></div>${body}</div>`;
    });
    const details = [...basicDetails, ...talentDetails];

    // Ideais
    const ideals = radiantCls ? idealTrack(state, radiantCls) : [];
    const oathTexts = radiantCls ? [
      'Vida antes da morte, força antes da fraqueza, jornada antes do destino.',
      oath && oath['2_oath'] ? oath['2_oath'] + '.' : '',
      oath && oath['3_oath'] ? oath['3_oath'] + '.' : '',
      '',
      '',
    ] : [];
    const idealTrackHtml = radiantCls ? `
      <div class="ideals">
        <div class="label">Ideais</div>
        <div class="ideal-track">${ideals.map((i, n) => `<div class="ideal${i.on ? ' on' : ''}"><span>${ROMAN[n]}</span></div>`).join('')}</div>
        ${oath && oath.philosophy ? `<div class="motto">“${esc(oath.philosophy)}.”</div>` : ''}
      </div>` : isMetal && trees.length ? `
      <div class="ideals">
        <div class="label">Metais</div>
        <div class="coin-row">${trees.slice(0, 6).map(t => `<span class="coin ${t.status}" title="${esc(t.tree)}">${metalGlyph(t.metal, 'xs', t.art)}</span>`).join('')}${trees.length > 6 ? `<span class="coin more">+${trees.length - 6}</span>` : ''}</div>
        <div class="motto">${esc(CosData.METALBORN_PATHS[mbPath].en || '')}</div>
      </div>` : '<div></div>';
    // Objetivos Metalnascidos no lugar dos Ideais (até 4 poderes; mais que isso, a tabela já mostra)
    // Cada objetivo é um cartão: medalhão do metal, trilha de 3 marcos (como no livro) e a recompensa
    const goalReward = t => {
      const feru = t.art === 'feru';
      if (t.status === 'trained') return feru ? 'Mentemetal pronta: poder completo e árvore de talentos liberados.'
        : 'Concluído: poder completo e árvore de talentos liberados.';
      if (t.status === 'locked') return 'Começa ao comprar o talento-chave do caminho.';
      return feru ? 'Recompensa: o poder completo de ' + t.metal.name + ' e a árvore de talentos da Mentemetal.'
        : 'Recompensa: o poder completo de ' + t.metal.name + ' e a árvore de talentos do metal.';
    };
    const goalsHtml = isMetal && trees.length && trees.length <= 4 ? `
      <h2>Objetivos Metalnascidos</h2>
      <div class="goals g${trees.length}">${trees.map(t => {
        const who = t.art === 'allo' ? t.info.misting : t.info.ferring;
        const steps = t.status === 'trained' ? 3 : t.status === 'nascent' ? Math.min(3, (p.metalGoalMarks || {})[t.tree] || 0) : 0;
        return `
        <div class="card goal-card ${t.status}">
          <div class="g-medal">${metalGlyph(t.metal, 'goal', t.art)}</div>
          <div class="g-body">
            <div class="g-head"><span class="g-name">${t.art === 'feru' ? 'Construir sua Mentemetal' : 'Treinar seu Poder'}</span><span class="st-tag ${t.status}">${STATUS_LABEL[t.status]}</span></div>
            <div class="g-sub">${esc(t.tree)}${who ? ` · ${esc(who)}` : ''}</div>
            <div class="g-track"><span>Marcos</span>${[0, 1, 2].map(i => `<i class="${i < steps ? 'on' : ''}"></i>`).join('<b></b>')}</div>
            <div class="g-reward">${esc(goalReward(t))}</div>
          </div>
        </div>`;
      }).join('')}
      </div>` : '';
    // Quadro "Objetivos" da pág. 2: Propósito, Obstáculo e os objetivos pessoais com os 3 marcos.
    // Sempre sobra pelo menos uma linha em branco (com os losangos) para objetivos novos.
    const myGoals = (p.goals || []).filter(g => (g.name || '').trim() || (g.reward || '').trim() || (g.marks || []).some(m => m.done));
    const goalRow = g => `<div class="sg${g && g.done ? ' done' : ''}${g ? '' : ' blank'}">
        <div class="sg-h"><span class="sg-n">${g ? esc(g.name || '—') : ''}</span><span class="sg-m">${[0, 1, 2].map(i => `<i class="${g && g.marks?.[i]?.done ? 'on' : ''}"></i>`).join('')}</span></div>
        ${g && g.reward ? `<div class="sg-r">Recompensa: ${esc(g.reward)}</div>` : ''}</div>`;
    const blankGoals = Math.max(1, 3 - myGoals.length);
    const sideGoalsHtml = `<div class="card side sgoals" style="flex-grow:${(1 + Math.max(0, myGoals.length - 2) * .3).toFixed(2)}"><h2>Objetivos</h2>
        ${myGoals.map(goalRow).join('')}${Array.from({ length: blankGoals }, () => goalRow(null)).join('')}
        <div class="lines"></div></div>`;
    // Propósito e Obstáculo: sempre na ficha; vazios viram linha para escrever à mão
    const poField = (label, txt) => `<div class="po-f${txt ? '' : ' blank'}"><span>${label}</span>${txt ? `<p>${esc(txt)}</p>` : ''}</div>`;
    const purposeHtml = `<div class="card side spo"><h2>Propósito e Obstáculo</h2>${poField('Propósito', (p.purpose || '').trim())}${poField('Obstáculo', (p.obstacle || '').trim())}</div>`;
    // Equipamento: um item por linha do builder, escrito sobre as pautas; o resto fica em branco
    const gearLines = typeof Gear === 'undefined' ? [] : [
      ...Gear.armor().map(g => `${g.name} — Deflexão ${g.deflect}${g.equipped ? ' (vestida)' : ''}${g.traits ? ` · ${g.traits}` : ''}`),
      ...Gear.weapons().slice(2).map(w => `${w.name} ${w.attack} · ${w.dmg}${w.traits ? ` · ${w.traits}` : ''}`),
    ];
    const equip = [...gearLines, ...String(p.equipment || '').split(/\r?\n/).map(t => t.trim()).filter(Boolean)];
    const equipHtml = `<div class="card side big equip"${equip.length > 3 ? ` style="flex-grow:${(1.4 + Math.min(equip.length - 3, 9) * .22).toFixed(2)}"` : ''}><h2>Equipamento</h2><div class="lines${equip.length > 9 ? ' many' : ''}">${equip.map(t => `<div class="eq">${esc(t)}</div>`).join('')}</div></div>`;
    // Estacas hemalúrgicas: as cravadas aparecem preenchidas; o resto fica para anotar (até 3)
    const spikeEffect = CosData.spikeEffectLabel;
    const spikeSlots = [0, 1, 2].map(i => hemo.spikes[i] || null);
    const spikesHtml = scad || hemo.count ? `
      <h2>Estacas Hemalúrgicas${hl ? ` <span class="h-stage">${hl === 3 ? `À beira de ceder a ${shard.name}` : SPIKE_STAGE[hl]} · Defesa Espiritual −${hemo.penalty}</span>` : ''}</h2>
      <div class="oaths spikes" style="grid-template-columns:repeat(3, 1fr)">${spikeSlots.map(sp => {
        const m = sp && CosData.getMetal(sp.metal);
        return `
        <div class="card oath spike${sp ? ' set' : ''}"><i class="glyph sp" style="--src:url(${base}svg/Mistborn/Estaca.svg)${m ? `;color:${metalInk(m.color)}` : ''}"></i>
          <div class="sp-f"><div class="field"><span>Metal</span><b>${m ? esc(m.name) : ''}</b></div><div class="field"><span>Poder</span><b>${sp ? esc(spikeEffect(sp)) : ''}</b></div><div class="field"><span>Local</span><b>${sp ? esc(sp.place || '') : ''}</b></div></div></div>`;
      }).join('')}
      </div>` : '';
    // Misto: Radiante que também é Metalnascido ganha a tabela na página 2
    const mixedMetalHtml = ctx.mode === 'radiant' && trees.length ? `<h2>Poderes Metálicos</h2>${metalTableHtml()}` : '';
    const oathsHtml = radiantCls ? `
      <h2>Ideais <span class="i-stage">${IDEAL_STAGE[il]}</span></h2>
      <div class="oaths${il >= 3 ? ' bladed' : ''}">${ideals.map((i, n) => `
        <div class="card oath${i.on ? ' done' : ''}"><div class="n">${ROMAN[n]}</div>
          ${oathTexts[n] ? `<div class="q">${esc(oathTexts[n])}</div>` : `<div class="q lines" style="height:${n >= 3 ? 17 : 12}mm"></div>`}
          <div class="st">${i.on ? 'Talento obtido' : i.level ? `Nível ${i.level} ou mais` : '—'}</div></div>`).join('')}
      </div>${il >= 3 ? `<div class="blade-rest">${shardblade(base + theme.glyph)}</div>` : ''}` : '';

    // Espreno
    const deepBond = talents.some(s => s.cls === radiantCls && s.name === 'Vínculo Aprofundado');
    const squire = talents.some(s => s.cls === radiantCls && s.name.startsWith('Obter Escudeiro'));
    // Especialidades (antes do sprenHtml, que usa expCard para quem não tem Ordem nem metal): escritas no cartão (as culturais primeiro); vazio vira pauta
    const exps = typeof Expertises !== 'undefined' ? Expertises.sheetList() : [];
    const expText = exps.slice().sort((x, y) => (x.kind === 'cultural' ? 0 : 1) - (y.kind === 'cultural' ? 0 : 1))
      .map(e => e.kind === 'cultural' ? esc(e.name) : `${esc(e.name)} <small>(${esc(e.label.toLowerCase())})</small>`).join(', ');
    const expCard = h => exps.length
      ? `<div class="card spren exps"><h2>Especialidades</h2><p class="exp-txt">${expText}</p></div>`
      : `<div class="card spren"><h2>Especialidades</h2><div class="lines" style="height:${h}mm"></div></div>`;
    const sprenHtml = radiantCls ? `
      <div class="card spren"><h2>Espreno</h2>
        <div class="field"><span>Nome</span><b></b></div>
        <div class="field"><span>Tipo</span><b>${esc(theme.spren)}</b></div>
        <div class="field"><span>Vínculo</span><b>${deepBond ? '30 m' : '9 m'}</b></div>
        <div class="field"><span>Escudeiros</span><b>${squire ? '' : '—'}</b></div>
      </div>` : isMetal ? `
      <div class="card spren"><h2>Metalnascido</h2>
        <div class="field"><span>Caminho</span><b>${esc(mbPath)}</b></div>
        <div class="field"><span>Talento-chave</span><b>${keyOn ? 'Obtido' : '—'}</b></div>
        ${trees.some(t => t.art === 'allo') ? '<div class="field"><span>Frascos</span><b></b></div>' : ''}
        ${trees.some(t => t.art === 'feru') ? '<div class="field"><span>Mentemetais</span><b></b></div>' : ''}
      </div>` : `
      ${expCard(22)}`;

    // Ataques: armas da barra lateral (até 2) + desarmado; o resto fica para escrever
    const weps = typeof Gear !== 'undefined' ? Gear.weapons() : [];
    const shownWeps = weps.slice(0, 2);
    const atkRows = [
      ...shownWeps.map(w => `<tr><td><b>${esc(w.name)}</b> <span class="atk">${esc(w.attack)}</span>${w.expert ? ' <small class="xp">perito</small>' : ''}</td><td>${esc(w.skillName)}</td><td>${esc(w.dmg)}</td><td>${esc(w.range)}</td><td>${esc(w.traits)}</td></tr>`),
      `<tr><td>Desarmado</td><td>Atletismo</td><td>${esc(stats.unarmed || '')}</td><td>Corpo a corpo</td><td></td></tr>`,
    ];
    if (!shownWeps.length) atkRows.unshift('<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>');
    const moreWeps = weps.length > shownWeps.length ? `<div class="atk-more">+${weps.length - shownWeps.length} arma${weps.length - shownWeps.length > 1 ? 's' : ''} no Equipamento</div>` : '';

    const inv = stats.maxInvestiture > 0;
    // Foco e Investidura: um quadrado por ponto para marcar o gasto (raramente passa de 10)
    const boxes = (label, max, cls) => `
    <div class="card res boxes${cls}"><div class="t">${label} <small>${max}</small></div>
      <div class="sq">${'<i></i>'.repeat(Math.max(0, Math.min(max, 30)))}</div></div>`;
    const crestShard = hl >= 2 ? `<div class="crest-shard s${hl} glyph" style="--src:url(${base}${shard.glyph})"></div>` : '';
    const crestCracks = hl ? `${crestShard}<svg class="crest-cracks" viewBox="0 0 30 30">${crackPaths({ seed: seedBase + 'crest', level: hl, w: 30, h: 30, color: '#2a0505', glow: '#e04030', scale: 1.4 })}</svg>` : '';
    const lightDeco = il == null ? '' : `${il >= 2 ? `<div class="crest-aura a${il}"></div>` : ''}`;
    const sprenDeco = il >= 2 ? sprenRibbons(p.name || radiantCls, il) : '';
    const portrait = p.portrait
      ? `${lightDeco}<div class="crest photo" style="background-image:url('${p.portrait}')"><div class="badge"><div class="glyph" style="--src:url(${base}${theme.glyph})"></div></div>${crestCracks}</div>`
      : `${lightDeco}<div class="crest"><div class="glyph" style="--src:url(${base}${theme.glyph})"></div>${crestCracks}</div>`;
    const crestWrap = `<div class="crest-wrap">${portrait}${sprenDeco}</div>`;
    const aT = trees.find(t => t.art === 'allo'), fT = trees.find(t => t.art === 'feru');
    const metalTitle = !isMetal ? ''
      : mbPath === 'Brumoso' && aT ? `Brumoso · ${aT.info.misting}`
      : mbPath === 'Ferroso' && fT ? `Ferroso · ${fT.info.ferring}`
      : mbPath === 'Duplonato' && aT && fT ? `Duplonato · ${aT.info.misting} e ${fT.info.ferring}`
      : `${mbPath} · Scadrial`;
    const title = radiantCls ? `${radiantCls} · Cavaleiro Radiante` : isMetal ? metalTitle : scad ? 'Scadrial' : 'Cosmere';
    const footer = radiantCls || mbPath || (scad ? 'Scadrial' : 'Cosmere');

    return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<base href="${base}">
<title>Ficha — ${esc(p.name || 'Personagem')}</title>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700;900&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root { --order:${theme.order}; --order-2:${theme.order2}; --order-ink:${theme.ink}; --order-soft:${theme.soft};
  --ash:#6b625a; --paper:${theme.paper || '#faf6ee'}; --paper-2:#f1e9da; --ink:#1f1b17; --line:#d9cdb8; }
${CSS}
</style></head>
<body class="hema-${hl}${il != null ? ` ideal-${il}` : ''}" style="--light:${lightK}">
<div class="toolbar"><button onclick="window.print()">Salvar como PDF</button><span>Na janela de impressão, escolha “Salvar como PDF” e ative “Gráficos de plano de fundo”.</span></div>

<section class="page" id="p1">
  <div class="watermark wm-1 glyph${hl >= 2 ? ` fade${hl}` : ''}" style="--src:url(${base}${theme.glyph})"></div>${hl >= 2 ? `<div class="watermark wm-shard s${hl} glyph" style="--src:url(${base}${shard.glyph});color:${shard.color}"></div>` : ''}${hemaLayer('p1')}
  <header class="header">
    ${crestWrap}
    <div>
      <div class="name">${esc(p.name || 'Sem Nome')}</div>
      <div class="sub">${esc(title)}</div>
      <div class="chips">
        <span class="chip">Ancestralidade <b>${RACE_LABEL[p.race] || 'Humano'}</b></span>
        <span class="chip">Nível <b>${p.level}</b></span>
        <span class="chip">Patamar <b>${tier}</b></span>
        ${hl ? `<span class="chip hema">Estacas <b>${hemo.count}/3</b></span>` : ''}
        ${paths.length ? `<span class="chip">Trilhas <b>${esc(paths.join(', '))}</b></span>` : ''}
      </div>
    </div>
    ${idealTrackHtml}
  </header>

  <div class="attrs">
    ${[['forca', 'FOR', 'velocidade', 'VEL', def.physical, 'Física', 'shield'],
       ['intelecto', 'INT', 'vontade', 'VON', def.cognitive, 'Cognitiva', 'eye'],
       ['consciencia', 'CON', 'presenca', 'PRE', def.spiritual, 'Espiritual', 'flame']].map(([k1, l1, k2, l2, d, dn, ic]) => `
    <div class="card def">
      <div class="attr"><div class="v">${a[k1]}</div><div class="k">${l1}</div></div>
      <div class="defi ${ic}"><i class="glyph" style="--src:url(${base}svg/icones/${ic}.svg)"></i><b>${d}</b><small>${dn}</small>${ic === 'flame' && hemo.penalty ? `<em class="pen" title="Estacas hemalúrgicas">−${hemo.penalty}</em>${hemo.disoriented ? '<em class="diso">Desorientado</em>' : ''}` : ''}</div>
      <div class="attr"><div class="v">${a[k2]}</div><div class="k">${l2}</div></div>
    </div>`).join('')}
  </div>

  <div class="resources${inv ? '' : ' no-inv'}">
    <div class="card res"><div class="t">Vida</div><div class="nums"><div class="cur"></div><div class="max">/ ${stats.maxHealth}</div></div></div>
    ${boxes('Foco', stats.focoMaxCanone != null ? stats.focoMaxCanone : stats.maxFocus, '')}
    ${inv ? boxes('Investidura', stats.maxInvestiture, ' invest') : ''}
    <div class="card derived">
      <div><span>Movimento</span><b>${esc(stats.movement)}</b></div>
      <div><span>Sentidos</span><b>${esc(stats.senses)}</b></div>
      <div><span>Carga</span><b>${esc(stats.lifting)}</b></div>
      <div><span>Recuperação</span><b>${esc(stats.recDie)}</b></div>
      <div><span>Deflexão</span><b>${stats.deflect ? stats.deflect : ''}</b></div>
      <div><span>${scad ? 'Dinheiro' : 'Esferas'}</span><b></b></div>
    </div>
  </div>

  <div class="body">
    <div class="card skills"><h2>Perícias</h2>${skillsHtml}</div>
    <div class="col">
      ${radiantCls ? `<h2>Surtos</h2><div class="surges">${surgesHtml}</div>` : metalSectionHtml}
      <div class="card talents"><h2>Talentos</h2><div class="tl-list${sorted.length > (radiantCls || trees.length <= 2 ? 10 : 5) ? ' two' : ''}">${listHtml}</div></div>
      <div class="split">
        ${sprenHtml}
        <div class="card spren"><h2>Condições</h2><div class="lines" style="height:20mm"></div></div>
      </div>
    </div>
  </div>

  <div class="card" style="margin-top:3mm;padding:2.5mm 3mm">
    <table class="attacks">
      <tr><th>Arma / Ataque</th><th>Perícia</th><th>Dano</th><th>Alcance</th><th>Traços</th></tr>
      ${atkRows.join('')}
    </table>${moreWeps}
  </div>
  <div class="bottom${radiantCls ? ' radiant' : ''}">
    ${radiantCls ? expCard(17) : ''}
    <div class="card spren injuries"><h2>Lesões</h2>
      <div class="hearts">${`<i class="glyph" style="--src:url(${base}svg/icones/heart.svg)"></i>`.repeat(5)}</div>
      <div class="lines" style="height:${radiantCls ? 11.4 : 5.8}mm"></div></div>
    ${radiantCls ? '' : isMetal ? expCard(11.4) : `<div class="card spren"><h2>Riqueza</h2><div class="lines" style="height:11.4mm"></div></div>`}
  </div>
  <div class="foot"><span>Cosmere Builder · ficha não oficial</span><span class="pg">${esc(footer)}</span></div>
</section>

<section class="page p2" id="p2">
  <div class="watermark wm-2 glyph" style="--src:url(${base}${theme.glyph})"></div>${hemaLayer('p2')}${hl >= 2 ? `<div class="watermark wm-spike glyph" style="--src:url(${base}svg/Mistborn/Estaca.svg)"></div>` : ''}${il >= 3 ? `<div class="wm-blade">${shardblade('')}</div>` : ''}
  ${oathsHtml}${goalsHtml}${spikesHtml}${mixedMetalHtml}
  <div class="body p2body">
    <div class="card detail"><h2>Habilidades em Detalhe</h2><div class="flow" id="flow-main"></div></div>
    <div>
      ${purposeHtml}
      ${sideGoalsHtml}
      <div class="card side"><h2>Conexões</h2><div class="lines" style="height:28mm"></div></div>
      ${scad ? `<div class="card side"><h2>Dinheiro</h2><div class="lines" style="height:17mm"></div></div>` : `
      <div class="card side"><h2>Esferas</h2>
        <div class="spheres">
          <span class="sphere"><i style="background:#9ad7ff"></i>Diamante</span><span class="sphere"><i style="background:#d14b4b"></i>Rubi</span>
          <span class="sphere"><i style="background:#3fae6a"></i>Esmeralda</span><span class="sphere"><i style="background:#e9e2c8"></i>Opala</span>
        </div><div class="lines" style="height:12mm;margin-top:2mm"></div></div>`}
      ${equipHtml}
    </div>
  </div>
  ${notesCardHtml(p, radiantCls ? 30 : 40)}
  <div class="foot"><span>Cosmere Builder · ficha não oficial</span><span class="pg">${esc(footer)}</span></div>
</section>

${statsPageHtml(state, theme, base, radiantCls, trees, footer, hemaLayer('stats'))}

<template id="cont-page">
  <section class="page cont">
    <div class="watermark wm-1 glyph" style="--src:url(${base}${theme.glyph})"></div>${hemaLayer('cont')}
    <h2>Habilidades em Detalhe (continuação)</h2>
    <div class="flow cont-flow"></div>
    <div class="foot"><span>Cosmere Builder · ficha não oficial</span><span class="pg">${esc(footer)}</span></div>
  </section>
</template>

<script type="application/json" id="details-data">${JSON.stringify(details).replace(/</g, '\\u003c')}</script>
<script>window.AUTO_PRINT = ${ctx.autoPrint !== false};${PAGINATE}</script>
</body></html>`;
  }

  // Distribui os detalhes: primeiro no quadro da página 2, o resto em páginas de continuação
  const PAGINATE = `
(function () {
  var items = JSON.parse(document.getElementById('details-data').textContent);
  var tpl = document.getElementById('cont-page');
  // Folga de ~4 mm para diferenças de arredondamento na impressão
  function usedHeight(box) {
    var last = box.lastElementChild;
    return last ? last.getBoundingClientRect().bottom - box.getBoundingClientRect().top : 0;
  }
  function over(box) { return usedHeight(box) > box.clientHeight - 15; }

  // Coloca o começo do item na caixa, frase por frase; devolve o HTML do resto (ou null)
  function splitInto(box, el) {
    var head = el.querySelector('.h');
    var texts = [].map.call(el.querySelectorAll('p'), function (p) { return p.textContent; });
    var part = el.cloneNode(false);
    part.appendChild(head.cloneNode(true));
    box.appendChild(part);
    for (var i = 0; i < texts.length; i++) {
      var sentences = texts[i].match(/[^.!?]+[.!?]+["”)]?\\s*|[^.!?]+$/g) || [texts[i]];
      var p = document.createElement('p'); part.appendChild(p);
      for (var j = 0; j < sentences.length; j++) {
        var before = p.textContent;
        p.textContent = before + sentences[j];
        if (over(box)) {
          p.textContent = before;
          if (!before) part.removeChild(p);
          if (part.querySelectorAll('p').length === 0) { box.removeChild(part); return el.outerHTML; }
          var rest = el.cloneNode(false);
          var h2 = head.cloneNode(true);
          h2.firstChild.textContent = h2.firstChild.textContent.trim() + ' (continuação) ';
          rest.appendChild(h2);
          var rp = document.createElement('p'); rp.textContent = sentences.slice(j).join(''); rest.appendChild(rp);
          for (var k = i + 1; k < texts.length; k++) { var q = document.createElement('p'); q.textContent = texts[k]; rest.appendChild(q); }
          return rest.outerHTML;
        }
      }
    }
    return null;
  }

  function fill(box) {
    while (items.length) {
      var wrap = document.createElement('div');
      wrap.innerHTML = items[0];
      var el = wrap.firstElementChild;
      box.appendChild(el);
      if (!over(box)) { items.shift(); continue; }
      box.removeChild(el);
      // Não cabe inteiro: se sobra espaço razoável (ou a caixa está vazia), divide o texto
      var free = box.clientHeight - usedHeight(box);
      if (!box.children.length || free > 90) {
        var rest = splitInto(box, el);
        if (rest === null) { items.shift(); continue; }
        if (rest !== el.outerHTML) { items[0] = rest; return; }
        if (!box.children.length) { box.appendChild(el); items.shift(); }
      }
      return;
    }
  }
  // Talentos que não cabem na pág. 1 saem da lista e viram "+N" (todos aparecem em detalhe na pág. 2)
  function trimTalents() {
    var box = document.querySelector('.talents'), list = box && box.querySelector('.tl-list');
    if (!list) return;
    var limit = function () { var r = box.getBoundingClientRect(); return r.bottom - 6; };
    if (list.getBoundingClientRect().bottom <= limit()) return;
    var note = document.createElement('div'); note.className = 'tl more';
    list.appendChild(note);
    var n = 0, guard = 0;
    while (list.getBoundingClientRect().bottom > limit() && guard++ < 60) {
      var rows = list.querySelectorAll('.tl:not(.more)');
      if (!rows.length) break;
      rows[rows.length - 1].remove(); n++;
      note.textContent = '+' + n + ' — todos em Habilidades em Detalhe';
    }
  }
  function layout() {
    trimTalents();
    var main = document.getElementById('flow-main');
    if (!items.length) main.innerHTML = '<p class="miss">Nenhum talento ainda.</p>';
    fill(main);
    var last = document.getElementById('p2'), guard = 0;
    while (items.length && guard++ < 30) {
      var page = tpl.content.firstElementChild.cloneNode(true);
      last.after(page); last = page;
      fill(page.querySelector('.cont-flow'));
    }
    var pages = document.querySelectorAll('.page');
    pages.forEach(function (p, i) {
      var pg = p.querySelector('.pg');
      if (pg) pg.textContent = pg.textContent + ' · ' + (i + 1) + ' de ' + pages.length;
    });
    window.SHEET_READY = true;
    if (window.AUTO_PRINT) setTimeout(function () { window.focus(); window.print(); }, 400);
  }
  // Mede só depois das fontes da ficha carregarem (com a fonte reserva o texto ocupa menos)
  function ready() {
    if (!document.fonts) return Promise.resolve();
    var faces = ['400 9pt Inter', '700 9pt Inter', '700 9pt Cinzel', '900 9pt Cinzel'];
    var all = Promise.all(faces.map(function (f) { return document.fonts.load(f); })).then(function () { return document.fonts.ready; });
    return Promise.race([all, new Promise(function (r) { setTimeout(r, 4000); })]);
  }
  function start() { ready().then(layout, layout); }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();`;

  const CSS = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; background: #3a3532; }
body { font: 9pt/1.35 'Inter', sans-serif; color: var(--ink); }
.page { width: 210mm; height: 297mm; margin: 10mm auto; padding: 10mm 11mm 12mm; background: var(--paper);
  position: relative; overflow: hidden; box-shadow: 0 6px 30px rgba(0,0,0,.4); }
@media print { html, body { background: none; } .page { margin: 0; box-shadow: none; break-after: page; } .toolbar { display: none !important; } }
.glyph { background: currentColor; -webkit-mask: var(--src) center / contain no-repeat; mask: var(--src) center / contain no-repeat; }
.watermark { position: absolute; color: var(--order); opacity: .055; pointer-events: none; }
.wm-1 { width: 150mm; height: 130mm; right: -38mm; top: 70mm; }
.wm-2 { width: 120mm; height: 105mm; left: -30mm; bottom: -20mm; transform: rotate(-12deg); }
.page::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4mm;
  background: linear-gradient(180deg, var(--order-2), var(--order) 45%, var(--order-ink)); }
h2 { font: 700 9.5pt 'Cinzel', serif; letter-spacing: .08em; text-transform: uppercase; margin: 0 0 2mm;
  color: var(--order-ink); display: flex; align-items: center; gap: 2mm; }
h2::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--order), transparent); }
.card { background: rgba(255,255,255,.55); border: 1px solid var(--line); border-radius: 2.5mm; padding: 3mm; position: relative; }
.header { display: grid; grid-template-columns: 30mm 1fr auto; gap: 4mm; align-items: center; margin-bottom: 4mm; }
.crest { width: 30mm; height: 30mm; border-radius: 50%; display: grid; place-items: center; position: relative;
  background: radial-gradient(circle at 35% 30%, var(--order-2), var(--order) 55%, var(--order-ink));
  box-shadow: 0 0 0 1.2mm var(--paper), 0 0 0 1.6mm var(--order); }
.crest > .glyph { width: 20mm; height: 18mm; color: #fff6ea; }
.crest.photo { background-size: cover; background-position: center; }
.crest .badge { position: absolute; right: -1.5mm; bottom: -1.5mm; width: 11mm; height: 11mm; border-radius: 50%;
  display: grid; place-items: center; background: var(--order); box-shadow: 0 0 0 .8mm var(--paper); }
.crest .badge .glyph { width: 7.5mm; height: 7mm; color: #fff6ea; }
.name { font: 900 21pt/1.05 'Cinzel', serif; letter-spacing: .02em; }
.sub { margin-top: 1.5mm; font: 600 8pt 'Cinzel', serif; letter-spacing: .14em; text-transform: uppercase; color: var(--order); }
.chips { display: flex; flex-wrap: wrap; gap: 1.5mm; margin-top: 2.5mm; }
.chip { font-size: 7.5pt; padding: .8mm 2.4mm; border-radius: 9mm; background: var(--paper-2); border: 1px solid var(--line); }
.chip b { color: var(--order-ink); }
.ideals { text-align: right; max-width: 60mm; }
.ideals .label { font: 600 7pt 'Cinzel', serif; letter-spacing: .14em; color: var(--ash); text-transform: uppercase; }
.ideal-track { display: flex; justify-content: flex-end; gap: 1.6mm; margin: 1.5mm 0 2mm; }
.ideal { width: 7mm; height: 7mm; transform: rotate(45deg); border: 1.4px solid var(--order); display: grid; place-items: center; }
.ideal span { transform: rotate(-45deg); font: 700 6.5pt 'Cinzel', serif; color: var(--order); }
.ideal.on { background: var(--order); } .ideal.on span { color: #fff; }
.motto { font: italic 8pt/1.3 'Inter', sans-serif; color: var(--ash); }
.attrs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin-bottom: 2.5mm; }
.def { display: grid; grid-template-columns: 1fr 19mm 1fr; align-items: center; gap: 1.5mm; }
.attr { text-align: center; }
.attr .v { width: 12mm; height: 12mm; margin: 0 auto 1mm; border-radius: 2mm; display: grid; place-items: center;
  font: 700 15pt 'Cinzel', serif; background: #fff; border: 1.2px solid var(--line); }
.attr .k { font: 700 7pt 'Cinzel', serif; letter-spacing: .1em; color: var(--ash); }
.defi { position: relative; width: 19mm; height: 21mm; text-align: center; }
.defi > .glyph { position: absolute; left: 0; top: 0; width: 19mm; height: 17mm; color: var(--order); }
.defi b { position: absolute; left: 50%; top: 5.6mm; transform: translateX(-50%); font: 900 13pt/1 'Cinzel', serif; color: var(--order-ink);
  background: var(--paper); border-radius: 1.6mm; padding: .5mm 1mm .3mm; }
.defi.shield b { background: none; top: 5.4mm; }
.defi.flame b { top: 9.2mm; font-size: 12pt; padding: .3mm .8mm .2mm; }
.defi.eye b { top: 6.5mm; font-size: 11pt; background: none; padding: .3mm .5mm; }
.defi small { position: absolute; left: -2mm; right: -2mm; top: 17.6mm; font: 600 5.6pt 'Cinzel', serif; letter-spacing: .06em; text-transform: uppercase; color: var(--order-ink); }
.bottom { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-top: 2.5mm; }
.bottom.radiant { grid-template-columns: 1.6fr 1fr; }
.bottom .spren { padding: 2mm 3mm; }
.injuries h2 { margin-bottom: 1.2mm; }
.hearts { display: flex; gap: 2mm; margin-bottom: .5mm; }
.hearts .glyph { width: 4.6mm; height: 4.6mm; color: var(--order); }
.spike { display: grid; grid-template-columns: 9mm 1fr; gap: 2.5mm; align-items: center; text-align: left; min-height: 0; padding: 2.5mm 3mm; }
.spike .sp { width: 9mm; height: 26mm; color: var(--order); }
.spike .field span { min-width: 11mm; }
.resources { display: grid; grid-template-columns: repeat(3, 1fr) 1.6fr; gap: 3mm; margin-bottom: 2.5mm; }
.resources.no-inv { grid-template-columns: repeat(2, 1fr) 1.6fr; }
.res { text-align: center; padding: 2.2mm; }
.res .t { font: 700 7.5pt 'Cinzel', serif; letter-spacing: .12em; text-transform: uppercase; color: var(--order-ink); }
.res .nums { display: flex; justify-content: center; align-items: baseline; gap: 1.5mm; margin-top: 1mm; }
.res .cur { width: 13mm; height: 8mm; border-bottom: 1.4px solid var(--ink); }
.res .max { font: 700 12pt 'Cinzel', serif; color: var(--ash); }
.res .t small { font: 700 7pt 'Cinzel', serif; color: var(--ash); letter-spacing: 0; margin-left: .8mm; }
.res.boxes { padding: 2mm 2.2mm; }
.res .sq { display: grid; grid-template-columns: repeat(5, 3.9mm); gap: 1mm; justify-content: center; margin-top: 1.2mm; }
.res .sq i { height: 3.9mm; border: 1.1px solid var(--order); border-radius: .7mm; background: #fff; }
.res.invest .sq i { transform: rotate(45deg) scale(.78); border-radius: .4mm; }
/* ---- Hemalurgia: a ficha se deteriora com as estacas ---- */
.hema-layer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; mix-blend-mode: multiply; }
.hema-1 .page::before { background: linear-gradient(180deg, var(--order-2), var(--order) 45%, #3a0808); }
.hema-2 .page::before, .hema-3 .page::before { background: linear-gradient(180deg, #8b1a1a, #4a0b0b 50%, #1a0303); }
.hema-2 .page { box-shadow: inset 0 0 22mm rgba(90,20,10,.14), 0 6px 30px rgba(0,0,0,.4); }
.hema-3 .page { box-shadow: inset 0 0 30mm rgba(90,14,8,.26), 0 6px 30px rgba(0,0,0,.4); }
.hema-1 .card, .hema-2 .card { background: rgba(255,253,251,.86); }
.hema-3 .card { background: rgba(255,250,247,.8); }
.wm-spike { width: 40mm; height: 120mm; right: 6mm; top: 30mm; transform: rotate(18deg); opacity: .07; color: #6a0f0f; }
.hema-3 .wm-spike { opacity: .11; }
.crest-shard { position: absolute; inset: 12%; color: #ffd9cf; pointer-events: none; filter: drop-shadow(0 0 .8mm rgba(255,60,40,.55)); }
.crest-shard.s2 { opacity: .3; }
.crest-shard.s3 { opacity: 1; color: #fff3ee; }
.crest.photo .crest-shard { color: #fff0ea; }
.hema-2 .crest > .glyph { opacity: .75; }
.hema-3 .crest > .glyph { opacity: .18; }
.wm-1.fade2 { opacity: .035; }
.wm-1.fade3 { opacity: 0; }
.wm-shard { width: 120mm; height: 120mm; left: 50%; top: 95mm; transform: translateX(-50%); }
.wm-shard.s2 { opacity: .05; }
.wm-shard.s3 { opacity: .085; }
.crest-cracks { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; pointer-events: none; }
.chip.hema { background: #f3dcd6; border-color: #c98b80; }
.chip.hema b { color: #7a1414; }
.h-stage { font: 600 6.5pt 'Inter', sans-serif; letter-spacing: 0; text-transform: none; color: #8b1a1a; order: 2; white-space: nowrap; }
.defi .pen { position: absolute; right: -2.6mm; top: .4mm; font: 800 6.5pt/1 'Inter', sans-serif; font-style: normal; color: #fff;
  background: #8b1a1a; border-radius: 1.4mm; padding: .5mm .8mm; }
.defi .diso { position: absolute; left: -4mm; right: -4mm; top: 20.4mm; font: 700 5pt 'Inter', sans-serif; font-style: normal; color: #8b1a1a; text-transform: uppercase; letter-spacing: .04em; }
.spike.set { border-color: #b46a5e; background: linear-gradient(160deg, rgba(255,255,255,.6), rgba(236,205,196,.55)); }
.spike.set .sp { filter: drop-shadow(0 0 1.2mm rgba(160,30,20,.45)); }
.spike.set .field b { font-weight: 600; color: var(--ink); }
.page.stats { display: flex; flex-direction: column; }
.st-sub { margin: -1mm 0 3mm; font: 600 7.5pt 'Cinzel', serif; letter-spacing: .1em; text-transform: uppercase; color: var(--ash); }
.radars { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-bottom: 4mm; }
.radars .card { padding: 1mm 2mm; }
.radar { width: 100%; display: block; overflow: visible; }
.radar .rt { font: 700 3.4px 'Cinzel', serif; letter-spacing: .3px; text-transform: uppercase; fill: var(--order-ink); }
.radar .rg { fill: none; stroke: var(--line); stroke-width: .25; }
.radar .rl { font: 700 2.7px 'Cinzel', serif; fill: var(--ink); }
.radar .rv { font: 600 2.3px 'Inter', sans-serif; fill: var(--ash); }
.map { flex: 1; position: relative; padding: 0; display: grid; place-items: center; overflow: hidden; }
.mandala { width: 100%; height: 100%; display: block; }
.mandala .ring { fill: none; stroke: var(--line); stroke-width: .3; }
.mandala .off { stroke: #ddd3c4; stroke-width: .3; }
.mandala .nd { fill: #fff; stroke: #b3a99c; stroke-width: .3; }
.mandala .ml { font: 700 3px 'Cinzel', serif; }
.mandala .mv { font: 600 2.5px 'Inter', sans-serif; fill: var(--ash); }
.map-center { position: absolute; left: 50%; top: 50%; width: 13mm; height: 13mm; transform: translate(-50%, -50%); color: var(--order); opacity: .75; }
.res.invest { background: linear-gradient(160deg, #fff, var(--order-soft)); border-color: var(--order); }
.derived { display: grid; grid-template-columns: 1fr 1fr; gap: .6mm 3mm; font-size: 7.8pt; padding: 2.2mm 3mm; }
.derived div { display: flex; justify-content: space-between; gap: 1.5mm; white-space: nowrap; border-bottom: 1px dotted var(--line); }
.derived span { color: var(--ash); }
.body { display: grid; grid-template-columns: 74mm 1fr; gap: 4mm; }
.skills { padding: 2.5mm 3mm; }
.sk-group { margin-bottom: 1.6mm; }
.sk-group .gh { font: 700 6.5pt 'Cinzel', serif; letter-spacing: .14em; color: var(--order); text-transform: uppercase; margin: 1mm 0 .4mm; }
.sk { display: grid; grid-template-columns: 1fr auto 7mm; align-items: center; gap: 2mm; padding: .3mm 0; border-bottom: 1px dotted var(--line); }
.sk .mod { text-align: right; font-weight: 700; }
.dots { display: flex; gap: .9mm; }
.dot { width: 2.4mm; height: 2.4mm; border-radius: 50%; border: 1px solid var(--ash); }
.dot.on { background: var(--order); border-color: var(--order); }
.surges { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-bottom: 3mm; }
.surge { padding: 3mm; overflow: hidden; border-color: var(--order); }
.surge .top { display: flex; gap: 2.5mm; align-items: center; }
.surge .sg { width: 14mm; height: 14mm; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--order-soft); border: 1.2px solid var(--order); }
.surge .sg .glyph { width: 10mm; height: 10mm; color: var(--order); }
.surge .nm { font: 700 10pt 'Cinzel', serif; overflow-wrap: anywhere; }
.surge .meta { font-size: 7.3pt; color: var(--ash); }
.surge .row { display: flex; justify-content: space-between; align-items: center; margin-top: 2mm; }
.surge .modbox { font: 700 12pt 'Cinzel', serif; color: var(--order-ink); }
.surge .basic { margin-top: 2mm; font-size: 7pt; line-height: 1.3; color: var(--ash); border-top: 1px solid var(--line); padding-top: 1.5mm; height: 15mm; overflow: hidden; }
.surge .basic b { color: var(--ink); }
.surge .basic svg, .tdesc svg { height: 2.6mm; width: auto; vertical-align: -.3mm; color: var(--order); }
.col { display: flex; flex-direction: column; }
/* a coluna da direita não aumenta a página: acompanha a altura das perícias e os talentos encolhem */
.body > .col { height: 0; min-height: 100%; }
.talents { padding: 2.5mm 3mm; margin-bottom: 3mm; flex: 1; min-height: 0; overflow: hidden; }
.tl-list.two { columns: 2; column-gap: 4mm; }
.tl.more { display: block; color: var(--ash); font-style: italic; font-size: 7pt; border-bottom: 0; column-span: all; }
.tl-list.two .tl { font-size: 7pt; grid-template-columns: 3mm 1fr; }
.tl-list.two .tag { display: none; }
.tl { display: grid; grid-template-columns: 3.4mm 1fr auto; gap: 2mm; align-items: center; padding: .6mm 0; border-bottom: 1px dotted var(--line); font-size: 7.8pt; break-inside: avoid; }
.tl .ic { width: 3.4mm; height: 3.4mm; color: var(--order); }
.tl .ic.bullet { background: var(--ash); border-radius: 50%; transform: scale(.45); }
.tl .tag { font: 600 6.2pt 'Cinzel', serif; letter-spacing: .08em; padding: .3mm 1.6mm; border-radius: 3mm; background: var(--paper-2); color: var(--ash); white-space: nowrap; }
.tl .tag.v { background: var(--order); color: #fff; }
.empty, .miss { color: var(--ash); font-style: italic; font-size: 7.6pt; }
.split { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
.spren { padding: 2.5mm 3mm; font-size: 8pt; }
.field { display: flex; gap: 2mm; border-bottom: 1px solid var(--line); padding: .8mm 0; min-height: 5mm; }
.field span { color: var(--ash); min-width: 20mm; }
.lines { background: repeating-linear-gradient(transparent 0 5.6mm, var(--line) 5.6mm calc(5.6mm + 1px)); }
.attacks { width: 100%; border-collapse: collapse; font-size: 7.8pt; }
.attacks th { font: 700 6.5pt 'Cinzel', serif; letter-spacing: .1em; text-transform: uppercase; color: #fff; background: var(--order); padding: 1mm 1.5mm; text-align: left; }
.attacks th:first-child { border-radius: 1.5mm 0 0 0; } .attacks th:last-child { border-radius: 0 1.5mm 0 0; }
.attacks td { padding: 1.1mm 1.5mm; border-bottom: 1px solid var(--line); }
.attacks .atk { font-weight: 700; color: var(--order-ink); }
.attacks .xp { font-size: 6pt; color: var(--order); text-transform: uppercase; letter-spacing: .05em; }
.atk-more { font-size: 6.5pt; color: var(--ash); margin-top: .8mm; }
.exps .exp-txt { font-size: 7.6pt; line-height: 1.35; margin: 1mm 0 0; }
.exps .exp-txt small { color: var(--ash); font-size: 6.4pt; }
.foot { position: absolute; left: 11mm; right: 11mm; bottom: 4.5mm; display: flex; justify-content: space-between;
  font: 600 6.3pt 'Cinzel', serif; letter-spacing: .14em; color: var(--ash); text-transform: uppercase; }
.oaths { display: grid; grid-template-columns: 1fr 1fr 1fr 1.9fr; gap: 2mm; margin-bottom: 4mm; }
.oath { padding: 2.5mm; text-align: center; min-height: 30mm; }
.oath .n { font: 900 13pt 'Cinzel', serif; color: var(--order); }
.oath .q { font: italic 7.2pt/1.3 'Inter', sans-serif; margin-top: 1mm; }
.oath.done { background: linear-gradient(170deg, #fff, var(--order-soft)); border-color: var(--order); }
.oath .st { margin-top: 1.5mm; font: 600 6pt 'Cinzel', serif; letter-spacing: .1em; color: var(--ash); text-transform: uppercase; }
.page.p2 { display: flex; flex-direction: column; }
.p2 .p2body { flex: 1; min-height: 0; grid-template-columns: 1fr 66mm; }
.p2 .p2body > div { min-height: 0; }
/* coluna lateral da pág. 2: os quadros dividem o espaço que sobrar (Ideais/Metais em cima podem tomar altura) */
.p2 .p2body > div:last-child { display: flex; flex-direction: column; gap: 3mm; height: 0; min-height: 100%; }
.p2 .side { margin: 0; flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.p2 .side.big { flex-grow: 1.4; }
.p2 .side .lines { flex: 1; height: auto !important; min-height: 0; }
.p2 .side.sgoals { flex-shrink: 0; flex-basis: auto; }
.notes-bg .bg-text { max-height: 52mm; overflow: hidden; font-family: 'Inter', sans-serif; line-height: 1.38; color: var(--ink);
  column-rule: 1px solid var(--line); margin-bottom: 1mm; }
.notes-bg .bg-text p { margin: 0 0 1mm; text-align: justify; hyphens: auto; }
.p2 .side.spo { flex-shrink: 0; flex-basis: auto; flex-grow: 0; }
.spo .po-f { border-bottom: 1px solid var(--line); padding: .8mm 0 1mm; }
.spo .po-f span { display: block; font: 700 5.8pt 'Cinzel', serif; letter-spacing: .08em; text-transform: uppercase; color: var(--order-ink); }
.spo .po-f p { margin: .4mm 0 0; font: 7pt/1.3 'Inter', sans-serif; color: var(--ink); }
.spo .po-f.blank { min-height: 9mm; }
.equip .lines { overflow: hidden; }
.equip .eq { height: 5.6mm; line-height: 7mm; padding: 0 .6mm; font: 7pt/7mm 'Inter', sans-serif; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.equip .lines.many { columns: 2; column-gap: 3mm; }
.equip .lines.many .eq { font-size: 6.3pt; break-inside: avoid; }
.sg { border-bottom: 1px solid var(--line); padding: 1.1mm 0 1mm; flex-shrink: 0; }
.sg-h { display: flex; align-items: center; gap: 2mm; min-height: 3.4mm; }
.sg-n { flex: 1; font: 600 7.4pt/1.25 'Inter', sans-serif; color: var(--ink); }
.sg-m { display: flex; gap: 1.9mm; padding-right: .6mm; }
.sg-m i { width: 2.3mm; height: 2.3mm; transform: rotate(45deg); border: 1px solid var(--order); border-radius: .3mm; }
.sg-m i.on { background: var(--order); }
.sg-r { font: italic 6.4pt/1.3 'Inter', sans-serif; color: var(--ash); margin-top: .4mm; }
.sg.done .sg-n::after { content: ' · concluído'; font: italic 400 6.2pt 'Inter', sans-serif; color: var(--order-ink); }
.sg.blank { padding-top: 2.4mm; }
.detail { padding: 2.5mm 3.5mm; display: flex; flex-direction: column; min-height: 0; }
.detail .flow { flex: 1; min-height: 0; overflow: hidden; }
/* ---- Metais (Mistborn) ---- */
.mg { width: 14mm; height: 14mm; flex: none; border-radius: 50%; display: grid; place-items: center;
  background: radial-gradient(circle at 35% 30%, #fff, var(--ms) 70%); border: 1.2px solid var(--mc); }
.mg .glyph { width: 72%; height: 72%; color: var(--mc); }
.mg.sm { width: 7.5mm; height: 7.5mm; border-width: 1px; }
.mg.xs { width: 6.5mm; height: 6.5mm; border-width: 1px; }
.mg.goal { width: 13mm; height: 13mm; margin: 0 auto 1mm; }
.surges.one { grid-template-columns: 1fr; }
.surge.metal .mlabel { font: 700 7pt 'Cinzel', serif; letter-spacing: .08em; text-transform: uppercase; color: var(--order-ink); }
.mstate { display: flex; gap: 2mm; align-items: center; margin-top: 1.5mm; font-size: 6.8pt; color: var(--ash); }
.st-tag { font: 600 6pt 'Cinzel', serif; letter-spacing: .08em; text-transform: uppercase; padding: .3mm 1.6mm; border-radius: 3mm; white-space: nowrap; }
.st-tag.trained { background: var(--order); color: #fff; }
.st-tag.nascent { border: 1px solid var(--order); color: var(--order-ink); }
.st-tag.locked { border: 1px dashed var(--ash); color: var(--ash); }
.store { display: flex; align-items: center; gap: .9mm; margin-top: 1.6mm; font: 600 6pt 'Cinzel', serif; letter-spacing: .08em; text-transform: uppercase; color: var(--ash); }
.store span { margin-right: 1mm; }
.store i { width: 3.4mm; height: 3.4mm; border: 1px solid var(--order); border-radius: .6mm; background: #fff; }
.surge.metal .basic { height: auto; max-height: 15mm; }
.surge.metal .basic.short { max-height: 11mm; }
.mtable { padding: 2.5mm 3mm; margin-bottom: 3mm; }
.mt-skills { display: flex; flex-wrap: wrap; gap: 2mm 5mm; padding-bottom: 1.8mm; margin-bottom: 1.4mm; border-bottom: 1px solid var(--line); }
.mt-skill { display: flex; align-items: center; gap: 2mm; font-size: 7.6pt; }
.mt-skill b { font: 700 7.5pt 'Cinzel', serif; color: var(--order-ink); }
.mt-skill .modbox { font: 700 10pt 'Cinzel', serif; color: var(--order-ink); }
.mt-row { display: grid; grid-template-columns: 13mm 1fr; gap: 1.5mm; align-items: start; padding: .6mm 0; border-bottom: 1px dotted var(--line); }
.mt-row:last-of-type { border-bottom: 0; }
.mt-cat { font: 700 5.8pt/1.15 'Cinzel', serif; letter-spacing: .06em; text-transform: uppercase; color: var(--order); padding-top: 1.6mm; hyphens: manual; }
.mt-chips { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1mm 2mm; }
.mt-chips.four { grid-template-columns: repeat(4, 1fr); gap: 1mm 1.4mm; }
.mt-chips.four .mchip { grid-template-columns: 6.5mm 1fr; gap: 1.2mm; position: relative; }
.mt-chips.four .mg.sm { width: 6.5mm; height: 6.5mm; }
.mt-chips.four .mc-t b { font: 600 6.6pt 'Inter', sans-serif; }
.mt-chips.four .mark { position: absolute; left: 4.4mm; top: 4.2mm; width: 2.5mm; height: 2.5mm; box-shadow: 0 0 0 .5px var(--paper); background-color: var(--paper); }
.mt-chips.four .mark.trained { background: var(--order); }
.mt-chips.four .mark.nascent { background: linear-gradient(90deg, var(--order) 50%, var(--paper) 50%); }
.mchip { display: grid; grid-template-columns: 7.5mm 1fr 3mm; gap: 1.4mm; align-items: center; min-width: 0; }
.mchip.locked { opacity: .5; }
.mc-t { min-width: 0; line-height: 1.15; }
.mc-t b { display: block; font: 700 7.3pt 'Cinzel', serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mc-t b em { font: 600 5.8pt 'Inter'; color: var(--ash); }
.mc-t small { display: block; font-size: 6.2pt; color: var(--ash); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mark { display: inline-block; width: 2.8mm; height: 2.8mm; border-radius: 50%; border: 1px solid var(--order); }
.mark.trained { background: var(--order); }
.mark.nascent { background: linear-gradient(90deg, var(--order) 50%, transparent 50%); }
.mark.locked { border-style: dashed; border-color: var(--ash); }
.mt-legend { display: flex; gap: 4mm; margin-top: 1.6mm; font-size: 6.3pt; color: var(--ash); }
.mt-legend span { display: flex; align-items: center; gap: 1mm; }
.coin-row { display: flex; justify-content: flex-end; gap: 1.2mm; margin: 1.5mm 0 2mm; }
.coin { display: grid; place-items: center; border-radius: 50%; }
.coin.locked { opacity: .45; }
.coin.nascent .mg { border-style: dashed; }
.coin.more { width: 6.5mm; height: 6.5mm; border: 1px solid var(--order); font: 700 6.5pt 'Cinzel', serif; color: var(--order); }
.goals { display: grid; grid-template-columns: 1fr; gap: 2.5mm; margin-bottom: 4mm; }
.goals.g2, .goals.g3, .goals.g4 { grid-template-columns: 1fr 1fr; }
.goal-card { position: relative; display: grid; grid-template-columns: auto 1fr; gap: 4mm; align-items: center; padding: 3mm 4mm 3mm 3mm; overflow: hidden;
  background: linear-gradient(100deg, var(--order-soft) 0, #fff 34%, #fff 70%, var(--order-soft)); }
.goal-card::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 1.4mm; background: var(--order); }
.goal-card.nascent::before { background: repeating-linear-gradient(180deg, var(--order) 0 2mm, transparent 2mm 3.4mm); }
.goal-card.locked { opacity: .6; } .goal-card.locked::before { background: var(--ash); }
.goal-card .g-medal { position: relative; display: grid; place-items: center; width: 21mm; height: 21mm; margin-left: 1.5mm; border-radius: 50%;
  background: radial-gradient(circle, transparent 58%, var(--order-soft) 59%, var(--order-soft) 66%, transparent 67%); }
.goal-card .g-medal::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 1px dashed var(--order); opacity: .5; }
.goal-card.trained .g-medal::after { border-style: solid; opacity: .9; }
.goal-card .mg.goal { width: 15mm; height: 15mm; margin: 0; }
.g2 .goal-card .g-medal, .g3 .goal-card .g-medal, .g4 .goal-card .g-medal { width: 17mm; height: 17mm; }
.g2 .goal-card .mg.goal, .g3 .goal-card .mg.goal, .g4 .goal-card .mg.goal { width: 12mm; height: 12mm; }
.g-body { min-width: 0; }
.g-head { display: flex; align-items: center; justify-content: space-between; gap: 2mm; }
.g-name { font: 700 10.5pt 'Cinzel', serif; color: var(--order-ink); letter-spacing: .02em; }
.g2 .g-name, .g3 .g-name, .g4 .g-name { font-size: 8.6pt; }
.g-sub { font: italic 7.4pt 'Inter', sans-serif; color: var(--ash); margin-top: .4mm; }
.g-track { display: flex; align-items: center; margin-top: 2mm; font: 600 6pt 'Cinzel', serif; letter-spacing: .1em; text-transform: uppercase; color: var(--ash); }
.g-track span { margin-right: 2.5mm; }
.g-track i { width: 3.6mm; height: 3.6mm; transform: rotate(45deg); border: 1.2px solid var(--order); background: #fff; flex: none; }
.g-track i.on { background: var(--order); box-shadow: 0 0 0 .6mm var(--order-soft); }
.g-track b { width: 9mm; height: 0; border-top: 1px dashed var(--order); opacity: .6; margin: 0 1mm; }
.g2 .g-track b, .g3 .g-track b, .g4 .g-track b { width: 5mm; }
.g-reward { margin-top: 1.8mm; padding-top: 1.4mm; border-top: 1px solid var(--line); font-size: 7.1pt; line-height: 1.3; color: var(--ink); }
.side { padding: 2.5mm 3mm; margin-bottom: 3mm; }
.side:last-child { margin-bottom: 0; }
.cont .cont-flow { height: 262mm; }
.tdesc { padding: 1.8mm 0; border-bottom: 1px solid var(--line); break-inside: avoid; }
.tdesc .h { display: flex; justify-content: space-between; gap: 2mm; font: 700 8.4pt 'Cinzel', serif; color: var(--ink); }
.tdesc .h small { font: 600 6.3pt 'Inter'; color: var(--ash); white-space: nowrap; text-transform: none; }
.tdesc p { margin: .7mm 0 0; font-size: 7.3pt; line-height: 1.32; color: #4a433c; }
.tdesc.basic-d .h { color: var(--order-ink); }
.spheres { display: flex; gap: 2mm; flex-wrap: wrap; }
.sphere { display: flex; align-items: center; gap: 1.2mm; font-size: 7.5pt; padding: 1mm 2mm; border: 1px solid var(--line); border-radius: 4mm; background: #fff; }
.sphere i { width: 3.2mm; height: 3.2mm; border-radius: 50%; display: inline-block; }
.toolbar { position: sticky; top: 0; z-index: 5; display: flex; gap: 12px; align-items: center; padding: 10px 14px; background: #1f1b17; color: #d9cdb8; font: 13px 'Inter'; }
.toolbar button { font: 600 13px 'Inter'; padding: 8px 14px; border-radius: 8px; border: 0; background: var(--order); color: #fff; cursor: pointer; }
/* ---- Ideais: Luz das Tempestades (0 = esfera apagada … 5 = Radiante pleno) ---- */
.header { position: relative; }
.crest-wrap { position: relative; width: 30mm; height: 30mm; }
.crest-aura { position: absolute; inset: -7mm; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle, var(--order-2) 0, transparent 68%); opacity: calc(var(--a) * var(--light)); }
.crest-aura.a2 { --a: .32; } .crest-aura.a3 { --a: .5; } .crest-aura.a4 { --a: .7; }
.rays { position: absolute; left: 50%; top: 50%; width: 70mm; height: 70mm; transform: translate(-50%, -50%); pointer-events: none; opacity: calc(.75 * var(--light)); }
.spren-rb { position: absolute; inset: -5mm; width: 40mm; height: 40mm; overflow: visible; pointer-events: none; opacity: calc(.55 * var(--light)); }
.spren-rb.vivid { opacity: calc(1 * var(--light)); }
.spren-rb path { fill: none; stroke-linecap: round; }
.spren-rb .rb { stroke: var(--order-2); }
.spren-rb .rb-glow { stroke: var(--order-2); stroke-width: 1.6; stroke-opacity: .18; }
.spren-rb:not(.vivid) .rb { stroke-dasharray: .8 1.2; }
.spren-rb .rb-tip { fill: #fff; stroke: var(--order-2); stroke-width: .3; }
.spren-rb.vivid .rb { filter: drop-shadow(0 0 .6px var(--order-2)); }
.ideal-0 .crest { background: radial-gradient(circle at 35% 30%, #b9bcc0, #7d8186 55%, #4b4e53); }
.ideal-0 .crest > .glyph, .ideal-0 .crest .badge .glyph { opacity: .5; }
.ideal-0 .crest.photo { filter: grayscale(.85) brightness(.92); }
.ideal-1 .crest { box-shadow: 0 0 0 1.2mm var(--paper), 0 0 0 1.6mm var(--order), inset 0 0 3mm rgba(255,255,255,.35); }
.ideal-1 .crest.photo { filter: grayscale(.4); }
.ideal-1 .crest > .glyph { opacity: .78; }
.ideal-2 .ideal.on, .ideal-3 .ideal.on, .ideal-4 .ideal.on { box-shadow: 0 0 2.2mm var(--order-2); }
.ideal-3 .crest > .glyph, .ideal-4 .crest > .glyph { filter: drop-shadow(0 0 1.2mm #fff); }
.blade { width: 100%; height: 100%; display: block; overflow: visible; }
.blade .bl-body { fill: url(#bl-sheen); stroke: var(--order); stroke-width: .9; }
.blade .bl-flare { fill: var(--order-2); stroke: var(--order); stroke-width: .7; }
.blade .bl-fuller { fill: none; stroke: var(--order); stroke-width: .7; opacity: .45; }
.blade .bl-guard { fill: var(--order); stroke: var(--order-ink); stroke-width: .6; }
.blade .bl-knot { fill: var(--order-2); stroke: var(--order-ink); stroke-width: .8; }
.blade .bl-grip { fill: var(--order-ink); }
.blade .bl-wrap { stroke: var(--order-2); stroke-width: 1.4; opacity: .7; }
.blade .bl-pommel { fill: var(--order); stroke: var(--order-ink); stroke-width: .6; }
.blade .bl-gem { fill: #fff; opacity: .85; }
.blade .bl-sigil { width: 100%; height: 100%; color: var(--order); opacity: .85; }
.ideal-4 .blade { filter: drop-shadow(0 0 1.4px var(--order-2)); }
/* A espada fica deitada logo abaixo dos cartões dos Ideais, como se os juramentos repousassem sobre ela */
.oaths.bladed { margin-bottom: 1mm; }
.blade-rest { height: 11mm; margin: -.5mm 6mm 2.5mm; }
.wm-blade { position: absolute; width: 250mm; height: 18mm; right: -62mm; top: 150mm; transform: rotate(-58deg); opacity: .06; pointer-events: none; }
.i-stage { font: 600 6.5pt 'Inter', sans-serif; letter-spacing: 0; text-transform: none; color: var(--order); order: 2; white-space: nowrap; }
.plate-frame { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.plate-frame .pl path { fill: var(--order); stroke: var(--order-ink); stroke-width: .35; }
.plate-frame .pl .pl-2 { fill: var(--order-2); opacity: .85; }
.plate-frame .pl .pl-3 { fill: var(--order-soft); }
.plate-frame .seam { fill: none; stroke: var(--order); stroke-width: .45; stroke-dasharray: 14 1.2 2 1.2; opacity: .7; }
.plate-frame .rv { fill: var(--order-soft); stroke: var(--order-ink); stroke-width: .2; }
.plate-frame.p4 { opacity: calc(.55 * var(--light)); }
.plate-frame.p5 { opacity: calc(.85 * var(--light)); filter: drop-shadow(0 0 1.2mm var(--order-2)); }
.light-wash { position: absolute; inset: 0; pointer-events: none; opacity: var(--light);
  background: radial-gradient(ellipse 110mm 90mm at 26mm 24mm, color-mix(in srgb, var(--order-2) 16%, transparent), transparent 70%); }
`;

  // ---- ABRIR ----

  // Monta o HTML completo da ficha (usado pela janela e pela prévia)
  async function buildSheet(opts = {}) {
    const state = _getState();
    const stats = _getDerivedStats();
    const oaths = await loadOaths();
    const cls = state.profile.radiantClass;
    const picked = themeFor(state);
    const mode = picked.mode;
    const hLevel = Math.min((state.hemalurgy && state.hemalurgy.count) || 0, 3);
    const il = mode === 'radiant' ? idealLevel(state) : null;
    const theme = corruptTheme(infuseTheme(picked.theme, il), hLevel);
    const oath = cls ? oaths.find(o => normCls(o.cls) === normCls(cls)) : null;
    const base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    return buildHtml({ state, stats, theme, mode, oath, base, il, autoPrint: opts.autoPrint });
  }

  // opts.autoPrint = false: só mostra a ficha, sem abrir a impressão
  async function open(opts = {}) {
    if (!_getState) return;
    // A janela precisa abrir no clique, antes de qualquer await (bloqueio de pop-up)
    const win = window.open('', '_blank');
    if (!win) { _notify('O navegador bloqueou a janela da ficha. Libere pop-ups para este site.'); return; }
    win.document.write('<p style="font:16px sans-serif;padding:24px">Montando a ficha…</p>');
    try {
      const html = await buildSheet(opts);
      win.document.open();
      win.document.write(html);
      win.document.close();
    } catch (e) {
      console.error('[ThemedSheet]', e);
      win.document.body.innerHTML = '<p style="font:16px sans-serif;padding:24px">Erro ao montar a ficha: ' + esc(e.message) + '</p>';
    }
  }

  // ---- PRÉVIA NO SITE ----
  // A ficha num quadro dentro do site: troca de página, zoom para caber e
  // impressão direto do quadro (sem janela nova).
  async function preview() {
    if (!_getState) return;
    document.getElementById('sheet-preview')?.remove();
    const el = document.createElement('div');
    el.id = 'sheet-preview';
    el.className = 'sheet-preview';
    el.innerHTML = `
      <div class="sp-bar">
        <span class="sp-title">Ficha Temática</span>
        <div class="sp-pages" role="tablist" aria-label="Páginas"></div>
        <div class="sp-actions">
          <button class="btn" id="sp-window" title="Abrir numa janela separada">Abrir em janela</button>
          <button class="btn primary" id="sp-print">Imprimir / Salvar PDF</button>
          <button class="sp-close" id="sp-close" title="Fechar" aria-label="Fechar">×</button>
        </div>
      </div>
      <div class="sp-stage"><div class="sp-loading">Montando a ficha…</div><iframe class="sp-frame" title="Prévia da ficha"></iframe></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('visible'));
    const frame = el.querySelector('.sp-frame');
    const close = () => { el.classList.remove('visible'); window.removeEventListener('resize', fit); document.removeEventListener('keydown', onKey); setTimeout(() => el.remove(), 200); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    el.querySelector('#sp-close').addEventListener('click', close);
    el.querySelector('#sp-window').addEventListener('click', () => open());
    el.querySelector('#sp-print').addEventListener('click', () => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (_) { open(); } });

    function pages() { return frame.contentDocument ? [...frame.contentDocument.querySelectorAll('section.page')] : []; }
    function fit() {
      const doc = frame.contentDocument;
      const pg = pages()[0];
      if (!doc || !pg) return;
      doc.documentElement.style.zoom = '';
      const w = pg.getBoundingClientRect().width + 24;
      const avail = el.querySelector('.sp-stage').clientWidth - 8;
      doc.documentElement.style.zoom = String(Math.min(1.4, Math.max(0.3, avail / w)));
    }
    function renderTabs() {
      const box = el.querySelector('.sp-pages');
      const list = pages();
      const label = (p, i) => p.id === 'p-stats' ? 'Estatísticas' : `Pág. ${i + 1}`;
      box.innerHTML = list.map((p, i) => `<button class="sp-page" data-i="${i}" role="tab">${label(p, i)}</button>`).join('');
      box.querySelectorAll('.sp-page').forEach(b => b.addEventListener('click', () => {
        list[+b.dataset.i].scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
      const doc = frame.contentDocument;
      const mark = () => {
        const y = doc.scrollingElement.scrollTop;
        let cur = 0;
        list.forEach((p, i) => { if (p.offsetTop * (parseFloat(doc.documentElement.style.zoom) || 1) - 40 <= y) cur = i; });
        box.querySelectorAll('.sp-page').forEach((b, i) => b.classList.toggle('on', i === cur));
      };
      doc.addEventListener('scroll', mark, { passive: true });
      mark();
    }
    try {
      const html = await buildSheet({ autoPrint: false });
      frame.addEventListener('load', () => {
        const doc = frame.contentDocument;
        const style = doc.createElement('style');
        style.textContent = '@media screen { .toolbar { display: none !important; } html { background: #3a3d44; } body { margin: 0 auto; padding: 12px 0; } section.page { margin: 0 auto 14px !important; box-shadow: 0 4px 24px rgba(0,0,0,.45); } }';
        doc.head.appendChild(style);
        // Espera o script da ficha terminar a paginação (fontes + continuações)
        const t0 = Date.now();
        const wait = () => {
          if (frame.contentWindow && (frame.contentWindow.SHEET_READY || Date.now() - t0 > 6000)) {
            fit(); renderTabs(); el.querySelector('.sp-loading')?.remove(); el.classList.add('ready');
          } else setTimeout(wait, 80);
        };
        wait();
      }, { once: true });
      frame.srcdoc = html;
      window.addEventListener('resize', fit);
    } catch (e) {
      console.error('[ThemedSheet]', e);
      el.querySelector('.sp-loading').textContent = 'Erro ao montar a ficha: ' + e.message;
    }
  }

  return { init, open, preview, buildSheet, THEMES, crackPaths };
})();
