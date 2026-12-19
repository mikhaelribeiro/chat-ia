// O ciclo do chat. Duas peças trabalham juntas:
//
// - ciclo(): roda a cada segundo e decide se é hora de pedir mensagens à IA.
//   Pede uma REAÇÃO quando o streamer termina uma frase (ou fala muito sem pausa)
//   e uma CONVERSA entre o chat quando fica tudo quieto por um tempo.
// - pulsar(): roda várias vezes por segundo e solta as mensagens da fila quando
//   chega a hora de cada uma. Cada mensagem tem seu próprio horário, com tempo
//   de "ler e digitar" e pausas irregulares, então ninguém responde junto.

import { ErroDeChave } from './gerador.js';
import { criarElenco } from './elenco.js';

// Tudo por velocidade 1..5.
export const INTERVALOS_S = [20, 14, 10, 7, 4];        // fala sem pausa: reage no máximo depois disso
export const ENTRE_PEDIDOS_S = [10, 7, 5, 4, 3];       // mínimo entre dois pedidos de reação
export const CONVERSA_S = [45, 32, 24, 17, 12];        // chat quieto há esse tempo: conversa entre si
export const PAUSA_MEDIA_MS = [2600, 2000, 1500, 1100, 800];

const PAUSA_NA_FALA_MS = 1800;   // fala parada esse tempo conta como fim de frase
const HISTORICO_MAX = 30;
const CONTEXTO_MAX = 1200;
const FALHAS_PARA_AVISAR = 3;
const SOBRAS_MAX = 2;            // reações antigas que continuam na fila quando chega fala nova
const RESUMO_CADA_MS = 120_000;  // de quanto em quanto tempo a IA atualiza a memória da live
const SILENCIO_MS = 90_000;      // streamer calado esse tempo: alguém do chat estranha

// Reações curtas que outras pessoas do chat mandam conforme o tipo do momento.
const ONDAS = {
  susto: ['EITA', 'eita', 'mds', 'oxi', 'q isso', 'QUE ISSO', 'caraca', 'vixi', 'meu deus', 'slk'],
  vitoria: ['BOAAA', 'aeeee', 'boa', 'brabo', 'AEEEE', 'é isso', 'monstro', 'boa demais', 'ai sim'],
  vergonha: ['F', 'vish', 'q vergonha kkkk', 'F no chat', 'q mico kkkkk', 'passou vergonha', 'kkkkkk tadinho'],
};

const RISADA = /^(k{3,}|(ks){2,}|(rs){2,}|(ha){2,})/i;
const FINAIS_DE_RISADA = ['', '', '', '', ' mds', ' socorro', ' ele', ' n aguento', ' pdp', ' kkkk'];

export function criarRisada(sorteio = Math.random) {
  const tamanho = 4 + Math.floor(sorteio() * 11);
  const r = sorteio();
  let base;
  if (r < 0.62) base = 'k'.repeat(tamanho);
  else if (r < 0.9) base = 'K'.repeat(tamanho);
  else base = 'ks'.repeat(Math.ceil(tamanho / 2));
  return base + FINAIS_DE_RISADA[Math.floor(sorteio() * FINAIS_DE_RISADA.length)];
}

