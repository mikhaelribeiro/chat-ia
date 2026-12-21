import test from 'node:test';
import assert from 'node:assert/strict';
import { criarMotor, criarRisada, descreverHora, INTERVALOS_S, ENTRE_PEDIDOS_S } from '../site/js/motor.js';
import { criarElenco } from '../site/js/elenco.js';
import { criarTranscricao } from '../site/js/transcricao.js';
import { ErroDeChave } from '../site/js/gerador.js';
import { AJUSTES_PADRAO } from '../site/js/ajustes.js';
import { PERSONAGENS } from '../site/js/personagens.js';

const msg = (texto, nick = 'zezinho') => ({ nick, cor: '#fff', texto, ia: true });
const lote = (textos, graca = 0) => ({ mensagens: textos.map((t, i) => msg(t, PERSONAGENS[i % 5].nick)), graca });

// Sorteio repetível, para os testes não dependerem da sorte.
function semente(n = 7) {
  let x = n;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

function montar({ respostas = [], gerar, velocidade = 3, sorteio = semente(), conversaS = null } = {}) {
  const chamadas = [];
  const emitidas = [];
  let relogio = 1_000_000;
  let errosDeChave = 0;
  const falhas = [];
  const eventos = [];
  const registro = [];
  const agora = () => relogio;
  const transcricao = criarTranscricao();
  const gerador = {
    gerar: gerar ?? (async (pedido) => { chamadas.push(pedido); return respostas.shift() ?? { mensagens: [], graca: 0 }; }),
  };
  const motor = criarMotor({
    gerador, transcricao, ajustes: { ...AJUSTES_PADRAO, velocidade },
    aoEmitir: (m) => emitidas.push({ ...m, em: relogio }),
    aoErroDeChave: () => { errosDeChave++; },
    aoFalha: (emFalha) => falhas.push(emFalha),
    aoEvento: (tipo, detalhe) => eventos.push([tipo, detalhe]),
    aoRegistro: (item) => registro.push(item),
    agora, sorteio, conversaS,
    elenco: criarElenco({ agora, sorteio }),
  });
  // Avança o relógio em passos, rodando o motor como o navegador rodaria.
  async function rodar(ms, passo = 100) {
    for (let t = 0; t < ms; t += passo) {
      relogio += passo;
      motor.pulsar();
      if (relogio % 1000 < passo) await motor.ciclo();
    }
  }
  const falar = (texto) => { transcricao.limpar(); transcricao.receber(0, texto); };
  return {
    motor, transcricao, chamadas, emitidas, rodar, falar, registro,
    avancar: (ms) => { relogio += ms; }, agora, erros: () => errosDeChave, falhas, eventos,
  };
}

test('fim de frase pede reação na hora, com a fala nova', async () => {
  const t = montar();
  t.falar('cheguei na praia');
  t.motor.fimDeFrase();
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
  assert.equal(t.chamadas[0].modo, 'reacao');
  assert.equal(t.chamadas[0].fala, 'cheguei na praia');
});

test('sem fim de frase, espera a fala parar de crescer antes de reagir', async () => {
  const t = montar();
  t.falar('cheguei');
  await t.motor.ciclo();
  t.avancar(1000);
  t.transcricao.receber(0, 'cheguei na praia');
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 0);                     // ainda falando
  t.avancar(3000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);                     // parou de falar
  assert.equal(t.chamadas[0].fala, 'cheguei na praia');
});

test('pedaço curto de fala espera o resto da frase em vez de virar pedido', async () => {
  const t = montar();
  t.falar('mano eu');
  await t.motor.ciclo();
  t.avancar(5000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 0);                     // curto demais e sem fim de frase
  t.transcricao.receber(0, 'mano eu caí da cadeira');
  await t.motor.ciclo();
  t.avancar(3000);
  await t.motor.ciclo();
  assert.equal(t.chamadas[0].fala, 'mano eu caí da cadeira');
});

