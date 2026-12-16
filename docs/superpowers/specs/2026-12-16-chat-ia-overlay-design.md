# Chat IA para live na Kick (Moblin) — design

Substitui a versão anterior (servidor local + OBS): o streamer transmite pelo
Moblin, no iPhone, direto para a Kick.

## Intenção
Um chat com "espectadores" de IA que reagem ao que o streamer fala, exibido na
live como parte assumida do show, para ter com quem interagir e preencher
silêncio em lives com pouca gente.

## Objetivos
- Uma página web usada como widget de navegador do Moblin, com fundo transparente.
- Mensagens curtas em português, com cara de chat de live, reagindo à fala
  recente do streamer (transcrição entregue pelo próprio Moblin).
- Personagens fixos e reconhecíveis (10), para responder a eles pelo nome.
- Chat real da Kick misturado no mesmo painel (o Moblin entrega as mensagens).
- Ajustes sem mexer em código: uma página de ajustes gera o link do widget.

## Fora do escopo
- Postar no chat da Kick ou usar contas da Kick, de qualquer forma.
- Enxergar a imagem da live.
- Servidor próprio.

## Anti-objetivos
- Parecer gente real: selo fixo "chat IA" no painel e etiqueta "IA" em cada
  mensagem gerada; nenhuma opção remove os dois. Mensagens reais não têm etiqueta.
- Mensagens ofensivas no ar: filtro de palavras antes de exibir.
- Vazar a chave: ela nunca é desenhada na página nem enviada a outro lugar
  além da API da Anthropic.

## Abordagens consideradas
1. **Página estática, chave no link (escolhida).** A página chama a API da
   Anthropic direto do widget; chave e ajustes ficam no fragmento do link
   (`#...`), que o navegador não envia ao servidor de hospedagem. Grátis e sem
   servidor. Risco: quem vê o link vê a chave; mitigado com chave de limite
   baixo e aviso para não mostrar as configurações do Moblin na live.
2. Página + função na nuvem guardando a chave. Mais protegido, mas exige outra
   conta, deploy e manutenção.
3. Servidor no PC de casa. Descartado: o celular na rua não o alcança.

## Como funciona
- `index.html`: o widget. Assina `speechToText` e `chat` na API JavaScript do
  Moblin (`moblin.subscribe`, `moblin.onmessage`).
- A transcrição chega como janela deslizante (`position`, `text`); a página
  extrai só o trecho novo.
- A cada intervalo (conforme a velocidade), se houve fala nova, pede à IA de 1 a
  4 mensagens em JSON, com os personagens, a fala recente e as últimas
  mensagens. Sem fala nova por 45 s, no máximo uma mensagem ociosa. As
  mensagens saem espaçadas.
- IA: `claude-haiku-5-5`. Sem chave no link: modo demonstração com frases prontas.
- Filtro: palavras proibidas descartam a mensagem; assuntos proibidos entram
  na instrução da IA. O filtro vale só para as mensagens de IA.
- `ajustes.html`: formulário (chave, velocidade, zoeira, palavras e assuntos
  proibidos, mostrar chat real) que monta o link e mostra uma prévia.
- Fora do Moblin (navegador comum), a página funciona em modo de teste, com uma
  caixa para digitar a "fala".

## Decisões minhas
- HTML + módulos JS puros, sem build e sem dependências; testes com `node --test`.
- Hospedagem: qualquer serviço de páginas estáticas com HTTPS; domínio próprio
  é opcional.
- Personagens em `personagens.js`, editável à mão.

## Limites conhecidos
- Não há como testar dentro do Moblin neste ambiente; o teste usa um objeto
  `moblin` simulado conforme a documentação do app.
- Ajustes só mudam trocando o link do widget (não há painel ao vivo).
