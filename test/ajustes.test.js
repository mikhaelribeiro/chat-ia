import test from 'node:test';
import assert from 'node:assert/strict';
import { AJUSTES_PADRAO, lerAjustes, montarFragmento } from '../site/js/ajustes.js';
import { PERSONAGENS, FRASES_DEMO } from '../site/js/personagens.js';

test('fragmento vazio dá o padrão', () => {
  assert.deepEqual(lerAjustes(''), AJUSTES_PADRAO);
  assert.deepEqual(lerAjustes('#'), AJUSTES_PADRAO);
});
test('ida e volta preserva tudo, com acento, vírgula e & nas listas', () => {
  const x = { chave: 'sk-ant-abc+/=123', velocidade: 5, zoeira: 1,
    proibidas: ['palavrão', 'a,b', 'x&y=z'], assuntos: ['política', 'time rival'], chatReal: false };
  assert.deepEqual(lerAjustes('#' + montarFragmento(x)), x);
});
test('limita velocidade e zoeira a 1..5', () => {
  const a = lerAjustes('#v=99&z=-3');
  assert.equal(a.velocidade, 5);
  assert.equal(a.zoeira, 1);
});
test('valor não numérico cai no padrão', () => {
  assert.equal(lerAjustes('#v=abc').velocidade, 3);
  assert.equal(lerAjustes('#v=').velocidade, 3);
});
test('fragmento quebrado dá o padrão', () =>
  assert.deepEqual(lerAjustes('#%E0%A4%A'), AJUSTES_PADRAO));
test('item de lista com escape quebrado não derruba a leitura', () =>
  assert.equal(lerAjustes('#p=%25E0%25A4%25A&v=4').velocidade, 4));
test('o padrão não é alterado por quem lê', () => {
  lerAjustes('').proibidas.push('x');
  assert.deepEqual(AJUSTES_PADRAO.proibidas, []);
});
test('há 10 personagens com nicks únicos e cor', () => {
  assert.equal(PERSONAGENS.length, 10);
  assert.equal(new Set(PERSONAGENS.map((p) => p.nick)).size, 10);
  for (const p of PERSONAGENS) {
    assert.match(p.cor, /^#[0-9a-f]{6}$/i);
    assert.ok(p.estilo.length > 10);
  }
  assert.ok(FRASES_DEMO.length >= 10);
});