test('fala sem pausa reage no máximo depois de um intervalo', async () => {
  const t = montar();
  let fala = 'a';
  t.falar(fala);
  for (let s = 0; s < INTERVALOS_S[2] - 1; s++) {
    await t.motor.ciclo();
    t.avancar(1000);
    fala += ' b';
    t.transcricao.receber(0, fala);
  }
  assert.equal(t.chamadas.length, 0);
  t.avancar(1000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
});

test('respeita o tempo mínimo entre dois pedidos de reação', async () => {
  const t = montar();
  t.falar('um'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.avancar(1000);
  t.falar('dois'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas.length, 1);
  t.avancar(ENTRE_PEDIDOS_S[2] * 1000);
  await t.motor.ciclo();
  assert.equal(t.chamadas.length, 2);
  assert.equal(t.chamadas[1].fala, 'dois');
});

test('a fala anterior vai como contexto no pedido seguinte', async () => {
  const t = montar();
  t.falar('cheguei na praia'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.avancar(10_000);
  t.falar('tá lotado'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[1].contexto, 'cheguei na praia');
  assert.equal(t.chamadas[1].fala, 'tá lotado');
});

test('as mensagens saem uma por uma, em horários diferentes e irregulares, nunca juntas', async () => {
  const t = montar({ respostas: [lote(['a', 'b', 'c', 'd', 'e'])] });
  t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.emitidas.length, 0);                      // ninguém responde no mesmo instante
  await t.rodar(45_000);
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['a', 'b', 'c', 'd', 'e']);
  const gaps = t.emitidas.slice(1).map((m, i) => m.em - t.emitidas[i].em);
  for (const g of gaps) assert.ok(g >= 500, `muito junto: ${g}`);
  assert.ok(new Set(gaps).size > 1, 'pausas todas iguais');
  assert.ok(t.emitidas[0].em - 1_000_000 >= 1200, 'primeira saiu rápido demais');
});

test('o lote inteiro sai em até 3 ciclos', async () => {
  const t = montar({ respostas: [lote(Array.from({ length: 10 }, (_, i) => 'mensagem bem comprida número ' + i))] });
  t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(INTERVALOS_S[2] * 3000 + 4000);
  assert.equal(t.emitidas.length, 10);
});

test('fala engraçada traz risadas de outras pessoas do chat', async () => {
  const t = montar({ respostas: [lote(['mano q isso'], 3)] });
  t.falar('caí da cadeira ao vivo'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(45_000);
  const risadas = t.emitidas.filter((m) => /^(k{3,}|(ks){2,})/i.test(m.texto));
  assert.ok(risadas.length >= 2, JSON.stringify(t.emitidas.map((m) => m.texto)));
  for (const r of risadas) assert.ok(PERSONAGENS.some((p) => p.nick === r.nick && p.cor === r.cor));
});

test('fala sem graça não ganha risada extra', async () => {
  const t = montar({ respostas: [lote(['boa'], 0)] });
  t.falar('vou beber água'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(45_000);
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['boa']);
});

test('risadas variam de tamanho e jeito', () => {
  const s = semente(3);
  const varias = new Set(Array.from({ length: 30 }, () => criarRisada(s)));
  assert.ok(varias.size > 15);
  for (const r of varias) assert.match(r, /^(k{4,}|K{4,}|(ks){2,})/);
});

test('fala nova tira da fila a conversa solta e quase todas as reações antigas', async () => {
  const t = montar({ respostas: [lote(['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((x) => x + ' reação antiga')), lote(['b1 reação nova'])] });
  t.falar('um'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.avancar(ENTRE_PEDIDOS_S[2] * 1000);
  t.falar('dois'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(45_000);
  const textos = t.emitidas.map((m) => m.texto);
  assert.ok(textos.includes('b1 reação nova'));
  assert.ok(textos.filter((x) => x.startsWith('a')).length <= 2, textos.join(','));
});

test('chat quieto: depois de um tempo o chat conversa entre si, e não repete sem parar', async () => {
  const t = montar({ conversaS: 10, respostas: [lote(['alguém viu o jogo?']), lote(['vi sim'])] });
  await t.rodar(5_000);
  assert.equal(t.chamadas.length, 0);
  await t.rodar(10_000);
  assert.equal(t.chamadas.length, 1);
  assert.equal(t.chamadas[0].modo, 'conversa');
  assert.equal(t.chamadas[0].fala, '');
  await t.rodar(3_000);
  assert.equal(t.chamadas.length, 1);
});

test('fala recente adia a conversa', async () => {
  const t = montar({ conversaS: 10 });
  await t.rodar(6_000);
  t.falar('oi'); t.motor.fimDeFrase();
  await t.rodar(8_000);
  assert.deepEqual(t.chamadas.map((c) => c.modo), ['reacao']);
});

test('o pedido leva só quem está ativo no chat, e são poucas pessoas', async () => {
  const t = montar();
  t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
  const ativos = t.chamadas[0].ativos;
  assert.ok(ativos.length >= 4 && ativos.length <= 8, String(ativos.length));
  assert.equal(new Set(ativos.map((p) => p.nick)).size, ativos.length);
});

test('ciclo chamado durante um pedido não faz outro pedido', async () => {
  let soltar;
  let n = 0;
  const t = montar({ gerar: () => { n++; return n === 1 ? new Promise((r) => { soltar = r; }) : Promise.resolve(lote([])); } });
  t.falar('um'); t.motor.fimDeFrase();
  const primeiro = t.motor.ciclo();
  t.falar('dois'); t.motor.fimDeFrase();
  await t.motor.ciclo();
  assert.equal(n, 1);
  soltar(lote(['x']));
  await primeiro;
  await t.rodar(15_000);
  assert.ok(t.emitidas.some((m) => m.texto === 'x'));
  assert.equal(n, 2);                                       // a fala do meio não se perde
});

test('gerador que falha ou devolve vazio não derruba o motor', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n === 1) throw new Error('rede'); return n === 2 ? lote([]) : lote(['ok']); } });
  for (const fala of ['a', 'b', 'c']) {
    t.falar(fala); t.motor.fimDeFrase(); await t.motor.ciclo();
    await t.rodar(ENTRE_PEDIDOS_S[2] * 1000);
  }
  await t.rodar(40_000);
  assert.ok(t.emitidas.some((m) => m.texto === 'ok'));
});

test('erro de chave avisa uma vez e o motor para de chamar a API', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; throw new ErroDeChave(401); } });
  t.falar('a'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.avancar(20_000);
  t.falar('b'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(n, 1);
  assert.equal(t.erros(), 1);
});

test('mensagens reais e de IA entram no histórico, limitado a 30', async () => {
  const t = montar({ respostas: [lote(['da ia'])] });
  for (let i = 0; i < 40; i++) t.motor.registrarReal({ nick: 'joao', texto: 'real ' + i });
  t.falar('a'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[0].historico.length, 30);
  assert.deepEqual(t.chamadas[0].historico.at(-1), { nick: 'joao', texto: 'real 39' });
  await t.rodar(10_000);
  t.falar('b'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[1].historico.at(-1).texto, 'da ia');
});

test('parar limpa a fila e nada mais sai', async () => {
  const t = montar({ respostas: [lote(['a', 'b', 'c'])] });
  t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.motor.parar();
  await t.rodar(10_000);
  assert.deepEqual(t.emitidas, []);
});

test('três falhas seguidas da API avisam uma vez; o próximo sucesso tira o aviso', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n <= 4) throw new Error('api'); return lote([]); } });
  for (let i = 0; i < 5; i++) {
    t.falar('fala ' + i); t.motor.fimDeFrase(); await t.motor.ciclo();
    t.avancar(10_000);
    if (i === 1) assert.deepEqual(t.falhas, []);
  }
  assert.deepEqual(t.falhas, [true, false]);
});

