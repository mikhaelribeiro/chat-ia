// Intermediário da imagem da live — roda de graça no Cloudflare Workers.
//
// O widget (uma página no GitHub) não consegue baixar a miniatura da Kick por causa
// das regras de navegador entre sites. Este Worker fica no meio: busca a miniatura da
// SUA própria live e devolve já liberada para o widget. É o seu conteúdo, no seu serviço.
//
// Como usar:
// 1. Crie uma conta grátis em https://dash.cloudflare.com
// 2. Workers & Pages → Create → Create Worker → dê um nome (ex.: chat-ia) → Deploy.
// 3. Clique em "Edit code", apague o que vier e cole TODO este arquivo. Deploy de novo.
// 4. Copie o endereço que aparece (ex.: https://chat-ia.SEUNOME.workers.dev) e me mande.
//
// Ele só serve a miniatura de um canal da Kick; não é um proxy aberto.

export default {
  async fetch(request) {
    const origem = { 'access-control-allow-origin': '*' };
    const { searchParams } = new URL(request.url);
    const canal = searchParams.get('canal');
    const altura = searchParams.get('altura') || '720';
    if (!/^\d+$/.test(canal || '') || !/^\d+$/.test(altura)) {
      return new Response('parametros invalidos', { status: 400, headers: origem });
    }
    const alvo = `https://web.kick.com/api/v1/channels/${canal}/thumbnail.jpeg?height=${altura}`;
    let resposta;
    try {
      // Pedido de servidor comum, sem fingir ser o site da Kick.
      resposta = await fetch(alvo, { cf: { cacheTtl: 15, cacheEverything: true } });
    } catch {
      return new Response('sem conexao com a kick', { status: 502, headers: origem });
    }
    if (!resposta.ok) {
      // Live fora do ar, ou a Kick recusou o servidor.
      return new Response(`kick status ${resposta.status}`, { status: resposta.status, headers: origem });
    }
    return new Response(resposta.body, {
      status: 200,
      headers: {
        ...origem,
        'content-type': resposta.headers.get('content-type') || 'image/jpeg',
        'cache-control': 'no-store',
      },
    });
  },
};
