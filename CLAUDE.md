# CLAUDE.md — Cosmere RPG: Árvore de Habilidades

## graphify

This project has a graphify knowledge graph at graphify-out/.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- After modifying code files in this session, run `python3 -c "from graphify.watch import _rebuild_code; from pathlib import Path; _rebuild_code(Path('.'))"` to keep the graph current

## Notas para o Claude

- Sempre rodar com servidor HTTP local — nunca abrir `index.html` diretamente
- Os módulos JS são carregados em ordem no HTML: `data.js` → `renderer.js` → `saves.js` → `export.js` → `themed-sheet.js` → `activation-icons.js` → `pdf-extractor.js` → `hemalurgy.js` → `goals.js` → `metal-table.js` → `history.js` → `search.js` → `planner.js` → `compare.js` → `expertises.js` → `gear.js` → `levelup.js` → `portrait-crop.js` → `mobile-drawer.js` → `app.js`
- Rodar os testes (`npm test`) depois de mexer na lógica; ao criar algo novo de peso, acrescentar um teste em `tests/`
- Ao modificar dados de jogo, atualizar os arquivos JSON em `data/` e, se necessário, a estrutura em `CosData`
- Não introduzir bundler (webpack/vite) sem alinhamento — o projeto é intencionalmente sem build step
- `CosmereClass.xlsx` é a fonte primária de referência das classes; consultar ao adicionar conteúdo

## Visão Geral do Projeto

Aplicação web client-side que simula o sistema de **Árvore de Habilidades do Cosmere RPG** (TTRPG baseado nos livros de Brandon Sanderson). Permite criar e gerenciar personagens, distribuir pontos de atributo, perícias e talentos, visualizar árvores de habilidades em 3D e exportar fichas em PDF.

> **Idioma:** Interface e dados em português do Brasil (pt-BR).
> **Nota fan-made:** Projeto não oficial; adapta as mecânicas do Cosmere RPG para uso pessoal.

---

## Como Executar

```bash
# Opção 1 — Windows (recomendado)
start.bat        # Inicia python -m http.server 8081

# Opção 2 — qualquer terminal
python -m http.server 8081
# Acesse: http://localhost:8081
```

> **Importante:** Precisa de servidor HTTP local por causa dos `fetch()` para carregar os arquivos JSON. Não abre direto como `file://`.

---

## Arquitetura

### Módulos JavaScript (IIFEs em ordem de carregamento)

1. **`CosData`** (`js/data.js`) — Fonte única da verdade dos dados de jogo:
   - Atributos, Perícias, Defesas, tabela de progressão de nível (1–30)
   - Classes mundanas (`CLASSES`) e subclasses (`SUBCLASSES`)
   - Ordens Radiantes e suas Surges (`RADIANT_CLASS_PERICIAS`)
   - Funções de carregamento assíncrono: `loadSkills()`, `loadRadiantSkills()`
   - IDs Radiantes usam offset `+10000` para evitar colisão com IDs mundanos

2. **`SkillRenderer`** (`js/renderer.js`) — Visualização 3D:
   - Three.js r152 (via CDN)
   - Nós esféricos com efeito "Stormlight sphere" (glow + clearcoat)
   - Linhas de conexão com partículas de fumaça
   - Raycasting para hover e clique nos nós
   - Mapa de cores por classe/ordem (`COLOR_MAP`)
   - Cache de texturas SVG para glifos das ordens
   - Celular/tela estreita: rótulos crescem (`labelBoostFor`, `asLabel` — pares empilhados crescem a partir da âncora), o que está bloqueado fica mais aceso (`lockedLift`), e em retrato a câmera centraliza a árvore compensando a inclinação (`treeCenterY`, usado no `centerCamera` e na roleta `transitionToClass`). A visão "Todas" enquadra também os rótulos (o teto da distância subiu para 160 e o zoom manual recua até o enquadramento, `_fitZ`). No CSS, `--view-boost` dá brilho/contraste ao canvas em `max-width: 768px` e se soma ao `--hm-filter` da hemalurgia

3. **`App`** (`js/app.js`) — Estado e lógica da aplicação:
   - Estado central: `profile`, `attributes`, `pericias`, `metalPericias`, `unlockedSkills`, `grantedIds`
   - Habilidades compartilhadas: IDs com mesmo nome desbloqueados automaticamente em todas as classes (`freeUnlockedSkills`)
   - Exportação PDF via `pdf-lib` (`App.exportToSheet()`)
   - Save/Load via `localStorage`; Export/Import via JSON

