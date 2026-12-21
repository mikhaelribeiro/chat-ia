// Verificação no navegador (Playwright): simula o Moblin e a API da Anthropic.
// Uso: node verificacao/navegador.mjs   (com `python3 -m http.server 8765 -d site` rodando)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE ?? 'http://localhost:8765';
const CHAVE = 'sk-ant-chave-de-teste-123';
const falhas = [];
const conferir = (ok, nome) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome); };

const moblinFalso = () => {
  globalThis.__assinaturas = [];
  globalThis.moblin = {
    onmessage: null,
    subscribe(topico) { globalThis.__assinaturas.push(topico); },
    log() {},
  };
};
const itens = (page) => page.$$eval('#lista li', (lis) => lis.map((li) => ({
  texto: li.textContent, ia: !!li.querySelector('.etiqueta'), real: li.classList.contains('real'),
})));

const navegador = await chromium.launch();

// (a) sem chave: modo demonstração
{
  const page = await navegador.newPage({ viewport: { width: 420, height: 640 } });
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await page.goto(`${BASE}/index.html#v=5`);
  await page.waitForSelector('#lista li', { timeout: 15000 });
  const lista = await itens(page);
  conferir(lista.length >= 1 && lista.every((i) => i.ia), 'demo: mensagens aparecem com etiqueta IA');
  conferir((await page.textContent('#selo')).trim().length > 0, 'demo: selo com texto');
  conferir(await page.isVisible('#selo'), 'demo: selo está na tela');
  conferir((await page.textContent('#aviso')).includes('demonstração'), 'demo: aviso de modo demonstração');
  conferir(await page.isVisible('#teste'), 'fora do Moblin: caixa de teste visível');
  conferir(erros.length === 0, `demo: sem erros no console ${erros.join(' | ')}`);
  await page.close();
}

// (b) com Moblin simulado e API interceptada
{
  const page = await navegador.newPage({ viewport: { width: 420, height: 640 } });
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.addInitScript(moblinFalso);
  const pedidos = [];
  await page.route('https://web.kick.com/**', (rota) => rota.fulfill({ status: 404 }));
  await page.route('https://chat-ia.kelmikhaelshumakara.workers.dev/**', (rota) => rota.fulfill({ status: 404 }));   // live fora do ar: pedido só com texto
  await page.route('https://api.anthropic.com/**', async (rota) => {
    const req = rota.request();
    pedidos.push({ cabecalhos: req.headers(), corpo: JSON.parse(req.postData()) });
    await rota.fulfill({
      status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify([
        { nick: 'zezinho', texto: 'lotado e tu foi mesmo assim kkkk' },
        { nick: 'rafamoura', texto: 'qual praia é essa?' },
        { nick: 'invasor', texto: '<img src=x onerror=alert(1)>' },
        { nick: 'juju', texto: '<b>PRAIA</b> DEMAIS' },
      ]) }] }),
    });
  });
  await page.goto(`${BASE}/index.html#k=${CHAVE}&v=5&z=4`);
  await page.waitForFunction(() => globalThis.moblin.onmessage !== null);
  const assinaturas = await page.evaluate(() => globalThis.__assinaturas);
  conferir(JSON.stringify(assinaturas) === JSON.stringify([{ speechToText: {} }, { chat: {} }]), 'moblin: assina fala e chat');
  conferir(!(await page.isVisible('#teste')), 'no Moblin: caixa de teste escondida');
  conferir(await page.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)'), 'no Moblin: fundo transparente');

  await page.evaluate(() => {
    moblin.onmessage({ chat: { message: { user: 'joao_real', segments: [{ id: 0, text: 'salve ' }, { id: 1, url: {} }, { id: 2, text: '<i>galera</i>' }] } } });
    moblin.onmessage({ speechToText: { position: 0, text: 'gente acabei de chegar na praia' } });
    moblin.onmessage({ speechToText: { position: 0, text: 'gente acabei de chegar na praia e tá lotado' } });
  });
  await page.waitForFunction(() => document.querySelectorAll('#lista li').length >= 4, null, { timeout: 20000 });
  const lista = await itens(page);
  conferir(lista[0].real && !lista[0].ia && lista[0].texto === 'joao_real: salve i galera /i', 'mensagem real aparece sem etiqueta, sem < e >');
  conferir(lista.slice(1).every((i) => i.ia), 'mensagens geradas têm etiqueta IA');
  conferir(!lista.some((i) => i.texto.includes('invasor')), 'nick fora da lista é descartado');
  conferir(await page.evaluate(() => document.querySelectorAll('#lista img, #lista b, #lista i').length === 0), 'HTML vindo de fora não vira elemento');
  conferir(pedidos.length === 1, `uma chamada à API (${pedidos.length})`);
  const p = pedidos[0];
  conferir(p.cabecalhos['x-api-key'] === CHAVE, 'API: chave no cabeçalho');
  conferir(p.cabecalhos['anthropic-dangerous-direct-browser-access'] === 'true', 'API: cabeçalho de acesso direto');
  conferir(p.corpo.model === 'claude-haiku-5-5', 'API: modelo');
  conferir(p.corpo.messages[0].content.includes('chegar na praia e tá lotado'), 'API: fala transcrita no pedido');
  conferir(p.corpo.messages[0].content.includes('joao_real: salve'), 'API: chat real no histórico');
  conferir(p.corpo.system.includes('Zoeira: 4 de 5'), 'API: zoeira do link');
  conferir(!(await page.content()).includes(CHAVE), 'a chave não aparece na página');
  conferir(await page.isHidden('#aviso'), 'com chave: sem aviso');
  conferir(erros.length === 0, `moblin: sem erros ${erros.join(' | ')}`);
  await page.screenshot({ path: process.env.FOTO ?? 'verificacao/widget.png', scale: 'device' });
  await page.close();
}

