# Chat IA para live (Moblin + Kick)

Um chat de personagens de IA que reage ao que você fala na live. Ele aparece
por cima do vídeo como um widget de navegador do Moblin, junto com o chat real
da Kick. Toda mensagem gerada leva a etiqueta **IA** e o painel tem o selo fixo
**chat IA**: é um quadro assumido do show, não um chat de gente de mentira.
Nada aqui escreve no chat da Kick.

## Como funciona

1. O Moblin transcreve a sua fala e entrega o texto para a página do widget.
2. Quando você termina uma frase (ou fala muito tempo sem pausa), a página manda
   a fala para a IA (Anthropic ou Gemini), junto com o que você vinha falando
   antes e as últimas 30 mensagens do chat.
3. A IA devolve as reações e diz o quanto a fala foi engraçada. Cada mensagem
   passa pelo filtro (palavras proibidas, links, tamanho) e entra numa fila.
4. A fila solta uma mensagem por vez, cada uma no seu tempo: alguém demora para
   "ler e digitar", mensagem longa demora mais, às vezes duas saem quase juntas.
   Se a fala foi engraçada, outras pessoas do chat mandam kkkk.

O que deixa o chat com cara de chat de verdade:

- **Poucas pessoas ativas por vez** (6), que vão revezando: de 1,5 a 3 minutos
  alguém sai e outro chega (e às vezes cumprimenta ou pergunta o que rolou).
  Personagens com `peso` maior em `personagens.js` aparecem mais.
- **Nem todo mundo reage a tudo**: fala banal ganha 1 ou 2 reações curtas.
- **O chat conversa entre si**: responde um ao outro e, quando você fica quieto
  por um tempo, puxa assunto sozinho.
- **É chat de live IRL**: comenta o rolê, pergunta onde você está e pra onde vai,
  pede pra mostrar a vista ou a comida, dá dica de lugar. A IA sabe que não vê a
  imagem, então pergunta em vez de inventar o que apareceu.
- **Memória da live**: desde a sua primeira fala a IA guarda um resumo, atualizado a cada minuto, do que já rolou
  (onde você está, com quem, o que aconteceu, piadas internas) e o chat puxa isso
  de volta mais tarde. Você continua onde disse que estava até dizer que saiu.
- **Você respondeu alguém do chat?** Essa pessoa reage à sua resposta.
- **Mutirão (chante)**: quando você vai fazer algo que o chat quer ver, várias pessoas
  diferentes spammam a mesma palavra ou pedido junto ("pula", "mostra", "bebe"), com
  variações, como em chat grande de verdade.
- **Enxurrada em momento forte**: quando algo é muito engraçado, dá muito certo, dá
  errado ou a live cai, o chat inteiro manda junto, cada pessoa a sua mensagem, em
  poucos segundos: kkkk, "W", "GG", "EITA", "L", "F". Em momento médio a onda é menor.
- **Silêncio longo** (1,5 min sem você falar): alguém pergunta se a live travou.
- **O chat te conhece**: o que você escrever em "Sobre você e a live", na página de
  ajustes (apelido, cidade, amigos, piadas internas), vale para todos os personagens.
- **Hora do dia**: o chat sabe se é manhã, tarde, noite ou madrugada.
- **Pergunta sem resposta**: se alguém pergunta e você ignora, a pessoa pode insistir
  uma vez ou brincar que você não lê o chat.
- **Chat real da Kick**: quando alguém de verdade escreve, um personagem responde
  (no máximo uma vez a cada 20 s). Os personagens nunca escrevem no nome de gente real.
- **O chat enxerga a live**: a cada 30 segundos, mais ou menos, o pedido à IA leva a
  miniatura que a própria Kick gera da sua transmissão (número do canal em
  `CANAL_KICK_ID`, no `config.js`; 0 desliga). Assim o chat comenta o que aparece
  mesmo com você calado. Só funciona com a live no ar na Kick; a imagem pode ter até
  1 minuto de atraso e é enviada para a empresa da IA, como a sua fala. O modo
  diagnóstico mostra se a imagem chegou.
