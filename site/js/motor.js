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
import { PERSONAGENS } from './personagens.js';

// Tudo por velocidade 1..5.
export const INTERVALOS_S = [20, 14, 10, 7, 4];        // fala sem pausa: reage no máximo depois disso
export const ENTRE_PEDIDOS_S = [12, 9, 7, 5, 4];       // mínimo entre dois pedidos de reação
export const CONVERSA_S = [75, 55, 40, 28, 18];        // chat quieto há esse tempo: conversa entre si
export const PAUSA_MEDIA_MS = [4200, 3300, 2600, 1800, 1200];

const PAUSA_NA_FALA_MS = 3000;   // fala parada esse tempo conta como fim de frase
const FALA_CURTA = 15;           // letras: pedaço menor que isso espera o resto da frase
const HISTORICO_MAX = 30;
const CONTEXTO_MAX = 2000;
const FALHAS_PARA_AVISAR = 3;
const SOBRAS_MAX = 2;            // reações antigas que continuam na fila quando chega fala nova
const RESUMO_CADA_MS = 45_000;   // de quanto em quanto tempo a IA atualiza a memória da live
const SILENCIO_MS = 90_000;      // streamer calado esse tempo: alguém do chat estranha

// Enxurrada: o que o chat inteiro manda junto em momento forte. Repetir é o ponto
// (vários "F", vários "W"), cada um de uma pessoa diferente.
const RAJADAS = {
  susto: ['EITA', 'eita', 'EITA', 'mds', 'oxi', 'QUE ISSO', 'q isso', 'caraca', 'slk', 'meu deus'],
  vitoria: ['W', 'W', 'W', 'GG', 'GG', 'gg', 'W demais', 'WWWW', 'brabo', 'amassou', 'BOAAA'],
  vergonha: ['L', 'L', 'F', 'F', 'vish', 'q mico', 'perdeu aura'],
  queda: ['F', 'F', 'F', 'F', 'f', 'FFFF', 'F no chat', 'caiu', 'F'],
};

// Reações curtas que outras pessoas do chat mandam conforme o tipo do momento.
const ONDAS = {
  queda: ['F', 'caiu?', 'travou aqui'],
  susto: ['EITA', 'eita', 'mds', 'oxi', 'q isso', 'QUE ISSO', 'caraca', 'vixi', 'meu deus', 'slk'],
  vitoria: ['BOAAA', 'aeeee', 'boa', 'brabo', 'AEEEE', 'é isso', 'monstro', 'boa demais', 'ai sim'],
  vergonha: ['F', 'vish', 'q vergonha kkkk', 'F no chat', 'q mico kkkkk', 'passou vergonha', 'kkkkkk tadinho'],
};

const RISADA = /^(k{3,}|(ks){2,}|(rs){2,}|(ha){2,})/i;
const FINAIS_DE_RISADA = ['', '', '', '', ' mds', ' socorro', ' ele', ' n aguento', ' pdp', ' kkkk'];

// Compara mensagens ignorando maiúsculas, acentos, pontuação e letras repetidas ("eita kkkkk" = "EITA kkk").
const essencia = (texto) => texto.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');
// Reação curta, sem conteúdo: risada, "eita", "boa", "F"...
const ehReacao = (texto) => RISADA.test(texto) || essencia(texto).length <= 8;
const PERGUNTAS_MAX = 3;         // perguntas do chat lembradas para ver se o streamer responde
const PERGUNTA_VALE_MS = 120_000;
const REAL_ESPERA_MS = 3000;     // tempo de alguém ler a mensagem real antes de responder
const REAL_CADA_MS = 20_000;     // no máximo uma resposta a gente real nesse intervalo
const REAIS_MAX = 8;
const CENA_VALE_MS = 75_000;     // por quanto tempo a descrição da última imagem ainda vale

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
// "sábado, 14h30 (tarde)", no horário do aparelho.
export function descreverHora(data) {
  const h = data.getHours();
  const periodo = h < 6 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite';
  return `${DIAS[data.getDay()]}, ${h}h${String(data.getMinutes()).padStart(2, '0')} (${periodo})`;
}