// (c) chave recusada
{
  const page = await navegador.newPage({ viewport: { width: 420, height: 640 } });
  await page.addInitScript(moblinFalso);
  let chamadas = 0;
  await page.route('https://web.kick.com/**', (rota) => rota.fulfill({ status: 404 }));
  await page.route('https://chat-ia.kelmikhaelshumakara.workers.dev/**', (rota) => rota.fulfill({ status: 404 }));   // live fora do ar: pedido só com texto
  await page.route('https://api.anthropic.com/**', async (rota) => {
    chamadas++;
    await rota.fulfill({ status: 401, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' }, body: '{"type":"error"}' });
  });
  await page.goto(`${BASE}/index.html#k=${CHAVE}&v=5`);
  await page.waitForFunction(() => globalThis.moblin.onmessage !== null);
  await page.evaluate(() => moblin.onmessage({ speechToText: { position: 0, text: 'oi chat' } }));
  await page.waitForSelector('#aviso:not([hidden])', { timeout: 15000 });
  conferir((await page.textContent('#aviso')).includes('chave de IA inválida'), '401: aviso de chave inválida');
  conferir(!(await page.innerText('body')).includes(CHAVE), '401: a chave não aparece no texto');
  await page.evaluate(() => moblin.onmessage({ speechToText: { position: 0, text: 'oi chat de novo aqui' } }));
  await page.waitForTimeout(5000);
  conferir(chamadas === 1, `401: para de chamar a API (${chamadas})`);
  await page.close();
}

// (c2) Gemini: pedido vai para o Google, no formato dele
{
  const page = await navegador.newPage({ viewport: { width: 420, height: 640 } });
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.addInitScript(moblinFalso);
  const pedidos = [];
  let anthropic = 0;
  await page.route('https://web.kick.com/**', (rota) => rota.fulfill({ status: 404 }));
  await page.route('https://chat-ia.kelmikhaelshumakara.workers.dev/**', (rota) => rota.fulfill({ status: 404 }));   // live fora do ar: pedido só com texto
  await page.route('https://api.anthropic.com/**', (rota) => { anthropic++; return rota.abort(); });
  await page.route('https://generativelanguage.googleapis.com/**', async (rota) => {
    const req = rota.request();
    if (req.method() === 'OPTIONS') {
      return rota.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    }
    pedidos.push({ url: req.url(), cabecalhos: req.headers(), corpo: JSON.parse(req.postData()) });
    await rota.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify([
        { nick: 'luana', texto: 'boa demais essa live' },
      ]) }] } }] }),
    });
  });
  await page.goto(`${BASE}/index.html#k=AIzaChaveDeTeste123&v=5`);
  await page.waitForFunction(() => globalThis.moblin.onmessage !== null);
  await page.evaluate(() => moblin.onmessage({ speechToText: { position: 0, text: 'testando o gemini' } }));
  await page.waitForSelector('#lista li', { timeout: 20000 });
  const lista = await itens(page);
  conferir(lista[0].ia && lista[0].texto.includes('boa demais essa live'), 'Gemini: mensagem aparece com etiqueta IA');
  conferir(pedidos.length === 1 && anthropic === 0, 'Gemini: chave AIza manda o pedido só para o Google');
  conferir(pedidos[0].url.endsWith('/models/gemini-4-hydrogen:generateContent'), 'Gemini: endereço e modelo');
  conferir(pedidos[0].cabecalhos['x-goog-api-key'] === 'AIzaChaveDeTeste123', 'Gemini: chave no cabeçalho');
  conferir(pedidos[0].corpo.contents[0].parts[0].text.includes('testando o gemini'), 'Gemini: fala no pedido');
  conferir(erros.length === 0, `Gemini: sem erros ${erros.join(' | ')}`);
  await page.close();
}

