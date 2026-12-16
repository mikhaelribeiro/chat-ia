# Chat IA para live na Kick — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um overlay de chat para o OBS com personagens de IA que reagem à fala do streamer, controlado por um painel local.

**Architecture:** Um servidor Node local serve duas páginas e as conecta por WebSocket. O painel (Chrome) transcreve o microfone e envia a fala; o servidor gera mensagens pela API da Anthropic, filtra e as envia espaçadas ao overlay (fonte de navegador do OBS).

**Tech Stack:** Node 22 (ESM, `node --test`), `ws`, `@anthropic-ai/sdk`, HTML/JS puro sem build.

**Spec:** `docs/superpowers/specs/2026-12-16-chat-ia-overlay-design.md`

## Global Constraints

- Nenhum código acessa a Kick (nem API, nem chat, nem contas).
- O overlay sempre mostra o selo "chat IA"; não existe opção para escondê-lo.
- Modelo: `claude-haiku-5-5`. Chave em `.env` como `ANTHROPIC_API_KEY`; `.env` fica no `.gitignore`.
- Sem chave, o servidor roda em modo demonstração (mensagens prontas), sem erro.
- Textos de interface e mensagens em português do Brasil.
- Porta padrão `3777`, alterável por `PORT`.
- Texto vindo da IA ou do painel entra no DOM só via `textContent`.

## Review Focus

1. A API falha, demora ou devolve algo que não é JSON válido → o ciclo é descartado, o servidor segue rodando e o próximo ciclo tenta de novo (Task 2 e 3).
2. A API demora mais que o intervalo → não começa um segundo ciclo em paralelo (Task 3).
3. Palavra proibida com maiúsculas, acento diferente ou dentro de pontuação ("Palavrão!!") → mensagem descartada (Task 1).
4. Mensagem longa ou com HTML → cortada em 140 caracteres e exibida como texto puro (Task 2 e 4).
5. O servidor reinicia ou o reconhecimento de fala para sozinho → overlay e painel reconectam, o reconhecimento reinicia (Task 4 e 5).

## File Structure

```
package.json            scripts: start, test
.env.example  .gitignore  README.md
personagens.json        lista de personagens
src/filtro.js           normalização e filtro de palavras
src/gerador.js          prompt, chamada à IA, validação da resposta, modo demo
src/motor.js            estado, ciclo, espaçamento, config persistida
src/servidor.js         HTTP estático + WebSocket + ligação com o motor
public/overlay.html     chat para o OBS
public/painel.html      controles + reconhecimento de fala
test/*.test.js
```

---

### Task 1: Projeto, personagens e filtro

**Files:**
- Create: `package.json`, `.gitignore`, `.env.example`, `personagens.json`, `src/filtro.js`
- Test: `test/filtro.test.js`

**Interfaces:**
- Produces: `normalizar(texto: string): string` (minúsculas, sem acentos);
  `passaNoFiltro(texto: string, proibidas: string[]): boolean`;
  `personagens.json` = array de `{ nick: string, cor: string, estilo: string }`.

- [ ] **Step 1: Criar `package.json`** com `"type": "module"`, scripts `start: node src/servidor.js` e `test: node --test`, dependências `ws` e `@anthropic-ai/sdk`; rodar `npm install`. `.gitignore`: `node_modules`, `.env`, `config.local.json`. `.env.example`: `ANTHROPIC_API_KEY=` e `PORT=3777`.

- [ ] **Step 2: Escrever o teste que falha**

```js
import test from 'node:test'; import assert from 'node:assert/strict';
import { normalizar, passaNoFiltro } from '../src/filtro.js';
test('normaliza acento e caixa', () => assert.equal(normalizar('AÇÃO'), 'acao'));
test('bloqueia com caixa, acento e pontuação', () => {
  assert.equal(passaNoFiltro('que PalavrÃo!!', ['palavrao']), false);
});
test('não bloqueia pedaço de outra palavra', () => {
  assert.equal(passaNoFiltro('classe boa', ['asse']), true);
});
test('lista vazia e entradas em branco passam', () => {
  assert.equal(passaNoFiltro('oi', ['', '  ']), true);
});
```