const FALOU_DEMAIS = 3;          // mensagens entre as 10 últimas para a pessoa descansar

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
  aoRegistro = () => {},  // tudo o que acontece, para o registro da live
  personagens = PERSONAGENS,   // de onde sai a enxurrada de reações
  visao = null,          // imagem da live (ver visao.js); sem ela o chat segue só a fala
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
  let cena = '';                   // o que a IA viu na última imagem da live
  let cenaEm = -Infinity;
  let cenaNova = false;            // a cena mudou e o chat ainda não teve um pedido para comentar
  let perguntas = [];              // { nick, texto, em, vistas }
  const reais = [];                // nicks de gente real, os mais recentes no fim
  let realEm = null;               // quando chegou a mensagem real ainda sem resposta
  let ultimaRespostaAReal = -Infinity;

  const sortearConversa = () => (conversaS ?? nivel(CONVERSA_S)) * 1000 * (0.7 + sorteio() * 0.6);
  let esperaConversa = sortearConversa();

  // Pausa com cara de gente: quase sempre perto da média, às vezes bem rápida, às vezes demorada.
  const pausaAleatoria = (media) => -Math.log(1 - sorteio() * 0.98) * media;

  function lembrar({ nick, texto }) {
    historico.push({ nick, texto });
    if (historico.length > HISTORICO_MAX) historico.splice(0, historico.length - HISTORICO_MAX);
  }

  // Últimas mensagens de uma pessoa, contando as que ainda estão na fila.
  const ultimasDe = (nick, extras = []) => [...historico, ...fila.map((x) => x.mensagem), ...extras]
    .filter((m) => m.nick === nick).slice(-3).map((m) => m.texto);

  // Tira o que soaria como bordão: a pessoa repetindo o que já disse, ou mandando
  // duas reações curtas seguidas ("eita kkkk" e depois "kkkkk").
  function semRepeticao(mensagens) {
    const aceitas = [];
    for (const m of mensagens) {
      const ultimas = ultimasDe(m.nick, aceitas);
      const anterior = ultimas.at(-1);
      if (ultimas.some((t) => essencia(t) === essencia(m.texto))) continue;
      if (anterior !== undefined && ehReacao(anterior) && ehReacao(m.texto)) continue;
      aceitas.push(m);
    }
    return aceitas;
  }

  // Quem mais falou nas últimas mensagens dá vez aos outros.
  function quemDescansa() {
    const conta = new Map();
    for (const m of historico.slice(-10)) conta.set(m.nick, (conta.get(m.nick) ?? 0) + 1);
    return elenco.ativos().map((p) => p.nick).filter((n) => (conta.get(n) ?? 0) >= FALOU_DEMAIS);
  }

  // Mutirão: muita gente diferente mandando a MESMA palavra/pedido, com variações,
  // como no chat grande (vários "pula", "piscina", "mostra"). Repetir é o ponto.
  function variarChante(palavra, sorteio) {
    const r = sorteio();
    if (r < 0.28) return palavra.toUpperCase();
    if (r < 0.5) return palavra + palavra.slice(-1).repeat(1 + Math.floor(sorteio() * 3));   // piscinaa
    if (r < 0.62) return palavra + ' ' + 'k'.repeat(3 + Math.floor(sorteio() * 6));
    if (r < 0.72) return palavra + '!!';
    return palavra;
  }

  function comChante(mensagens, chante, forca) {
    const quantas = 5 + Math.floor(sorteio() * (forca >= 2 ? 8 : 5));    // 5 a 12
    const falaram = new Set(mensagens.map((m) => m.nick));
    const livres = personagens.filter((p) => !falaram.has(p.nick));
    const rajada = [];
    for (let i = 0; i < quantas && livres.length; i++) {
      const p = livres.splice(Math.floor(sorteio() * livres.length), 1)[0];
      rajada.push({ nick: p.nick, cor: p.cor, texto: variarChante(chante, sorteio), ia: true, rajada: true });
    }
    // O mutirão vem primeiro, as mensagens com conteúdo logo depois.
    return [...rajada, ...mensagens];
  }

  // Em momento forte o chat inteiro reage junto, cada pessoa com a sua mensagem,
  // quase ao mesmo tempo: kkkk, F, W, GG, EITA. Em momento fraco, só uma ou outra pessoa.
  function comOnda(mensagens, clima, forca) {
    if (clima === 'normal' || forca <= 0) return mensagens;
    const falaram = new Set(mensagens.map((m) => m.nick));
    const r = sorteio();
    if (forca >= 2) {
      // Enxurrada: entra gente além dos ativos, como o chat inteiro acordando.
      const quantas = forca >= 3 ? 6 + Math.floor(r * 4) : 3 + Math.floor(r * 2);
      const livres = personagens.filter((p) => !falaram.has(p.nick));
      const opcoes = RAJADAS[clima] ?? [];
      const rajada = [];
      for (let i = 0; i < quantas && livres.length; i++) {
        const p = livres.splice(Math.floor(sorteio() * livres.length), 1)[0];
        const risada = !opcoes.length || (clima === 'vergonha' && sorteio() < 0.35);
        const texto = risada ? criarRisada(sorteio) : opcoes[Math.floor(sorteio() * opcoes.length)];
        rajada.push({ nick: p.nick, cor: p.cor, texto, ia: true, rajada: true });
      }
      // A enxurrada sai inteira primeiro, tudo junto; os comentários com conteúdo vêm logo depois.
      return [...rajada, ...mensagens];
    }
    if (r >= 0.35) return mensagens;
    if (clima === 'engracado' && mensagens.some((m) => RISADA.test(m.texto))) return mensagens;
    // Só entra quem não falou agora e cuja última mensagem não foi outra reação curta.
    const livres = elenco.ativos().filter((p) => !falaram.has(p.nick) && !ehReacao(ultimasDe(p.nick).at(-1) ?? 'mensagem com conteúdo'));
    if (!livres.length) return mensagens;
    const p = livres[Math.floor(sorteio() * livres.length)];
    const opcoes = ONDAS[clima] ?? [];
    const texto = opcoes.length ? opcoes[Math.floor(sorteio() * opcoes.length)] : criarRisada(sorteio);
    const lote = [...mensagens];
    lote.splice(Math.floor(sorteio() * (lote.length + 1)), 0, { nick: p.nick, cor: p.cor, texto, ia: true });
    return lote;
  }

  function agendar(mensagens, tipo, forca = 0) {
    if (!mensagens.length) return;
    // Momento forte: o chat acelera.
    const media = nivel(PAUSA_MEDIA_MS) * (forca >= 3 ? 0.5 : forca === 2 ? 0.75 : 1);
    const inicio = agora();
    // Primeira reação: o tempo de alguém ler/ouvir e começar a digitar.
    let t = tipo === 'reacao' ? 1200 + sorteio() * 2300 : 500 + sorteio() * 2000;
    const horarios = [];
    mensagens.forEach((m, i) => {
      // Na enxurrada, todo mundo manda quase junto.
      if (i > 0) t += m.rajada ? 90 + sorteio() * 380 : 600 + pausaAleatoria(media);
      // Mensagem longa demora mais para ser digitada; risada sai rápido.
      if (!m.rajada && !RISADA.test(m.texto)) t += Math.min(3000, m.texto.length * 35) * (0.2 + sorteio() * 0.5);
      horarios.push(t);
    });
    // Não deixa o lote se arrastar demais: tudo sai em até ~3 ciclos.
    const teto = nivel(INTERVALOS_S) * 3000;
    const fim = horarios[horarios.length - 1];
    const escala = fim > teto ? teto / fim : 1;
    let anterior = -Infinity;
    mensagens.forEach(({ rajada, ...mensagem }, i) => {
      const quando = Math.max(inicio + horarios[i] * escala, anterior + (rajada ? 90 : 500));
      anterior = quando;
      fila.push({ mensagem, quando, tipo });
    });
    fila.sort((a, b) => a.quando - b.quando);
  }

  async function pedir(modo, { responderReal = false } = {}) {
    emCurso = true;
    realEm = null;   // qualquer pedido já leva a mensagem real no histórico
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
    // A memória nasce já na primeira fala e depois é atualizada a cada minuto.
    const pedirResumo = modo === 'reacao' && Boolean(fala) && (!resumo || agora() - resumoPedidoEm >= RESUMO_CADA_MS);
    if (pedirResumo) resumoPedidoEm = agora();
    const silencio = modo === 'conversa' && teveFala && !estranhouSilencio && agora() - ultimaFalaEm >= SILENCIO_MS;
    if (silencio) estranhouSilencio = true;
    // Perguntas do chat que ele pode ter respondido (ou ignorado) nesta fala.
    perguntas = perguntas.filter((q) => agora() - q.em < PERGUNTA_VALE_MS && q.vistas < 2);
    const emAberto = modo === 'reacao' ? perguntas.filter((q) => agora() - q.em >= 4000) : [];
    emAberto.forEach((q) => { q.vistas++; });
    if (fala) aoRegistro({ tipo: 'fala', texto: fala });
    aoEvento('pedido', { modo, fala });
    let resposta;
    try {
      const imagem = visao ? await visao.obter().catch(() => null) : null;
      resposta = await gerador.gerar({
        imagem,
        cena: agora() - cenaEm < CENA_VALE_MS ? cena : '',
        cenaNova: cenaNova && agora() - cenaEm < CENA_VALE_MS,
        cenaHa: (agora() - cenaEm) / 1000,
        aoImagemRecusada: (motivo) => visao?.recusada(motivo),
        modo,
        fala,
        contexto,
        resumo,
        pedirResumo,
        silencio,
        descansar: quemDescansa(),
        quando: descreverHora(new Date(agora())),
        perguntas: emAberto.map(({ nick, texto }) => ({ nick, texto })),
        reais: [...reais],
        responderReal,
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
    // Momento forte merece entrar na memória já no próximo pedido.
    if (forca >= 2) resumoPedidoEm = -Infinity;
    // O pedido que acabou de voltar já teve a chance de comentar a cena que estava pendente.
    cenaNova = false;
    if (resposta?.cena) {
      if (resposta.cena !== cena) {
        aoRegistro({ tipo: 'cena', texto: resposta.cena });
        cenaNova = true;
      }
      cena = resposta.cena;
      cenaEm = agora();
    }
    if (resposta?.resumo) {
      if (resposta.resumo !== resumo) aoRegistro({ tipo: 'memoria', texto: resposta.resumo });
      resumo = resposta.resumo;
    }
    aoEvento('resposta', { quantas: mensagens.length, clima, forca });
    falhasSeguidas = 0;
    if (avisouFalha) {
      avisouFalha = false;
      aoFalha(false);
    }
    if (parado) return;
    if (modo === 'reacao' && mensagens.length) {
      // O assunto mudou: some a conversa solta e só sobram as reações mais próximas.
      fila = fila.filter((x) => x.tipo === 'reacao').slice(0, SOBRAS_MAX);
    }
    const limpas = semRepeticao(mensagens);
    aoRegistro({ tipo: 'momento', texto: `${responderReal ? 'resposta a pessoa real' : modo} · momento ${clima} ${forca}${resposta?.chante ? ` · mutirão "${resposta.chante}"` : ''} · ${limpas.length} mensagem(ns)${mensagens.length > limpas.length ? `, ${mensagens.length - limpas.length} cortada(s) por repetição` : ''}` });
    const chante = resposta?.chante ?? '';
    let lote = limpas;
    if (chante) lote = comChante(limpas, chante, forca);
    else if (modo === 'reacao') lote = comOnda(limpas, clima, forca);
    agendar(lote, modo, forca);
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
        || (t - falaMudouEm >= PAUSA_NA_FALA_MS && tamanho >= FALA_CURTA)
        || t - falaDesde >= nivel(INTERVALOS_S) * 1000;
      if (pronta && t - ultimoPedido >= nivel(ENTRE_PEDIDOS_S) * 1000) await pedir('reacao');
      return;
    }
    fimDeFrase = false;
    // Alguém de verdade escreveu: um personagem responde, sem deixar o chat real dominar a conversa.
    if (realEm !== null && t - realEm >= REAL_ESPERA_MS && t - ultimaRespostaAReal >= REAL_CADA_MS
        && t - ultimoPedido >= nivel(ENTRE_PEDIDOS_S) * 1000) {
      ultimaRespostaAReal = t;
      await pedir('conversa', { responderReal: true });
      return;
    }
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
      if (mensagem.texto.includes('?')) {
        perguntas.push({ nick: mensagem.nick, texto: mensagem.texto, em: t, vistas: 0 });
        if (perguntas.length > PERGUNTAS_MAX) perguntas.shift();
      }
      aoRegistro({ tipo: 'chat', nick: mensagem.nick, texto: mensagem.texto });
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
      realEm = agora();
      const onde = reais.indexOf(mensagem.nick);
      if (onde !== -1) reais.splice(onde, 1);
      reais.push(mensagem.nick);
      if (reais.length > REAIS_MAX) reais.shift();
      aoRegistro({ tipo: 'real', nick: mensagem.nick, texto: mensagem.texto });
    },
    pendentes: () => fila.length,
    memoria: () => resumo,
    cena: () => cena,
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