test('eventos de diagnóstico: pedido, resposta (com graça) e falha', async () => {
  let n = 0;
  const t = montar({ gerar: async () => { n++; if (n === 2) throw new Error('status 429'); return lote(['a', 'b'], 1); } });
  t.falar('oi chat'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.avancar(10_000);
  t.falar('de novo'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.deepEqual(t.eventos, [
    ['pedido', { modo: 'reacao', fala: 'oi chat' }],
    ['resposta', { quantas: 2, clima: 'engracado', forca: 1 }],
    ['pedido', { modo: 'reacao', fala: 'de novo' }],
    ['falha', { motivo: 'status 429' }],
  ]);
});

const onda = (clima, forca, textos = ['olha isso']) => ({ ...lote(textos), clima, forca, graca: undefined });

test('mutirão: várias pessoas diferentes mandam variações da mesma palavra, rápido', async () => {
  const resp = { ...lote(['vai que vai']), chante: 'piscina', forca: 1, graca: undefined };
  const t = montar({ respostas: [resp] });
  t.falar('será que pulo?'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(45_000, 50);
  const mutirao = t.emitidas.filter((m) => m.texto !== 'vai que vai');
  assert.ok(mutirao.length >= 5, String(mutirao.length));
  for (const m of mutirao) assert.match(m.texto.toLowerCase().replace(/[^a-z]/g, ''), /^piscina+$/);
  assert.equal(new Set(mutirao.map((m) => m.nick)).size, mutirao.length, 'cada pessoa manda a sua');
  assert.ok(t.emitidas.some((m) => m.texto === 'vai que vai'));          // a mensagem com conteúdo também sai
  const dur = mutirao.at(-1).em - mutirao[0].em;
  assert.ok(dur < 6000, `mutirão lento (${dur} ms)`);
});

test('momento forte vira enxurrada: muita gente diferente mandando quase junto', async () => {
  for (const [clima, padrao] of [['queda', /^(F+|f|F no chat|caiu)$/], ['vitoria', /^(W+|GG|gg|W demais|brabo|amassou|BOAAA)$/], ['susto', /eita|mds|oxi|isso|caraca|slk|deus/i], ['engracado', /^(k{4,}|K{4,}|(ks){2,})/]]) {
    const t = montar({ respostas: [onda(clima, 3)] });
    t.falar('aconteceu'); t.motor.fimDeFrase(); await t.motor.ciclo();
    await t.rodar(45_000, 50);
    const extras = t.emitidas.filter((m) => m.texto !== 'olha isso');
    assert.ok(extras.length >= 6, `${clima}: ${extras.length}`);
    for (const m of extras) assert.match(m.texto, padrao, clima);
    assert.equal(new Set(extras.map((m) => m.nick)).size, extras.length, 'cada pessoa manda a sua');
    const duracao = extras.at(-1).em - extras[0].em;
    assert.ok(duracao < 6000, `${clima}: enxurrada lenta (${duracao} ms)`);
    assert.ok(t.emitidas.some((m) => m.texto === 'olha isso'));
    assert.ok(extras.every((m) => !('rajada' in m)));
  }
});

test('enxurrada de F repete o F, e força 2 traz uma onda menor', async () => {
  const t = montar({ respostas: [onda('queda', 3)] });
  t.falar('a live caiu'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(45_000, 50);
  assert.ok(t.emitidas.filter((m) => m.texto === 'F').length >= 2);
  const m = montar({ respostas: [onda('vitoria', 2)] });
  m.falar('consegui'); m.motor.fimDeFrase(); await m.motor.ciclo();
  await m.rodar(45_000, 50);
  const extras = m.emitidas.filter((x) => x.texto !== 'olha isso').length;
  assert.ok(extras >= 3 && extras <= 4, String(extras));
});

test('momento normal não ganha onda, mesmo com força', async () => {
  const t = montar({ respostas: [onda('normal', 3)] });
  t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(45_000);
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['olha isso']);
});

test('momento forte faz o chat sair mais rápido', async () => {
  const duracao = async (forca) => {
    const t = montar({ respostas: [onda('normal', forca, ['a', 'b', 'c', 'd', 'e', 'f'])] });
    t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
    await t.rodar(60_000);
    return t.emitidas.at(-1).em - t.emitidas[0].em;
  };
  assert.ok(await duracao(3) < await duracao(0));
});

test('memória da live: pedida desde a primeira fala, guardada e depois atualizada a cada minuto', async () => {
  const t = montar({ respostas: [lote([]), { ...lote([]), resumo: 'está na praia com o Luan' }, lote([])] });
  t.falar('cheguei na praia'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[0].pedirResumo, true);
  t.avancar(20_000);
  t.falar('o Luan chegou'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[1].pedirResumo, true);
  assert.equal(t.motor.memoria(), 'está na praia com o Luan');
  t.avancar(10_000);
  t.falar('vamos comer'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[2].resumo, 'está na praia com o Luan');
  assert.equal(t.chamadas[2].pedirResumo, false);
  t.avancar(46_000);
  t.falar('que sol'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[3].pedirResumo, true);
});

test('ninguém vira bordão: a mesma pessoa não repete a mensagem nem manda duas reações curtas seguidas', async () => {
  const bia = (texto) => msg(texto, 'bia');
  const t = montar({ respostas: [
    { mensagens: [bia('eita kkkkkk')], clima: 'normal', forca: 0 },
    { mensagens: [bia('EITA kkk'), bia('kkkkkkkk'), msg('que praia linda', 'luana')], clima: 'normal', forca: 0 },
    { mensagens: [bia('essa água tá gelada né'), bia('Essa água tá gelada, né?')], clima: 'normal', forca: 0 },
  ] });
  for (const fala of ['um', 'dois', 'três']) {
    t.falar(fala); t.motor.fimDeFrase(); await t.motor.ciclo();
    await t.rodar(12_000);
  }
  assert.deepEqual(t.emitidas.map((m) => m.texto), ['eita kkkkkk', 'que praia linda', 'essa água tá gelada né']);
});

test('quem falou demais nas últimas mensagens é avisado para descansar', async () => {
  const t = montar();
  const nick = (await (async () => { t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo(); return t.chamadas[0].ativos[0].nick; })());
  assert.deepEqual(t.chamadas[0].descansar, []);
  for (const texto of ['uma coisa bem comprida', 'outra coisa bem comprida', 'mais uma coisa comprida']) t.motor.registrarReal({ nick, texto });
  t.avancar(10_000);
  t.falar('e aí'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.deepEqual(t.chamadas[1].descansar, [nick]);
});

test('silêncio longo depois de uma fala: o chat estranha uma vez só', async () => {
  const t = montar({ conversaS: 20 });
  t.falar('já volto'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(200_000, 500);
  const conversas = t.chamadas.filter((c) => c.modo === 'conversa');
  assert.ok(conversas.length >= 3);
  assert.equal(conversas.filter((c) => c.silencio).length, 1);
  assert.equal(conversas[0].silencio, false);              // ainda não deu 90 s
});

test('sem nenhuma fala ainda, ninguém estranha o silêncio', async () => {
  const t = montar({ conversaS: 20 });
  await t.rodar(200_000, 500);
  assert.ok(t.chamadas.length >= 3 && t.chamadas.every((c) => !c.silencio));
});

test('momento forte entra na memória já no pedido seguinte', async () => {
  const t = montar({ respostas: [{ ...lote([]), resumo: 'Agora: na praia' }, { ...lote(['eita']), clima: 'susto', forca: 3, graca: undefined }] });
  t.falar('cheguei'); t.motor.fimDeFrase(); await t.motor.ciclo();
  t.avancar(10_000);
  t.falar('caí da prancha'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[1].pedirResumo, false);
  t.avancar(10_000);
  t.falar('tô bem'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.equal(t.chamadas[2].pedirResumo, true);
});

test('hora do dia vai no pedido, com dia da semana e período', async () => {
  assert.equal(descreverHora(new Date(2026, 11, 19, 14, 5)), 'sábado, 14h05 (tarde)');
  assert.match(descreverHora(new Date(2026, 11, 20, 3, 0)), /^domingo, 3h00 \(madrugada\)$/);
  const t = montar();
  t.falar('oi'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.match(t.chamadas[0].quando, /^[a-zçá]+, \d+h\d\d \((madrugada|manhã|tarde|noite)\)$/);
});

test('pergunta do chat fica em aberto por até dois pedidos, para ele responder ou alguém insistir', async () => {
  const t = montar({ respostas: [{ mensagens: [msg('qual praia é essa?', 'rafamoura')], clima: 'normal', forca: 0 }] });
  t.falar('cheguei'); t.motor.fimDeFrase(); await t.motor.ciclo();
  assert.deepEqual(t.chamadas[0].perguntas, []);
  await t.rodar(12_000);
  for (const fala of ['tá sol', 'vou entrar na água', 'tá gelada']) {
    t.falar(fala); t.motor.fimDeFrase(); await t.motor.ciclo();
    await t.rodar(8_000);
  }
  assert.deepEqual(t.chamadas[1].perguntas, [{ nick: 'rafamoura', texto: 'qual praia é essa?' }]);
  assert.equal(t.chamadas[2].perguntas.length, 1);
  assert.deepEqual(t.chamadas[3].perguntas, []);             // depois disso, deixa pra lá
});

test('mensagem de gente real: um personagem responde em seguida, no máximo uma vez a cada 20 s', async () => {
  const t = montar({ respostas: [{ mensagens: [msg('@joao salve mano', 'luana')], clima: 'normal', forca: 0 }] });
  await t.rodar(2_000);
  t.motor.registrarReal({ nick: 'joao', texto: 'salve galera' });
  await t.rodar(2_000);
  assert.equal(t.chamadas.length, 0);                        // ainda "lendo"
  await t.rodar(3_000);
  assert.equal(t.chamadas.length, 1);
  assert.equal(t.chamadas[0].responderReal, true);
  assert.deepEqual(t.chamadas[0].reais, ['joao']);
  t.motor.registrarReal({ nick: 'maria', texto: 'oi' });
  await t.rodar(10_000);
  assert.equal(t.chamadas.filter((c) => c.responderReal).length, 1);
  assert.ok(t.emitidas.some((m) => m.texto === '@joao salve mano'));
});

test('registro da live guarda fala, chat, gente real e memória', async () => {
  const t = montar({ respostas: [{ ...lote(['que praia linda']), resumo: 'Agora: na praia' }] });
  t.motor.registrarReal({ nick: 'joao', texto: 'salve' });
  t.falar('cheguei na praia'); t.motor.fimDeFrase(); await t.motor.ciclo();
  await t.rodar(8_000);
  assert.deepEqual(t.registro, [
    { tipo: 'real', nick: 'joao', texto: 'salve' },
    { tipo: 'fala', texto: 'cheguei na praia' },
    { tipo: 'memoria', texto: 'Agora: na praia' },
    { tipo: 'momento', texto: 'reacao · momento normal 0 · 1 mensagem(ns)' },
    { tipo: 'chat', nick: 'zezinho', texto: 'que praia linda' },
  ]);
});

test('elenco: começa com poucas pessoas e troca uma de tempos em tempos', () => {
  let relogio = 0;
  const elenco = criarElenco({ agora: () => relogio, sorteio: semente(11) });
  const antes = elenco.ativos().map((p) => p.nick);
  assert.equal(antes.length, 6);
  assert.equal(elenco.atualizar(), null);
  relogio += 200_000;
  const troca = elenco.atualizar();
  assert.ok(troca && antes.includes(troca.saiu.nick) && !antes.includes(troca.entrou.nick));
  assert.deepEqual(elenco.recemChegados().map((p) => p.nick), [troca.entrou.nick]);
  relogio += 60_000;
  assert.deepEqual(elenco.recemChegados(), []);
});

test('elenco: quem tem peso maior aparece mais', () => {
  let contagem = 0;
  const s = semente(5);
  for (let i = 0; i < 300; i++) {
    if (criarElenco({ sorteio: s }).ativos().some((p) => p.nick === 'vtzada')) contagem++;
  }
  assert.ok(contagem / 300 > 0.5, String(contagem));        // sem peso seria ~27%
});
