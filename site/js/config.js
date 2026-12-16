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

export const ETIQUETA = 'IA';
export const SELO = 'chat IA';

// Devolve o texto escolhido, ou o padrão se estiver vazio; corta se for longo demais.
export function rotulo(valor, padrao, maximo) {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  return Array.from(texto || padrao).slice(0, maximo).join('');
}