- **Quando você fala de novo**, as reações antigas que ainda não saíram são
  descartadas (sobram no máximo 2), para o chat acompanhar o assunto novo.

A IA conhece o que você **fala** e, com a live no ar na Kick, uma imagem da transmissão por minuto.

## 1. Publicar a pasta `site/`

A pasta `site/` é o que vai para a internet. Qualquer hospedagem gratuita de
páginas estáticas com HTTPS serve (GitHub Pages, Cloudflare Pages, Netlify e
parecidos). Você recebe um endereço pronto; domínio próprio é opcional.

Depois de publicar você terá duas páginas:

- `https://SEU-ENDERECO/ajustes.html` — onde você gera o link do widget
- `https://SEU-ENDERECO/index.html` — o widget em si

## 2. Criar a chave da IA

O chat funciona com uma de duas IAs. A página de ajustes reconhece qual é pela
chave que você colar.

**Anthropic (Claude Haiku 5.5)** — paga. Em console.anthropic.com, adicione
créditos (é pré-pago e separado da assinatura do Claude), crie uma chave de API
**só para isso** (começa com `sk-ant-`) e defina um limite de gasto mensal baixo.

**Google Gemini (Gemini 4 Hydrogen)** — tem faixa gratuita. Em
aistudio.google.com, crie uma chave de API (começa com `AIza`). Na faixa
gratuita há limite de pedidos por minuto e por dia: se o chat parar com o aviso
"IA sem resposta", diminua a velocidade. Nessa faixa o Google pode usar o que é
enviado (sua fala e o chat) para melhorar os produtos dele.

## 3. Gerar o link

Abra `ajustes.html`, cole a chave, escolha velocidade, nível de zoeira,
palavras e assuntos proibidos, e clique em **Copiar link**.

O link contém a sua chave. Não mostre a tela de configurações do Moblin na
live e não mande o link para ninguém. Se vazar, apague a chave no painel de quem
a emitiu e gere outra.

Para mudar um ajuste depois, gere um link novo e troque no widget.

## 4. Configurar no Moblin

1. **Settings → Scenes → Widgets → Create widget**, tipo **Browser**.
2. Em **URL**, cole o link copiado.
3. Tamanho sugerido: largura 500, altura 700.
4. Ligue **Moblin access** e, depois, **Speech to text**.
5. Adicione o widget à sua cena e posicione onde quiser.

Na primeira vez o iPhone pede permissão de reconhecimento de fala: aceite.

**Idioma:** o Moblin usa o reconhecimento de fala do iPhone no idioma do
aparelho. Para transcrever em português, o iPhone precisa estar em Português
(Brasil).

## Testar sem o Moblin

Abra `index.html` (com o link completo) no navegador do computador. Aparece
uma caixa para digitar o que você "falaria". Sem chave no link, o chat roda em
modo demonstração com frases prontas.

No modo de teste há o botão **Registro**: baixa um arquivo de texto com tudo o que
você "falou", o que o chat respondeu e a memória que a IA foi guardando. Serve para
revisar onde o chat ficou estranho. (Dentro do Moblin não dá para baixar arquivo; lá,
o modo diagnóstico mostra a memória da live na tela.)

## Modelo da Anthropic (Haiku ou Sonnet)

Na página de ajustes dá para escolher o modelo:

- **Haiku** (padrão): barato (~US$ 0,15/h), mais fraco em olhar imagem e seguir regra.
- **Sonnet**: bem melhor na imagem e com mais graça, porém ~20x mais caro (~US$ 3/h).

Para evitar ligar o Sonnet sem querer, ele só vale quando você marca a confirmação.
Sem a confirmação, fica no Haiku. O modo diagnóstico mostra qual está ativo.

## Imagem da live (intermediário no Cloudflare)

A Kick não deixa o widget baixar a miniatura da live direto. Para destravar, há um
intermediário gratuito que você mesmo hospeda, em `cloudflare/worker.js`:

