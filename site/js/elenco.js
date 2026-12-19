// Quem está "ativo" no chat agora. Chat de live de verdade tem um núcleo de
// poucas pessoas falando, que muda devagar: de tempos em tempos alguém sai e
// outro chega. Isso deixa o chat com cara de gente, e não de 20 bots ao mesmo tempo.

import { PERSONAGENS } from './personagens.js';

export const TAMANHO_ELENCO = 6;
const TROCA_MIN_MS = 90_000;
const TROCA_MAX_MS = 180_000;
const CHEGADA_MS = 40_000;   // por quanto tempo quem chegou conta como "acabou de chegar"

const pesoDe = (p) => (Number.isFinite(p.peso) && p.peso > 0 ? p.peso : 1);

function sortearPorPeso(lista, sorteio) {
  const total = lista.reduce((s, p) => s + pesoDe(p), 0);
  let alvo = sorteio() * total;
  for (const p of lista) {
    alvo -= pesoDe(p);
    if (alvo < 0) return p;
  }
  return lista[lista.length - 1];
}

export function criarElenco({
  personagens = PERSONAGENS,
  tamanho = TAMANHO_ELENCO,
  agora = () => Date.now(),
  sorteio = Math.random,
} = {}) {
  const ativos = [];
  const chegadas = new Map();   // nick -> quando chegou
  const intervalo = () => TROCA_MIN_MS + sorteio() * (TROCA_MAX_MS - TROCA_MIN_MS);
  let proximaTroca = agora() + intervalo();

  const fora = () => personagens.filter((p) => !ativos.includes(p));

  while (ativos.length < Math.min(tamanho, personagens.length)) {
    ativos.push(sortearPorPeso(fora(), sorteio));
  }

  return {
    ativos: () => [...ativos],
    // Quem chegou há pouco (a IA pode fazer essa pessoa cumprimentar ou perguntar o que rolou).
    recemChegados() {
      const t = agora();
      return ativos.filter((p) => t - (chegadas.get(p.nick) ?? -Infinity) < CHEGADA_MS);
    },
    // Troca uma pessoa quando chega a hora. Devolve { saiu, entrou } ou null.
    atualizar() {
      if (agora() < proximaTroca || fora().length === 0) return null;
      proximaTroca = agora() + intervalo();
      // Quem pesa mais (os amigos do canal) sai menos.
      const candidatos = ativos.map((p) => ({ ...p, peso: 1 / pesoDe(p), original: p }));
      const saiu = sortearPorPeso(candidatos, sorteio).original;
      const entrou = sortearPorPeso(fora(), sorteio);
      ativos.splice(ativos.indexOf(saiu), 1, entrou);
      chegadas.set(entrou.nick, agora());
      return { saiu, entrou };
    },
  };
}
