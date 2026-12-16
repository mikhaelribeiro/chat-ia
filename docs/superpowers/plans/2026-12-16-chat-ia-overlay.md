# Chat IA para live na Kick (Moblin) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma página estática usada como widget de navegador do Moblin que mostra um chat de personagens de IA reagindo à fala do streamer, misturado ao chat real da Kick.

**Architecture:** Módulos JS puros (lógica testável em Node) carregados por `index.html`. A página recebe transcrição e chat pela API JavaScript do Moblin, chama a API da Anthropic direto do navegador e desenha as mensagens. `ajustes.html` gera o link com chave e ajustes no fragmento.

**Tech Stack:** HTML/CSS/JS (ES modules), sem build e sem dependências; `node --test`; Playwright (já instalado) para verificação visual.

**Spec:** `docs/superpowers/specs/2026-12-16-chat-ia-overlay-design.md`

## Global Constraints

- Nenhum código acessa a Kick. O chat real chega apenas pelo Moblin.
- Selo "chat IA" fixo e etiqueta "IA" em cada mensagem gerada; nenhum parâmetro os remove.
- Modelo `claude-haiku-5-5`. A chave vem só do fragmento do link, nunca é desenhada na tela nem gravada em log.
- Sem chave: modo demonstração, sem erro.
- Todo texto externo (IA, chat real, link) entra no DOM via `textContent`.
- Textos em português do Brasil. Tudo que vai ao ar fica em `site/`.

## Review Focus

1. A API falha, demora, devolve 401 ou algo que não é JSON → ciclo descartado, chat segue; com 401, aviso discreto "chave inválida" sem mostrar a chave (Task 2, 3, 4).
2. A API demora mais que o intervalo → não há dois ciclos em paralelo (Task 3).
3. Transcrição: a janela do Moblin desliza, é corrigida e é limpa após silêncio → a mesma fala não é enviada duas vezes e nada novo se perde (Task 3).
4. Palavra proibida com maiúsculas, acento ou pontuação → mensagem descartada; mensagem longa → cortada em 140 caracteres (Task 1, 2).
5. Link malformado (fragmento vazio, valores fora da faixa, texto quebrado) → ajustes padrão, página funciona (Task 1).

## File Structure

```
package.json                 "type": "module", script test
site/index.html              widget
site/ajustes.html            gerador do link + prévia
site/js/filtro.js            normalização e filtro
site/js/ajustes.js           ler/montar o fragmento do link
site/js/personagens.js       lista de personagens e frases do modo demo
site/js/gerador.js           prompt, chamada à IA, validação, modo demo
site/js/transcricao.js       extrai fala nova da janela do Moblin
site/js/motor.js             ciclo, espaçamento, histórico
test/*.test.js
README.md
```

---

### Task 1: Filtro, ajustes e personagens

**Files:** Create `package.json`, `.gitignore`, `site/js/filtro.js`, `site/js/ajustes.js`, `site/js/personagens.js`; Test `test/filtro.test.js`, `test/ajustes.test.js`

**Interfaces — Produces:**
- `normalizar(texto): string`; `passaNoFiltro(texto, proibidas: string[]): boolean`
- `Ajustes = { chave: string, velocidade: 1..5, zoeira: 1..5, proibidas: string[], assuntos: string[], chatReal: boolean }`
- `AJUSTES_PADRAO` = `{ chave: '', velocidade: 3, zoeira: 3, proibidas: [], assuntos: [], chatReal: true }`
- `lerAjustes(fragmento: string): Ajustes`; `montarFragmento(ajustes): string` (parâmetros `k, v, z, p, a, r` em formato de query, listas separadas por vírgula)
- `PERSONAGENS: { nick, cor, estilo }[]` (10); `FRASES_DEMO: string[]`

- [ ] **Step 1: Escrever os testes que falham**