// (d) página de ajustes
{
  const ctx = await navegador.newContext({ viewport: { width: 1100, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto(`${BASE}/ajustes.html`);
  await page.fill('#chave', 'AIzaQualquer');
  conferir(await page.inputValue('#ia') === 'gemini', 'ajustes: chave AIza escolhe o Gemini sozinha');
  await page.fill('#chave', CHAVE);
  conferir(await page.inputValue('#ia') === 'anthropic', 'ajustes: chave sk-ant- escolhe a Anthropic sozinha');
  await page.fill('#velocidade', '5');
  await page.fill('#zoeira', '2');
  await page.fill('#movimento', '4');
  await page.fill('#proibidas', 'palavrão\na,b\n\n  x&y  ');
  await page.fill('#assuntos', 'política');
  await page.fill('#sobre', 'Mikhael, de Ubatuba');
  await page.uncheck('#chatReal');
  conferir(!(await page.innerText('body')).includes(CHAVE), 'ajustes: chave mascarada na tela');
  await page.click('#copiar');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const lido = await page.evaluate(async (l) => {
    const { lerAjustes } = await import('./js/ajustes.js');
    return lerAjustes(new URL(l).hash);
  }, link);
  conferir(JSON.stringify(lido) === JSON.stringify({ chave: CHAVE, velocidade: 5, zoeira: 2,
    proibidas: ['palavrão', 'a,b', 'x&y'], assuntos: ['política'], chatReal: false, ia: 'anthropic', diag: false, movimento: 4, sobre: 'Mikhael, de Ubatuba', modelo: 'haiku', registroRepo: '', registroChave: '' }), 'ajustes: link copiado guarda tudo');
  conferir(new URL(link).pathname.endsWith('/index.html'), 'ajustes: link aponta para o widget');
  const quadro = page.frameLocator('#previa');
  await quadro.locator('#lista li').first().waitFor({ timeout: 15000 });
  conferir(!(await page.getAttribute('#previa', 'src')).includes(CHAVE), 'ajustes: prévia não recebe a chave');
  conferir((await quadro.locator('#selo').textContent()).trim().length > 0, 'ajustes: prévia mostra o chat');
  // reabrir com o link antigo para editar
  const outra = await ctx.newPage();
  await outra.goto(`${BASE}/ajustes.html${new URL(link).hash}`);
  conferir(await outra.inputValue('#proibidas') === 'palavrão\na,b\nx&y', 'ajustes: reabre com os valores do link');
  conferir(await outra.inputValue('#chave') === CHAVE, 'ajustes: reabre com a chave no campo');
  conferir(!outra.url().includes(CHAVE), 'ajustes: chave sai da barra de endereço');
  conferir(erros.length === 0, `ajustes: sem erros ${erros.join(' | ')}`);
  await page.screenshot({ path: 'verificacao/ajustes.png' });
  await ctx.close();
}

// (d2) botão de testar a chave e modo diagnóstico
{
  const page = await navegador.newPage({ viewport: { width: 1100, height: 900 } });
  let status = 200;
  await page.route('https://generativelanguage.googleapis.com/**', async (rota) => {
    if (rota.request().method() === 'OPTIONS') {
      return rota.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    }
    const corpo = status === 200
      ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify([{ nick: 'bia', texto: 'boa noite' }]) }] } }] }
      : { error: { code: 400, message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } };
    await rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
  });
  await page.goto(`${BASE}/ajustes.html`);
  await page.click('#testar');
  conferir((await page.innerText('#resultado')).includes('Cole a chave'), 'testar: pede a chave quando está vazia');
  await page.fill('#chave', 'AIzaChaveDeTeste123');
  await page.click('#testar');
  await page.waitForFunction(() => document.getElementById('resultado').textContent.startsWith('Funcionou'), null, { timeout: 15000 });
  conferir((await page.innerText('#resultado')).includes('bia: boa noite'), 'testar: mostra que funcionou, com exemplo');
  status = 400;
  await page.click('#testar');
  await page.waitForFunction(() => document.getElementById('resultado').textContent.includes('recusada'), null, { timeout: 15000 });
  conferir(!(await page.innerText('body')).includes('AIzaChaveDeTeste123'), 'testar: chave recusada, sem mostrar a chave');
  await page.close();

  const w = await navegador.newPage({ viewport: { width: 420, height: 640 } });
  await w.addInitScript(moblinFalso);
  await w.route('https://api.anthropic.com/**', (rota) => rota.fulfill({ status: 429, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await w.goto(`${BASE}/index.html#k=${CHAVE}&v=5&d=1`);
  await w.waitForFunction(() => globalThis.moblin.onmessage !== null);
  conferir((await w.innerText('#diag')).includes('Moblin: detectado'), 'diagnóstico: mostra que achou o Moblin');
  await w.evaluate(() => moblin.onmessage({ speechToText: { position: 0, text: 'testando um dois três' } }));
  await w.waitForFunction(() => document.getElementById('diag').textContent.includes('FALHOU'), null, { timeout: 15000 });
  const d = await w.innerText('#diag');
  conferir(d.includes('fala recebida: 1') && d.includes('testando um dois três'), 'diagnóstico: mostra a fala recebida');
  conferir(d.includes('status 429'), 'diagnóstico: mostra o motivo da falha');
  conferir(!d.includes(CHAVE), 'diagnóstico: não mostra a chave');
  await w.close();
  const s2 = await navegador.newPage();
  await s2.goto(`${BASE}/index.html#v=5`);
  conferir(await s2.isHidden('#diag'), 'diagnóstico: escondido quando não foi pedido');
  await s2.close();
}

// (e) arquivo antigo em cache: a página de ajustes avisa em vez de ficar com o link vazio
{
  const page = await navegador.newPage({ viewport: { width: 500, height: 800 } });
  await page.route('**/js/ajustes.js', (rota) => rota.fulfill({
    status: 200, contentType: 'text/javascript', body: 'export const versaoAntiga = true;',
  }));
  await page.goto(`${BASE}/ajustes.html`);
  await page.waitForTimeout(5000);
  const texto = await page.innerText('#link');
  conferir(/atualize a página/i.test(texto), `ajustes: avisa quando não carrega (“${texto.slice(0, 60)}”)`);
  await page.close();
}

await navegador.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
