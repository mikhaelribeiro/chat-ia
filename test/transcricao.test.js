import test from 'node:test';
import assert from 'node:assert/strict';
import { criarTranscricao } from '../site/js/transcricao.js';

test('entrega a fala recebida uma única vez', () => {
  const t = criarTranscricao();
  t.receber(0, 'oi chat');
  assert.equal(t.tomarNovo(), 'oi chat');
  assert.equal(t.tomarNovo(), '');
});
test('entrega só o que cresceu desde a última vez', () => {
  const t = criarTranscricao();
  t.receber(0, 'oi chat');
  t.tomarNovo();
  t.receber(0, 'oi chat tudo bem');
  assert.equal(t.tomarNovo(), 'tudo bem');
});
test('janela que deslizou entrega só o que passa do ponto já consumido', () => {
  const t = criarTranscricao();
  t.receber(0, 'aaaaaaaaaa bbbb');     // consumido até 15
  t.tomarNovo();
  t.receber(10, ' bbbb cccc');          // cobre 10..20
  assert.equal(t.tomarNovo(), 'cccc');
});
test('reescrita de trecho já consumido não é entregue de novo', () => {
  const t = criarTranscricao();
  t.receber(0, 'eu fui na praia');
  t.tomarNovo();
  t.receber(0, 'eu fui na praça');     // mesmo tamanho, corrigido
  assert.equal(t.tomarNovo(), '');
  t.receber(0, 'eu fui');               // encolheu
  assert.equal(t.tomarNovo(), '');
});
test('limpeza zera a posição: a fala seguinte sai inteira', () => {
  const t = criarTranscricao();
  t.receber(0, 'primeira frase');
  t.tomarNovo();
  t.limpar();
  t.receber(0, 'segunda');
  assert.equal(t.tomarNovo(), 'segunda');
});
test('o que não foi consumido antes da limpeza não se perde', () => {
  const t = criarTranscricao();
  t.receber(0, 'primeira frase');
  t.limpar();
  t.receber(0, 'segunda');
  assert.equal(t.tomarNovo(), 'primeira frase segunda');
});
test('entrega no máximo os últimos 600 caracteres', () => {
  const t = criarTranscricao();
  t.receber(0, 'x'.repeat(1400) + 'fim');
  const novo = t.tomarNovo();
  assert.equal(novo.length, 600);
  assert.ok(novo.endsWith('fim'));
  assert.equal(t.tomarNovo(), '');
});
test('ignora entradas inválidas', () => {
  const t = criarTranscricao();
  t.receber(undefined, 'a');
  t.receber(0, null);
  t.receber(-5, 'b');
  t.receber('3', 'c');
  assert.equal(t.tomarNovo(), '');
});

// Achados da revisão final
test('fala ainda não entregue não se perde quando a janela desliza', () => {
  const t = criarTranscricao();
  const antigo = Array.from({ length: 30 }, (_, i) => `velha${i}`).join(' ');
  t.receber(0, antigo);
  const corte = antigo.length - 40;
  t.receber(corte, antigo.slice(corte) + ' novo');
  const novo = t.tomarNovo();
  assert.ok(novo.startsWith('velha0 velha1'), novo);
  assert.ok(novo.endsWith('velha29 novo'), novo);
  assert.equal(novo.split(' ').filter((p) => p === 'velha29').length, 1);
});
test('palavras novas depois de um trecho reescrito são entregues', () => {
  const t = criarTranscricao();
  t.receber(0, 'custou vinte e cinco reais');
  t.tomarNovo();
  t.receber(0, 'custou 25 reais e eu achei caro demais');
  assert.equal(t.tomarNovo(), 'e eu achei caro demais');
});
test('reescrita que muda o tamanho não corta palavra no meio', () => {
  const t = criarTranscricao();
  t.receber(0, 'eu fui na praia');
  t.tomarNovo();
  t.receber(0, 'eu fui na Praia Grande de Ubatuba ontem');
  assert.equal(t.tomarNovo(), 'Grande de Ubatuba ontem');
});
test('última palavra completada depois não é repetida', () => {
  const t = criarTranscricao();
  t.receber(0, 'eu fui na pra');
  t.tomarNovo();
  t.receber(0, 'eu fui na praia hoje');
  assert.equal(t.tomarNovo(), 'hoje');
});
