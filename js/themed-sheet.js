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

  // Scadrial: caminhos de tabela completa têm paleta fixa; os de um metal só usam a cor do metal
  const SCADRIAL = { glyph: 'svg/mundos/scadrial.svg', order: '#5a5048', order2: '#a3968a', ink: '#2a231e', soft: '#ebe5de', paper: '#f5f2ec' };
  const PATH_THEMES = {
    'Nascido da Bruma': { ...SCADRIAL, order: '#4b5666', order2: '#a9b4c2', ink: '#1e242c', soft: '#e4e7eb' },
    'Feruquemista':     { ...SCADRIAL, order: '#7a4e1d', order2: '#c8933f', ink: '#3a240c', soft: '#f1e3cc' },
  };

  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + rgbOf(a).map((v, i) =>
    Math.round(v + (rgbOf(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  // Cor de tinta legível a partir da cor do metal (alguns metais são quase brancos)
  const metalInk = c => mix(c, '#1d1b19', 0.4);

  function metalPalette(primary, secondary) {
    return {
      ...SCADRIAL,
      glyph: primary.svg,
      order: mix(primary.color, '#1d1b19', 0.5),
      order2: mix((secondary || primary).color, '#1d1b19', 0.12),
      ink: mix(primary.color, '#000000', 0.78),
      soft: mix(primary.color, '#ffffff', 0.72),
    };
  }

  // Decide o tema e o tipo de ficha: radiant · metal · scadrial · neutral
  function themeFor(state) {
    const p = state.profile;
    if (p.radiantClass && THEMES[p.radiantClass]) return { mode: 'radiant', theme: THEMES[p.radiantClass] };
    const mb = p.metalborn;
    if (mb && mb.path && CosData.METALBORN_PATHS[mb.path]) {
      const allo = (mb.allo || []).map(k => CosData.getMetal(k)).filter(Boolean);
      const feru = (mb.feru || []).map(k => CosData.getMetal(k)).filter(Boolean);
      let theme = PATH_THEMES[mb.path];
      if (!theme) {
        const first = allo[0] || feru[0];
        theme = first ? metalPalette(first, mb.path === 'Duplonato' ? feru[0] : null) : SCADRIAL;
      }
      return { mode: 'metal', theme };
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
  const paras = txt => String(txt || '').trim().split(/\n\s*\n/)
    .map(p => `<p>${esc(p.replace(/\s*\n\s*/g, ' '))}</p>`).join('');

  const firstSentence = (txt, max = 170) => {
    const t = String(txt || '').replace(/\s+/g, ' ').trim();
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
      if (metal) return { label: `${metal.name} · ${art === 'feru' ? 'Feruq.' : 'Alom.'}`, glyph: metal.svg, color: metalInk(metal.color), bond: false };
    }
    if (skill.pool === 'path') return { label: skill.cls, glyph: 'order', bond: true };
    return { label: skill.cls, glyph: null, bond: false };
  }

  // Árvores de Arte Metálica do personagem, com o estado de cada poder
  function metalTrees(state) {
    const mb = state.profile.metalborn;
    if (!mb) return [];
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
        out.push({ art, metal, tree, info: metal[art], status: !keyOn ? 'locked' : trained ? 'trained' : 'nascent' });
      }
    }
    return out;
  }
  const STATUS_LABEL = { locked: 'Aguardando talento-chave', nascent: 'Nascente', trained: 'Treinado' };

  function idealTrack(state, radiantCls) {
    const pool = (CosData.RADIANT_SKILLS || []).filter(s => s.cls === radiantCls);
    const root = pool.find(s => s.rank === 0);
    const named = n => pool.find(s => s.name.startsWith(n));
    const list = [root, named('Segundo Ideal'), named('Terceiro Ideal'), named('Quarto Ideal')];
    return list.map(s => ({
      on: !!(s && state.unlockedSkills.has(s.id)),
      level: s && s.reqStat === 'level' ? s.reqVal : null,
    }));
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
      spiritual: 10 + a.consciencia + a.presenca,
    };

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
    const metalGlyph = (m, cls = '') =>
      `<div class="mg ${cls}" style="--mc:${metalInk(m.color)};--ms:${mix(m.color, '#ffffff', 0.55)}"><div class="glyph" style="--src:url(${base}${m.svg})"></div></div>`;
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
          <div class="top">${metalGlyph(t.metal)}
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
              <div class="mchip ${t.status}">${metalGlyph(t.metal, 'sm')}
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
    ] : [];
    const idealTrackHtml = radiantCls ? `
      <div class="ideals">
        <div class="label">Ideais</div>
        <div class="ideal-track">${ideals.map((i, n) => `<div class="ideal${i.on ? ' on' : ''}"><span>${ROMAN[n]}</span></div>`).join('')}</div>
        ${oath && oath.philosophy ? `<div class="motto">“${esc(oath.philosophy)}.”</div>` : ''}
      </div>` : isMetal && trees.length ? `
      <div class="ideals">
        <div class="label">Metais</div>
        <div class="coin-row">${trees.slice(0, 6).map(t => `<span class="coin ${t.status}" title="${esc(t.tree)}">${metalGlyph(t.metal, 'xs')}</span>`).join('')}${trees.length > 6 ? `<span class="coin more">+${trees.length - 6}</span>` : ''}</div>
        <div class="motto">${esc(CosData.METALBORN_PATHS[mbPath].en || '')}</div>
      </div>` : '<div></div>';
    // Objetivos Metalnascidos no lugar dos Ideais (até 4 poderes; mais que isso, a tabela já mostra)
    const goalsHtml = isMetal && trees.length && trees.length <= 4 ? `
      <h2>Objetivos Metalnascidos</h2>
      <div class="oaths goals" style="grid-template-columns:repeat(${trees.length}, 1fr)">${trees.map(t => `
        <div class="card oath${t.status === 'trained' ? ' done' : ''}">${metalGlyph(t.metal, 'goal')}
          <div class="q"><b>${t.art === 'feru' ? 'Construir sua Mentemetal' : 'Treinar seu Poder'}</b><br>${esc(t.tree)}</div>
          <div class="st">${STATUS_LABEL[t.status]}</div></div>`).join('')}
      </div>` : '';
    // Estacas hemalúrgicas: três espaços para o jogador anotar (como os Ideais do Radiante)
    const spikesHtml = scad ? `
      <h2>Estacas Hemalúrgicas</h2>
      <div class="oaths spikes" style="grid-template-columns:repeat(3, 1fr)">${[1, 2, 3].map(() => `
        <div class="card oath spike"><i class="glyph sp" style="--src:url(${base}svg/Mistborn/Estaca.svg)"></i>
          <div class="sp-f"><div class="field"><span>Metal</span><b></b></div><div class="field"><span>Poder</span><b></b></div><div class="field"><span>Local</span><b></b></div></div></div>`).join('')}
      </div>` : '';
    // Misto: Radiante que também é Metalnascido ganha a tabela na página 2
    const mixedMetalHtml = ctx.mode === 'radiant' && trees.length ? `<h2>Poderes Metálicos</h2>${metalTableHtml()}` : '';
    const oathsHtml = radiantCls ? `
      <h2>Ideais</h2>
      <div class="oaths">${ideals.map((i, n) => `
        <div class="card oath${i.on ? ' done' : ''}"><div class="n">${ROMAN[n]}</div>
          ${oathTexts[n] ? `<div class="q">${esc(oathTexts[n])}</div>` : `<div class="q lines" style="height:${n === 3 ? 17 : 12}mm"></div>`}
          <div class="st">${i.on ? 'Talento obtido' : i.level ? `Nível ${i.level} ou mais` : '—'}</div></div>`).join('')}
      </div>` : '';

    // Espreno
    const deepBond = talents.some(s => s.cls === radiantCls && s.name === 'Vínculo Aprofundado');
    const squire = talents.some(s => s.cls === radiantCls && s.name.startsWith('Obter Escudeiro'));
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
      <div class="card spren"><h2>Expertises</h2><div class="lines" style="height:22mm"></div></div>`;

    const inv = stats.maxInvestiture > 0;
    const portrait = p.portrait
      ? `<div class="crest photo" style="background-image:url('${p.portrait}')"><div class="badge"><div class="glyph" style="--src:url(${base}${theme.glyph})"></div></div></div>`
      : `<div class="crest"><div class="glyph" style="--src:url(${base}${theme.glyph})"></div></div>`;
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
<body>
<div class="toolbar"><button onclick="window.print()">Salvar como PDF</button><span>Na janela de impressão, escolha “Salvar como PDF” e ative “Gráficos de plano de fundo”.</span></div>

<section class="page" id="p1">
  <div class="watermark wm-1 glyph" style="--src:url(${base}${theme.glyph})"></div>
  <header class="header">
    ${portrait}
    <div>
      <div class="name">${esc(p.name || 'Sem Nome')}</div>
      <div class="sub">${esc(title)}</div>
      <div class="chips">
        <span class="chip">Ancestralidade <b>${RACE_LABEL[p.race] || 'Humano'}</b></span>
        <span class="chip">Nível <b>${p.level}</b></span>
        <span class="chip">Patamar <b>${tier}</b></span>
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
      <div class="defi ${ic}"><i class="glyph" style="--src:url(${base}svg/icones/${ic}.svg)"></i><b>${d}</b><small>${dn}</small></div>
      <div class="attr"><div class="v">${a[k2]}</div><div class="k">${l2}</div></div>
    </div>`).join('')}
  </div>

  <div class="resources${inv ? '' : ' no-inv'}">
    <div class="card res"><div class="t">Vida</div><div class="nums"><div class="cur"></div><div class="max">/ ${stats.maxHealth}</div></div></div>
    <div class="card res"><div class="t">Foco</div><div class="nums"><div class="cur"></div><div class="max">/ ${stats.focoMaxCanone != null ? stats.focoMaxCanone : stats.maxFocus}</div></div></div>
    ${inv ? `<div class="card res invest"><div class="t">Investidura</div><div class="nums"><div class="cur"></div><div class="max">/ ${stats.maxInvestiture}</div></div></div>` : ''}
    <div class="card derived">
      <div><span>Movimento</span><b>${esc(stats.movement)}</b></div>
      <div><span>Sentidos</span><b>${esc(stats.senses)}</b></div>
      <div><span>Carga</span><b>${esc(stats.lifting)}</b></div>
      <div><span>Recuperação</span><b>${esc(stats.recDie)}</b></div>
      <div><span>Deflexão</span><b></b></div>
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
      <tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>
    </table>
  </div>
  <div class="bottom${radiantCls ? ' radiant' : ''}">
    ${radiantCls ? `<div class="card spren"><h2>Expertises</h2><div class="lines" style="height:17mm"></div></div>` : ''}
    <div class="card spren injuries"><h2>Lesões</h2>
      <div class="hearts">${`<i class="glyph" style="--src:url(${base}svg/icones/heart.svg)"></i>`.repeat(5)}</div>
      <div class="lines" style="height:${radiantCls ? 11.4 : 5.8}mm"></div></div>
    ${radiantCls ? '' : `<div class="card spren"><h2>Riqueza</h2><div class="lines" style="height:11.4mm"></div></div>`}
  </div>
  <div class="foot"><span>Cosmere Builder · ficha não oficial</span><span class="pg">${esc(footer)}</span></div>
