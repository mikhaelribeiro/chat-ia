// Filtro de palavras proibidas: compara por palavra inteira, ignorando
// maiúsculas, acentos, pontuação e letras repetidas ("palavraaao").

export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function emPalavras(texto) {
  return normalizar(texto)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const semRepeticao = (texto) => texto.replace(/(.)\1+/g, '$1');

export function passaNoFiltro(texto, proibidas) {
  const alvo = emPalavras(texto);
  const variantes = [` ${alvo} `, ` ${semRepeticao(alvo)} `];
  for (const termo of proibidas ?? []) {
    const t = emPalavras(termo);
    if (!t) continue;
    if (variantes[0].includes(` ${t} `) || variantes[1].includes(` ${semRepeticao(t)} `)) {
      return false;
    }
  }
  return true;
}