- [ ] **Step 3: Rodar `npm test`** — esperado: FAIL (módulo não existe).
- [ ] **Step 4: Implementar `src/filtro.js`.** Comparação por palavra inteira após normalizar e trocar pontuação por espaço; termos com mais de uma palavra casam como frase.
- [ ] **Step 5: Criar `personagens.json`** com 10 personagens originais (o zoeiro, o fã, o que pergunta tudo, o backseat, o atrasado, o técnico, o do emote, o nostálgico, o cético, o hypado), cada um com cor legível em fundo escuro e `estilo` de uma frase.
- [ ] **Step 6: Rodar `npm test`** — esperado: PASS. Commit.

### Task 2: Gerador de mensagens

**Files:**
- Create: `src/gerador.js`
- Test: `test/gerador.test.js`

**Interfaces:**
- Consumes: `passaNoFiltro`, `personagens.json`.
- Produces:
  `montarPrompt({ personagens, fala, historico, config }): { system: string, user: string }`;
  `validarResposta(texto: string, personagens, config): Mensagem[]` onde `Mensagem = { nick, cor, texto }`;
  `criarGerador({ cliente, personagens }): { gerar({ fala, historico, config, ocioso }): Promise<Mensagem[]> }`;
  `criarGeradorDemo({ personagens }): { gerar(...) }` (mesma forma, frases prontas);
  `Config = { velocidade: 1..5, zoeira: 1..5, pausado: boolean, proibidas: string[], assuntosProibidos: string[] }`.

- [ ] **Step 1: Escrever os testes que falham**

```js
// validarResposta
// - JSON '[{"nick":"<nick válido>","texto":"kkkk"}]' → 1 mensagem com a cor do personagem
// - nick desconhecido → descartada
// - texto com palavra de config.proibidas → descartada
// - texto com 300 caracteres → cortado em 140
// - mais de 4 itens → só os 4 primeiros
// - 'não é json', '{}', '' → []
// - JSON dentro de cerca ```json … ``` → aceito
// montarPrompt
// - system contém todos os nicks, o nível de zoeira e cada item de assuntosProibidos
// - user contém a fala e as últimas mensagens do historico
// criarGerador
// - cliente falso cujo messages.create rejeita → gerar() resolve []
// - cliente falso é chamado com model 'claude-haiku-5-5'
// criarGeradorDemo
// - gerar() devolve de 1 a 4 mensagens com nicks válidos
```

Escrever cada linha acima como um `test()` com `assert` nos valores exatos.

- [ ] **Step 2: Rodar `npm test`** — esperado: FAIL.
- [ ] **Step 3: Implementar `src/gerador.js`.** O system pede: português do Brasil, gírias de chat de live, de 1 a 4 mensagens de até 140 caracteres, só os nicks listados, sem repetir o histórico, responder apenas com um array JSON `[{nick, texto}]`. `ocioso: true` pede exatamente 1 mensagem genérica. Chamada: `cliente.messages.create({ model: 'claude-haiku-5-5', max_tokens: 400, system, messages })`, com tempo limite de 10 s. Ler a skill `claude-api` antes de escrever a chamada.
- [ ] **Step 4: Rodar `npm test`** — esperado: PASS. Commit.

### Task 3: Motor (estado e ciclo)

**Files:**
- Create: `src/motor.js`
- Test: `test/motor.test.js`

**Interfaces:**
- Consumes: `gerador.gerar`, `Config`, `Mensagem`.
- Produces: `criarMotor({ gerador, aoEmitir(msg: Mensagem), arquivoConfig?: string, relogio? })` devolvendo
  `{ registrarFala(texto), config(): Config, atualizarConfig(parcial): Config, ciclo(): Promise<void>, iniciar(), parar() }`.
  Intervalo do ciclo por velocidade 1..5: `20, 14, 10, 7, 4` segundos. Ociosa: no máximo uma a cada 45 s sem fala nova.

- [ ] **Step 1: Escrever os testes que falham** (gerador falso, relógio via `node:test` mock timers)

```js
// - registrarFala + ciclo() → gerador recebe a fala; aoEmitir é chamado para cada mensagem
// - mensagens de um ciclo saem espaçadas (não no mesmo tick), em ordem
// - ciclo() sem fala nova e antes de 45 s → gerador não é chamado
// - sem fala nova após 45 s → gerar chamado com ocioso: true
// - config.pausado → ciclo() não chama o gerador
// - ciclo() chamado enquanto o anterior não resolveu → gerador chamado 1 vez só
// - gerador que rejeita → ciclo() não lança e o próximo ciclo funciona
// - fala usada some do buffer; buffer guarda no máximo os últimos 600 caracteres
// - historico passado ao gerador tem no máximo 15 mensagens
// - atualizarConfig limita velocidade e zoeira a 1..5 e grava em arquivoConfig; novo motor lê o arquivo
// - arquivoConfig corrompido → config padrão, sem lançar
```

