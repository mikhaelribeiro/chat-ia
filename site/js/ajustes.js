// Ajustes do widget, guardados no fragmento do link (depois do #).
// O fragmento não é enviado ao servidor de hospedagem.
//   k = chave da API   v = velocidade (1-5)   z = zoeira (1-5)
//   i = qual IA (a = Anthropic, g = Gemini; sem isso, deduz pela chave)
//   m = movimento: quantas mensagens por vez (1-5)
//   d = mostrar diagnóstico na tela (1/0)
//   p = palavras proibidas   a = assuntos proibidos   r = mostrar chat real (1/0)

export const AJUSTES_PADRAO = Object.freeze({
  chave: '',
  velocidade: 3,
  zoeira: 3,
  proibidas: Object.freeze([]),
  assuntos: Object.freeze([]),
  chatReal: true,
  ia: 'anthropic',
  diag: false,
  movimento: 3,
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

// Chaves do Gemini começam com "AIza"; as da Anthropic, com "sk-ant-".
export function iaPelaChave(chave) {
  return /^AIza/.test(chave) ? 'gemini' : 'anthropic';
}

export function lerAjustes(fragmento) {
  const p = new URLSearchParams(String(fragmento ?? '').replace(/^#/, ''));
  const chave = (p.get('k') ?? '').trim();
  const escolha = p.get('i');
  return {
    chave,
    velocidade: nivel(p.get('v'), AJUSTES_PADRAO.velocidade),
    zoeira: nivel(p.get('z'), AJUSTES_PADRAO.zoeira),
    proibidas: lista(p.get('p')),
    assuntos: lista(p.get('a')),
    chatReal: p.get('r') !== '0',
    ia: escolha === 'g' ? 'gemini' : escolha === 'a' ? 'anthropic' : iaPelaChave(chave),
    diag: p.get('d') === '1',
    movimento: nivel(p.get('m'), AJUSTES_PADRAO.movimento),
  };
}

export function montarFragmento(ajustes) {
  const p = new URLSearchParams();
  const juntar = (itens) => itens.map((i) => encodeURIComponent(i.trim())).join(',');
  if (ajustes.chave) p.set('k', ajustes.chave.trim());
  p.set('i', ajustes.ia === 'gemini' ? 'g' : 'a');
  p.set('v', String(ajustes.velocidade));
  p.set('z', String(ajustes.zoeira));
  p.set('m', String(ajustes.movimento ?? AJUSTES_PADRAO.movimento));
  if (ajustes.proibidas?.length) p.set('p', juntar(ajustes.proibidas));
  if (ajustes.assuntos?.length) p.set('a', juntar(ajustes.assuntos));
  p.set('r', ajustes.chatReal ? '1' : '0');
  if (ajustes.diag) p.set('d', '1');
  return p.toString();
}
