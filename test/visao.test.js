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
  assert.equal(t.urls[0], 'https://web.kick.com/api/v1/channels/123/thumbnail.jpeg?height=720');
  assert.equal(await t.visao.obter(), null);
  t.avancar(IMAGEM_CADA_MS);
  await t.visao.obter();
  assert.ok(t.urls[1].endsWith('height=480'));              // alterna o tamanho para fugir do cache
  assert.match(t.visao.estado(), /^enviada às/);
});

test('visão: com proxy, baixa pelo endereço do Worker em vez de ir direto na Kick', async () => {
  const t = montar({ extra: { proxy: 'https://chat-ia.mika.workers.dev/' } });
  await t.visao.obter();
  assert.equal(t.urls[0], 'https://chat-ia.mika.workers.dev/?canal=123&altura=720');
  assert.match(t.visao.estado(), /^enviada às/);
});

test('visão: live fora do ar não devolve imagem e avisa no estado', async () => {
  const t = montar({ resposta: () => ({ ok: false, status: 404 }) });
  assert.equal(await t.visao.obter(), null);
  assert.match(t.visao.estado(), /status 404/);
});

test('visão: se o navegador bloquear, passa a mandar só o endereço (ou nada, se a IA não aceitar)', async () => {
  const t = montar({ resposta: () => { throw new TypeError('Failed to fetch'); } });
  assert.deepEqual(await t.visao.obter(), { tipo: 'url', url: 'https://web.kick.com/api/v1/channels/123/thumbnail.jpeg?height=720' });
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
  assert.ok(user.includes('ou do que está aparecendo na imagem'));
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

test('cena: a IA descreve a imagem, o motor guarda e manda nos pedidos seguintes sem imagem', async () => {
  const pedidos = [];
  let relogio = 1_000_000;
  let comImagem = true;
  const transcricao = criarTranscricao();
  const motor = criarMotor({
    gerador: { gerar: async (p) => { pedidos.push(p); return p.imagem ? { mensagens: [], cena: 'na praia, segurando um coco' } : { mensagens: [] }; } },
    transcricao, ajustes: A, aoEmitir: () => {}, agora: () => relogio,
    visao: { obter: async () => (comImagem ? { tipo: 'url', url: 'u' } : null), recusada: () => {} },
  });
  const falar = async (fala) => { transcricao.limpar(); transcricao.receber(0, fala); motor.fimDeFrase(); await motor.ciclo(); };
  await falar('um');
  comImagem = false; relogio += 20_000;
  await falar('dois');
  assert.equal(pedidos[1].cena, 'na praia, segurando um coco');
  assert.equal(pedidos[0].cenaNova, false);
  assert.equal(pedidos[1].cenaNova, true);                   // cena nova: o pedido seguinte tem que comentar
  assert.equal(Math.round(pedidos[1].cenaHa), 20);
  assert.equal(motor.cena(), 'na praia, segurando um coco');
  relogio += 200_000;
  await falar('três');
  assert.equal(pedidos[2].cena, '');                         // cena velha demais não vale mais
});

test('prompt: com imagem pede comentário do que se vê e a descrição da cena; sem imagem usa a cena guardada', () => {
  const com = montarPrompt({ fala: 'x', ajustes: A, imagem: { tipo: 'url', url: 'u' } });
  assert.ok(com.user.includes('falam de algo que dá para VER na imagem e que ele não disse'));
  assert.ok(com.user.includes('campo "cena"'));
  assert.ok(com.user.includes('inimigo da moda'));
  assert.ok(com.user.includes('NÃO fique descrevendo a aparência'));
  assert.ok(com.user.includes('campo "cena"'));
  const depois = montarPrompt({ fala: 'x', ajustes: A, cena: 'na praia, segurando um coco', cenaHa: 24 });
  assert.ok(depois.user.includes('há cerca de 20 segundos, na última imagem (pode já ter mudado, não afirme que ainda está assim):\n<cena>\nna praia, segurando um coco\n</cena>'));
  assert.ok(depois.system.includes('O chat está ASSISTINDO'));
  assert.ok(!depois.system.includes('Você NÃO vê a imagem'));
  assert.ok(!depois.user.includes('campo "cena"'));
});

test('prompt: calado com imagem, o assunto principal é o que aparece; cena nova cobra comentário; imagem anterior serve de comparação', () => {
  const calado = montarPrompt({ modo: 'conversa', ajustes: A, imagem: { tipo: 'url', url: 'u' }, cena: 'sentado no quarto' }).user;
  assert.ok(calado.includes('o assunto principal agora é o que aparece'));
  assert.ok(calado.includes('imagem ATUAL da live'));
  assert.ok(calado.includes('ignore cenas antigas'));
  assert.ok(!calado.includes('Na imagem anterior aparecia'));   // nada de âncora na cena velha
  const nova = montarPrompt({ fala: 'x', ajustes: A, cena: 'na cozinha', cenaHa: 10, cenaNova: true }).user;
  assert.ok(nova.includes('A cena descrita acima é nova e o chat ainda não comentou'));
  assert.ok(!montarPrompt({ fala: 'x', ajustes: A, cena: 'na cozinha', cenaHa: 10 }).user.includes('ainda não comentou'));
});
