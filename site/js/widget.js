// Traduz os avisos que o Moblin manda para o widget (fala transcrita e chat real).
// Formato dos avisos: README do Moblin, seção "Browser widget JavaScript API".

const NICK_MAX = 25;
const TEXTO_MAX = 200;

export function mensagemReal(message) {
  if (!message || !Array.isArray(message.segments)) return null;
  // < e > saem para a mensagem não se passar por marcação no pedido feito à IA.
  const limpar = (t) => t.replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
  const texto = limpar(
    message.segments.map((s) => (s && typeof s.text === 'string' ? s.text : '')).join(' '),
  );
  if (!texto) return null;
  const nick = (typeof message.user === 'string' && limpar(message.user)) || '???';
  return {
    nick: Array.from(nick).slice(0, NICK_MAX).join(''),
    texto: Array.from(texto).slice(0, TEXTO_MAX).join(''),
    ia: false,
  };
}

export function tratarAvisoDoMoblin(aviso, { transcricao, chatReal, aoReal, aoFimDeFrase = () => {} }) {
  if (!aviso || typeof aviso !== 'object') return;
  if (aviso.speechToText && typeof aviso.speechToText === 'object') {
    transcricao.receber(aviso.speechToText.position, aviso.speechToText.text);
  } else if (aviso.speechToTextClear !== undefined) {
    transcricao.limpar();
    aoFimDeFrase();
  } else if (aviso.chat && chatReal) {
    const real = mensagemReal(aviso.chat.message);
    if (real) aoReal(real);
  }
}
