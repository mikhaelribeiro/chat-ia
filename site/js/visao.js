// "Olhos" do chat: pega a miniatura que a própria Kick gera da live, para a IA
// saber o que está aparecendo mesmo quando o streamer está calado.
//
// Tenta baixar a imagem aqui no widget e mandar junto no pedido. Se o navegador
// não deixar (bloqueio entre sites), manda só o endereço e a IA baixa por conta
// própria (só a Anthropic aceita isso).

export const IMAGEM_CADA_MS = 30_000;   // no máximo uma imagem nesse intervalo
const PAUSA_APOS_FALHA_MS = 300_000;
const TAMANHO_MAX = 1_500_000;          // bytes
const LIMITE_MS = 4000;
// A Kick guarda cada tamanho em cache por um tempo; alternar o tamanho traz imagem mais nova.
const ALTURAS = [720, 480, 1080];

function paraBase64(bytes) {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

export function criarVisao({ canalId, proxy = '', aceitaEndereco = true, buscar = (...a) => fetch(...a), agora = () => Date.now() }) {
  let proxima = -Infinity;
  let vez = 0;
  let baixaAqui = true;
  let estado = 'ainda não pedida';
  const hora = () => new Date(agora()).toLocaleTimeString('pt-BR');

  // Devolve { tipo: 'base64', mime, dados } ou { tipo: 'url', url }, ou null quando não é hora ou não há imagem.
  async function obter() {
    if (!canalId || agora() < proxima) return null;
    proxima = agora() + IMAGEM_CADA_MS;
    const altura = ALTURAS[vez++ % ALTURAS.length];
    const url = proxy
      ? `${proxy.replace(/\/+$/, '')}/?canal=${canalId}&altura=${altura}`
      : `https://web.kick.com/api/v1/channels/${canalId}/thumbnail.jpeg?height=${altura}`;
    if (baixaAqui) {
      const controle = new AbortController();
      const id = setTimeout(() => controle.abort(), LIMITE_MS);
      try {
        const resposta = await buscar(url, { cache: 'no-store', signal: controle.signal });
        if (!resposta.ok) {
          estado = `sem imagem às ${hora()} (a live está no ar na Kick? status ${resposta.status})`;
          return null;
        }
        const bytes = new Uint8Array(await resposta.arrayBuffer());
        if (bytes.length === 0 || bytes.length > TAMANHO_MAX) {
          estado = `imagem ignorada às ${hora()} (tamanho ${bytes.length})`;
          return null;
        }
        estado = `enviada às ${hora()} (${Math.round(bytes.length / 1024)} KB)`;
        return { tipo: 'base64', mime: 'image/jpeg', dados: paraBase64(bytes) };
      } catch {
        baixaAqui = false;   // o navegador bloqueou: passa a mandar só o endereço
      } finally {
        clearTimeout(id);
      }
    }
    if (!aceitaEndereco) {
      estado = 'o navegador bloqueou a imagem, e esta IA só aceita imagem baixada aqui';
      return null;
    }
    estado = `enviada por endereço às ${hora()}`;
    return { tipo: 'url', url };
  }

  return {
    obter,
    estado: () => estado,
    // A IA não conseguiu usar a imagem (live fora do ar, endereço bloqueado...): espera antes de tentar de novo.
    recusada(motivo = '') {
      proxima = agora() + PAUSA_APOS_FALHA_MS;
      estado = `a IA não conseguiu abrir a imagem às ${hora()}${motivo ? ` (${motivo})` : ''}; nova tentativa em 5 min`;
    },
  };
}