4. **Submódulos da barra lateral** (arquivos próprios, carregados antes do `app.js`). Cada um recebe o `state` e as funções do app em `init(ctx)`, chamado no começo de `App.init()`:
   - **`Hemalurgy`** (`js/hemalurgy.js`) — regras das estacas (`activeSpikes`, `info`, `limit`, `rewardTier`), seção "Estacas Hemalúrgicas", animação da estaca e visual do site (`updateLook`)
   - **`Goals`** (`js/goals.js`) — seção "Objetivos e Marcos" (`render`, `normalize`, `metalGoals`)
   - **`MetalTable`** (`js/metal-table.js`) — Tabela Metálica (`show`/`hide`)
   - Para mexer nelas, editar o arquivo do submódulo; o `app.js` só chama `Hemalurgy.renderSection()`, `Goals.render()` e `MetalTable.show()`

5. **Ferramentas de uso** (também submódulos com `init(ctx)`):
   - **`History`** (`js/history.js`) — desfazer/refazer (botões na árvore, Ctrl+Z / Ctrl+Y). `renderSidebar()` termina com `History.record()`, que guarda uma foto (`historySnapshot`: o save sem retrato e sem a aba aberta) quando algo mudou; `restoreSnapshot` volta a foto mantendo a aba. Carregar save, personagem novo e o fim da criação chamam `History.reset()`.
   - **`SkillSearch`** (`js/search.js`) — busca de talentos (lupa, `/` ou Ctrl+K), sem acento, em pt e en. Candidatos = árvores visíveis do personagem (`searchCandidates`/`tabForSkill` no app); escolher chama `goToSkill`, que troca de aba se preciso e usa `SkillRenderer.focusSkill(id)` (câmera até o nó + anel que pulsa; na visão "Todas" usa a posição do nó no mundo).
   - **`Planner`** (`js/planner.js`) — seção "Planejamento": `profile.planned = [id]` (vai no save). Botão "Planejar" no modal do talento. Mostra o caminho de pré-requisitos que falta, o custo em talentos, o nível em que haverá pontos (`levelFor`, conta só pontos de talento e requisito de nível) e o que mais falta (perícias etc., fica só a maior exigência de cada uma). Comprado sai do plano. Na árvore, anel tracejado (`SkillRenderer.setMarked`).
   - **`Compare`** (`js/compare.js`) — botão "Comparar" em cada save: personagem aberto × save (resumo, atributos, Defesas base, perícias, especialidades, armas, armadura vestida, talentos só de um / em comum).
   - **Modo teste** (no `app.js`): caixa na seção Nível; com ela, `lvl-up` não exige gastar os pontos. Fica em `localStorage['cosmere_test_mode']`, não no save.
   - **`Expertises`** (`js/expertises.js`) — seção "Especialidades": `profile.expertises = [{ name, kind }]` (`cultural` | `arma` | `armadura` | `utilidade` | `perito`, `CosData.EXPERTISE_KINDS`) e `profile.expertiseBonus` (extras de talentos/recompensas). Vagas = 2 culturais + Intelecto efetivo + extras (`slots`, `pending`); sugestões por cenário em `CosData.expertiseSuggestions` (só nomes). Vai nas duas fichas.
   - **`Gear`** (`js/gear.js`) — seção "Armas e Armaduras": `profile.gear = [{ id, kind: 'arma'|'armadura', name, skill, dmg, range, traits, deflect, equipped }]`. Números digitados pelo jogador (nada de tabela do livro no repositório). Ataque = graduação + atributo da perícia escolhida; só uma armadura vestida, que dá a Deflexão (`getDeflect` no app, + Bênção da Fortitude). O texto livre "Equipamento" continua na História.
   - As duas seções acima e a História só se redesenham quando algo mudou por fora (assinatura `lastSig`); digitar não refaz a seção, senão o clique seguinte (ex.: "+ Arma") se perde.
   - **`LevelUp`** (`js/levelup.js`) — ao subir de nível: quadro com o que o nível dá (`gains`) e a lista flutuante "falta distribuir" (`#levelup-tracker`, `pendingItems` via `levelBudget()` do app), que leva à seção (`revealSection`) e fecha quando tudo foi gasto.
   - **`PortraitCrop`** (`js/portrait-crop.js`) — recorte do retrato (arrastar/zoom, 4:5 → JPEG 480×600; "Imagem inteira" mantém sem cortar).
   - **`MobileDrawer`** (`js/mobile-drawer.js`) — em `max-width: 768px` (`body.has-drawer`) a barra lateral vira gaveta de baixo com abas; cada seção tem `data-drawer-tab`. Seção nova na barra lateral: acrescentar o id em `TABS`. A gaveta informa quanto da tela cobre (`coveredHeight`) e o app repassa para `SkillRenderer.setViewInset(px)`, que recua a câmera e sobe a imagem (`setViewOffset` + `zoom`) para a árvore caber na faixa de cima.
   - **Remoção em cascata** (no `app.js`): talento com dependentes comprados mostra "Remover e mais N" no modal; `removalPlan` (simula a saída, `skillSupported`) lista quem cai junto, `confirmDialog` pergunta e `removeWithDependents` tira das folhas para a raiz.
   - **Efeito de desbloqueio**: `SkillRenderer.celebrate(id)` (luz correndo pelas linhas de entrada + anel; bruma nas moedas), chamado pelo app após comprar (pula com `prefers-reduced-motion`).
   - **Primeiro Ideal** (cap. 5): `profile.firstIdeal = { marks, done }`. Escolher a Ordem não dá mais os Surtos; eles chegam (1 graduação cada) ao concluir o objetivo "Dizer o Primeiro Ideal" (cartão em Objetivos e Marcos, `Goals.radiantGoal`, `speakFirstIdeal`). Enquanto espera, `isCanoneLockedSurge` trava os dois. `null` = save antigo (Surtos já liberados, nada muda). Remover o talento Primeiro Ideal zera o objetivo.
   - **Offline/instalável**: `manifest.webmanifest`, ícones em `assets/icons/` e `sw.js` (rede primeiro para os arquivos do site, CDN guardada na primeira vez). Ao acrescentar um arquivo JS/JSON essencial, incluí-lo em `CORE` no `sw.js` e subir `CACHE_VERSION`. Os arquivos do site são buscados com `cache: 'no-cache'` (o servidor confere a versão; sem isso o cache HTTP do navegador entregava JS antigo) e o registro usa `updateViaCache: 'none'` + `reg.update()` de hora em hora. Quando um `sw.js` novo assume com a página aberta, o `index.html` mostra o aviso `#update-toast` ("Nova versão do site", botão Recarregar); na primeira visita não aparece.

