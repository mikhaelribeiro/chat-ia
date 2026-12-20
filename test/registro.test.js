import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRegistro, linhaDoRegistro, repoValido } from '../site/js/registro.js';

const QUANDO = new Date(2026, 11, 20, 15, 4, 9).getTime();

function montar(respostas = []) {
  const pedidos = [];
  const registro = criarRegistro({
    token: 'github_pat_x', repo: 'mikha/registros', cabecalho: ['IA: anthropic'], agora: () => QUANDO,
    buscar: async (url, init) => {
      pedidos.push({ url, init, corpo: JSON.parse(init.body) });
      return (respostas.shift() ?? (() => ({ ok: true, status: 201, json: async () => ({ content: { sha: 'sha' + pedidos.length } }) })))();
    },
  });
  return { registro, pedidos };
}
const ler = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

test('registro: linhas com hora e quem falou', () => {
  const d = new Date(QUANDO);
  assert.equal(linhaDoRegistro({ tipo: 'fala', texto: 'cheguei' }, d), '[15:04:09] STREAMER: cheguei');
  assert.equal(linhaDoRegistro({ tipo: 'chat', nick: 'luana', texto: 'oi' }, d), '[15:04:09] luana: oi');
  assert.equal(linhaDoRegistro({ tipo: 'real', nick: 'joao', texto: 'salve' }, d), '[15:04:09] joao (real): salve');
  assert.equal(linhaDoRegistro({ tipo: 'cena', texto: 'na praia' }, d), '[15:04:09] IMAGEM: na praia');
  assert.equal(linhaDoRegistro({ tipo: 'memoria', texto: 'Agora: praia' }, d), '[15:04:09] MEMÓRIA: Agora: praia');
});

test('registro: grava um arquivo por live no repositório, com a chave, em texto com acentos', async () => {
  const { registro, pedidos } = montar();
  registro.anotar({ tipo: 'fala', texto: 'cheguei na praia, tá lotado' });
  registro.anotar({ tipo: 'chat', nick: 'luana', texto: 'que água linda' });
  await registro.salvar();
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].url, 'https://api.github.com/repos/mikha/registros/contents/lives/2026-12-20_15h04.txt');
  assert.equal(pedidos[0].init.method, 'PUT');
  assert.equal(pedidos[0].init.headers.authorization, 'Bearer github_pat_x');
  assert.equal(pedidos[0].corpo.sha, undefined);
  const texto = ler(pedidos[0].corpo.content);
  assert.ok(texto.startsWith('Registro da live — início em 2026-12-20_15h04\nIA: anthropic\n\n[15:04:09] STREAMER: cheguei na praia, tá lotado\n'));
  assert.ok(texto.includes('luana: que água linda'));
  assert.ok(!texto.includes('github_pat_x'));
  assert.match(registro.estado(), /^gravado às 15:04:09 \(2 linhas/);
});

test('registro: só regrava quando há linha nova, e manda a versão anterior do arquivo', async () => {
  const { registro, pedidos } = montar();
  registro.anotar({ tipo: 'fala', texto: 'um' });
  await registro.salvar();
  await registro.salvar();
  assert.equal(pedidos.length, 1);
  registro.anotar({ tipo: 'fala', texto: 'dois' });
  await registro.salvar();
  assert.equal(pedidos[1].corpo.sha, 'sha1');
  assert.ok(ler(pedidos[1].corpo.content).includes('STREAMER: dois'));
});

test('registro: falha não perde as linhas e explica o motivo', async () => {
  const { registro, pedidos } = montar([() => ({ ok: false, status: 404 }), () => { throw new TypeError('rede'); }]);
  registro.anotar({ tipo: 'fala', texto: 'um' });
  await registro.salvar();
  assert.match(registro.estado(), /repositório não encontrado/);
  await registro.salvar();
  assert.match(registro.estado(), /sem conexão/);
  await registro.salvar();
  assert.equal(pedidos.length, 3);
  assert.ok(ler(pedidos[2].corpo.content).includes('STREAMER: um'));
  assert.match(registro.estado(), /^gravado/);
});

test('registro: sem chave ou com repositório mal escrito fica desligado', async () => {
  let chamou = false;
  for (const opcoes of [{ token: '', repo: 'a/b' }, { token: 'x', repo: 'so-o-nome' }, { token: 'x', repo: 'a/b/c' }]) {
    const r = criarRegistro({ ...opcoes, buscar: async () => { chamou = true; } });
    r.anotar({ tipo: 'fala', texto: 'um' });
    await r.salvar();
    assert.match(r.estado(), /^desligado/);
  }
  assert.equal(chamou, false);
  assert.ok(repoValido('mikhaelribeiro/chat-ia-registros') && !repoValido('a b/c'));
});