```js
// filtro
assert.equal(normalizar('AÇÃO'), 'acao');
assert.equal(passaNoFiltro('que PalavrÃo!!', ['palavrao']), false);
assert.equal(passaNoFiltro('classe boa', ['asse']), true);      // palavra inteira
assert.equal(passaNoFiltro('oi', ['', '  ']), true);
// ajustes
assert.deepEqual(lerAjustes(''), AJUSTES_PADRAO);
assert.deepEqual(lerAjustes('#' + montarFragmento(x)), x);       // ida e volta, com acento e vírgula nas listas tratados
assert.equal(lerAjustes('#v=99&z=-3').velocidade, 5);            // limita a 1..5
assert.equal(lerAjustes('#v=abc').velocidade, 3);
assert.deepEqual(lerAjustes('#%E0%A4%A'), AJUSTES_PADRAO);       // fragmento quebrado
assert.equal(PERSONAGENS.length, 10);                            // nicks únicos
```

- [ ] **Step 2: Rodar `npm test`** — esperado: FAIL.
- [ ] **Step 3: Implementar os três módulos.** Personagens originais: o zoeiro, o fã, o que pergunta tudo, o backseat, o atrasado, o técnico, o do emote, o nostálgico, o cético, o hypado; cores legíveis sobre vídeo.
- [ ] **Step 4: Rodar `npm test`** — esperado: PASS. Commit.

### Task 2: Gerador

**Files:** Create `site/js/gerador.js`; Test `test/gerador.test.js`

**Interfaces:**
- Consumes: `passaNoFiltro`, `PERSONAGENS`, `FRASES_DEMO`, `Ajustes`.
- Produces: `Mensagem = { nick, cor, texto, ia: true }`;
  `montarPrompt({ fala, historico, ajustes, ocioso }): { system, user }`;
  `validarResposta(texto, ajustes): Mensagem[]`;
  `criarGerador({ chave, buscar = fetch }): { gerar({ fala, historico, ajustes, ocioso }): Promise<Mensagem[]> }` — lança `ErroDeChave` em 401/403, devolve `[]` nas demais falhas;
  `criarGeradorDemo(): { gerar }`.

- [ ] **Step 1: Escrever os testes que falham**, um `test()` por linha:

```js
// validarResposta: JSON válido → mensagem com a cor do personagem e ia: true
// nick desconhecido → descartada; palavra proibida → descartada
// 300 caracteres → cortada em 140; mais de 4 itens → 4
// 'não é json', '{}', '' → []; JSON dentro de ```json … ``` → aceito
// montarPrompt: system tem todos os nicks, o nível de zoeira e cada assunto proibido;
//   user tem a fala e o histórico; ocioso pede exatamente 1 mensagem
// criarGerador: buscar falso recebe URL https://api.anthropic.com/v1/messages,
//   cabeçalho x-api-key com a chave e corpo com model 'claude-haiku-5-5'
// buscar que rejeita, que responde 500, ou que passa de 10 s → gerar resolve []
// buscar que responde 401 → gerar rejeita com ErroDeChave
// criarGeradorDemo: 1 a 4 mensagens com nicks válidos
```

- [ ] **Step 2: Rodar `npm test`** — esperado: FAIL.
- [ ] **Step 3: Implementar.** Antes, ler a skill `claude-api` para os cabeçalhos exatos de chamada direta do navegador. System: português do Brasil, gírias de chat de live, 1 a 4 mensagens de até 140 caracteres, só os nicks listados, não repetir o histórico, responder apenas com array JSON `[{nick, texto}]`. `max_tokens: 400`.
- [ ] **Step 4: Rodar `npm test`** — esperado: PASS. Commit.

### Task 3: Transcrição e motor

**Files:** Create `site/js/transcricao.js`, `site/js/motor.js`; Test `test/transcricao.test.js`, `test/motor.test.js`

**Interfaces:**
- Produces: `criarTranscricao(): { receber(position: number, text: string), limpar(), tomarNovo(): string }` — `tomarNovo` devolve o texto ainda não consumido (no máximo os últimos 600 caracteres) e marca como consumido;
  `criarMotor({ gerador, transcricao, ajustes, aoEmitir(msg), aoErroDeChave() }): { registrarReal(msg), ciclo(): Promise<void>, iniciar(), parar() }`.
  Intervalos por velocidade 1..5: `20, 14, 10, 7, 4` s. Ociosa: uma a cada 45 s sem fala nova. Espaçamento entre mensagens do ciclo: 0,6 a 2,5 s. Histórico: últimas 15 (IA e reais).