1. Crie uma conta grátis em https://dash.cloudflare.com
2. Workers & Pages → Create → Create Worker → dê um nome (ex.: `chat-ia`) → Deploy.
3. "Edit code", apague tudo, cole o conteúdo de `cloudflare/worker.js` e faça Deploy.
4. Copie o endereço gerado (ex.: `https://chat-ia.SEUNOME.workers.dev`) e ponha em
   `PROXY_IMAGEM`, no `site/js/config.js`.

Com `PROXY_IMAGEM` vazio, o chat roda só pela fala. O Worker serve apenas a miniatura
de um canal da Kick, não é um proxy aberto, e não finge ser o site da Kick.

## Registro da live (opcional)

O widget pode gravar, num repositório **privado** do seu GitHub, um arquivo por live
(`lives/AAAA-MM-DD_HHhMM.txt`) com tudo o que você falou, o que o chat respondeu, a
memória da IA, o que ela viu na imagem e o tipo de cada momento. O arquivo é regravado
a cada minuto. Serve para revisar depois o que soou natural e o que não soou.

Uma vez só:

1. No GitHub, crie um repositório novo, **Private**, por exemplo `chat-ia-registros`.
   Marque "Add a README file" para ele não nascer vazio.
2. Em Settings → Developer settings → Personal access tokens → Fine-grained tokens,
   gere uma chave: "Repository access" = "Only select repositories" → o repositório
   de registros; em "Repository permissions", "Contents" = "Read and write". Nada mais.
3. Na página de ajustes, preencha "Registro da live" com `seu-usuario/chat-ia-registros`
   e cole a chave. Copie o link novo e troque no Moblin.

O modo diagnóstico mostra a linha "registro da live" dizendo se gravou. A chave do
GitHub viaja dentro do link, como a chave da IA: por isso ela deve ter acesso só a esse
repositório. O repositório precisa ser privado, porque o registro tem a sua fala inteira.

Para rodar localmente: `python3 -m http.server 8765 -d site` e abra
`http://localhost:8765/ajustes.html`.

## Mudar a etiqueta de IA

Edite `site/js/config.js`. Lá ficam dois textos:

- `ETIQUETA`: o que aparece antes do nick em cada mensagem gerada (padrão `IA`).
- `SELO`: o que aparece fixo no topo do painel (padrão `chat IA`).

Troque o texto entre aspas, salve e publique de novo. Se deixar vazio, volta
para o padrão.

## Personalizar os personagens

Edite `site/js/personagens.js`: cada personagem tem `nick`, `cor` e `estilo`
(a instrução de como ele escreve). Opcionalmente, `exemplos` (2 ou 3 mensagens
típicas, o que mais diferencia a voz de cada um) e `peso` (aparece mais). Publique a pasta de novo depois de editar.

## O que foi e o que não foi testado

- Testado: toda a lógica (161 testes automáticos, `npm test`, precisa de Node 22+)
  e as duas páginas num navegador, simulando os avisos do Moblin e as respostas
  da IA (`node verificacao/navegador.mjs`, precisa de Playwright).
- **Não testado:** dentro do Moblin num iPhone, e com a API de verdade. O
  formato dos avisos do Moblin foi tirado da documentação e do código-fonte dele.

## Se algo não funcionar

Duas ferramentas ajudam a descobrir o problema, as duas na página de ajustes:

- **Testar a chave**: faz um pedido de verdade à IA e diz se funcionou ou qual foi o erro.
- **Mostrar diagnóstico na tela**: gere o link com essa opção marcada e o widget
  passa a mostrar se achou o Moblin, se a fala está chegando e o que a IA
  respondeu. Desligue antes da live.

- **Aviso "modo demonstração"**: o link do widget está sem a chave.
- **Aviso "chave de IA inválida"**: a chave foi recusada; gere outra e um link novo.
- **Aviso "IA sem resposta"**: a IA falhou três vezes seguidas (sinal ruim, serviço fora
  do ar ou limite de gasto da chave atingido). O widget continua tentando sozinho.
- **Chat parado com você falando**: confira "Moblin access" e "Speech to text"
  no widget, a permissão de reconhecimento de fala e o idioma do iPhone.
- **Chat só puxa assunto sozinho, sem reagir ao que você fala**: a transcrição não
  está chegando (mesmas causas do item acima).
