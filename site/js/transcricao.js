// Extrai só a fala nova da transcrição que o Moblin entrega ao widget.
//
// Comportamento do Moblin (Moblin/Various/SpeechToText.swift):
// - cada aviso traz uma janela { position, text }: `text` é o fim da
//   transcrição e `position` é a posição do primeiro caractere dela;
// - o texto é parcial: o trecho mais recente pode ser reescrito no aviso
//   seguinte ("vinte e cinco" vira "25"), mudando inclusive de tamanho;
// - a janela desliza (guarda uns 150 caracteres antigos + a frase atual);
// - depois de ~5 s de silêncio vem um aviso de limpeza e a posição volta a 0.
//
// Por causa das reescritas, "o que já foi entregue" é comparado por palavras
// com a última janela entregue, e não por posição de caractere.

const MAXIMO = 600;

const juntar = (a, b) => `${a} ${b}`.replace(/\s+/g, ' ').trim();
const palavras = (texto) => texto.split(/\s+/).filter(Boolean);
const igual = (a, b) => a.toLowerCase() === b.toLowerCase();

// Onde, em `lista`, aparece a sequência `trecho` pela primeira vez (-1 se não aparece).
function acharSequencia(lista, trecho) {
  for (let i = 0; i + trecho.length <= lista.length; i++) {
    if (trecho.every((p, j) => igual(lista[i + j], p))) return i;
  }
  return -1;
}

// O que há em `atual` que ainda não estava em `entregue` (as duas são janelas).
function diferenca(entregue, atual) {
  if (!atual) return '';
  let antigo = '';
  if (entregue && atual.position >= entregue.position) {
    antigo = entregue.text.slice(atual.position - entregue.position);
  }
  const velhas = palavras(antigo);
  const novas = palavras(atual.text);
  let i = 0;
  while (i < velhas.length && i < novas.length && igual(velhas[i], novas[i])) i++;
  const restoVelho = velhas.slice(i);
  const restoNovo = novas.slice(i);
  if (restoVelho.length === 0) return restoNovo.join(' ');
  // O fim do que já foi entregue foi reescrito: procura o maior final antigo
  // que ainda aparece no texto novo e entrega o que vem depois dele.
  for (let k = restoVelho.length; k >= 1; k--) {
    const onde = acharSequencia(restoNovo, restoVelho.slice(-k));
    if (onde !== -1) return restoNovo.slice(onde + k).join(' ');
  }
  // Nada bate: assume troca palavra por palavra e entrega só o excedente.
  return restoNovo.slice(restoVelho.length).join(' ');
}

export function criarTranscricao() {
  let entregue = null;  // última janela já entregue
  let janela = null;    // último aviso recebido
  let pendente = '';    // fala ainda não entregue que já saiu da janela

  // Guarda o que ainda não foi entregue antes que a janela atual se perca.
  function guardar() {
    pendente = juntar(pendente, diferenca(entregue, janela));
    entregue = janela;
  }

  return {
    receber(position, text) {
      if (!Number.isInteger(position) || position < 0 || typeof text !== 'string') return;
      if (janela && position !== janela.position) guardar();
      janela = { position, text };
    },
    limpar() {
      guardar();
      entregue = null;
      janela = null;
    },
    // Quantas letras de fala nova há, sem entregar (para saber se a fala ainda está crescendo).
    tamanhoNovo() {
      guardar();
      return pendente.length;
    },
    tomarNovo() {
      guardar();
      const novo = pendente;
      pendente = '';
      return novo.length > MAXIMO ? novo.slice(-MAXIMO) : novo;
    },
  };
}