- [ ] **Step 1: Ler em `Moblin/` do repositório `eerimoq/moblin`** quem chama `sendSpeechToText` e `sendSpeechToTextClear`, e anotar no topo de `transcricao.js`: se `position` continua ou zera após a limpeza e se o texto da janela pode ser reescrito.
- [ ] **Step 2: Escrever os testes que falham**

```js
// transcricao
// receber(0,'oi chat') → tomarNovo() 'oi chat'; de novo → ''
// receber(0,'oi chat tudo bem') depois de consumir 'oi chat' → ' tudo bem' (aparado)
// janela deslizou: receber(10, texto) com consumido em 14 → só o que passa do 14
// limpar() e nova fala (conforme o comportamento anotado no Step 1) → a nova fala sai inteira, sem repetir a antiga
// texto de 2000 caracteres → tomarNovo devolve os últimos 600
// motor (gerador falso, mock timers)
// fala nova + ciclo → gerador recebe a fala; aoEmitir por mensagem, espaçadas e em ordem
// sem fala nova antes de 45 s → gerador não é chamado; depois de 45 s → ocioso: true
// ciclo durante outro ciclo → 1 chamada só
// gerador devolve [] ou rejeita com erro comum → não lança, próximo ciclo funciona
// ErroDeChave → aoErroDeChave chamado e o motor para de chamar o gerador
// registrarReal entra no histórico passado ao gerador; histórico ≤ 15
```

- [ ] **Step 3: Rodar `npm test`** — esperado: FAIL.
- [ ] **Step 4: Implementar os dois módulos.**
- [ ] **Step 5: Rodar `npm test`** — esperado: PASS. Commit.

### Task 4: Widget

**Files:** Create `site/index.html`

**Interfaces — Consumes:** tudo acima; API do Moblin: `moblin.subscribe({ speechToText: {} })`, `moblin.subscribe({ chat: {} })`, `moblin.onmessage` com `speechToText { position, text }`, `speechToTextClear`, `chat.message { user, segments[] }`.

- [ ] **Step 1: Implementar.** Fundo transparente; mensagens entram por baixo, no máximo 25 no DOM; nick colorido, texto branco com contorno; etiqueta "IA" em cada mensagem gerada; selo "chat IA" fixo; mensagens reais (se `chatReal`) sem etiqueta, texto montado dos `segments` que têm `text`. Sem `window.moblin`: modo de teste com caixa de texto que alimenta a transcrição. `ErroDeChave` → aviso pequeno "chave inválida". Animações leves (o widget roda a poucos quadros por segundo).
- [ ] **Step 2: Verificar com Playwright** servindo `site/` localmente: (a) sem chave, modo demo mostra mensagens, selo e etiquetas; (b) com um `moblin` simulado injetado antes da página, enviar `speechToText` e `chat` e conferir que a fala chega ao gerador (requisição interceptada e respondida pelo teste) e que a mensagem real aparece sem etiqueta; (c) resposta 401 mostra o aviso e a chave não aparece no texto da página. Guardar uma captura de tela.
- [ ] **Step 3: Commit.**

### Task 5: Página de ajustes e instruções

**Files:** Create `site/ajustes.html`, `README.md`

- [ ] **Step 1: Implementar `ajustes.html`.** Campos de `Ajustes`; campo da chave do tipo senha; link gerado com botão copiar; prévia em `iframe` do widget em modo de teste; aviso: não mostrar as configurações do Moblin na live e usar chave com limite de gasto baixo.
- [ ] **Step 2: Verificar com Playwright:** preencher o formulário gera um link que `lerAjustes` devolve igual; a prévia mostra mensagens.
- [ ] **Step 3: Escrever `README.md`** em português: publicar a pasta `site/` num serviço de páginas estáticas com HTTPS (domínio próprio opcional); criar a chave da API com limite; abrir `ajustes.html`, copiar o link; no Moblin, criar widget de navegador com o link, ligar "Moblin access" e "Speech to text", escolher o idioma da transcrição, posicionar na cena; como editar personagens; o que foi e o que não foi testado no Moblin.
- [ ] **Step 4: Rodar `npm test`** — esperado: PASS. Commit.
