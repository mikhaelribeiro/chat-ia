// O ciclo do chat: de tempos em tempos pega a fala nova, pede mensagens ao
// gerador e as solta uma a uma, com um intervalo entre elas.

import { ErroDeChave } from './gerador.js';

export const INTERVALOS_S = [20, 14, 10, 7, 4];   // velocidade 1..5
const HISTORICO_MAX = 15;
const CONTEXTO_MAX = 300;
const FALHAS_PARA_AVISAR = 3;

export function criarMotor({
  gerador,
  transcricao,
  ajustes,
  aoEmitir,
  aoErroDeChave = () => {},
  aoFalha = () => {},
  aoEvento = () => {},   // para o modo diagnóstico: ('pedido' | 'resposta' | 'falha', detalhe)
  ociosoMs = 45_000,
  agora = () => Date.now(),
  esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  sorteio = Math.random,
}) {
  const historico = [];
  let emCurso = false;
  let parado = false;
  let semChave = false;
  let falhasSeguidas = 0;
  let avisouFalha = false;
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
      aoEvento('pedido', { fala, ocioso });
      try {
        mensagens = await gerador.gerar({ fala, antes, historico: [...historico], ajustes, ocioso });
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
        if (fala) antes = fala.slice(-CONTEXTO_MAX);
      }

      aoEvento('resposta', { quantas: mensagens.length });
      falhasSeguidas = 0;
      if (avisouFalha) {
        avisouFalha = false;
        aoFalha(false);
      }

      // Espalha as mensagens pelo tempo do ciclo, para o chat parecer contínuo
      // e todas saírem antes do próximo pedido.
      const cicloMs = (INTERVALOS_S[ajustes.velocidade - 1] ?? INTERVALOS_S[2]) * 1000;
      const pausa = Math.min(1800, Math.max(350, (cicloMs * 0.7) / Math.max(1, mensagens.length)));
      for (let i = 0; i < mensagens.length; i++) {
        if (i > 0) await esperar(pausa * (0.6 + sorteio() * 0.8));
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
