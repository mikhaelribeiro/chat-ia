import test from 'node:test';
import assert from 'node:assert/strict';
import { criarMotor, INTERVALOS_S } from '../site/js/motor.js';
import { criarTranscricao } from '../site/js/transcricao.js';
import { ErroDeChave } from '../site/js/gerador.js';
import { AJUSTES_PADRAO } from '../site/js/ajustes.js';

const msg = (texto, nick = 'ze_do_grau') => ({ nick, cor: '#fff', texto, ia: true });

function montar({ respostas = [], gerar } = {}) {
  const chamadas = [];
  const emitidas = [];
  const esperas = [];
  let relogio = 1_000_000;
  let errosDeChave = 0;
  const falhas = [];
  const eventos = [];
  const transcricao = criarTranscricao();
  const gerador = {
    gerar: gerar ?? (async (pedido) => { chamadas.push(pedido); return respostas.shift() ?? []; }),
  };
  const motor = criarMotor({
    gerador, transcricao, ajustes: { ...AJUSTES_PADRAO },
    aoEmitir: (m) => emitidas.push(m),
    aoErroDeChave: () => { errosDeChave++; },
    aoFalha: (emFalha) => falhas.push(emFalha),
    aoEvento: (tipo, detalhe) => eventos.push([tipo, detalhe]),
    agora: () => relogio,
    esperar: async (ms) => { esperas.push(ms); },
    sorteio: () => 0.5,
  });
  return {
    motor, transcricao, chamadas, emitidas, esperas,
    avancar: (ms) => { relogio += ms; }, erros: () => errosDeChave, falhas, eventos,
  };
}

test('intervalos por velocidade', () => assert.deepEqual(INTERVALOS_S, [20, 14, 10, 7, 4]));

test('fala nova: o gerador recebe a fala e as mensagens saem em ordem, espaçadas', async () => {
  const t = montar({ respostas: [[msg('a'), msg('b'), msg('c')]] });
  t.transcricao.receber(0, 'cheguei na praia');
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
  assert.equal(t.chamadas[0].fala, 'cheguei na praia');
  assert.equal(t.chamadas[0].ocioso, false);
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['a', 'b', 'c']);
  assert.equal(t.esperas.length, 2);                       // entre as mensagens
  for (const ms of t.esperas) assert.ok(ms >= 300 && ms <= 2500, String(ms));
});
test('a segunda fala leva a anterior como contexto', async () => {
  const t = montar();
  t.transcricao.receber(0, 'cheguei na praia');
  await t.motor.ciclo();
  t.transcricao.receber(0, 'cheguei na praia e tá lotado');
  await t.motor.ciclo();
  assert.equal(t.chamadas[1].fala, 'e tá lotado');
  assert.equal(t.chamadas[1].antes, 'cheguei na praia');
});
test('sem fala nova e antes de 45 s o gerador não é chamado', async () => {
  const t = montar();
  t.avancar(44_000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 0);
});
test('sem fala nova após 45 s pede uma mensagem ociosa, e só uma a cada 45 s', async () => {
  const t = montar();
  t.avancar(45_000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
  assert.equal(t.chamadas[0].ocioso, true);
  t.avancar(10_000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
  t.avancar(35_000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 2);
});
test('fala recente adia a mensagem ociosa', async () => {
  const t = montar();
  t.avancar(40_000);
  t.transcricao.receber(0, 'oi');
  await t.motor.ciclo();
  t.avancar(40_000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
});
test('ciclo chamado durante outro ciclo não gera segunda chamada', async () => {
  let soltar;
  let n = 0;
  const t = montar({ gerar: () => { n++; return n === 1 ? new Promise((r) => { soltar = r; }) : Promise.resolve([]); } });
  t.transcricao.receber(0, 'um');
  const primeiro = t.motor.ciclo();
  t.transcricao.receber(0, 'um dois');
  await t.motor.ciclo();
  assert.equal(n, 1);
  soltar([msg('x')]);
  await primeiro;
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['x']);
  await t.motor.ciclo();                                    // a fala que chegou no meio não se perde
  assert.equal(n, 2);
});
test('gerador que falha ou devolve vazio não derruba o motor', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n === 1) throw new Error('rede'); return n === 2 ? [] : [msg('ok')]; } });
  for (const fala of ['a', 'a b', 'a b c']) {
    t.transcricao.receber(0, fala);
    await t.motor.ciclo();
  }
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['ok']);
});
test('erro de chave avisa uma vez e o motor para de chamar a API', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; throw new ErroDeChave(401); } });
  t.transcricao.receber(0, 'a');
  await t.motor.ciclo();
  t.transcricao.receber(0, 'a b');
  await t.motor.ciclo();
  assert.equal(n, 1);
  assert.equal(t.erros(), 1);
});
test('mensagens reais e de IA entram no histórico, limitado a 15', async () => {
  const t = montar({ respostas: [[msg('da ia')]] });
  for (let i = 0; i < 20; i++) t.motor.registrarReal({ nick: 'joao', texto: 'real ' + i });
  t.transcricao.receber(0, 'a');
  await t.motor.ciclo();
  assert.equal(t.chamadas[0].historico.length, 15);
  assert.deepEqual(t.chamadas[0].historico.at(-1), { nick: 'joao', texto: 'real 19' });
  t.transcricao.receber(0, 'a b');
  await t.motor.ciclo();
  assert.deepEqual(t.chamadas[1].historico.at(-1), { nick: 'ze_do_grau', texto: 'da ia' });
});
test('parar no meio interrompe as mensagens que faltavam', async () => {
  const t = montar({ respostas: [[msg('a'), msg('b'), msg('c')]] });
  t.transcricao.receber(0, 'oi');
  t.esperas.push = function (ms) { t.motor.parar(); return Array.prototype.push.call(this, ms); };
  await t.motor.ciclo();
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['a']);
});

