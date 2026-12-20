import test from 'node:test';
import assert from 'node:assert/strict';
import { criarVisao, IMAGEM_CADA_MS } from '../site/js/visao.js';
import { criarGerador, montarPrompt } from '../site/js/gerador.js';
import { criarMotor } from '../site/js/motor.js';
import { criarTranscricao } from '../site/js/transcricao.js';
import { AJUSTES_PADRAO } from '../site/js/ajustes.js';
import { PERSONAGENS } from '../site/js/personagens.js';

const A = { ...AJUSTES_PADRAO };
const jpeg = (bytes = [255, 216, 255, 1, 2, 3]) => ({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array(bytes).buffer });

function montar(opcoes = {}) {
  let relogio = 1_000_000;
  const urls = [];
  const visao = criarVisao({
    canalId: 123, agora: () => relogio,
    buscar: async (url) => { urls.push(url); return (opcoes.resposta ?? (() => jpeg()))(url); },
    ...opcoes.extra,
  });
  return { visao, urls, avancar: (ms) => { relogio += ms; } };
}

test('visão: baixa a miniatura da Kick e devolve em base64, no máximo uma por intervalo', async () => {
  const t = montar();
  const imagem = await t.visao.obter();
  assert.deepEqual(imagem, { tipo: 'base64', mime: 'image/jpeg', dados: btoa(String.fromCharCode(255, 216, 255, 1, 2, 3)) });
  assert.equal(t.urls[0], 'https://web.kick.com/api/v1/channels/123/thumbnail.jpeg?height=360');
  assert.equal(await t.visao.obter(), null);
  t.avancar(IMAGEM_CADA_MS);
  await t.visao.obter();
  assert.ok(t.urls[1].endsWith('height=480'));              // alterna o tamanho para fugir do cache
  assert.match(t.visao.estado(), /^enviada às/);
});

test('visão: live fora do ar não devolve imagem e avisa no estado', async () => {
  const t = montar({ resposta: () => ({ ok: false, status: 404 }) });
  assert.equal(await t.visao.obter(), null);
  assert.match(t.visao.estado(), /status 404/);
});

test('visão: se o navegador bloquear, passa a mandar só o endereço (ou nada, se a IA não aceitar)', async () => {
  const t = montar({ resposta: () => { throw new TypeError('Failed to fetch'); } });
  assert.deepEqual(await t.visao.obter(), { tipo: 'url', url: 'https://web.kick.com/api/v1/channels/123/thumbnail.jpeg?height=360' });
  t.avancar(IMAGEM_CADA_MS);
  assert.equal((await t.visao.obter()).tipo, 'url');
  assert.equal(t.urls.length, 1);                           // não tenta baixar de novo
  const g = montar({ resposta: () => { throw new TypeError('x'); }, extra: { aceitaEndereco: false } });
  assert.equal(await g.visao.obter(), null);
});

test('visão: depois de recusada pela IA, espera 5 minutos', async () => {
  const t = montar();
  await t.visao.obter();
  t.visao.recusada('status 400');
  t.avancar(IMAGEM_CADA_MS * 2);
  assert.equal(await t.visao.obter(), null);
  t.avancar(300_000);
  assert.ok(await t.visao.obter());
});

test('visão: sem canal configurado fica desligada', async () => {
  assert.equal(await criarVisao({ canalId: 0, buscar: async () => jpeg() }).obter(), null);
});

const okAnthropic = () => ({ ok: true, status: 200, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ mensagens: [{ nick: PERSONAGENS[0].nick, texto: 'oi' }] }) }] }) });