</section>

<section class="page p2" id="p2">
  <div class="watermark wm-2 glyph" style="--src:url(${base}${theme.glyph})"></div>
  ${oathsHtml}${goalsHtml}${spikesHtml}${mixedMetalHtml}
  <div class="body p2body">
    <div class="card detail"><h2>Habilidades em Detalhe</h2><div class="flow" id="flow-main"></div></div>
    <div>
      <div class="card side"><h2>Objetivos</h2><div class="lines" style="height:28mm"></div></div>
      <div class="card side"><h2>Conexões</h2><div class="lines" style="height:28mm"></div></div>
      ${scad ? `<div class="card side"><h2>Dinheiro</h2><div class="lines" style="height:17mm"></div></div>` : `
      <div class="card side"><h2>Esferas</h2>
        <div class="spheres">
          <span class="sphere"><i style="background:#9ad7ff"></i>Diamante</span><span class="sphere"><i style="background:#d14b4b"></i>Rubi</span>
          <span class="sphere"><i style="background:#3fae6a"></i>Esmeralda</span><span class="sphere"><i style="background:#e9e2c8"></i>Opala</span>
        </div><div class="lines" style="height:12mm;margin-top:2mm"></div></div>`}
      <div class="card side big"><h2>Equipamento</h2><div class="lines" style="height:36mm"></div></div>
    </div>
  </div>
  <div class="card" style="margin-top:3mm;padding:2.5mm 3mm"><h2>Anotações</h2><div class="lines" style="height:${radiantCls ? 30 : 40}mm"></div></div>
  <div class="foot"><span>Cosmere Builder · ficha não oficial</span><span class="pg">${esc(footer)}</span></div>
