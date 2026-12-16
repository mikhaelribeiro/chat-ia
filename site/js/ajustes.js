// Ajustes do widget, guardados no fragmento do link (depois do #).
// O fragmento não é enviado ao servidor de hospedagem.
//   k = chave da API   v = velocidade (1-5)   z = zoeira (1-5)
//   p = palavras proibidas   a = assuntos proibidos   r = mostrar chat real (1/0)

export const AJUSTES_PADRAO = Object.freeze({
  chave: '',
  velocidade: 3,
  zoeira: 3,
  proibidas: Object.freeze([]),
  assuntos: Object.freeze([]),
  chatReal: true,
});

function nivel(valor, padrao) {
  if (valor === null || valor.trim() === '') return padrao;
  const n = Number(valor);
  if (!Number.isFinite(n)) return padrao;
  return Math.min(5, Math.max(1, Math.round(n)));
}

function lista(valor) {
  if (!valor) return [];
  const itens = [];
  for (const parte of valor.split(',')) {
    let item = parte;
    try {
      item = decodeURIComponent(parte);
    } catch {
      continue;
    }
    item = item.trim();
    if (item) itens.push(item);
  }
  return itens;
}

export function lerAjustes(fragmento) {
  const p = new URLSearchParams(String(fragmento ?? '').replace(/^#/, ''));
  return {
    chave: (p.get('k') ?? '').trim(),
    velocidade: nivel(p.get('v'), AJUSTES_PADRAO.velocidade),
    zoeira: nivel(p.get('z'), AJUSTES_PADRAO.zoeira),
    proibidas: lista(p.get('p')),
    assuntos: lista(p.get('a')),
    chatReal: p.get('r') !== '0',
  };
}

export function montarFragmento(ajustes) {
  const p = new URLSearchParams();
  const juntar = (itens) => itens.map((i) => encodeURIComponent(i.trim())).join(',');
  if (ajustes.chave) p.set('k', ajustes.chave.trim());
  p.set('v', String(ajustes.velocidade));
  p.set('z', String(ajustes.zoeira));
  if (ajustes.proibidas?.length) p.set('p', juntar(ajustes.proibidas));
  if (ajustes.assuntos?.length) p.set('a', juntar(ajustes.assuntos));
  p.set('r', ajustes.chatReal ? '1' : '0');
  return p.toString();
}