test('gerador: manda a imagem para a Anthropic, baixada ou por endereço', async () => {
  const corpos = [];
  const buscar = async (_url, init) => { corpos.push(JSON.parse(init.body)); return okAnthropic(); };
  const g = criarGerador({ chave: 'k', buscar });
  await g.gerar({ fala: 'x', ajustes: A, imagem: { tipo: 'base64', mime: 'image/jpeg', dados: 'QUJD' } });
  await g.gerar({ fala: 'x', ajustes: A, imagem: { tipo: 'url', url: 'https://web.kick.com/t.jpeg' } });
  await g.gerar({ fala: 'x', ajustes: A });
  assert.deepEqual(corpos[0].messages[0].content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } });
  assert.equal(corpos[0].messages[0].content[1].type, 'text');
  assert.ok(corpos[0].system.includes('vai uma imagem recente da live'));
  assert.deepEqual(corpos[1].messages[0].content[0].source, { type: 'url', url: 'https://web.kick.com/t.jpeg' });
  assert.equal(typeof corpos[2].messages[0].content, 'string');
  assert.ok(corpos[2].system.includes('Você NÃO vê a imagem'));
});

test('gerador: se a IA recusa o pedido por causa da imagem, repete sem ela e avisa', async () => {
  const corpos = [];
  const recusas = [];
  const buscar = async (_url, init) => {
    corpos.push(JSON.parse(init.body));
    return corpos.length === 1 ? { ok: false, status: 400, json: async () => ({ error: { message: 'Unable to download the file' } }) } : okAnthropic();
  };
  const r = await criarGerador({ chave: 'k', buscar }).gerar({
    fala: 'x', ajustes: A, imagem: { tipo: 'url', url: 'https://web.kick.com/t.jpeg' }, aoImagemRecusada: (m) => recusas.push(m),
  });
  assert.equal(r.mensagens.length, 1);
  assert.equal(corpos.length, 2);
  assert.equal(typeof corpos[1].messages[0].content, 'string');
  assert.ok(corpos[1].system.includes('Você NÃO vê a imagem'));
  assert.equal(recusas.length, 1);
});

test('gerador: o Gemini recebe a imagem baixada e ignora imagem por endereço', async () => {
  const corpos = [];
  const buscar = async (_url, init) => { corpos.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '[]' }] } }] }) }; };
  const g = criarGerador({ chave: 'k', ia: 'gemini', buscar });
  await g.gerar({ fala: 'x', ajustes: A, imagem: { tipo: 'base64', mime: 'image/jpeg', dados: 'QUJD' } });
  await g.gerar({ fala: 'x', ajustes: A, imagem: { tipo: 'url', url: 'https://web.kick.com/t.jpeg' } });
  assert.deepEqual(corpos[0].contents[0].parts[0], { inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } });
  assert.equal(corpos[1].contents[0].parts.length, 1);
  assert.ok(corpos[1].system_instruction.parts[0].text.includes('Você NÃO vê a imagem'));
});

test('prompt com imagem: manda ignorar o próprio chat desenhado e não identificar pessoas', () => {
  const { system, user } = montarPrompt({ modo: 'conversa', ajustes: A, imagem: { tipo: 'url', url: 'x' } });
  assert.ok(system.includes('(é este próprio chat), painéis de diagnóstico'));
  assert.ok(system.includes('olhe só a cena filmada'));
  assert.ok(system.includes('nem tente identificar quem aparece'));
  assert.ok(user.includes('comentam o que está aparecendo na imagem'));
});

test('motor: pede a imagem à visão e passa adiante; falha da visão não derruba o pedido', async () => {
  const pedidos = [];
  let n = 0;
  const transcricao = criarTranscricao();
  const motor = criarMotor({
    gerador: { gerar: async (p) => { pedidos.push(p); return { mensagens: [] }; } },
    transcricao, ajustes: A, aoEmitir: () => {}, agora: () => 1_000_000 + n * 20_000,
    visao: { obter: async () => { n++; if (n === 2) throw new Error('x'); return { tipo: 'url', url: 'u' }; }, recusada: () => {} },
  });
  for (const fala of ['um', 'dois']) {
    transcricao.limpar(); transcricao.receber(0, fala); motor.fimDeFrase();
    await motor.ciclo();
  }
  assert.deepEqual(pedidos[0].imagem, { tipo: 'url', url: 'u' });
  assert.equal(pedidos[1].imagem, null);
  assert.equal(pedidos[1].fala, 'dois');
});