- [ ] **Step 2: Rodar `npm test`** — esperado: FAIL.
- [ ] **Step 3: Implementar `src/motor.js`.** Config padrão: `{ velocidade: 3, zoeira: 3, pausado: false, proibidas: [], assuntosProibidos: [] }`. Espaçamento entre mensagens do mesmo ciclo: aleatório entre 0,6 e 2,5 s.
- [ ] **Step 4: Rodar `npm test`** — esperado: PASS. Commit.

### Task 4: Servidor e overlay

**Files:**
- Create: `src/servidor.js`, `public/overlay.html`
- Test: `test/servidor.test.js`

**Interfaces:**
- Consumes: `criarMotor`, `criarGerador`, `criarGeradorDemo`.
- Produces: `iniciarServidor({ porta, gerador, arquivoConfig }): Promise<{ porta, fechar() }>`.
  Rotas: `/overlay`, `/painel`, `/` redireciona para `/painel`.
  WebSocket em `/ws?papel=overlay|painel`. Servidor → cliente: `{ tipo: 'msg', nick, cor, texto }`, `{ tipo: 'config', config, modo: 'ia' | 'demo' }`. Painel → servidor: `{ tipo: 'fala', texto }`, `{ tipo: 'config', parcial }`.

- [ ] **Step 1: Escrever os testes que falham** (porta 0, gerador falso, cliente `ws`)

```js
// - GET /overlay e /painel respondem 200 text/html; caminho com '..' responde 404
// - painel envia {tipo:'fala'} → após o ciclo, overlay E painel recebem {tipo:'msg'}
// - ao conectar, o painel recebe {tipo:'config'} com o modo
// - painel envia {tipo:'config', parcial:{pausado:true}} → todos os painéis recebem a config nova
// - frame que não é JSON, ou 'fala' com texto não-string / acima de 2000 caracteres → ignorado, conexão segue aberta
// - mensagem {tipo:'fala'} vinda de papel=overlay → ignorada
```

- [ ] **Step 2: Rodar `npm test`** — esperado: FAIL.
- [ ] **Step 3: Implementar `src/servidor.js`.** Escuta só em `127.0.0.1`. Executado direto, lê `.env` (`process.loadEnvFile` se o arquivo existir), escolhe gerador real ou demo e imprime os dois endereços e o modo.
- [ ] **Step 4: Implementar `public/overlay.html`.** Fundo transparente, mensagens entram por baixo com animação curta, no máximo 30 no DOM, nick na cor do personagem, texto branco com contorno para leitura sobre o jogo, selo fixo "chat IA" no topo. Reconecta o WebSocket a cada 2 s se cair.
- [ ] **Step 5: Rodar `npm test`** — esperado: PASS. Abrir `/overlay` com Playwright em modo demo e conferir por captura de tela que mensagens e selo aparecem. Commit.

### Task 5: Painel e instruções

**Files:**
- Create: `public/painel.html`, `README.md`

**Interfaces:**
- Consumes: protocolo WebSocket da Task 4.

- [ ] **Step 1: Implementar `public/painel.html`.** Botão ligar/desligar microfone (`webkitSpeechRecognition`, `lang: 'pt-BR'`, `continuous`, só resultados finais são enviados; no `onend` reinicia se estiver ligado); aviso claro se o navegador não tiver reconhecimento de fala; transcrição recente; caixa "contexto manual" que envia como fala; controles de velocidade e zoeira (1 a 5), pausar, palavras proibidas e assuntos proibidos (um por linha); indicador do modo (IA ou demonstração) e da conexão; prévia das mensagens. Reconecta a cada 2 s.
- [ ] **Step 2: Verificar com Playwright:** digitar no contexto manual faz mensagens aparecerem no overlay; mover controles altera a config recebida por um segundo painel; pausar interrompe as mensagens.
- [ ] **Step 3: Escrever `README.md`** em português: instalar, criar `.env`, `npm start`, adicionar `http://localhost:3777/overlay` como fonte de navegador no OBS (largura 400, altura 600), abrir o painel no Chrome ou Edge, editar `personagens.json`, e a nota de que o selo "chat IA" é fixo.
- [ ] **Step 4: Rodar `npm test`** — esperado: PASS. Commit.
