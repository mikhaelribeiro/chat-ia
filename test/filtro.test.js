import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, passaNoFiltro } from '../site/js/filtro.js';

test('normaliza acento e caixa', () => assert.equal(normalizar('AÇÃO'), 'acao'));
test('bloqueia com caixa, acento e pontuação', () =>
  assert.equal(passaNoFiltro('que PalavrÃo!!', ['palavrao']), false));
test('bloqueia quando a lista tem acento e a mensagem não', () =>
  assert.equal(passaNoFiltro('que palavrao', ['Palavrão']), false));
test('não bloqueia pedaço de outra palavra', () =>
  assert.equal(passaNoFiltro('classe boa', ['asse']), true));
test('bloqueia termo de mais de uma palavra como frase', () => {
  assert.equal(passaNoFiltro('ai que, coisa   feia hein', ['coisa feia']), false);
  assert.equal(passaNoFiltro('coisa muito feia', ['coisa feia']), true);
});
test('lista vazia e entradas em branco passam', () =>
  assert.equal(passaNoFiltro('oi', ['', '  ']), true));
test('bloqueia palavra esticada com letras repetidas', () =>
  assert.equal(passaNoFiltro('palavraaaao', ['palavrao']), false));
test('bloqueia o plural simples da palavra proibida', () => {
  assert.equal(passaNoFiltro('que palavroes', ['palavrao']), true);   // plural irregular não é coberto
  assert.equal(passaNoFiltro('duas pragas aí', ['praga']), false);
  assert.equal(passaNoFiltro('pragas', ['pragas']), false);
});
