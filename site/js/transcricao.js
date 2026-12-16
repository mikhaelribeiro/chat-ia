// Extrai só a fala nova da transcrição que o Moblin entrega ao widget.
//
// Comportamento do Moblin (Moblin/Various/SpeechToText.swift):
// - cada aviso traz uma janela { position, text }: `text` é o fim da
//   transcrição e `position` é a posição do primeiro caractere dela;
// - o texto é parcial: o trecho mais recente pode ser reescrito no aviso seguinte;
// - a janela desliza (guarda uns 150 caracteres antigos + a frase atual);
// - depois de ~5 s de silêncio vem um aviso de limpeza e a posição volta a 0.

const MAXIMO = 600;

const juntar = (a, b) => `${a} ${b}`.replace(/\s+/g, ' ').trim();

export function criarTranscricao() {
  let consumido = 0;   // posição absoluta até onde já foi entregue
  let janela = null;   // último aviso recebido
  let pendente = '';   // fala ainda não entregue de antes de uma limpeza

  function restante() {
    if (!janela) return '';
    const fim = janela.position + janela.text.length;
    if (fim <= consumido) return '';
    return janela.text.slice(Math.max(0, consumido - janela.position));
  }

  return {
    receber(position, text) {
      if (!Number.isInteger(position) || position < 0 || typeof text !== 'string') return;
      janela = { position, text };
    },
    limpar() {
      pendente = juntar(pendente, restante());
      consumido = 0;
      janela = null;
    },
    tomarNovo() {
      const novo = juntar(pendente, restante());
      pendente = '';
      if (janela) consumido = Math.max(consumido, janela.position + janela.text.length);
      return novo.length > MAXIMO ? novo.slice(-MAXIMO) : novo;
    },
  };
}