export function criarMotor({
  gerador,
  transcricao,
  ajustes,
  aoEmitir,
  aoErroDeChave = () => {},
  aoFalha = () => {},
  aoEvento = () => {},   // para o modo diagnóstico: ('pedido' | 'resposta' | 'falha', detalhe)
  agora = () => Date.now(),
  sorteio = Math.random,
  elenco = criarElenco({ agora, sorteio }),
  conversaS = null,      // força o tempo de quietude antes da conversa (o modo demonstração usa menos)
}) {
  const nivel = (lista) => lista[(ajustes.velocidade ?? 3) - 1] ?? lista[2];
  const historico = [];
  let fila = [];            // { mensagem, quando, tipo }
  let contexto = '';
  let emCurso = false;
  let semChave = false;
  let parado = false;
  let falhasSeguidas = 0;
  let avisouFalha = false;
  let fimDeFrase = false;
  let tamanhoVisto = 0;
  let falaMudouEm = agora();
  let falaDesde = null;
  let ultimoPedido = -Infinity;
  let ultimoMovimento = agora();   // última fala, pedido ou mensagem
  let timers = [];
  let resumo = '';                 // memória da live, escrita pela IA
  let resumoPedidoEm = agora();
  let teveFala = false;
  let ultimaFalaEm = agora();
  let estranhouSilencio = false;

  const sortearConversa = () => (conversaS ?? nivel(CONVERSA_S)) * 1000 * (0.7 + sorteio() * 0.6);
  let esperaConversa = sortearConversa();

  // Pausa com cara de gente: quase sempre perto da média, às vezes bem rápida, às vezes demorada.
  const pausaAleatoria = (media) => -Math.log(1 - sorteio() * 0.98) * media;

  function lembrar({ nick, texto }) {
    historico.push({ nick, texto });
    if (historico.length > HISTORICO_MAX) historico.splice(0, historico.length - HISTORICO_MAX);
  }

  // Em momento forte, outras pessoas do chat reagem junto: risada, susto, comemoração ou "F".
  function comOnda(mensagens, clima, forca) {
    if (clima === 'normal') return mensagens;
    const r = sorteio();
    let desejadas = forca >= 3 ? 2 + Math.floor(r * 2) : forca === 2 ? 1 + Math.floor(r * 2) : forca === 1 && r < 0.35 ? 1 : 0;
    if (clima === 'engracado') desejadas -= Math.floor(mensagens.filter((m) => RISADA.test(m.texto)).length / 2);
    if (desejadas <= 0) return mensagens;
    const lote = [...mensagens];
    const ativos = elenco.ativos();
    const falaram = new Set(mensagens.map((m) => m.nick));
    const livres = ativos.filter((p) => !falaram.has(p.nick));
    const opcoes = [...(ONDAS[clima] ?? [])];
    const reacao = () => {
      // Vergonha mistura "F" com risada; graça é só risada.
      if (!opcoes.length || (clima === 'vergonha' && sorteio() < 0.4)) return criarRisada(sorteio);
      return opcoes.splice(Math.floor(sorteio() * opcoes.length), 1)[0];
    };
    for (let i = 0; i < desejadas; i++) {
      const fonte = livres.length ? livres : ativos;
      const p = fonte.splice(Math.floor(sorteio() * fonte.length), 1)[0] ?? ativos[0];
      if (!p) break;
      const onde = Math.floor(sorteio() * (Math.ceil(lote.length / 2) + 1));
      lote.splice(onde, 0, { nick: p.nick, cor: p.cor, texto: reacao(), ia: true });
    }
    return lote;
  }

  function agendar(mensagens, tipo, forca = 0) {
    if (!mensagens.length) return;
    if (tipo === 'reacao') {
      // O assunto mudou: some a conversa solta e só sobram as reações mais próximas.
      fila = fila.filter((x) => x.tipo === 'reacao').slice(0, SOBRAS_MAX);
    }
    // Momento forte: o chat acelera.
    const media = nivel(PAUSA_MEDIA_MS) * (forca >= 3 ? 0.5 : forca === 2 ? 0.75 : 1);
    const inicio = agora();
    // Primeira reação: o tempo de alguém ler/ouvir e começar a digitar.
    let t = tipo === 'reacao' ? 500 + sorteio() * 1500 : sorteio() * 1200;
    const horarios = [];
    mensagens.forEach((m, i) => {
      if (i > 0) t += 250 + pausaAleatoria(media);
      // Mensagem longa demora mais para ser digitada; risada sai rápido.
      if (!RISADA.test(m.texto)) t += Math.min(3000, m.texto.length * 35) * (0.2 + sorteio() * 0.5);
      horarios.push(t);
    });
    // Não deixa o lote se arrastar demais: tudo sai em até ~1,5 ciclo.
    const teto = nivel(INTERVALOS_S) * 1500;
    const fim = horarios[horarios.length - 1];
    const escala = fim > teto ? teto / fim : 1;
    let anterior = -Infinity;
    mensagens.forEach((mensagem, i) => {
      const quando = Math.max(inicio + horarios[i] * escala, anterior + 250);
      anterior = quando;
      fila.push({ mensagem, quando, tipo });
    });
    fila.sort((a, b) => a.quando - b.quando);
  }

  async function pedir(modo) {
    emCurso = true;
    ultimoPedido = agora();
    ultimoMovimento = agora();
    const fala = modo === 'reacao' ? transcricao.tomarNovo() : '';
    fimDeFrase = false;
    falaDesde = null;
    tamanhoVisto = 0;
    if (fala) {
      teveFala = true;
      ultimaFalaEm = agora();
      estranhouSilencio = false;
    }
    const pedirResumo = modo === 'reacao' && contexto.length > 0 && agora() - resumoPedidoEm >= RESUMO_CADA_MS;
    if (pedirResumo) resumoPedidoEm = agora();
    const silencio = modo === 'conversa' && teveFala && !estranhouSilencio && agora() - ultimaFalaEm >= SILENCIO_MS;
    if (silencio) estranhouSilencio = true;
    aoEvento('pedido', { modo, fala });
    let resposta;
    try {
      resposta = await gerador.gerar({
        modo,
        fala,
        contexto,
        resumo,
        pedirResumo,
        silencio,
        historico: [...historico],
        ajustes,
        ativos: elenco.ativos(),
        recemChegados: elenco.recemChegados(),
      });
    } catch (erro) {
      aoEvento('falha', { motivo: String(erro?.message ?? erro) });
      if (erro instanceof ErroDeChave) {
        semChave = true;
        aoErroDeChave();
      } else if (++falhasSeguidas >= FALHAS_PARA_AVISAR && !avisouFalha) {
        avisouFalha = true;
        aoFalha(true);
      }
      return;
    } finally {
      if (fala) contexto = `${contexto} ${fala}`.trim().slice(-CONTEXTO_MAX);
      emCurso = false;
    }
    const mensagens = Array.isArray(resposta) ? resposta : (resposta?.mensagens ?? []);
    // Aceita também o formato antigo, só com "graca".
    const forca = resposta?.forca ?? resposta?.graca ?? 0;
    const clima = resposta?.clima ?? (forca > 0 ? 'engracado' : 'normal');
    if (resposta?.resumo) resumo = resposta.resumo;
    aoEvento('resposta', { quantas: mensagens.length, clima, forca });
    falhasSeguidas = 0;
    if (avisouFalha) {
      avisouFalha = false;
      aoFalha(false);
    }
    if (parado) return;
    agendar(modo === 'reacao' ? comOnda(mensagens, clima, forca) : mensagens, modo, forca);
  }

  async function ciclo() {
    if (emCurso || semChave) return;
    elenco.atualizar();
    const t = agora();
    const tamanho = transcricao.tamanhoNovo();
    if (tamanho > 0) {
      ultimoMovimento = t;
      if (falaDesde === null) falaDesde = t;
      if (tamanho !== tamanhoVisto) {
        tamanhoVisto = tamanho;
        falaMudouEm = t;
      }
      const pronta = fimDeFrase
        || t - falaMudouEm >= PAUSA_NA_FALA_MS
        || t - falaDesde >= nivel(INTERVALOS_S) * 1000;
      if (pronta && t - ultimoPedido >= nivel(ENTRE_PEDIDOS_S) * 1000) await pedir('reacao');
      return;
    }
    fimDeFrase = false;
    if (fila.length === 0 && t - ultimoMovimento >= esperaConversa) {
      esperaConversa = sortearConversa();
      await pedir('conversa');
    }
  }

  function pulsar() {
    const t = agora();
    while (fila.length && fila[0].quando <= t && !parado) {
      const { mensagem } = fila.shift();
      lembrar(mensagem);
      ultimoMovimento = t;
      aoEmitir(mensagem);
    }
  }

  return {
    ciclo,
    pulsar,
    // O Moblin avisou que a frase acabou (limpou a transcrição): pode reagir já.
    fimDeFrase() {
      fimDeFrase = true;
    },
    registrarReal(mensagem) {
      lembrar(mensagem);
      ultimoMovimento = agora();
    },
    pendentes: () => fila.length,
    memoria: () => resumo,
    iniciar() {
      parado = false;
      timers.forEach(clearInterval);
      timers = [setInterval(() => { ciclo(); }, 1000), setInterval(pulsar, 150)];
    },
    parar() {
      parado = true;
      fila = [];
      timers.forEach(clearInterval);
      timers = [];
    },
  };
}
