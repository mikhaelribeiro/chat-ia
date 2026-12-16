import test from 'node:test';
import assert from 'node:assert/strict';
import { ETIQUETA, SELO, rotulo } from '../site/js/config.js';

test('os rótulos padrão dizem que é IA', () => {
  assert.ok(ETIQUETA.trim().length > 0);
  assert.ok(SELO.trim().length > 0);
});
test('rotulo usa o texto escolhido, aparado', () => assert.equal(rotulo('  ROBÔ ', 'IA', 12), 'ROBÔ'));
test('rotulo vazio ou inválido volta para o padrão, nunca some', () => {
  for (const ruim of ['', '   ', null, undefined, 42]) assert.equal(rotulo(ruim, 'IA', 12), 'IA');
});
test('rotulo corta texto longo demais', () => assert.equal(rotulo('x'.repeat(50), 'IA', 12).length, 12));
