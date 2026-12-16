// O ciclo do chat: de tempos em tempos pega a fala nova, pede mensagens ao
// gerador e as solta uma a uma, com um intervalo entre elas.

import { ErroDeChave } from './gerador.js';

export const INTERVALOS_S = [20, 14, 10, 7, 4];   // velocidade 1..5
const HISTORICO_MAX = 15;
const CONTEXTO_MAX = 300;

export function criarMotor({
  gerador,
  transcricao,
  ajustes,
  aoEmitir,
  aoErroDeChave = () => {},
  ociosoMs = 45_000,
  agora = () => Date.now(),
  esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  sorteio = Math.random,
}) {
  const historico = [];
  let emCurso = false;
  let parado = false;
  let semChave = false;
  let ultimaAtividade = agora();
  let antes = '';
  let timer = null;

  function lembrar({ nick, texto }) {
    historico.push({ nick, texto });
    if (historico.length > HISTORICO_MAX) historico.splice(0, historico.length - HISTORICO_MAX);
  }

  async function ciclo() {
    if (emCurso || semChave) return;
    emCurso = true;
    try {
      const fala = transcricao.tomarNovo();
      let ocioso = false;
      if (!fala) {
        if (agora() - ultimaAtividade < ociosoMs) return;
        ocioso = true;
      }
      ultimaAtividade = agora();

      let mensagens = [];
      try {
        mensagens = await gerador.gerar({ fala, antes, historico: [...historico], ajustes, ocioso });
      } catch (erro) {
        if (erro instanceof ErroDeChave) {
          semChave = true;
          aoErroDeChave();
        }
        return;
      } finally {
        if (fala) antes = fala.slice(-CONTEXTO_MAX);
      }

      for (let i = 0; i < mensagens.length; i++) {
        if (i > 0) await esperar(600 + sorteio() * 1900);
        if (parado) break;
        lembrar(mensagens[i]);
        aoEmitir(mensagens[i]);
      }
    } finally {
      emCurso = false;
    }
  }

  return {
    ciclo,
    registrarReal(mensagem) {
      lembrar(mensagem);
    },
    iniciar() {
      parado = false;
      clearInterval(timer);
      const segundos = INTERVALOS_S[ajustes.velocidade - 1] ?? INTERVALOS_S[2];
      timer = setInterval(() => { ciclo(); }, segundos * 1000);
    },
    parar() {
      parado = true;
      clearInterval(timer);
      timer = null;
    },
  };
}
