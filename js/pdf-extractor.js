// ============================================================
// Cosmere RPG — Extrator de Descrições do Livro (PDF)
// Carrega PDF.js dinamicamente, extrai texto e mapeia nomes
// de habilidades para seus trechos de descrição.
// As descrições ficam em localStorage — o PDF nunca sai do
// navegador do usuário e nunca é enviado ao servidor.
// ============================================================

var PdfExtractor = (function () {
  'use strict';

  const STORAGE_KEY  = 'cosmere_book_descriptions';     // livro em pt-BR (Stormlight)
  const STORAGE_KEY_EN = 'cosmere_book_descriptions_en'; // Mistborn Handbook (inglês)
  const PDFJS_VER    = '3.11.174';

  // Padrões por idioma do livro. No Mistborn Handbook (inglês) os ícones de ativação
  // são desenhos vetoriais, então "Activation:" não traz símbolo depois.
  const LANGS = {
    pt: {
      actRe:    /ativa[cç][aã]o\s*:\s*[★∞▶▷↻\d]+/gi,
      actLine:  /ativa[cç][aã]o\s*:\s*[★∞▶▷↻\d \t]*/gi,
      actHead:  /ativa[cç][aã]o\s*:/i,
      prereqRe: /pré.?requisitos\s*:/gi,
    },
    en: {
      actRe:    /activation\s*:[ \t]*/gi,
      actLine:  /activation\s*:[ \t]*/gi,
      actHead:  /activation\s*:/i,
      prereqRe: /prerequisites?\s*:/gi,
    },
  };

  // Decide o idioma pela contagem de rótulos de ativação
  function detectLang(text) {
    const en = (text.match(/\bActivation\s*:/g) || []).length;
    const pt = (text.match(/Ativa[cç][aã]o\s*:/gi) || []).length;
    return en > pt ? 'en' : 'pt';
  }
  const PDFJS_BASE   = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VER}/build/`;
  const MAX_DESC_LEN = 1800; // caracteres capturados após cada nome de habilidade

  // ------------------------------------------------------------------
  // Normalização de uma string curta (nomes de habilidades) para busca
  // ------------------------------------------------------------------
  function norm(s) {
    return s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ------------------------------------------------------------------
  // Constrói índice de texto: retorna normText e rawPos[i] → índice no
  // rawText original correspondente à posição i em normText.
  // Permite buscar no texto normalizado e extrair do texto original.
  // ------------------------------------------------------------------
  function buildTextIndex(rawText) {
    const normChars = [];
    const rawPos    = []; // rawPos[i] = índice em rawText para normChars[i]

    for (let ri = 0; ri < rawText.length; ri++) {
      const ch    = rawText[ri];
      const chars = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');

      for (const c of chars) {
        if (/\w/.test(c)) {
          normChars.push(c.toLowerCase());
          rawPos.push(ri);
        } else if (normChars[normChars.length - 1] !== ' ') {
          normChars.push(' ');
          rawPos.push(ri);
        }
      }
    }

    return { normText: normChars.join(''), rawPos };
  }

  // ------------------------------------------------------------------
  // Carregamento lazy de PDF.js via CDN
  // ------------------------------------------------------------------
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PDFJS_BASE + 'pdf.min.js';
      script.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + 'pdf.worker.min.js';
        resolve();
      };
      script.onerror = () => reject(new Error('Falha ao carregar PDF.js da CDN'));
      document.head.appendChild(script);
    });
  }

  // ------------------------------------------------------------------
  // Reordena os items de uma página assumindo layout em até 2 colunas.
  // O livro do Cosmere RPG usa diagramação em 2 colunas, e o pdfjs
  // entrega items na ordem do content stream (frequentemente col-dir
  // antes de col-esq), o que faz blocos vizinhos se sobreporem ao
  // concatenar — uma habilidade absorve a descrição da seguinte.
  // ------------------------------------------------------------------
  function pageItemsToText(items, pageWidth) {
    const mid = pageWidth / 2;
    const cols = [[], []];
    for (const it of items) {
      if (!it.str) continue;
      const x = it.transform[4];
      cols[x < mid ? 0 : 1].push(it);
    }

    // Página de uma coluna só (ex: capas, índice): processa linear.
    const min = Math.min(cols[0].length, cols[1].length);
    const tot = cols[0].length + cols[1].length;
    if (tot < 20 || min / tot < 0.1) {
      return joinByYThenX(items);
    }
    return joinByYThenX(cols[0]) + '\n' + COL_MARK + joinByYThenX(cols[1]);
  }

  function joinByYThenX(items) {
    const sorted = items.slice().sort((a, b) => {
      const dy = b.transform[5] - a.transform[5]; // top → bottom
      if (Math.abs(dy) > 2) return dy;
      return a.transform[4] - b.transform[4];     // left → right
    });
    let out = '', lastY = null;
    for (const it of sorted) {
      if (!it.str) continue;
      const y = it.transform[5];
      if (lastY !== null && Math.abs(lastY - y) > 2) out += '\n';
      else if (out.length && !/\s$/.test(out))      out += ' ';
      out += it.str;
      lastY = y;
    }
    return out;
  }

  // ------------------------------------------------------------------
  // Extrai todo o texto do PDF, página por página
  // ------------------------------------------------------------------
  // Fim de coluna (\u000e) e de página (\f): só o Guia de Mistborn em pt usa (dropSummaryColumns);
  // os outros livros recebem o texto sem as marcas (stripMarks)
  const COL_MARK = '\u000e', PAGE_MARK = '\f';
  const stripMarks = t => t.replace(/[\u000e\f]/g, '');

  async function extractFullText(file, onProgress) {
    const buffer = await file.arrayBuffer();
    const pdf    = await pdfjsLib.getDocument({ data: buffer }).promise;
    const total  = pdf.numPages;
    let   text   = '';

    for (let p = 1; p <= total; p++) {
      if (onProgress) onProgress(`Lendo página ${p} de ${total}…`);
      const page     = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content  = await page.getTextContent();
      text += pageItemsToText(content.items, viewport.width) + '\n' + PAGE_MARK;
    }
    return text;
  }

  // Guia de Mistborn em pt: a página-resumo da árvore ("alomancia / de estanho" + cards)
  // ocupa uma coluna inteira e às vezes cai no meio do texto de um talento. Sai até o
  // fim da coluna, ou até o crédito da ilustração que fecha o quadro, o que vier antes.
  function dropSummaryColumns(text) {
    return text.replace(/\n[ \t]*(?:a ?lomancia|f ?eruquemia)(?:[ \t]*\n[ \t]*de[ \t]+|[ \t]+de[ \t]*\n[ \t]*)[a-zà-ý][^\n]{0,20}\n[^\u000e\f]*?(?=[\u000e\f]|\n[ \t]*[A-ZÀ-Ý]{2,}(?:[ &.'’-]+[A-ZÀ-Ý]+)*[ &.'’-]+[A-ZÀ-Ý]{2,}[ \t]*\n)/g, '\n');
  }

  // ------------------------------------------------------------------
  // Extrai o tipo de ativação a partir do texto completo.
  // Símbolos do PDF: ▶ (1 ação), ▷ (ação livre), 2, 3, ∞, ★
  // ------------------------------------------------------------------
  function extractActivation(flat) {
    const m = flat.match(/ativa[cç][aã]o\s*:\s*([★∞▶▷↻\d]+)/i);
    if (!m) return null;
    const sym = m[1].trim();
    if (sym === '∞')                return 'passive';
    if (sym === '★')                return 'special';
    if (sym === '▶')                return 'action1';
    if (sym === '▷')                return 'free';
    if (sym === '↻')                return 'reaction';
    if (sym === '2')                return 'action2';
    if (sym === '3')                return 'action3';
    return null;
  }

  // Regex que casa a linha de ativação inteira (para remover do corpo)
  const ACT_LINE_RE = /ativa[cç][aã]o\s*:\s*[★∞▶▷↻\d \t]*/gi;

  // Padrões que marcam fim de uma entrada de habilidade no livro do Cosmere RPG.
  // Usa [\s\S] em vez de [^\n] para tolerar quebras de página/coluna entre o
  // cabeçalho "Especialização X" e o subtítulo "Os talentos a seguir".
  // O pattern "* Nome (talento-chave de X)" identifica páginas de overview
  // de árvore com cards em grade — layout diferente das descrições, não pode
  // ser absorvido pelo bloco anterior.
  const STOP_PATTERNS = [
    /Licenciado para\b/i,
    /Cap[ií]tulo\s+\d+\s*[:–]/i,
    /Especializa[cç][aã]o\s+\w[\s\S]{0,80}Os talentos a seguir/i,
    /Os talentos a seguir[\s\S]{0,80}aparecem na (especializa[cç][aã]o|[aá]rvore)/i,
    /\*\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç][^\n]{0,60}\(talento-chave\b/i,
    // Mistborn Handbook (inglês) — rodapés "Chapter N: …" já saem em stripPageArtifacts
    /Licensed to\b/,
    /The following (?:\w+ )?talents,? presented/i,
    /\n\s*(?:Using|Creative Uses|Complications)\b[^\n]{0,40}\n/,
    /\n[^\n]{0,40}(?:Allomancy|Feruchemy) Talents\s*\n/,
  ];

  // Paradas extras do livro em inglês: título de seção "X Talents" e crédito de
  // ilustração em caixa alta ("DEANDRA SCICLUNA & LOGAN FELICIANO") numa linha própria
  const EN_STOP_PATTERNS = [
    /\n[^\n]{0,40}\bTalents\s*(?:\n|$)/,
    /\n\s*[A-Z]{2,}(?:[ &.'’-]+[A-Z]{2,})+\s*(?:\n|$)/,
    // Início da próxima seção: "Bronze Allomancy" + "Mental – Internal – Pushing"
    /\n[^\n]{0,24}\n?[^\n]{0,24}\n\s*(?:Physical|Mental|Enhancement|Temporal|Cognitive|Spiritual|Hybrid|God Metal)\s*[–—-]/,
    /\n\s*(?:Human|Kandra|Koloss-Blooded) Ancestry\b/,
    /\n\s*(?:Building an? |Iconic |Choosing )[A-Z]/,
    /\n\s*(?:Agents|Envoys|Hunters|Leaders|Scholars|Warriors) of Scadrial/,
    /\n\s*Culture\s*\n/,
  ];

  // Guia de Regras de Mistborn em pt-BR: mesma estrutura do Handbook (ícones de
  // ativação desenhados, seções "Alomancia de X" + linha de categoria, "Usando…")
  const PTMB_STOP_PATTERNS = [
    /\n\s*(?:Usando|Usos Criativos|Complica[cç][oõ]es)\b[^\n]{0,40}\n/,
    /\n\s*Talentos\s+de\s+(?:Alomancia|Feruquemia)\b/,
    // Página-resumo da árvore: o card do talento-chave abre com "Nome (talento-chave de X)"
    /\n[^\n]{3,60}\(talento-chave\s*\n?\s*de [^)\n]*\)\s*\n/i,
    /\n[^\n]{0,24}\n?[^\n]{0,24}\n\s*(?:F[ií]sico|Mental|Aprimoramento|Temporal|[A-ZÀ-Ýa-zà-ý ]{3,20}\s+[–—]\s+Metal)\s*[–—]/,
    /\n\s*(?:Ancestralidade|Criando um|Criando uma|Escolhendo )\b/,
    /\n\s*(?:Agentes|Emiss[aá]rios|Ca[cç]adores|L[ií]deres|Eruditos|Guerreiros) de Scadrial/,
    /\n\s*[A-ZÀ-Ý]{2,}(?:[ &.'’-]+[A-ZÀ-Ý]+)*[ &.'’-]+[A-ZÀ-Ý]{2,}\s*(?:\n|$)/,
    // Abertura da próxima Arte: "Feruquemia de Latão \n Calor – Metal Cognitivo"
    /\n\s*(?:Alomancia|Feruquemia)\s+de\s+[A-ZÀ-Ý][^\n]{0,20}\n?[^\n]{0,30}\s[–—]\s+Metal\b/,
    // Abertura da próxima trilha: epígrafe com travessão e "Erudito Trilha Heroica"
    /\n\s*—\s?[A-ZÀ-Ý][^\n]*/,
    /\n\s*[A-ZÀ-Ý][a-zà-ý]+\s*\n?\s*Trilha Heroica\b/,
    /\n[^\n]{0,30}\n\s*Trilha\s+(?:Heroica|de\s+Nascidos?\s+d[oa]\s+Metal)\b/,
    /\n\s*Especializa[cç][oõ]es de\b/,
    // Página-resumo da árvore no meio do texto: título em minúsculas ("alomancia / de peltre")
    /\n\s*(?:a ?lomancia|f ?eruquemia)(?:[ \t]*\n[ \t]*de[ \t]+|[ \t]+de[ \t]*\n[ \t]*)[a-zà-ý]/,
    // Cabeçalho do próximo talento, mesmo com nome que o site não conhece ("Pegou em Cheio!")
    /\n[^\n]{2,60}\n\s*Pr[ée]-requisitos\s*:/,
    // Título de seção curto depois de um ponto final ("… de Alomancia ).\nHemalurgia\nA prática…")
    /(?<=[.!?)])\s*\n[ \t]*[A-ZÀ-Ý][a-zà-ýA-ZÀ-Ý]*(?:[ \t]+[a-zà-ýA-ZÀ-Ý]+){0,3}[ \t]*\n[ \t]*[A-ZÀ-Ý]/,
  ];

  // Guia de Mistborn em pt: crédito de ilustração ("ANDREW CHOU") no meio de um parágrafo
  // (a linha seguinte continua em minúscula) e legendas em versalete quebradas
  // ("w ay N e usa uma bo L ha") saem antes das paradas — senão cortam ou sujam o texto.
  function captionSignals(line) {
    // Siglas do jogo ("o MJ pode", "a CD do teste", "um PNJ que") não contam
    return (line.match(/[a-zà-ý]\s(?!(?:MJ|CD|PNJ|PJ|PV|XP|NPC)\s)[A-ZÀ-Ý]{1,3}\s+[a-zà-ý]/g) || []).length +
           (line.match(/(?:^|\s)[a-zà-ý]{1,2}[A-Z]{1,2}(?=\s)/g) || []).length +
           // Letra solta que não é palavra em português ("u m sacerdote", "s obre", "g uerreira")
           (line.match(/(?:^|\s)[b-df-hj-np-tv-zu]\s[a-zà-ý]/g) || []).length;
  }
  const CREDIT_LINE_RE = /^[ \t]*[A-ZÀ-Ý]{2,}(?:[ &.'’-]+[A-ZÀ-Ý]+)*[ &.'’-]+[A-ZÀ-Ý]{2,}[ \t]*$/;
  function scrubPtmb(text) {
    // Legenda: 2+ sinais na linha, ou 1 sinal com vizinha (legenda ou crédito) ao lado
    const lines = text.split('\n');
    const sig = lines.map(captionSignals);
    const credit = lines.map(l => CREDIT_LINE_RE.test(l));
    const near = (i, d) => { for (let j = i + d; j >= 0 && j < lines.length; j += d) if (lines[j].trim()) return j; return -1; };
    const cap = sig.map(s => s >= 2);
    for (let pass = 0; pass < 2; pass++) {
      lines.forEach((l, i) => {
        if (cap[i] || sig[i] < 1) return;
        const p = near(i, -1), n = near(i, 1);
        if ((p >= 0 && (cap[p] || credit[p] || sig[p] >= 1)) || (n >= 0 && (cap[n] || credit[n] || sig[n] >= 1))) cap[i] = true;
      });
    }
    // Linha curta sem sinal no meio de uma legenda ("prega para uma") também é legenda
    lines.forEach((l, i) => {
      if (cap[i] || !l.trim() || l.trim().length > 30) return;
      const p = near(i, -1), n = near(i, 1);
      if (p >= 0 && n >= 0 && cap[p] && cap[n]) cap[i] = true;
    });
    // Créditos de ilustração ("JENNY TAN") caem em qualquer ponto — até no meio de uma
    // frase — e nunca fazem parte do texto
    return lines.filter((l, i) => !cap[i] && !credit[i]).join('\n');
  }

  // Trunca `text` na primeira ocorrência de qualquer padrão de parada
  function truncateAtStop(text, lang = 'pt') {
    let cut = text.length;
    const pats = lang === 'en' ? [...STOP_PATTERNS, ...EN_STOP_PATTERNS]
      : lang === 'ptmb' ? [...STOP_PATTERNS, ...PTMB_STOP_PATTERNS] : STOP_PATTERNS;
    for (const re of pats) {
      const m = re.exec(text);
      if (m && m.index < cut) cut = m.index;
    }
    return text.substring(0, cut).trimEnd();
  }

  const EN_CHAPTERS = 'Introduction|Character Creation|Origins|Character Statistics|Heroic Paths|Metalborn Paths|' +
    'Metallic Arts|Items|Goals and Rewards|Adventuring|Combat|Conversations|Endeavors|Gamemastering';
  const EN_FOOTER_RE = new RegExp(`(?:\\b\\d{1,3}\\s+)?Chapter\\s+\\d+\\s*:\\s*(?:${EN_CHAPTERS})(?:\\s+\\d{1,3}\\b)?`, 'g');

  // Remove rodapés/cabeçalhos de página que aparecem no MEIO do bloco de
  // descrição, entre "Ativação:" e o texto real. Sem isso, truncateAtStop
  // cortaria no primeiro "Capítulo X:" (rodapé) e devolveria descrição vazia.
  function stripPtFooters(text) {
    return text
      .replace(/\d{1,3}\s+Cap[ií]tulo\s+\d+\s*[:–][^\n]*\n?/g, ' ')
      .replace(/Cap[ií]tulo\s+\d+\s*[:–][^\n]{0,80}\s+\d{1,3}\s*\n?/g, ' ')
      .replace(/Licenciado para[^\n]*\n?/g, ' ');
  }

  // ------------------------------------------------------------------
  // Dados pessoais da marca d'água da loja (nome, e-mail e CPF de quem comprou o
  // livro). Nunca podem chegar às descrições, às fichas nem ao localStorage.
  // Separadores tolerados entre os dígitos: espaço, quebra de linha, marcas de
  // página/coluna (\f, \u000e) e os pontos/traço do CPF.
  // ------------------------------------------------------------------
  const PRIVACY_V = 2;   // subir quando as regras abaixo mudarem: os livros guardados são limpos de novo
  const SEP = '[\\s.\\u000e\\f\\-–]*';
  const CPF_LABELED_RE = new RegExp(`\\bC\\s?P\\s?F\\b[\\s:.\\u000e\\f]*(?:n[ºo°.]*\\s*)?\\d{3}${SEP}\\d{3}${SEP}\\d{3}${SEP}\\d{2}(?!\\d)`, 'gi');
  const CPF_SHAPE_RE   = /(?<![\d.])\d{3}[ \t]*\.[ \t]*\d{3}[ \t]*\.[ \t]*\d{3}[ \t]*[-–][ \t]*\d{2}(?![\d])/g;
  const CPF_LOOSE_RE   = /(?<![\d.,])\d{3}[ \t.\u000e\f]+\d{3}[ \t.\u000e\f]+\d{3}[ \t]*[-–][ \t]*\d{2}(?!\d)/g;
  const ELEVEN_RE      = /(?<!\d)\d{11}(?!\d)/g;
  const EMAIL_RE       = /[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/g;
  const LICENSE_RE     = /(?:Licenciad[oa]\s+(?:para|a)|Licensed\s+to|Prepared\s+(?:exclusively\s+)?for|Este\s+(?:PDF|arquivo|material)\s+(?:foi\s+)?(?:licenciado|preparado|adquirido)[^\n]*?\bpor)\b[^\n]*/gi;

  // Nomes do dono tirados da própria marca d'água ("Licenciado para Fulano de Tal (…)")
  // para apagar também onde aparecem soltos. Só em memória, nunca guardados.
  function learnOwners(text) {
    const names = new Set();
    const re = /(?:Licenciad[oa]\s+(?:para|a)|Licensed\s+to|Prepared\s+(?:exclusively\s+)?for)\s+([^\n(·|,<]{3,60}?)\s*(?=[(·|,<]|\n|$|\S+@)/gi;
    let m;
    while ((m = re.exec(text))) {
      const n = m[1].replace(/\s+/g, ' ').trim();
      // Nome de uma palavra só poderia apagar palavras das regras: fica só nome composto
      if (/\S+\s+\S+/.test(n) && !/@/.test(n)) names.add(n);
    }
    return [...names];
  }

  function scrubPersonal(text, owners = []) {
    if (!text) return text;
    let t = String(text)
      .replace(LICENSE_RE, ' ')
      .replace(CPF_LABELED_RE, ' ')
      .replace(CPF_SHAPE_RE, ' ')
      .replace(CPF_LOOSE_RE, ' ')
      .replace(ELEVEN_RE, ' ')
      .replace(EMAIL_RE, ' ')
      .replace(/\bC\.?P\.?F\.?(?=[\s:.]|$)[:\s]*/g, ' ');
    for (const n of owners) {
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      t = t.replace(new RegExp(esc, 'gi'), ' ');
    }
    // Sobras da marca d'água: "( )", "·" soltos e espaços duplicados
    return t.replace(/\(\s*\)/g, '').replace(/[ \t]+·[ \t]*(?=\n|$)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n');
  }

  // Limpa recursivamente os textos de um registro de livro (descrições e básicas)
  function scrubEntry(obj, owners) {
    if (typeof obj === 'string') return scrubPersonal(obj, owners);
    if (Array.isArray(obj)) return obj.map(v => scrubEntry(v, owners));
    if (obj && typeof obj === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(obj)) out[k] = scrubEntry(v, owners);
      return out;
    }
    return obj;
  }

  function stripPageArtifacts(text) {
    return stripPtFooters(text)
      // Rodapés do Mistborn Handbook: "Chapter 4: Heroic Paths 82" / "82 Chapter 4: …",
      // que o PDF.js pode quebrar em linhas ou intercalar no meio de um parágrafo
      .replace(EN_FOOTER_RE, ' ')
      .replace(/\s{2,}/g, ' ');
  }

  // Retorna a posição raw (dentro de [windowStart, windowEnd)) onde o próximo
  // nome de habilidade diferente de foundName aparece como cabeçalho de bloco
  // (precedido por quebra de linha ou fim de frase). Retorna windowEnd se não encontrar.
  function clipAtNextSkillName(rawText, windowStart, windowEnd, foundName, sortedNames, lang = 'pt') {
    const window = rawText.substring(windowStart, windowEnd);
    const { normText, rawPos } = buildTextIndex(window);
    let cut = window.length;

    for (const name of sortedNames) {
      if (name === foundName) continue;
      const nn = norm(name);
      if (nn.length < 4) continue;

      let pos = normText.indexOf(nn);
      while (pos !== -1) {
        if (!isInPrereqContext(normText, pos, 80)) {
          // Verifica fronteira de palavra no texto normalizado
          const nb = pos > 0 ? normText[pos - 1] : ' ';
          const na = (pos + nn.length) < normText.length ? normText[pos + nn.length] : ' ';
          if (!/[a-z0-9]/.test(nb) && !/[a-z0-9]/.test(na)) {
            const rIdx = pos < rawPos.length ? rawPos[pos] : window.length;
            if (rIdx < cut) {
              // Só corta se o nome aparece como cabeçalho: após \n (com rank ou
              // símbolo de ativação opcional) ou fim de frase. Páginas overview
              // têm formato "★ Nome", "↻ Nome", "∞ Nome", "*  Nome", etc.
              const rawCtx = window.substring(Math.max(0, rIdx - 20), rIdx);
              const isHeader = /[\n\r]\s*(?:R\d+\s+|[★∞▶▷↻*\d]\s+)?$/.test(rawCtx) || /[.!?]\s+$/.test(rawCtx);
              // No livro em inglês, nomes de ações ("Burn Cadmium") aparecem no meio
              // das regras; só é cabeçalho se vier seguido do bloco do talento/poder.
              const followsBlock = lang === 'pt' ||
                /^[^\n]{0,60}\n?\s*(?:Prerequisites?|Activation|Duration|Pr[ée]-?requisitos|Ativa[cç][aã]o|Dura[cç][aã]o)\s*:/i.test(window.substring(rIdx + name.length, rIdx + name.length + 160));
              if (isHeader && followsBlock) {
                cut = rIdx;
              }
            }
          }
        }
        pos = normText.indexOf(nn, pos + 1);
      }
    }

    return windowStart + cut;
  }

  // ------------------------------------------------------------------
  // Para cada nome de habilidade, encontra a primeira ocorrência no
  // texto normalizado e captura o trecho seguinte como "descrição"
  // ------------------------------------------------------------------
  // Padrões que indicam entrada de tabela de classe, não descrição real
  const TABLE_PREFIXES = [
    'da especializa', 'na especializa', 'do conjunto', 'de especializacao',
    'na especializacao', 'conjunto inicial', 'por fim ', 'escolha o conjunto', 'por fim,',
    'the following talents', 'talent in the ', 'talents from the ',
  ];

  function looksLikeTableEntry(text) {
    // Remove pontuação/espaços iniciais antes de checar (ex: ". Por fim,")
    const t = text.replace(/^[\s.,;:]+/, '')
      .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return TABLE_PREFIXES.some(p => t.startsWith(p));
  }

  // Janelas mecânicas têm "Ativação:" próximo ao início.
  // Janelas narrativas (exemplos de roleplay) têm "MJ:" ou "Jogador:".
  function descScore(text) {
    const head = text.substring(0, 120);
    if (/mj\s*:/i.test(head) || /jogador\s*:/i.test(head)) return -1;
    if (/\bGM\s*:/.test(head) || /\bPlayer\s*:/.test(head)) return -1;
    if (/ativa[cç][aã]o\s*:/i.test(head) || /activation\s*:/i.test(head)) return 2;
    return 1;
  }

  // Retorna true se a ocorrência do nome está dentro de uma lista de pré-requisitos
  // de outra habilidade (ex: "Pré-requisitos: Oportunista; Agilidade 2+")
  // win=45  → filtra ocorrências do próprio nome (janela curta = não captura bloco anterior)
  // win=80  → filtra fronteiras de janela (janela larga = captura prereqs com listas longas)
  function isInPrereqContext(normText, matchStart, win = 45) {
    const trail = Math.floor(win * 0.75);
    const before = normText.substring(Math.max(0, matchStart - win), matchStart);
    return new RegExp(`pre\\s*requisit[eo][^.]{0,${trail}}$`).test(before) ||
           new RegExp(`\\brequer\\s*:[^.]{0,${trail}}$`).test(before);
  }

  // ------------------------------------------------------------------
  // Gera resumo curto a partir do texto completo:
  // ignora linhas de metadado (Ativação, Pré-requisitos, símbolos),
  // pega a primeira frase completa com ao menos 30 chars.
  // ------------------------------------------------------------------
  // Remove artefatos de hifenização do PDF: "Sobrevi- vência" → "Sobrevivência"
  function fixHyphens(s) {
    // À-ɏ cobre todos os caracteres latinos acentuados (inclui ç, ã, é…)
    return s.replace(/([\wÀ-ɏ])-\s+([\wÀ-ɏ])/g, '$1$2');
  }

  function makeSummary(fullText) {
    // Estratégia 1: o texto descritivo real sempre vem após "Ativação: [símbolo]"
    // no formato do Cosmere RPG. Usa isso como âncora quando disponível.
    const flat = fixHyphens(fullText.replace(/\n/g, ' ').replace(/\s+/g, ' '));
    const actIdx = flat.search(/ativa[cç][aã]o\s*:|activation\s*:/i);
    if (actIdx !== -1) {
      // Avança após "Ativação: ★" — símbolo pode ser ★ ∞ ▶ ou dígito (ex: "3")
      const afterAct = flat.substring(actIdx)
        .replace(/^(?:ativa[cç][aã]o|activation)\s*:\s*[★∞▶▷↻◆●\d \t]*/i, '').trim();
      const first = afterAct.match(/^(.{20,160}[.!?])/);
      if (first) return first[1].trim();
      const cut = afterAct.substring(0, 140).trim();
      return afterAct.length > 140 ? cut + '…' : cut;
    }

    // Estratégia 2: fallback para habilidades passivas (sem "Ativação:")
    // Junta todas as linhas não-metadado e procura a primeira frase completa
    // com início em maiúscula — preserva continuações de hifenização.
    const cleaned = fullText
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 2)
      .filter(l => !/^(pré.?req|pre.?req|★|∞|▶|tipo:|custo:|ícone|legenda|\()/i.test(l))
      .join(' ')
      .replace(/\s+/g, ' ');

    const first = cleaned.match(/([A-ZÁÉÍÓÚ][^.!?]{20,160}[.!?])/);
    if (first) return first[1].trim();
    const cut = cleaned.substring(0, 140).trim();
    return cleaned.length > 140 ? cut + '…' : cut;
  }

  // Remove ruídos do início do body que o modal já mostra em seções próprias:
  // — "(talento-chave de X)" — tag de metadado do livro
  // — "Pré-requisitos: ..."  — mostrado na seção Requisitos do modal
  // — Pontinhos "★" ou numeração soltos
  // Palavras que tipicamente iniciam a frase de descrição de habilidades no Cosmere RPG
  const DESC_STARTERS = 'Você|Gaste|Quando|Uma vez|Após|Ao\\b|Pode\\b|Redistribua|Escolha|Sempre|Cada\\b|Durante|Esta\\b|Este\\b|Enquanto|Ganha\\b|Seu\\b|Sua\\b|Como\\b|Ao\\s|Se você';
  const DESC_STARTERS_EN = 'You\\b|Your\\b|When\\b|Spend\\b|Once\\b|After\\b|Before\\b|While\\b|Each\\b|Choose\\b|Gain\\b|If you|As\\b|With\\b|By\\b|Through\\b';

  function cleanBody(text) {
    return text
      // Remove qualquer tag (ClassName) no início — ex: "(Plasmador)", "(talento-chave de X)"
      .replace(/^\([^)]{1,60}\)\s*/i, '')
      // Remove "Pré-requisitos: [conteúdo]" consumindo até o início da frase real.
      // Requer "Pré-requisitos:" com dois-pontos para não afetar o uso natural da palavra.
      .replace(
        new RegExp(`Pré-?requisitos\\s*:(?:(?!${DESC_STARTERS}).){0,250}`, 'gi'),
        ''
      )
      .replace(
        new RegExp(`Prerequisites?\\s*:(?:(?!${DESC_STARTERS_EN}).){0,250}`, 'g'),
        ''
      )
      // Remove símbolos de ativação soltos no início
      .replace(/^[★∞▶▷↻\d\s]+/, '')
      .trim();
  }

  // ------------------------------------------------------------------
  // Abordagem primária: âncora em "Ativação: [símbolo]"
  // Toda habilidade do Cosmere RPG tem exatamente um "Ativação:" em seu bloco.
  // Usamos isso como delimitador confiável: a descrição vai de após o símbolo
  // até o próximo "Ativação:" — eliminando o problema de boundary por nomes.
  // ------------------------------------------------------------------
  // opts.iconless: livro em pt sem símbolo depois de "Ativação:" (Guia de Regras de Mistborn)
  function buildDescriptions(rawText, skillNames, lang = 'pt', opts = {}) {
    const L = LANGS[lang] || LANGS.pt;
    const stopLang = opts.iconless && lang === 'pt' ? 'ptmb' : lang;
    const results   = {};
    const sortedNames = [...new Set(skillNames)].sort((a, b) => b.length - a.length);

    // ── Pass 1: Activation-anchored ────────────────────────────────────────
    const ACT_RE = opts.iconless ? /ativa[cç][aã]o\s*:[ \t]*[★∞▶▷↻\d]*/gi : new RegExp(L.actRe.source, 'gi');
    const acts   = [];
    let m;
    while ((m = ACT_RE.exec(rawText)) !== null) {
      acts.push({ blockStart: m.index, descStart: m.index + m[0].length });
    }

    for (let i = 0; i < acts.length; i++) {
      let { blockStart, descStart } = acts[i];
      // Guia de Mistborn: às vezes a página-resumo da árvore ("feruquemia / de bronze" +
      // cards) cai entre "Ativação:" e o texto; ela termina no crédito da ilustração
      if (opts.iconless && /^\s*(?:a ?lomancia|f ?eruquemia)(?:[ \t]*\n[ \t]*de[ \t]+|[ \t]+de[ \t]*\n)/.test(rawText.substring(descStart, descStart + 40))) {
        const credit = /\n[ \t]*[A-ZÀ-Ý]{2,}(?:[ &.'’-]+[A-ZÀ-Ý]{2,})+[ \t]*\n/g;
        credit.lastIndex = descStart;
        const cm = credit.exec(rawText);
        if (cm && cm.index - descStart < 1500) descStart = cm.index + cm[0].length;
      }
      const nextBlockStart = i + 1 < acts.length ? acts[i + 1].blockStart : rawText.length;

      // Olha para trás até 600 chars para encontrar o cabeçalho da habilidade.
      // Estrutura esperada: ... [fim da desc anterior] NOME \n Pré-requisitos: ... \n Ativação:
      const LOOKBACK = 600;
      const lookbackRaw = rawText.substring(Math.max(0, blockStart - LOOKBACK), blockStart);

      // Isola a área do cabeçalho: texto ANTES do último "Pré-requisitos:"
      const PREREQ_RE = new RegExp(L.prereqRe.source, 'gi');
      let lastPrereqIdx = -1, pm;
      while ((pm = PREREQ_RE.exec(lookbackRaw)) !== null) lastPrereqIdx = pm.index;
      let headingArea     = lastPrereqIdx > 0 ? lookbackRaw.substring(0, lastPrereqIdx) : lookbackRaw;
      // Guia de Regras de Mistborn: o nome é só a linha logo acima do bloco. Olhar
      // mais para trás pega nomes citados nos pré-requisitos do talento vizinho
      // quando o nome do livro difere do nosso ("Vestígios de Metal" → "Investido").
      if (opts.iconless) {
        const lines = headingArea.replace(/\s+$/, '').split('\n');
        const last = lines[lines.length - 1] || '';
        const prev = lines[lines.length - 2] || '';
        const wrapped = /-\s*$/.test(prev) || (/\)/.test(last) && !/\(/.test(last)) ||
          (prev.trim().length > 0 && prev.trim().length < 28 && !/[.!?:;,)]\s*$/.test(prev));
        headingArea = wrapped ? prev + '\n' + last : last;
      }
      const normHeading   = norm(headingArea);

      // Encontra o último nome de habilidade na área de cabeçalho
      // (mais próximo do "Pré-requisitos:", ou seja, o nome do bloco atual).
      // Exige fronteira de palavra para evitar que "Às Sombras" (substring)
      // sobrescreva "Passo nas Sombras" como nome encontrado.
      let foundName = null;
      let foundPos  = -1;
      for (const name of sortedNames) {
        const nn = norm(name);
        if (nn.length < 3) continue;
        let pos = normHeading.indexOf(nn);
        while (pos !== -1) {
          const nb = pos > 0 ? normHeading[pos - 1] : ' ';
          const na = (pos + nn.length) < normHeading.length ? normHeading[pos + nn.length] : ' ';
          const wordBoundary = !/[a-z0-9]/.test(nb) && !/[a-z0-9]/.test(na);
          if (wordBoundary && !isInPrereqContext(normHeading, pos) && pos > foundPos) {
            foundPos  = pos;
            foundName = name;
          }
          pos = normHeading.indexOf(nn, pos + 1);
        }
      }
      if (!foundName) continue;

      // Extrai e limpa a descrição (cortando no próximo nome de habilidade encontrado como cabeçalho)
      // O Guia de Mistborn tem talentos longos (Disfarce Kandra, Prodigismo…): janela maior
      const rawWindowEnd = Math.min(nextBlockStart, descStart + (opts.iconless ? MAX_DESC_LEN * 1.6 : MAX_DESC_LEN));
      let descRaw = rawText.substring(descStart, clipAtNextSkillName(rawText, descStart, rawWindowEnd, foundName, sortedNames, stopLang));
      if (stopLang === 'ptmb') descRaw = scrubPtmb(descRaw);
      // No inglês as paradas por linha precisam das quebras originais, então
      // cortam antes de stripPageArtifacts (que junta espaços e quebras)
      // Rodapés "Capítulo 4: Trilhas Heroicas 107" saem antes do corte (senão param o texto na quebra de página)
      const pre     = stopLang !== 'pt' ? truncateAtStop(stripPtFooters(descRaw.replace(EN_FOOTER_RE, ' ')), stopLang) : descRaw;
      const full    = truncateAtStop(stripPageArtifacts(pre).trim(), stopLang);
      if (full.length < 15 || looksLikeTableEntry(full)) continue;

      const score = descScore(full);
      if (score < 0) continue;

      const cleanFull   = fixHyphens(full);
      const flatFull    = cleanFull.replace(/\n/g, ' ').replace(/\s+/g, ' ');
      const activation  = lang === 'pt' ? extractActivation(rawText.substring(blockStart, descStart)) : null;
      let description = cleanBody(flatFull.replace(ACT_LINE_RE, '').replace(L.actLine, '').trim());
      // Guia de Regras de Mistborn: depois da última frase pode sobrar o nome do talento
      // seguinte ou um rótulo do resumo da árvore ("Rede de Rumores", "atirador de elite ★")
      // (antes: tira número de página e crédito de ilustração no fim — "… Investida. SAMI RYTKÖNEN 254")
      if (opts.iconless) description = description
        .replace(/(?:\s+[A-ZÀ-ÝÖ]{2,}(?:\s+[A-ZÀ-ÝÖ]{2,})+)?\s+\d{1,3}$/, '')
        .replace(/([.!?)\]”])\s+[^.!?]{1,45}$/, '$1');
      const desc        = makeSummary(cleanFull);

      const keep = key => {
        const existing = results[key];
        if (!existing || score > (existing._score || 0) ||
            (score === (existing._score || 0) && description.length > (existing.description || '').length)) {
          results[key] = { description, desc, activation, _score: score };
        }
      };
      keep(foundName);
      // Guia de Mistborn: dois talentos com o mesmo nome ("Golpe Devastador" do Soldado e
      // do Brigão) só se distinguem pelo talento exigido — guarda também "nome|talento"
      if (opts.iconless && lastPrereqIdx >= 0) {
        const req = lookbackRaw.substring(lastPrereqIdx).replace(/\s+/g, ' ')
          .match(/talento\s+(.+?)\s*(?:;|\bou\b|Ativa[cç][aã]o|$)/i);
        if (req) keep(`${foundName}|${norm(req[1])}`);
      }
    }

    // ── Pass 2: Fallback por nome para habilidades sem "Ativação:" ─────────
    const missing = sortedNames.filter(n => !results[n]);
    if (missing.length > 0) {
      const fb = _buildDescriptionsByName(rawText, missing, stopLang === 'ptmb' ? 'ptmb' : 'pt');
      for (const [name, val] of Object.entries(fb)) results[name] = val;
    }

    // "nome|talento" só fica quando o nome se repete no livro com outro texto
    for (const k of Object.keys(results)) {
      if (!k.includes('|')) continue;
      const base = results[k.split('|')[0]];
      if (base && base.description === results[k].description) delete results[k];
    }
    // Remove campo interno de scoring
    for (const v of Object.values(results)) delete v._score;
    // Guia de Mistborn: vale também para o que veio do fallback por nome
    if (opts.iconless) {
      for (const v of Object.values(results)) {
        if (v.description) v.description = v.description
          // Crédito de ilustração no meio da linha ("mas, com RODRIGO CLARK prática")
          .replace(/ [A-ZÀ-Ý]{3,}(?: (?:E|&|[A-ZÀ-Ý]{2,}))+(?= [a-zà-ý])/g, '')
          .replace(/(?:\s+[A-ZÀ-ÝÖ]{2,}(?:\s+[A-ZÀ-ÝÖ]{2,})+)?\s+\d{1,3}$/, '')
          .replace(/([.!?)\]”])\s+[^.!?]{1,45}$/, '$1')
          // A continuação ficou em outra coluna/página sem marca confiável: avisa que segue no livro
          .replace(/([^.!?)\]”:…])$/, '$1…');
      }
    }
    return results;
  }

  // Abordagem legada por nome — usada como fallback para skills sem "Ativação:"
  function _buildDescriptionsByName(rawText, skillNames, stopLang = 'pt') {
    const { normText, rawPos } = buildTextIndex(rawText);
    const results = {};
    const sorted    = [...new Set(skillNames)].sort((a, b) => b.length - a.length);
    const normNames = sorted.map(n => norm(n));

    const allHits = [];
    for (let i = 0; i < sorted.length; i++) {
      const nn = normNames[i];
      let pos  = normText.indexOf(nn);
      while (pos !== -1) {
        allHits.push({ name: sorted[i], start: pos, nameEnd: pos + nn.length });
        pos = normText.indexOf(nn, pos + 1);
      }
    }
    allHits.sort((a, b) => a.start - b.start);

    const byName = {};
    for (const hit of allHits) (byName[hit.name] = byName[hit.name] || []).push(hit);

    for (const [name, hits] of Object.entries(byName)) {
      let bestFull = '', bestScore = -Infinity;
      for (const { start, nameEnd } of hits) {
        if (isInPrereqContext(normText, start)) continue;
        const nextIdx    = allHits.findIndex(h => h.start > nameEnd && !isInPrereqContext(normText, h.start, 80));
        const nextNorm   = nextIdx !== -1 ? allHits[nextIdx].start : Infinity;
        const rawStart   = nameEnd < rawPos.length ? rawPos[nameEnd] : rawText.length;
        const rawNextHit = nextNorm < rawPos.length ? rawPos[nextNorm] : rawText.length;
        const rawEnd     = Math.min(rawNextHit, rawStart + MAX_DESC_LEN);
        let seg = rawText.substring(rawStart, rawEnd);
        if (stopLang === 'ptmb') seg = scrubPtmb(seg);
        const full       = truncateAtStop(seg.trim(), stopLang);
        if (full.length < 20 || looksLikeTableEntry(full)) continue;
        const score = descScore(full);
        if (score < 0) continue;
        if (score > bestScore || (score === bestScore && full.length > bestFull.length)) {
          bestFull = full; bestScore = score;
        }
      }
      if (bestFull) {
        const cleanFull   = fixHyphens(bestFull);
        const flatFull    = cleanFull.replace(/\n/g, ' ').replace(/\s+/g, ' ');
        results[name] = {
          description: cleanBody(flatFull.replace(ACT_LINE_RE, '').trim()),
          desc:        makeSummary(cleanFull),
          activation:  extractActivation(flatFull),
        };
      }
    }
    return results;
  }

  // ------------------------------------------------------------------
  // Habilidades básicas: as regras do fluxo (Stormlight) e do poder de cada
  // metal (Mistborn) ficam fora das árvores. Ids: 'fluxo:divisao',
  // 'allo:aco', 'feru:ferro'; 'nascente:allo:ferro' guarda o exemplo de
  // poder nascente da tabela do Mistborn Handbook.
  // ------------------------------------------------------------------
  const escRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const BASIC_MAX = 6000;
  const CAPS_CREDIT_RE = /\n\s*[A-ZÀ-Ý]{2,}(?:[ &.'’-]+[A-ZÀ-Ý]{2,})+\s*(?=\n)/g;

  // Legendas de ilustração: créditos "TOP: …; BOTTOM: …" e o texto em versalete
  // que o PDF quebra em pedaços ("d ura L umin aLLO manc Y")
  function isCaptionLine(line) {
    return /^\s*(?:TOP|BOTTOM|LEFT|RIGHT)\s*:/.test(line) || /[a-z]\s+[A-Z]{1,3}\s+[a-z]/.test(line);
  }

  function flatBasic(text, en = false) {
    if (en) text = text.split('\n').filter(l => !isCaptionLine(l)).join('\n');
    return fixHyphens(stripPageArtifacts(text.replace(EN_FOOTER_RE, ' ').replace(CAPS_CREDIT_RE, '\n')))
      // Crédito de ilustração que o PDF intercala no meio da frase ("esferas PETAR PENEV infundidas")
      .replace(/\b[A-ZÀ-Ý]{2,}(?:[ '’.-]+[A-ZÀ-Ý]{2,})+\b/g, m => (/\d/.test(m) ? m : ' '))
      .replace(en ? /\b(?:TOP|BOTTOM|LEFT|RIGHT)\s*:\s*;?/g : /$^/, '')
      // Hifenização do livro em inglês: "super - natural", "charac - ter"
      .replace(en ? /([a-z])\s+-\s+([a-z])/g : /$^/, '$1$2')
      .replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
  }

  // O texto básico de um fluxo nunca tem "Pré-requisitos:" — se aparecer, é a
  // página-resumo da árvore; corta no card ("∞ Nome") que o precede
  function clipAtTreeCards(body, name) {
    const pm = /Pr[ée]-?requisitos\s*:/i.exec(body);
    if (!pm) return body;
    let cut = pm.index;
    const CARD = /\n\s*[★∞↻▶▷*\d]\s+[^\n]*/g;
    let c;
    while ((c = CARD.exec(body)) !== null && c.index < pm.index) {
      if (pm.index - c.index < 120) { cut = c.index; break; }
    }
    return body.substring(0, cut).replace(new RegExp(`\\n\\s*${escRe(name)}\\s*$`, 'i'), '');
  }

  // Guia de Regras de Mistborn (pt-BR): "Alomancia \n de Bronze \n Mental – Interno – Empurrar"
  // até "Usando Alomancia de Bronze"; sub-poderes "Queimar Bronze \n Ativação: \n Duração: …"
  const PT_METAL_NAME = { electro: 'Electrum' };
  function extractMetalBasicsPt(rawText) {
    const out = {};
    const CATEGORY = `[^\\n]{0,60}(?:\\s[–—]\\s|Divino)[^\\n]*\\n`;
    const NEXT_HEAD = new RegExp(`\\n\\s*(?:Alomancia|Feruquemia)\\s*\\n?\\s*de\\s+[A-ZÀ-Ý][^\\n]{1,20}\\n${CATEGORY}`);
    for (const m of CosData.METALS || []) {
      const metal = escRe(PT_METAL_NAME[m.key] || m.name);
      for (const [art, word] of [['allo', 'Alomancia'], ['feru', 'Feruquemia']]) {
        const tree = `${word}\\s*\\n?\\s*de\\s+${metal}`;
        const head = new RegExp(`(?:^|\\n)\\s*${tree}\\s*\\n${CATEGORY}`).exec(rawText);
        if (!head) continue;
        const from = head.index + head[0].length;
        const win = rawText.substring(from, from + BASIC_MAX);
        const ends = [new RegExp(`\\n\\s*(?:Usando\\s+${tree}|Talentos\\s+de\\s+${tree})\\b`).exec(win), NEXT_HEAD.exec(win)]
          .filter(Boolean).map(e => e.index);
        const section = win.substring(0, ends.length ? Math.min(...ends) : win.length);
        // A duração pode quebrar em duas linhas ("…graduações \n em Alomancia")
        const SUB_RE = /(?:^|\n)([^\n]{2,40})\n\s*Ativa[cç][aã]o\s*:[^\n]*\n(?:\s*Dura[cç][aã]o\s*:\s*([^\n]*(?:\n[a-zà-ý][^\n]*)?)\n)?/g;
        const subs = [];
        let s;
        while ((s = SUB_RE.exec(section)) !== null) subs.push({ at: s.index, end: s.index + s[0].length, name: s[1].trim(), dur: s[2] });
        if (!subs.length) continue;
        const parts = subs.map((sub, i) => {
          const body = flatBasic(section.substring(sub.end, i + 1 < subs.length ? subs[i + 1].at : section.length));
          const dur = sub.dur ? ` (Duração: ${flatBasic(sub.dur)})` : '';
          return `${sub.name}${dur}. ${body}`;
        });
        out[`${art}:${m.key}`] = { description: parts.join('\n\n') };
      }
    }

    // Tabela "Exemplos de Poderes Nascentes": "Alomancia de \n Estanho  Um dos seus sentidos…"
    const tableAt = rawText.search(/Exemplos de Poderes Nascentes\s*\n\s*Arte Met/);
    if (tableAt !== -1) {
      const table = rawText.substring(tableAt, tableAt + 6000);
      const rows = [];
      for (const m of CosData.METALS || []) {
        const metal = escRe(PT_METAL_NAME[m.key] || m.name);
        for (const [art, word] of [['allo', 'Alomancia'], ['feru', 'Feruquemia']]) {
          // Nome quebrado em duas linhas: a 1ª linha do exemplo pode vir entre "de" e o metal,
          // na mesma linha do "de" ou na seguinte ("Feruquemia de Você de repente se sente bem \n Curvaliga \n alimentado.")
          const r = new RegExp(`\\n\\s*${word}\\s+de(?:[ \\t]*\\n?([^\\n]*)\\n)?\\s*${metal}(?=[\\s])\\s*`).exec(table);
          if (r) rows.push({ id: `nascente:${art}:${m.key}`, at: r.index, start: r.index + r[0].length, lead: r[1] || '' });
        }
      }
      rows.sort((a, b) => a.at - b.at);
      const tableEnd = table.search(/\n\s*Poderes Feruqu[eê]micos Nascentes|\n\s*Escalonamento de Poder/);
      rows.forEach((row, i) => {
        const end = i + 1 < rows.length ? rows[i + 1].at : (tableEnd > row.start ? tableEnd : row.start + 200);
        const description = flatBasic((row.lead ? row.lead + '\n' : '') + table.substring(row.start, end));
        if (description.length > 10) out[row.id] = { description };
      });
    }
    return out;
  }

  function extractBasics(rawText, lang, book) {
    const out = {};
    if (lang === 'pt' && book === 'mistborn') return extractMetalBasicsPt(rawText);
    if (lang === 'pt') {
      for (const [key, p] of Object.entries(CosData.PERICIAS_RADIANTES || {})) {
        const n = escRe(p.name);
        const head = new RegExp(`Fluxo\\s+d[aoe]s?\\s+${n}\\s*\\n\\s*Ordens Radiantes\\s*:`, 'i').exec(rawText);
        if (!head) continue;
        const win = rawText.substring(head.index, head.index + BASIC_MAX);
        const act = LANGS.pt.actLine.source;
        const actM = new RegExp(act, 'i').exec(win);
        if (!actM || actM.index > 300) continue;
        const bodyStart = actM.index + actM[0].length;
        const endM = new RegExp(`\\n\\s*(?:Usando\\s+${n}|Talentos\\s+de\\s+${n})\\b`, 'i').exec(win.substring(bodyStart));
        const body = clipAtTreeCards(win.substring(bodyStart, endM ? bodyStart + endM.index : win.length), p.name);
        // Título solto da página-resumo no fim ("t ransporte")
        const description = flatBasic(body).replace(/([.!?)])\s+[^.!?]{1,25}$/, '$1');
        if (description.length < 40) continue;
        out[`fluxo:${key}`] = { description, activation: extractActivation(actM[0]) };
      }
      return out;
    }

    // Mistborn Handbook (inglês): da seção "Steel Allomancy" até "Using Steel Allomancy"
    // (ou até o cabeçalho da próxima arte, quando a seção não tem "Using…")
    const CATEGORY = `[^\\n]{0,60}(?:\\s[–—]\\s|God\\s+Metal)[^\\n]*\\n`;
    const NEXT_HEAD = new RegExp(`\\n\\s*[A-Z][a-z]+\\s*\\n?\\s*(?:Allomancy|Feruchemy)\\s*\\n${CATEGORY}`);
    for (const m of CosData.METALS || []) {
      for (const [art, word] of [['allo', 'Allomancy'], ['feru', 'Feruchemy']]) {
        const tree = `${escRe(m.en)}\\s+${word}`;
        // Cabeçalho da seção: nome da arte seguido da linha de categoria ("Physical – External – Pushing")
        const head = new RegExp(`(?:^|\\n)\\s*${tree}\\s*\\n${CATEGORY}`).exec(rawText);
        if (!head) continue;
        const win = rawText.substring(head.index + head[0].length, head.index + head[0].length + BASIC_MAX);
        const ends = [new RegExp(`\\n\\s*(?:Using\\s+${tree}|${tree}\\s+Talents)\\b`).exec(win), NEXT_HEAD.exec(win)]
          .filter(Boolean).map(e => e.index);
        const section = win.substring(0, ends.length ? Math.min(...ends) : win.length);
        // Cada sub-poder: "Burn Steel \n Activation: \n Duration: 1 round \n texto…"
        const SUB_RE = /(?:^|\n)([^\n]{2,40})\n\s*Activation\s*:[^\n]*\n(?:\s*Duration\s*:\s*([^\n]*)\n)?/g;
        const subs = [];
        let s;
        while ((s = SUB_RE.exec(section)) !== null) subs.push({ at: s.index, end: s.index + s[0].length, name: s[1].trim(), dur: s[2] });
        if (!subs.length) continue;
        const parts = subs.map((sub, i) => {
          const body = flatBasic(section.substring(sub.end, i + 1 < subs.length ? subs[i + 1].at : section.length), true);
          const dur = sub.dur ? ` (Duration: ${flatBasic(sub.dur, true)})` : '';
          return `${sub.name}${dur}. ${body}`;
        });
        out[`${art}:${m.key}`] = { description: parts.join('\n\n') };
      }
    }

    // Tabela "Nascent Power Examples": só alguns metais têm exemplo
    const tableAt = rawText.search(/Nascent Power Examples\s*\n\s*Metallic Art/);
    if (tableAt !== -1) {
      const table = rawText.substring(tableAt, tableAt + 4000);
      const rows = [];
      for (const m of CosData.METALS || []) {
        for (const [art, word] of [['allo', 'Allomancy'], ['feru', 'Feruchemy']]) {
          const r = new RegExp(`\\n\\s*${escRe(m.en)}\\s+${word}\\b\\s*`).exec(table);
          if (r) rows.push({ id: `nascente:${art}:${m.key}`, at: r.index, start: r.index + r[0].length });
        }
      }
      rows.sort((a, b) => a.at - b.at);
      const tableEnd = table.search(/\n\s*Nascent Feruchemical Powers|\n\s*Power Scaling/);
      rows.forEach((row, i) => {
        const end = i + 1 < rows.length ? rows[i + 1].at : (tableEnd > row.start ? tableEnd : row.start + 200);
        const description = flatBasic(table.substring(row.start, end), true);
        if (description.length > 10) out[row.id] = { description };
      });
    }
    return out;
  }

  // ------------------------------------------------------------------
  // Remove sufixo entre parênteses no fim do nome — usado para alias.
  // Ex.: "Primeiro Ideal (Talento Chave de Alternaulta)" → "Primeiro Ideal"
  //      "Mudar Forma" → "Mudar Forma" (sem mudança)
  // ------------------------------------------------------------------
  function canonicalName(name) {
    return name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  }

  // Aliases manuais para divergências singular/plural ou typos entre o JSON
  // do projeto e o nome no livro de regras. Mantém a chave como nome no JSON
  // e o valor como nome no livro (que casa na extração).
  const MANUAL_ALIASES = {
    'Teceluminações Duradouras': 'Teceluminação Duradoura',
    'Transmutar Chama':          'Transmutar Chamas',
    // Guia de Regras de Mistborn (tradução oficial) × nomes do projeto
    'Armamento Matabrumas':        'Armamento de Matabrumas',
    'Adepto do Empurrão de Aço':   'Adepto de Empurrão de Aço',
    'Adepto do Puxão de Ferro':    'Adepto de Puxões de Ferro',
    'Armazenamento Rápido':        'Armazenagem Rápida',
    'Armazenar Sonolento':         'Armazenamento Sonolento',
    'Bolha Reflexa':               'Bolha Reflexiva',
    'Buscador de Reservas':        'Buscador de Reserva',
    'Calejado pela Batalha':       'Veterano de Batalha',
    'Compartilhar o Destino':      'Compartilhar Destino',
    'Compositor':                  'Composto',
    'Coordenação Encoberta':       'Coordenação Discreta',
    'Dreno Simultâneo':            'Sugar Simultâneo',
    'Electro Profético':           'Electrum Profético',
    'Escudo Bolha':                'Escudo de Bolha',
    'Esfumaceador Eficiente':      'Esfumaçador Eficiente',
    'Especialista em Detonação':   'Especialista em Detonações',
    'Especialista em Ferimentos':  'Especialista em Lesões',
    'Está Aqui em Algum Lugar':    'Tá Aqui em Algum Lugar',
    'Explosão Assistida':          'Estouro Assistido',
    'Explosão Controlada':         'Estouro Controlado',
    'Explosão Inesperada':         'Estouro Inesperado',
    'Explosão Seletiva':           'Estouro Seletivo',
    'Ferocidade Imprudente':       'Ferocidade Temerária',
    'Gota de Prevenção':           'Dose de Prevenção',
    'Guardador do Conhecimento':   'Guardião do Conhecimento',
    'Herança Duplonata':           'Herança Duplonato',
    'Herança Ferrosa':             'Herança Ferumosa',
    'Hiperdreno':                  'Hipersugador',
    'Incitar Determinação':        'Tumultuar Determinação',
    'Injeção de Energia':          'Impulso de Energia',
    'Introspecção Adepta':         'Introspecção Competente',
    'Mentecobre Indexada':         'Mente de Cobre Catalogada',
    'Mentemetal Embutida':         'Mente de Metal Incorporada',
    'Mentemetais Expandidas':      'Mentes de Metal Expandidas',
    'Nicroexplosão Proativa':      'Nicrostouro Proativo',
    'Nuvem de Cobre Expandida':    'Nuvens de Cobre Expandidas',
    'Oportunidades de Ouro':       'Oportunidades Douradas',
    'Palma Escaldante':            'Palma Abrasadora',
    'Postura do Agarrador':        'Postura de Agarrador',
    'Resistência Feruquímica':     'Resistência Feruquêmica',
    'Ressonância Ligada':          'Ressonância de Liga',
    'Ressuscitar':                 'Ressuscitação',
    'Sal na Ferida':               'Jogar Sal na Ferida',
    'Sanguessuga Evasivo':         'Sugador Evasivo',
    'Savantismo Alomântico':       'Prodigismo Alomântico',
    'Sigam o Plano':               'Siga o Plano',
    'Tamanho Desmedido':           'Tamanho Descontrolado',
    'Treino de Privação':          'Treinamento de Privação',
    // Trilhas heroicas e ancestralidades
    'Alavancar a Dissidência':     'Explorar a Dissidência',
    'Erguer a Bandeira':           'Erga o Estandarte',
    'Rádio Peão':                  'Rede de Rumores',
    'Garra Verdadeira':            'Determinação Inabalável',
    'Peguei Direitinho!':          'Pegou em Cheio!',
    'Tirada Ultrajante':           'Tirada Escandalosa',
    'Essa Fica por Minha Conta':   'Deixa Comigo',
    'Rastrear Alomântico':         'Marcar Alomântico',
    'Tiro Certeiro':               'Tiro de Mestre',
    'Saque Ágil':                  'Queda Habilidosa',
    'Disciplina de Fogo':          'Disciplina de Tiro',
    'Mira Veloz':                  'Mira Rápida',
    'Tenho Exatamente o que Precisa': 'Tenho a Solução Perfeita',
    'Execução Impecável':          'Boa Execução',
    'Escrutínio Aguçado':          'Análise Minuciosa',
    'Maravilha Moderna':           'Entusiasta Moderno',
    'Saída de Emergência':         'Saindo do Aperto',
    'Postura do Brutamontes':      'Postura de Lutador',
    'Aguentar o Tranco':           'Jogo de Cintura',
    'Leque de Tiros':              'Disparo em Leque',
    'Solavanco Aterrador':         'Solavanco Aterrorizante',
    'Tiro Acrobático':             'Tiro de Efeito',
    'Formas Desagradáveis':        'Formas Repugnantes',
    'Esconderijo Interno':         'Esconderijo Secreto',
    'Usina de Poder':              'Potência',
    'Extração Rápida':             'Dreno Rápido',
    'Extração Instintiva':         'Dreno Instintivo',
    'Largura Mental':              'Capacidade Mental',
    // Artes Metálicas
    'Disparo por Puxão':           'Disparo com Puxões de Ferro',
    'Apoio Alavancado':            'Proteger Ampliado',
    'Golpe Atraído':               'Golpe Brusco',
    'Puxar Projéteis':             'Puxão de Projétil',
    'Leve nos Pés':                'Passos Leves',
    'Adepto Deslizante':           'Adepto de Depuração',
    'Escapada Peso-Pena':          'Deslizar Leve',
    'Golpe Peso-Pesado':           'Golpe Pesado',
    'Moedas Certeiras':            'Atirador de Elite de Moedas',
    'Disparo Empurrado':           'Disparo Impulsionado',
    'Verdadeiro Voo de Aço':       'Voo de Aço Verdadeiro',
    'Esquiva Apressada':           'Esquiva Antecipada',
    'Voltar Correndo':             'Faz de Novo',
    'Arrancada':                   'Estouro de Velocidade',
    'Verdadeira Corrida de Aço':   'Corrida de Aço Verdadeira',
    'Reavivar o Foco':             'Inflamar Refoco',
    'Faro para Fraquezas':         'Sentir a Fraqueza',
    'Preparação Sensata':          'Preparação Prudente',
    'Pancada':                     'Golpe Devastador',
    'Regenerar':                   'Restaurar',
    'Vigor Koloss':                'Estamina Koloss',
    'Presença Devota':             'Presença Devotada',
    'Metais Residuais':            'Vestígios de Metal',
    'Sobre o Ver que Não Via':     'Sendo Sobre o Não Vendo',
    'Sussurravento Reflexo':       'Sussurrador de Vento Reflexivo',
    'Armazenar a Dor':             'Armazenar Dor',
    'Verdadeiro Sussurro do Vento': 'Sussurro de Vento Verdadeiro',
    'Arrastar o Máximo':           'Aguentar Firme',
    'Golpes Arrastados':           'Golpes de Impulso',
    'Armas do Braço-de-Peltre':    'Braço de Peltre Treinado',
    'Arremessador de Peltre':      'Lançador de Peltre',
    'Arremessar Todo Mundo':       'Jogar para Longe',
    'Ímpeto Profundo':             'Vivacidade Profunda',
    'Momento Eureka':              'Momento Eureca',
    'Raciocínio Rápido':           'Pensamento Rápido',
    'Ajuda Faiscante':             'Auxílio Faiscado',
    'Pense de Novo':               'Repensar',
    'Verdadeira Faísca':           'Faiscar Verdadeiro',
    'Apatia Esmagadora':           'Apatia Avassaladora',
    'Abrandar a Fadiga':           'Abrandar Fadiga',
    'Adepto Almaflama':            'Almaquente Adepto',
    'Fornalha Viva':               'Forno Vivo',
    'Toque Calmante':              'Toque Abrandador',
    'Cobertura Reflexa':           'Cobertura Reflexiva',
    'Estudante de Véspera':        'Aprendiz Intensivo',
    'Buscador do Cosmere':         'Buscador da Cosmere',
    'Busca Constante':             'Buscando Sempre',
    'Adepto dos Pulsos':           'Adepto de Pulsos',
    'Desperto e Alerta':           'Acordado e Alerta',
    'Sentinela Focado':            'Sentinela Focada',
    'Toque Drenante':              'Agarrão Drenante',
    'Sifão de Mentemetais':        'Sifonador de Mentes de Metal',
    'Dreno Reativo':               'Sugar Reativamente',
    'Toque Explosivo':             'Agarrão Estourante',
    'Ímpeto Essencial':            'Motivação Central',
    'De Inimigo a Amigo':          'Adversário Vira Amigo',
    'Verdadeira Conexão':          'Conexão Verdadeira',
    'Bolha Expressa':              'Bolha Acelerada',
    'Oxigenação Reforçada':        'Oxigenação Melhorada',
    'Surto de Recuperação':        'Estouro de Recuperação',
    'Acobertamento Acelerado':     'Cobertura Rápida',
    'Ruína dos Envenenadores':     'Antídoto do Envenenador',
    'Nutrição Constante':          'Nutrição Estável',
    'Liga do Eu':                  'Liga de Si Mesmo',
    'Hemogênese Acelerada':        'Criassangue Acelerado',
    'Hemogênese Reflexa':          'Criassangue Reflexivo',
    'Hemogênese Subconsciente':    'Criassangue Subconsciente',
    'Sombras Persistentes':        'Sombras Duradouras',
    'Complacência Sem Fim':        'Afabilidade Infinita',
    'Seguir o Fluxo':              'Levar na Boa',
    'Esvazie a Mente':             'Limpe Sua Mente',
    'Aja Conforme a Idade':        'Idade Adequada',
    'Condição Máxima':             'Auge Físico',
  };

  // ------------------------------------------------------------------
  // Coleta todos os nomes de habilidades carregados no CosData.
  // Inclui o nome canônico (sem sufixo entre parênteses) para que o livro,
  // que costuma listar os Ideais sem qualificador de ordem, ainda case.
  // ------------------------------------------------------------------
  // Todas as skills carregadas, de todos os cenários
  function allPools() {
    return [
      ...(CosData.ALL_SKILLS       || CosData.SKILLS || []),
      ...(CosData.RADIANT_SKILLS   || []),
      ...(CosData.ADDITIONAL_SKILLS|| []),
      ...(CosData.METAL_SKILLS     || []),
    ];
  }

  // pt: nomes traduzidos; en: nomes originais do Mistborn Handbook (s.en / s.aliasEn)
  // Nomes oficiais do Mistborn que são palavras comuns no livro do Stormlight ("Restaurar"
  // é uma ação de lá): no Stormlight cortariam o texto no meio
  const MISTBORN_ONLY_ALIASES = new Set(['Restaurar']);
  function getAllSkillNames(lang = 'pt', book = null) {
    const names = new Set();
    const add = (name, s) => {
      if (!name) return;
      names.add(name);
      const c = canonicalName(name);
      if (c && c !== name) names.add(c);
      const alias = MANUAL_ALIASES[name];
      if (alias && (book === 'mistborn' || !MISTBORN_ONLY_ALIASES.has(alias))) names.add(alias);
    };
    for (const s of allPools()) {
      if (lang === 'en') { add(s.en, s); add(s.aliasEn, s); }
      else add(s.name, s);
    }
    return [...names];
  }

  // ------------------------------------------------------------------
  // Aplica descrições diretamente nos objetos skill do CosData
  // ------------------------------------------------------------------
  // Créditos de ilustração que o PDF intercala no texto do livro em inglês
  // ("… doesn't stack.) DARKO STOJANOVIC", "TOP: …; BOTTOM: …"). Limpa na hora
  // de exibir, então vale também para livros carregados antes da correção.
  function cleanEnText(text) {
    return (text || '')
      .replace(/\b(?:TOP|BOTTOM|LEFT|RIGHT)\s*:\s*;?/g, ' ')
      .replace(/\b[A-ZÀ-Ý]{2,}(?:[ '’.-]+[A-ZÀ-Ý]{2,})+\b/g, m => (/\d/.test(m) ? m : ' '))
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([.,;:])/g, '$1')
      .trim();
  }

  function qualifiedEntry(descriptions, skill) {
    const bookName = MANUAL_ALIASES[skill.name] || skill.name;
    for (const dep of skill.deps || []) {
      const e = descriptions[`${bookName}|${norm(MANUAL_ALIASES[dep] || dep)}`];
      if (e) return e;
    }
    return null;
  }

  // book: de qual livro é o texto. Um talento só recebe texto do próprio livro
  // (ou de qualquer um, se a especialização existe nos dois): nomes iguais em
  // livros diferentes podem ser talentos diferentes ("Golpe Devastador").
  function applyToSkills(descriptions, lang = 'pt', keepOriginal = false, book = null) {
    let applied = 0;
    for (const skill of allPools()) {
      const skillBook = skill.book || 'stormlight';
      if (book && skillBook !== 'both' && skillBook !== book) continue;
      // Fallback de alias em ordem: (1) nome literal, (2) sem sufixo entre
      // parênteses ("Primeiro Ideal (Talento Chave...)" → "Primeiro Ideal"),
      // (3) alias manual para divergências singular/plural com o livro.
      // Nós de Poder: a regra fica sob a ação ("Burn Iron"), não sob o título "Iron Allomancy"
      const entry = lang === 'en'
        ? (skill.aliasEn && descriptions[skill.aliasEn])
          || (skill.en && (descriptions[skill.en] || descriptions[canonicalName(skill.en)]))
        // Primeiro "nome|talento exigido" (nomes repetidos no livro), depois o alias
        // (nome oficial: o nome do site pode aparecer por acaso dentro de outro texto,
        // "Presença Devota" × "Presença Devotada") e por fim o nome do site
        : qualifiedEntry(descriptions, skill)
          || (MANUAL_ALIASES[skill.name] && descriptions[MANUAL_ALIASES[skill.name]])
          || descriptions[skill.name]
          || descriptions[canonicalName(skill.name)];
      if (!entry) continue;
      // Tradução automática por cima do original: guarda o inglês para consulta
      if (keepOriginal && skill.description) skill.descriptionOriginal = skill.description;
      const clean = t => (lang === 'en' ? cleanEnText(t) : t);
      // Suporta formato novo { desc, description } e formato legado (string)
      if (typeof entry === 'string') {
        skill.description = clean(entry);
        skill.desc        = makeSummary(skill.description);
      } else {
        skill.description = clean(entry.description);
        skill.desc        = clean(entry.desc);
        if (entry.activation) skill.activation = entry.activation;
      }
      // Idioma do texto exibido: o modal oferece traduzir quando é inglês
      skill.descLang = keepOriginal ? 'pt-auto' : lang;
      applied++;
    }
    return applied;
  }

  // ------------------------------------------------------------------
  // API pública
  // ------------------------------------------------------------------

  // ------------------------------------------------------------------
  // Armazenamento por livro: cada PDF carregado vira um registro próprio
  // (ex.: "stormlight-pt", "mistborn-en"), então vários livros convivem.
  // ------------------------------------------------------------------
  const BOOKS_KEY = 'cosmere_books_v2';
  const BOOK_LABEL = { stormlight: 'Stormlight', mistborn: 'Mistborn' };
  const LANG_LABEL = { pt: 'PT', en: 'EN' };
  const EXPORT_FORMAT = 'cosmere-builder-descricoes';

  // Qual livro é: termos de Scadrial × termos de Roshar
  function detectBook(text) {
    const count = re => (text.match(re) || []).length;
    const scadrial = count(/\b(Scadrial|Allomanc\w*|Alomanc\w*|Feruchem\w*|Feruquem\w*|Mistborn|Metalborn)\b/gi);
    const roshar   = count(/\b(Roshar|Stormlight|Radiant\w*|Radiante\w*|Surgebind\w*|spren|Luz das Tempestades)\b/gi);
    return scadrial > roshar ? 'mistborn' : 'stormlight';
  }

  function readStore() {
    try {
      const store = JSON.parse(localStorage.getItem(BOOKS_KEY) || '{}');
      // Migra o formato antigo (uma chave por idioma)
      const oldPt = localStorage.getItem(STORAGE_KEY);
      const oldEn = localStorage.getItem(STORAGE_KEY_EN);
      if (oldPt || oldEn) {
        if (oldPt && !store['stormlight-pt']) store['stormlight-pt'] = makeEntry('stormlight', 'pt', JSON.parse(oldPt));
        if (oldEn && !store['mistborn-en'])   store['mistborn-en']   = makeEntry('mistborn', 'en', JSON.parse(oldEn));
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(STORAGE_KEY_EN);
        writeStore(store);
      }
      // Livros guardados antes da limpeza atual (ou vindos de backup) passam pela
      // limpeza de dados pessoais uma vez; a marca PRIVACY_V evita repetir
      let dirty = false;
      for (const [k, e] of Object.entries(store)) {
        if (!e || e.privacy === PRIVACY_V) continue;
        store[k] = { ...e, descriptions: scrubEntry(e.descriptions || {}), basics: e.basics ? scrubEntry(e.basics) : e.basics, privacy: PRIVACY_V };
        dirty = true;
      }
      if (dirty) { try { writeStore(store); } catch (_) { /* sem espaço: segue limpo só na memória */ } }
      return store;
    } catch (_) {
      return {};
    }
  }

  function writeStore(store) {
    try {
      localStorage.setItem(BOOKS_KEY, JSON.stringify(store));
    } catch (err) {
      throw new Error('Sem espaço no navegador para guardar as descrições deste livro.');
    }
  }

  function makeEntry(book, lang, descriptions, extra = {}) {
    return { book, lang, ...extra, privacy: PRIVACY_V, count: Object.keys(descriptions).filter(k => !k.includes("|")).length, loadedAt: new Date().toISOString(), descriptions };
  }

  function entryLabel(e) {
    const book = BOOK_LABEL[e.book] || e.book;
    return e.auto ? `${book} (PT · tradução automática)` : `${book} (${LANG_LABEL[e.lang] || e.lang})`;
  }

  // Limpa e reaplica tudo: inglês primeiro, tradução automática por cima e
  // o livro em pt-BR por último (onde existe texto oficial, ele vence)
  function applyAll() {
    for (const skill of allPools()) {
      delete skill.description; delete skill.desc; delete skill.activation; delete skill.descriptionOriginal; delete skill.descLang;
    }
    const order = e => (e.lang === 'en' ? 0 : e.auto ? 1 : 2);
    const entries = Object.values(readStore()).sort((a, b) => order(a) - order(b));
    let applied = 0;
    BASICS = {};
    for (const e of entries) {
      applied += applyToSkills(e.descriptions, e.lang, !!e.auto, e.book);
      for (const [id, b] of Object.entries(e.basics || {})) {
        BASICS[id] = { ...b, original: e.auto && BASICS[id] ? BASICS[id].description : undefined };
      }
    }
    return applied;
  }

  // Habilidades básicas (fluxos / poderes metálicos) de todos os livros carregados
  let BASICS = {};
  /** @returns {{ description: string, activation?: string, original?: string } | null} */
  function getBasicAbility(id) {
    return BASICS[id] || null;
  }

  /**
   * Lê descrições salvas no localStorage e aplica às skills.
   * Chamar logo após CosData.load*() no init do app.
   * @returns {number} quantidade de habilidades com descrição aplicada
   */
  function loadAndApply() {
    return applyAll();
  }

  /**
   * Processa um arquivo PDF, extrai descrições e persiste no localStorage.
   * Detecta sozinho o livro (Stormlight/Mistborn) e o idioma (pt/en).
   * @param {File} file - arquivo PDF selecionado pelo usuário
   * @param {function} onProgress - callback(mensagem: string)
   * @returns {{ found: number, total: number, lang: string, book: string, label: string }}
   */
  async function processFile(file, onProgress) {
    if (onProgress) onProgress('Carregando PDF.js…');
    await loadPdfJs();

    // Marca d'água da loja (CPF e "Licenciado para …") sai antes de tudo: além de
    // atrapalhar a leitura, é dado pessoal e não pode parar nas fichas
    const raw    = await extractFullText(file, onProgress);
    const owners = learnOwners(raw);
    const marked = scrubPersonal(raw, owners);
    const text  = stripMarks(marked);
    const lang  = detectLang(text);
    const book  = detectBook(text);
    const label = `${BOOK_LABEL[book]} (${LANG_LABEL[lang]})`;
    // O Guia de Regras de Mistborn em pt-BR desenha os ícones de ativação (não vêm no texto)
    const iconless = book === 'mistborn' && lang === 'pt';
    // Marcador de lista do Guia de Regras de Mistborn vem como a letra "u" (fonte de símbolos)
    const bullets  = t => t.replace(/(^|\n)u\s+(?=[A-ZÀ-Ý“"])/g, '$1• ');
    const body     = iconless ? bullets(text) : text;

    if (onProgress) onProgress(`${label} detectado — buscando descrições…`);
    // Nesse livro "Alomancia de X" é título de seção, não talento: as regras do poder
    // vêm das habilidades básicas (extractBasics), então os nós raiz ficam fora
    const names        = getAllSkillNames(lang, book).filter(n => !iconless || !/^(?:Alomancia|Feruqu[ie]mia) de /.test(n));
    const descText     = iconless ? stripMarks(dropSummaryColumns(bullets(marked))) : body;
    // Segunda passada no resultado: o que escapou da primeira (texto partido entre
    // colunas, por exemplo) não chega ao localStorage
    const descriptions = scrubEntry(buildDescriptions(descText, names, lang, { iconless }), owners);
    const basics       = scrubEntry(extractBasics(body, lang, book), owners);

    const store = readStore();
    store[`${book}-${lang}`] = makeEntry(book, lang, descriptions, { basics });
    writeStore(store);
    applyAll();

    return { found: Object.keys(descriptions).filter(k => !k.includes("|")).length, total: names.length, lang, book, label };
  }

  /** Livros carregados: [{ id, label, count, loadedAt }] */
  function listBooks() {
    const store = readStore();
    return Object.entries(store).map(([id, e]) => {
      const auto = store[`${e.book}${AUTO_SUFFIX}`];
      return {
        id, label: entryLabel(e), count: e.count, loadedAt: e.loadedAt, lang: e.lang, auto: !!e.auto,
        // Livro em inglês ainda sem tradução completa: pode ser traduzido no navegador
        translatable: e.lang === 'en' && (!auto || !auto.complete
          || Object.keys(auto.basics || {}).length < Object.keys(e.basics || {}).length),
        // Carregado antes das habilidades básicas existirem: precisa reprocessar o PDF
        noBasics: !e.auto && !e.basics,
      };
    });
  }

  function removeBook(id) {
    const store = readStore();
    delete store[id];
    // A tradução automática sai junto com o livro em inglês de onde veio
    for (const [k, e] of Object.entries(store)) if (e.auto && e.source === id) delete store[k];
    writeStore(store);
    applyAll();
  }

  /**
   * Remove descrições do localStorage e dos objetos skill.
   */
  function clearDescriptions() {
    localStorage.removeItem(BOOKS_KEY);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY_EN);
    applyAll();
  }

  /** @returns {boolean} */
  function hasStoredDescriptions() {
    return listBooks().length > 0;
  }

  // ------------------------------------------------------------------
  // Backup pessoal: leva as descrições extraídas dos SEUS livros para outro
  // aparelho sem reprocessar o PDF. Contém texto dos livros — uso pessoal.
  // ------------------------------------------------------------------
  function exportBackup() {
    const payload = {
      formato: EXPORT_FORMAT,
      versao: 1,
      aviso: 'Descrições extraídas dos livros do próprio usuário. Uso pessoal: não publique nem compartilhe este arquivo — o texto pertence à Dragonsteel Entertainment / Brotherwise Games.',
      exportadoEm: new Date().toISOString(),
      livros: readStore(),
    };
    return new Blob([JSON.stringify(payload)], { type: 'application/json' });
  }

  async function importBackup(file) {
    let payload;
    try { payload = JSON.parse(await file.text()); } catch (_) { throw new Error('Arquivo inválido.'); }
    if (!payload || payload.formato !== EXPORT_FORMAT || typeof payload.livros !== 'object') {
      throw new Error('Este arquivo não é um backup de descrições do Cosmere Builder.');
    }
    const store = readStore();
    let books = 0;
    for (const [id, e] of Object.entries(payload.livros)) {
      if (!e || typeof e.descriptions !== 'object' || !LANG_LABEL[e.lang]) continue;
      // Backup feito antes da limpeza pode trazer CPF/e-mail: limpa ao importar
      // (makeEntry já marca como limpo, então o readStore não passaria de novo).
      store[id] = makeEntry(e.book, e.lang, scrubEntry(e.descriptions), {
        basics: scrubEntry(e.basics || {}),
        ...(e.auto ? { auto: true, source: e.source, complete: !!e.complete } : {}),
      });
      books++;
    }
    writeStore(store);
    return { books, applied: applyAll() };
  }

  // ------------------------------------------------------------------
  // Tradução automática no próprio aparelho (Translator API do Chrome/Edge):
  // o texto que o usuário extraiu do SEU livro em inglês é traduzido para
  // pt-BR localmente — nada vai para servidor nem para o repositório.
  // ------------------------------------------------------------------
  const AUTO_SUFFIX = '-pt-auto';
  const TR_OPTS = { sourceLanguage: 'en', targetLanguage: 'pt' };

  function translatorSupported() {
    return typeof self !== 'undefined' && 'Translator' in self;
  }

  /** 'unsupported' | 'unavailable' | 'downloadable' | 'downloading' | 'available' */
  async function translatorStatus() {
    if (!translatorSupported()) return 'unsupported';
    // Alguns navegadores embutidos expõem a API mas nunca respondem
    const timeout = new Promise(r => setTimeout(() => r('unavailable'), 10000));
    try { return await Promise.race([self.Translator.availability(TR_OPTS), timeout]); } catch (_) { return 'unavailable'; }
  }

  // Glossário: troca os termos do jogo pelos nomes usados no site antes de
  // traduzir, para o tradutor não inventar outras versões
  function buildGlossary() {
    const pairs = new Map();
    const add = (en, pt, caseless = false) => {
      if (!en || !pt || en === pt || pairs.has(en)) return;
      pairs.set(en, { pt, caseless });
    };
    const GENERAL = {
      Allomancy: 'Alomancia', Allomancer: 'Alomante', Allomancers: 'Alomantes', Allomantic: 'Alomântico',
      Feruchemy: 'Feruquemia', Feruchemist: 'Feruquemista', Feruchemists: 'Feruquemistas', Feruchemical: 'Feruquêmico',
      metalmind: 'mentemetal', metalminds: 'mentesmetal', Metalborn: 'Metalnascido', Investiture: 'Investidura',
      Mistborn: 'Nascido da Bruma', Misting: 'Brumoso', Mistings: 'Brumosos', Twinborn: 'Duplonato',
      Ferring: 'Ferroso', Ferrings: 'Ferrosos', 'Koloss-blooded': 'Sangue-Koloss',
    };
    for (const [en, pt] of Object.entries(GENERAL)) add(en, pt, true);
    for (const m of CosData.METALS || []) {
      add(m.en, m.name.toLowerCase(), true);
      add(m.allo && m.allo.mistingEn, m.allo && m.allo.misting);
      add(m.feru && m.feru.ferringEn, m.feru && m.feru.ferring);
    }
    for (const p of Object.values(CosData.METALBORN_PATHS || {})) add(p.keyEn, p.key);
    // Nomes de talentos: só os de 2+ palavras (os de uma palavra são comuns demais)
    for (const s of allPools()) if (s.en && /\s/.test(s.en.trim())) add(s.en.trim(), s.name);
    const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [...pairs.entries()]
      .sort((a, b) => b[0].length - a[0].length)
      .map(([en, { pt, caseless }]) => [new RegExp(`\\b${esc(en)}\\b`, caseless ? 'gi' : 'g'), pt]);
  }

  function applyGlossary(text, glossary) {
    for (const [re, pt] of glossary) text = text.replace(re, pt);
    return text.replace(/\bActivation\s*:/g, 'Ativação:').replace(/\bPrerequisites?\s*:/g, 'Pré-requisitos:')
      .replace(/\bDuration\s*:/g, 'Duração:');
  }

  /**
   * Traduz um livro em inglês já carregado (ex.: 'mistborn-en') para pt-BR,
   * no próprio navegador. Retoma de onde parou se for interrompido.
   * @returns {{ translated: number, total: number }}
   */
  async function translateBook(bookId, onProgress) {
    const store = readStore();
    const src = store[bookId];
    if (!src || src.lang !== 'en') throw new Error('Só dá para traduzir livros em inglês.');
    const status = await translatorStatus();
    if (status === 'unsupported') throw new Error('Este navegador não tem tradutor embutido. Use o Chrome ou o Edge atualizado no computador.');
    if (status === 'unavailable') throw new Error('O tradutor do navegador não oferece inglês → português neste aparelho.');

    const translator = await self.Translator.create({
      ...TR_OPTS,
      monitor(m) {
        m.addEventListener('downloadprogress', e => {
          if (onProgress) onProgress(`Baixando o tradutor do navegador… ${Math.round(e.loaded * 100)}%`);
        });
      },
    });

    const autoId = `${src.book}${AUTO_SUFFIX}`;
    const out = { ...((store[autoId] && store[autoId].descriptions) || {}) };
    const glossary = buildGlossary();
    const cache = new Map();
    // Mesma busca de applyToSkills(…, 'en'), mas guardando pelo nome em pt-BR
    const jobs = [];
    for (const skill of allPools()) {
      const d = src.descriptions;
      const entry = (skill.aliasEn && d[skill.aliasEn])
        || (skill.en && (d[skill.en] || d[canonicalName(skill.en)]));
      if (entry && !out[skill.name] && !jobs.some(j => j.skill.name === skill.name)) jobs.push({ skill, entry });
    }
    // Habilidades básicas (poder de cada metal) entram na mesma fila
    const outBasics = { ...((store[autoId] && store[autoId].basics) || {}) };
    for (const [id, b] of Object.entries(src.basics || {})) {
      if (!outBasics[id]) jobs.push({ basicId: id, entry: b });
    }
    const total = Object.keys(out).length + Object.keys(outBasics).length + jobs.length;
    let done = 0;
    const save = () => {
      const st = readStore();
      st[autoId] = makeEntry(src.book, 'pt', out,
        { basics: outBasics, auto: true, source: bookId, complete: done === jobs.length });
      writeStore(st);
    };
    // Parágrafos traduzidos um a um para manter a divisão dos sub-poderes
    const tr = async text => {
      if (!cache.has(text)) {
        const paras = text.split('\n\n');
        const done = [];
        for (const p of paras) done.push(await translator.translate(applyGlossary(p, glossary)));
        cache.set(text, done.join('\n\n'));
      }
      return cache.get(text);
    };

    try {
      for (const { skill, basicId, entry } of jobs) {
        const en = cleanEnText(typeof entry === 'string' ? entry : entry.description);
        const pt = await tr(en);
        if (basicId) {
          outBasics[basicId] = { ...entry, description: pt };
        } else {
          out[skill.name] = { description: pt, desc: makeSummary(pt) };
          if (entry.activation) out[skill.name].activation = entry.activation;
        }
        done++;
        if (onProgress) onProgress(`Traduzindo no navegador… ${Object.keys(out).length + Object.keys(outBasics).length}/${total}`);
        if (done % 20 === 0) save();
      }
    } finally {
      save();
      if (translator.destroy) translator.destroy();
      applyAll();
    }
    return { translated: Object.keys(out).length, total };
  }

  return { loadAndApply, processFile, clearDescriptions, hasStoredDescriptions,
           listBooks, removeBook, exportBackup, importBackup,
           translatorStatus, translateBook, getBasicAbility, scrubPersonal };
})();