</section>

<template id="cont-page">
  <section class="page cont">
    <div class="watermark wm-1 glyph" style="--src:url(${base}${theme.glyph})"></div>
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
.defi.eye b { top: 6.4mm; background: none; }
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
.oaths.goals .oath { min-height: 0; }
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
`;

  // ---- ABRIR ----

  // opts.autoPrint = false: só mostra a ficha, sem abrir a impressão
  async function open(opts = {}) {
    if (!_getState) return;
    // A janela precisa abrir no clique, antes de qualquer await (bloqueio de pop-up)
    const win = window.open('', '_blank');
    if (!win) { _notify('O navegador bloqueou a janela da ficha. Libere pop-ups para este site.'); return; }
    win.document.write('<p style="font:16px sans-serif;padding:24px">Montando a ficha…</p>');
    try {
      const state = _getState();
      const stats = _getDerivedStats();
      const oaths = await loadOaths();
      const cls = state.profile.radiantClass;
      const { mode, theme } = themeFor(state);
      const oath = cls ? oaths.find(o => normCls(o.cls) === normCls(cls)) : null;
      const base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
      const html = buildHtml({ state, stats, theme, mode, oath, base, autoPrint: opts.autoPrint });
      win.document.open();
      win.document.write(html);
      win.document.close();
    } catch (e) {
      console.error('[ThemedSheet]', e);
      win.document.body.innerHTML = '<p style="font:16px sans-serif;padding:24px">Erro ao montar a ficha: ' + esc(e.message) + '</p>';
    }
  }

  return { init, open, THEMES };
})();
