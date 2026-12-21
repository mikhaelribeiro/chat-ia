import test from 'node:test';
import assert from 'node:assert/strict';
import { resumoDaChave, AJUSTES_PADRAO, lerAjustes, montarFragmento } from '../site/js/ajustes.js';
import { PERSONAGENS, FRASES_DEMO } from '../site/js/personagens.js';

test('fragmento vazio dá o padrão', () => {
  assert.deepEqual(lerAjustes(''), AJUSTES_PADRAO);
  assert.deepEqual(lerAjustes('#'), AJUSTES_PADRAO);
});
test('ida e volta preserva tudo, com acento, vírgula e & nas listas', () => {
  const x = { chave: 'sk-ant-abc+/=123', velocidade: 5, zoeira: 1,
    proibidas: ['palavrão', 'a,b', 'x&y=z'], assuntos: ['política', 'time rival'], chatReal: false, ia: 'gemini', diag: true, movimento: 5, sobre: 'Mikhael, de Ubatuba', registroRepo: 'mikha/registros', registroChave: 'github_pat_abc', modelo: 'sonnet' };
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
test('há 22 personagens com nicks únicos e cor', () => {
  assert.equal(PERSONAGENS.length, 22);
  assert.equal(new Set(PERSONAGENS.map((p) => p.nick)).size, 22);
  for (const p of PERSONAGENS) {
    assert.match(p.cor, /^#[0-9a-f]{6}$/i);
    assert.ok(p.estilo.length > 10);
  }
  assert.ok(FRASES_DEMO.length >= 10);
});

test('a IA padrão é a Anthropic e o link pode escolher o Gemini', () => {
  assert.equal(AJUSTES_PADRAO.ia, 'anthropic');
  assert.equal(lerAjustes('#i=g').ia, 'gemini');
  assert.equal(lerAjustes('#i=a&k=AIzaXYZ').ia, 'anthropic');
  assert.equal(lerAjustes('#i=qualquer').ia, 'anthropic');
});
test('sem escolha no link, a IA é deduzida pelo formato da chave', () => {
  assert.equal(lerAjustes('#k=AIzaSyAbc123').ia, 'gemini');
  assert.equal(lerAjustes('#k=sk-ant-abc').ia, 'anthropic');
});

test('diagnóstico vem desligado e liga com d=1', () => {
  assert.equal(AJUSTES_PADRAO.diag, false);
  assert.equal(lerAjustes('#d=1').diag, true);
  assert.equal(lerAjustes('#d=0').diag, false);
});

test('movimento do chat: padrão 3, limitado a 1..5', () => {
  assert.equal(AJUSTES_PADRAO.movimento, 3);
  assert.equal(lerAjustes('#m=5').movimento, 5);
  assert.equal(lerAjustes('#m=40').movimento, 5);
  assert.equal(lerAjustes('#m=x').movimento, 3);
});

test('a chave lida do link ignora espaços, quebras de linha e caracteres invisíveis', () => {
  assert.equal(lerAjustes('#k=sk-ant-abc%20def%0A').chave, 'sk-ant-abcdef');
  assert.equal(lerAjustes('#k=sk-ant-abc%E2%80%8Bdef').chave, 'sk-ant-abcdef');
});

test('resumoDaChave mostra tamanho e final, nunca a chave inteira', () => {
  const chave = 'sk-ant-usr-' + 'A'.repeat(80) + 'LgAA';
  const resumo = resumoDaChave(chave);
  assert.ok(resumo.includes('95 caracteres'));
  assert.ok(resumo.includes('LgAA'));
  assert.ok(!resumo.includes('A'.repeat(10)));
  assert.equal(resumoDaChave(''), 'sem chave');
  assert.ok(resumoDaChave('sk-ant-••••••••').includes('caractere estranho'));
  assert.ok(resumoDaChave('sk-ant-abc%2Ddef').includes('caractere estranho'));
});

test('sobre: vai e volta pelo link, sem < e >, limitado a 600 letras', () => {
  const x = { ...AJUSTES_PADRAO, proibidas: [], assuntos: [], sobre: 'Mikhael, de Ubatuba & amigos: Luan, Maska' };
  assert.equal(lerAjustes('#' + montarFragmento(x)).sobre, x.sobre);
  assert.equal(lerAjustes('#' + montarFragmento({ ...x, sobre: 'a <b>c</b>' })).sobre, 'a b c /b');
  assert.equal(lerAjustes('#' + montarFragmento({ ...x, sobre: 'z'.repeat(900) })).sobre.length, 600);
  assert.ok(!montarFragmento({ ...x, sobre: '  ' }).includes('s='));
});

test('registro: repositório e chave do GitHub só vão no link quando os dois estão preenchidos', () => {
  const base = { ...AJUSTES_PADRAO, proibidas: [], assuntos: [] };
  assert.ok(!montarFragmento({ ...base, registroRepo: 'a/b' }).includes('gr='));
  const lido = lerAjustes('#' + montarFragmento({ ...base, registroRepo: ' a/b ', registroChave: ' github_pat_x\n' }));
  assert.deepEqual([lido.registroRepo, lido.registroChave], ['a/b', 'github_pat_x']);
});

test('modelo: sonnet vai e volta pelo link; haiku é o padrão e não aparece', () => {
  const base = { ...AJUSTES_PADRAO, proibidas: [], assuntos: [] };
  assert.equal(lerAjustes('#' + montarFragmento(base)).modelo, 'haiku');
  assert.ok(!montarFragmento(base).includes('md='));
  assert.equal(lerAjustes('#' + montarFragmento({ ...base, modelo: 'sonnet' })).modelo, 'sonnet');
});