test('três falhas seguidas da API avisam uma vez; o próximo sucesso tira o aviso', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n <= 4) throw new Error('api'); return []; } });
  let fala = 'a';
  for (let i = 0; i < 4; i++) {
    t.transcricao.receber(0, fala); fala += ' b';
    await t.motor.ciclo();
    if (i === 1) assert.deepEqual(t.falhas, []);
  }
  assert.deepEqual(t.falhas, [true]);
  t.transcricao.receber(0, fala);
  await t.motor.ciclo();
  assert.deepEqual(t.falhas, [true, false]);
});
test('falha isolada entre sucessos não avisa', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n % 2) throw new Error('api'); return []; } });
  let fala = 'a';
  for (let i = 0; i < 6; i++) { t.transcricao.receber(0, fala); fala += ' b'; await t.motor.ciclo(); }
  assert.deepEqual(t.falhas, []);
});

test('eventos de diagnóstico: pedido, resposta e falha com o motivo', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n === 2) throw new Error('status 429'); return [msg('a'), msg('b')]; } });
  t.transcricao.receber(0, 'oi chat');
  await t.motor.ciclo();
  t.transcricao.receber(0, 'oi chat de novo');
  await t.motor.ciclo();
  assert.deepEqual(t.eventos, [
    ['pedido', { fala: 'oi chat', ocioso: false }],
    ['resposta', { quantas: 2 }],
    ['pedido', { fala: 'de novo', ocioso: false }],
    ['falha', { motivo: 'status 429' }],
  ]);
});

test('com muitas mensagens o intervalo entre elas encolhe para caberem antes do próximo ciclo', async () => {
  const muitas = Array.from({ length: 10 }, (_, i) => msg('m' + i));
  const t = montar({ respostas: [muitas] });
  t.transcricao.receber(0, 'oi');
  await t.motor.ciclo();
  assert.equal(t.emitidas.length, 10);
  const total = t.esperas.reduce((a, b) => a + b, 0);
  assert.ok(total <= 10_000 * 0.8, String(total));     // velocidade 3 = ciclo de 10 s
});
