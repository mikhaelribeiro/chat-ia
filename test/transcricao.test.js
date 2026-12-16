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
