// ─────────────────────────────────────────────────────────────────────────
//  TEXTOS QUE AVISAM QUE O CHAT É DE IA — edite aqui.
//
//  ETIQUETA: aparece antes do nick em cada mensagem gerada.
//            Exemplos: 'IA', 'BOT', 'ROBÔ', '🤖', 'IA 🤖'
//  SELO:     aparece fixo no topo do painel.
//            Exemplos: 'chat IA', 'chat de robôs', 'personagens de IA'
//
//  Se deixar vazio, volta para o padrão: o aviso de IA nunca some.
// ─────────────────────────────────────────────────────────────────────────

export const ETIQUETA = 'kick';
export const SELO = 'CHAT';

// ─────────────────────────────────────────────────────────────────────────
//  IMAGEM DA LIVE — o chat "enxerga" a miniatura que a Kick gera da transmissão.
//
//  CANAL_KICK_ID: o número do seu canal na Kick. Para descobrir, abra no navegador
//  https://kick.com/api/v2/channels/SEU-CANAL (com - no lugar de _) e copie o
//  primeiro "id". Deixe 0 para desligar: o chat volta a seguir só a sua fala.
// ─────────────────────────────────────────────────────────────────────────

export const CANAL_KICK_ID = 29412742;   // mikha_gano

// Endereço do intermediário da imagem (Worker do Cloudflare), que destrava a miniatura
// da Kick. Veja cloudflare/worker.js. Vazio = sem imagem (o chat segue só pela fala).
export const PROXY_IMAGEM = 'https://chat-ia.kelmikhaelshumakara.workers.dev';

// Devolve o texto escolhido, ou o padrão se estiver vazio; corta se for longo demais.
export function rotulo(valor, padrao, maximo) {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  return Array.from(texto || padrao).slice(0, maximo).join('');
}