### Cenários (Stormlight / Mistborn / Misto)

- `profile.setting`: `'stormlight'` (rótulo "Stormlight"), `'mistborn'` ou `'misto'`. Saves antigos sem o campo abrem como `'stormlight'`.
- `CosData.setSetting()` filtra `CosData.SKILLS` e `CosData.SUBCLASSES` pelo livro de cada especialização (`book`: `stormlight` | `mistborn` | `both`). `CosData.ALL_SKILLS` tem tudo.
- Especializações com o mesmo nome nos dois livros (Investigador, Ladrão, Fiel, Mentor, Rastreador, Oficial, Político, Estrategista, Cirurgião, Soldado) são idênticas e marcadas `both` — não duplicar.
- Trocar para um cenário menor só é permitido se nada desbloqueado ficar escondido (`blockersForSetting`).
- `profile.era` (`1` | `2` | `'livre'`) trava metais, caminhos, Sangue-Koloss, Inventor e Pistoleiro conforme o livro.

### Mistborn (`data/br_mistborn.json`)

- Gerado por `scripts/mistborn/gerar_dados.py <pdf>` (PyMuPDF) + `scripts/mistborn/traducoes.json`. Não editar à mão sem atualizar o gerador; o PDF nunca entra no repositório.
- Faixas de ID: heroicas novas `30000+` (entram em `ALL_SKILLS`), Kandra/Sangue-Koloss `40000+` (em `ADDITIONAL_SKILLS`), caminhos Metalnascidos `50000+` e Artes Metálicas `60000+` (pool `METAL_SKILLS`).
- Cada Arte (ex.: "Alomancia de Ferro") tem um nó raiz `isPower` que representa o objetivo Metalnascido ("Treinar seu Poder" / "Construir sua Mentemetal") — sem custo de talento. Nascido da Bruma/Feruquemista treinam em pares; Atium vem treinado com o Estalo.
- Requisitos do Mistborn usam `reqs` (lista E de grupos OU de `{stat, val}`); `CosData.describeStat()` resolve perícia, perícia Investida, atributo ou nível.
- `profile.metalborn = { path, allo: [metal], feru: [metal], locked }` — escolhido na Tabela Metálica; trava ao comprar o talento-chave.
- Renderer: `nodeStyleFor(cls)` decide gema (Stormlight) × moeda (Mistborn); `setTheme()` troca fundo (tempestade × cinzas e bruma). Todas as trilhas usam a constelação (`computeLayout`); nas moedas a curva e a distância são mais regulares e a relaxação mais forte. Na visão "Todas", árvores de moeda ficam em tamanho natural com leque mais fechado e cada árvore recebe uma fatia do anel proporcional à sua largura angular real; o raio é o menor em que todas cabem e a sobra é dividida igualmente entre os vãos. Face das moedas: `svg/Mistborn/Moeda_Frente.svg` (talentos-chave) e `Moeda_Verso.svg` (demais). Os traços da moeda são engrossados ao carregar (`loadThickSvg`) e as texturas usam mipmaps/anisotropia (`smoothTexture`). Cada árvore de Arte Metálica tem o glifo do metal como marca d'água atrás do leque (`addTreeGlyph`). Os raios do centro acendem quando o talento-chave é comprado; o centro usa o símbolo do mundo (`svg/mundos`). Linhas bloqueadas das moedas levam a cor da própria árvore.
- `linkHeroicRoots()` (data.js) liga ao talento-chave os talentos de 1º nível com `deps` vazio.
- `buildMetalbornTree`: Nascido da Bruma/Feruquemista veem a Tabela dos Metais completa, com posições fixas em `TABLE_SLOTS` (externos no anel de fora, internos no de dentro, "puxar" do lado do eixo vertical — igual à tabela do livro); Brumoso, Ferroso e Duplonato usam o layout compacto (caminho embaixo, só os ramos acessíveis em cima).
- `PdfExtractor` detecta livro (Stormlight/Mistborn) e idioma (pt/en) e guarda um registro por livro em `localStorage['cosmere_books_v2']` — vários livros convivem, cada um removível. O Mistborn Handbook em inglês casa pelos nomes `en`/`aliasEn`; descrições pt-BR têm prioridade quando existem nos dois.
- Habilidades básicas (fora das árvores): `extractBasics` tira do PDF as regras de cada fluxo (`fluxo:<chave>`, "Fluxo da X" até "Usando X") e de cada poder metálico (`allo:<metal>`/`feru:<metal>`, cabeçalho da arte até "Using X"), além dos exemplos da tabela de poderes nascentes (`nascente:<arte>:<metal>`). Ficam em `basics` de cada livro no localStorage; `PdfExtractor.getBasicAbility(id)` lê. `getBasicAbilities()` (app.js) decide quem tem o quê: surtos com graduação ≥ 1; metais das árvores acessíveis após o talento-chave Metalnascido, nascentes até o objetivo (Atium já completo). A ficha em PDF lista tudo em "Habilidades Básicas".
- Ficha Temática (`js/themed-sheet.js`, `ThemedSheet.open()`, botão "Ficha Temática (PDF)"): monta a ficha em HTML numa janela nova e abre a impressão do navegador (salvar como PDF). Tema por Ordem em `THEMES` (cores, glifo, espreno); quem não tem Ordem usa o tema neutro `NEUTRAL`. Descrições e habilidades básicas vêm do PDF do usuário na hora; os detalhes que não cabem na página 2 viram páginas de continuação (o texto se divide por frases). `themeFor(state)` escolhe o modo: `radiant` (Ordem), `metal` (Metalnascido: a paleta vem do metal principal — o primeiro treinado, ou o primeiro escolhido — via `metalPalette`/`shade`, que mantém o matiz do metal e ajusta a luminosidade para o papel; Nascido da Bruma/Feruquemista mantêm o símbolo de Scadrial), `scadrial` (Mistborn sem poder, ex.: Kandra) ou `neutral`. Até 2 metais viram cartões no lugar dos Surtos (Feruquemia com caixas de Mentemetal) e objetivos Metalnascidos na pág. 2; com mais, a "Tabela dos Metais" agrupa por categoria (4 por linha, marca treinado/nascente/aguardando). Radiante que também é Metalnascido (Misto) ganha "Poderes Metálicos" na pág. 2. Na pág. 1 a coluna da direita acompanha a altura das perícias: os talentos que não cabem viram "+N" (todos aparecem em detalhe). Nascentes sem exemplo no livro são agrupadas num item só. Radiantes mostram só 4 Ideais (o 4º maior, para escrever). Poderes feruquímicos usam os símbolos de Terris (`svg/Mistborn/Feruquemia/`, mesmo nome em inglês de `Metals/`; `metalSvg(metal, art)`). Cada Defesa é desenhada pelo próprio ícone, com o valor dentro (`svg/icones/`: shield=Física, eye=Cognitiva, flame=Espiritual; ícones Lucide, licença ISC) e Lesões com 5 corações para marcar. Fichas de Scadrial têm 3 "Estacas Hemalúrgicas" na pág. 2 (`svg/Mistborn/Estaca.svg`). Foco e Investidura são quadrados para marcar (5 por linha; Investidura em losangos). A última página é "Estatísticas" (`statsPageHtml`): radar de atributos, radar das trilhas e mapa de habilidades em SVG, nas cores do tema; Artes Metálicas só entram no mapa se o personagem tiver algo nelas.
- Ideais na Ficha Temática (inverso da hemalurgia: a ficha se enche de Luz): `idealLevel(state)` conta os Ideais seguidos (0 = Ordem sem Ideal … 4 = Quarto; o livro para no Quarto). `infuseTheme` deixa 0–1 frio/apagado; 2+ aura no brasão (`.crest-aura`) e fitas do espreno (`sprenRibbons`, lado esquerdo); 3+ Espada Fractal (`shardblade(glyph)`, deitada sob os cartões dos Ideais na pág. 2, com o glifo da Ordem gravado, e marca d'água); 4 Armadura Fractal nos cantos (`shardplateFrame`) e luz na página (`.light-wash`). Classe `ideal-N` no body; com estacas (Misto) `--light` diminui e a corrupção vence. Nada de rachaduras aqui (rachadura é da hemalurgia).
- Hemalurgia: `profile.spikes = [{ metal, power, place }]` (só com o Mistborn ativo), cravadas na seção "Estacas Hemalúrgicas" da barra lateral. Regras em `CosData.HEMALURGY_SPIKES` (patamar da recompensa, +1 atributo ou poder de uma categoria; `spikePowerOptions`). Limite = patamar (máx. 3; Kandra −1 pela Bênção); estaca repetida sobe 1 patamar. Cada estaca soma o atributo (`getAttrBonus`), tira 2 da Defesa Espiritual (5 se o metal repetir) e, com Espiritual ≤ 9, avisa Desorientado; estaca com poder dá Investidura. Visual por número de estacas (1–3): no site, `body.hemalurgy-N` liga o véu vermelho com rachaduras (`#hemalurgy-veil`, canvas dessaturado); na Ficha Temática, `corruptTheme` puxa as cores para o vermelho e `crackPaths`/`stainCircles` racham e mancham cada página (semente = nome + metais, sempre o mesmo padrão). Com 2+ estacas o símbolo do Fragmento (`svg/Mistborn/Fragmentos/`: Ruína = Atium na Era 1/livre, Harmonia = Ettmetal na Era 2; Preservação = Lerasium, ainda sem uso) cresce no retrato e na marca d'água, tomando o lugar do glifo; no site ele pulsa no véu com 3 estacas. Ao cravar uma estaca, `_showSpikeAnimation` (hemalurgy.js, `#spike-overlay`) mostra a estaca caindo, o impacto com rachaduras e o texto do efeito (clique pula); depois a árvore 3D ganha a estaca de verdade: `SkillRenderer.setSpikes(lista, idxAnimado)` põe até 3 estacas (`buildSpikeMesh`, cor do metal) com queda, tremor de câmera, brilho e rachaduras (`updateSpikes`, tamanho fixo no mundo). Cada estaca vai para o pé da árvore do seu metal quando ela está na cena (`registerTreeAnchor`, chamado por `addTreeGlyph`; repetidas ficam lado a lado); sem a árvore, fica em volta da raiz.
- Guia de Regras de Mistborn em pt (tradução oficial): sem ícone depois de "Ativação:" (`buildDescriptions(..., { iconless: true })`, paradas `PTMB_STOP_PATTERNS`). Muitos nomes oficiais diferem dos nossos: os pares ficam em `MANUAL_ALIASES` (nome do site → nome do livro); ao achar talento sem descrição, compare com o livro e acrescente o par. Básicas de metal e a tabela "Exemplos de Poderes Nascentes" saem de `extractMetalBasicsPt`. Limpeza do texto desse livro: `extractFullText` marca páginas/colunas (`\f`, `\u000e`); `dropSummaryColumns` descarta as colunas de resumo das árvores e `stripMarks` tira as marcas; `scrubPtmb` remove legendas de arte e créditos (`CREDIT_LINE_RE`). O texto para no título do resumo da árvore (minúsculo, às vezes espaçado: "a lomancia de l atão"), no próximo talento (linha seguida de "Pré-requisitos:") ou num título curto depois de fim de frase; corte no meio da frase ganha "…". Nomes repetidos no livro (Golpe Devastador, Pernicioso, Treinamento de Combate…) viram chaves `nome|<talento exigido>` (`qualifiedEntry`), só quando o texto muda. `applyToSkills(desc, lang, keepOriginal, book)` só aplica a talentos do mesmo livro (`skill.book`, `both` vale para os dois); aliases que só valem no Mistborn ficam em `MISTBORN_ONLY_ALIASES`.
- História do Personagem: seção recolhível própria (`#identity-section`, desenhada por `Goals.render` em js/goals.js) com `profile.background` (Histórico e experiências, também no modal de criação/edição do perfil, `#pm-background-input`), `profile.purpose`, `profile.obstacle` e `profile.equipment` (texto livre, um item por linha; `Goals.equipmentList`). Botão "Ficha Temática" abre a prévia dentro do site (`ThemedSheet.preview`: quadro com as páginas, troca de página, zoom para caber, imprimir direto do quadro; o HTML vem de `buildSheet`, o mesmo de `open`; o script da ficha marca `window.SHEET_READY` ao terminar a paginação). Na pág. 1, a tabela de ataques traz até 2 armas + Desarmado, a Deflexão vem preenchida e o cartão "Especialidades" lista as escolhidas; armaduras e armas a mais vão para o "Equipamento" da pág. 2. Na Ficha Temática, pág. 2, o quadro "Propósito e Obstáculo" sempre aparece (vazio vira linha para escrever), os itens são escritos sobre as pautas do "Equipamento" e o histórico entra no quadro de baixo ("Histórico e Anotações", `notesCardHtml`; texto longo fica menor). A ficha pdf-lib lista "Histórico" e "Equipamento".
- Objetivos e Marcos (cap. 8): seção recolhível na barra lateral (`Goals.render`, js/goals.js). `profile.goals = [{ id, name, reward, done, marks: [{ done, note }] ×3 }]` e `profile.metalGoalMarks[árvore]` (marcos dos objetivos Metalnascidos; com os 3, "Concluir e treinar o poder" desbloqueia a raiz da Arte). Na Ficha Temática o quadro "Objetivos" da pág. 2 lista os objetivos com losangos, e o cartão Metalnascido mostra os marcos. A ficha pdf-lib (`export.js`, `drawGoalsAndSpikes`) também lista "Objetivos e Marcos" e "Estacas Hemalúrgicas" na página de descrições. Status das árvores metálicas e texto do efeito de cada estaca ficam em `CosData.metalTreeStatus` e `CosData.spikeEffectLabel`, usados pelas duas fichas.
- Backup dos personagens (`saves.js`): "Baixar backup de todos" (`exportAllSaves`, JSON `cosmere-builder-personagens`) e "Restaurar backup" (`importSavesFile`: mescla, pula o que já existe igual, troca o id em colisão, respeita `MAX_SAVES`). Lembrete (`showBackupReminder`, `#backup-reminder`) 4 s após abrir quando há save mais novo que o último backup e este tem 7+ dias (ou nunca houve e o save mais antigo tem 1+ dia); "Depois" adia 3 dias. Chaves `cosmere_last_backup` e `cosmere_backup_snooze`.
- **Dados pessoais da marca d'água** (nome, e-mail e CPF de quem comprou o livro): `PdfExtractor.scrubPersonal` apaga CPF em vários formatos (com/sem "CPF", partido por quebra de linha ou marca de coluna, 11 dígitos), e-mail e a linha "Licenciado para/Licensed to"; `learnOwners` pega o nome composto da própria marca d'água para apagá-lo onde aparecer solto (só em memória). Roda no texto bruto do PDF, de novo nas descrições/básicas antes de gravar, nos livros já guardados ao abrir (`readStore`, uma vez por versão: `PRIVACY_V`, subir ao mudar as regras) e como última barreira nas duas fichas (`safeText` na temática, `_cleanDescription` no pdf-lib). Teste: `tests/privacy.spec.js` (dados inventados).
- Backup pessoal (`exportBackup`/`importBackup`, JSON `cosmere-builder-descricoes`) leva as descrições a outro aparelho sem o PDF. **Nunca** versionar/publicar descrições dos livros nem gerar traduções delas: o texto é da Dragonsteel/Brotherwise; o repositório guarda só estrutura (nomes, pré-requisitos).
- Tradução automática (`translateBook`): o botão "Traduzir" num livro em inglês usa a Translator API do navegador (no aparelho, en→pt) e grava `<livro>-pt-auto` no localStorage; o glossário troca termos do jogo pelos nomes do site antes de traduzir. Ordem de aplicação: en → pt-auto → pt oficial; o original fica em `skill.descriptionOriginal` (modal mostra "ver original").

### Fluxo de Dados

```
JSON files (data/) → CosData.loadSkills() → CosData.SKILLS
                                           ↓
App (state) ← interação do usuário → SkillRenderer (3D view)
     ↓
localStorage (save/load)  |  PDF export (pdf-lib)  |  JSON export
```

---

## Sistema de Jogo (Mecânicas Implementadas)

### Progressão de Nível
- Níveis 1–30, divididos em 5 Patamares (Tiers)
- **Nível 1:** 12 pontos de atributo, 5 ranks de perícia, 1 talento + bônus de ancestralidade
- **Níveis 2–20:** pontos de atributo em níveis específicos, 2 ranks/nível, 1 talento/nível
- **Níveis 21–30:** apenas +1 HP por nível (sem novos pontos)

### Atributos (6)
`FOR`, `VEL`, `INT`, `VON`, `CON`, `PRE`
Cada par define uma Defesa: Física, Cognitiva, Espiritual (base 10 + atributos)

### Perícias (18 mundanas + 10 Surges Radiantes)
Limitadas por rank máximo conforme patamar (rank 2→3→4→5)

### Classes e Subclasses
- 6 classes mundanas, cada uma com 3 subclasses
- 9 Ordens Radiantes (Corredor dos Ventos, Rompe-Céu, Pulverizador, etc.)
- Ancestralidades: Humano (+1 talento nível 1) e Cantor

---

## Dados JSON — Estrutura Esperada

### `br_skills.json` (talentos mundanos)
```json
[
  {
    "id": 1,
    "name": "Nome do Talento",
    "cls": "Guerreiro",
    "sub": "Duelista",
    "rank": 1,
    "deps": ["Nome do Talento Pai"],
    "desc": "Descrição curta"
  }
]
```

### `br_radiant_paths.json` (talentos radiantes)
```json
[
  {
    "id": 1,
    "name": "Nome do Talento",
    "cls": "Corredor dos Ventos",
    "sub": "-",
    "rank": 0,
    "deps": [],
    "desc": "Descrição"
  }
]
```
> `rank: 0` = nó raiz da árvore. `deps` = lista de nomes dos pré-requisitos, e **basta um deles** (OU): talentos de interseção como Extinguir (Toque Delicado ou Dois Passos à Frente) podem até se pedir mutuamente como alternativa. O modal mostra "um destes: A ou B" e o Planejamento segue o caminho mais curto. Ao mexer em `deps`, conferir a linha "Pré-requisitos" do livro e usar o nome do talento no site (o teste em `mechanics.spec.js` falha se algum pré-requisito não existir na árvore).

---

## Convenções de Código

- **Módulos como IIFEs** retornando objetos públicos — não usar ES Modules (`import`/`export`) para manter compatibilidade com servidor simples sem bundler
- **Sem framework** — vanilla JS, HTML, CSS puro
- **Sem build step** — editar os arquivos diretamente
- **Dados em pt-BR** — nomes de classes, habilidades e UI sempre em português
- **IDs numéricos únicos** por domínio (mundano vs radiante com offset `+10000`)

---

## Dependências Externas

| Dependência | Versão | Como é carregada |
|---|---|---|
| Three.js | r152 | CDN (`jsdelivr`) |
| pdf-lib | 1.17.1 | CDN (`jsdelivr`); também listado no `package.json` |
| @playwright/test | ^1.65 | `devDependencies` (só testes) |

> `npm install` só é preciso para rodar os testes.
> Three.js é via CDN — não alterar a versão sem testar (clearcoat requer r152+).

## Testes

```bash
npm install                         # uma vez
npx playwright install chromium     # uma vez
npm test                            # Playwright (Chromium headless)
```

- `tests/smoke.spec.js`: abertura sem erros, celular (375×812), seção Objetivos recolhida, estacas (efeitos, lugar na árvore, zoom não muda o tamanho), ficha pdf-lib, Ficha Temática, Tabela Metálica → cravar estaca → marcos, backup de todos e lembrete.
- `tests/features.spec.js`: modo teste, desfazer/refazer, busca, planejamento (inclui o botão do modal), comparação, o service worker e Histórico/Propósito/Obstáculo/Equipamento (`SHEET_SHOT=<png>` salva a pág. 2 da Ficha Temática).
- `tests/privacy.spec.js`: a marca d'água do livro (CPF, e-mail, nome) não chega ao localStorage nem às fichas (inclui backup de descrições antigo importado).
- `tests/mechanics.spec.js`: contas da ficha, especialidades, armas e armaduras, subir de nível guiado, remoção em cascata, Primeiro Ideal, efeito de desbloqueio, prévia da Ficha Temática, gaveta do celular e recorte do retrato.
- Um navegador por vez (`workers: 1`) e service worker bloqueado (`serviceWorkers: 'block'`), exceto no teste do offline: o WebGL por software e o cache do SW deixam a suíte lenta e instável em paralelo.
- `tests/helpers.js`: `openApp` (localStorage limpo, espera `SavesManager.isReady()`), `loadCharacter(page, 'brumoso' | 'novo' | 'radiante')` com personagens **sintéticos** (não usar personagens prontos de aventuras publicadas) e `captureDownload`.
- `tests/server.py`: servidor estático com fila de conexões maior (o `http.server` padrão recusa conexões no Windows quando o site pede muitos SVGs de uma vez). Porta 8099.
- CI: `.github/workflows/testes.yml` roda `npm test` em todo PR e em push na `main`; o relatório sobe como artefato quando falha.
- Os testes não usam os PDFs dos livros (nada de descrições no CI).

---

## Funcionalidades Atuais

- [x] Visualização 3D interativa das árvores de habilidades
- [x] Sidebar com gerenciamento de personagem (nome, ancestralidade, nível)
- [x] Distribuição de pontos de atributo com validação
- [x] Distribuição de ranks de perícia com limites por patamar
- [x] Desbloqueio de talentos com verificação de pré-requisitos
- [x] Ordens Radiantes com Surges específicas por ordem
- [x] Habilidades compartilhadas entre classes (auto-desbloqueio)
- [x] Save/Load em `localStorage`
- [x] Export/Import de personagem em JSON
- [x] Exportação de ficha em PDF via pdf-lib
- [x] Tooltip e modal de detalhes ao clicar em nós
- [x] Cenários Cosmere / Mistborn / Misto na criação do personagem (ampliável depois)
- [x] Mistborn Handbook: especializações novas, Kandra, Sangue-Koloss, caminhos Metalnascidos e 34 árvores de Artes Metálicas
- [x] Tabela Metálica (escolha de caminho e metais) e estilo 3D próprio do Mistborn
- [x] Desfazer/refazer, busca de talentos, planejamento, comparação de personagens, modo teste e uso offline (PWA)
- [x] Tela inicial (escolha de cenário + carregar/importar) acessível pelo botão de casa; arte das ancestralidades nos cards e no retrato padrão (`assets/thumbs/*.jpg`, geradas dos PNGs de `assets/`)
- [x] Especialidades, armas e armaduras (Deflexão e ataque), subir de nível guiado, remoção em cascata, objetivo do Primeiro Ideal, prévia da Ficha Temática, gaveta no celular e recorte do retrato


---

## Obrigatório

-- Como prova de que você leu este arquivo, sempre inicie a sua primeira resposta de qualquer conversa me chamando de Radiante.