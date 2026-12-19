# Chat IA para live (Moblin + Kick)

Um chat de personagens de IA que reage ao que você fala na live. Ele aparece
por cima do vídeo como um widget de navegador do Moblin, junto com o chat real
da Kick. Toda mensagem gerada leva a etiqueta **IA** e o painel tem o selo fixo
**chat IA**: é um quadro assumido do show, não um chat de gente de mentira.
Nada aqui escreve no chat da Kick.

## Como funciona

1. O Moblin transcreve a sua fala e entrega o texto para a página do widget.
2. De tempos em tempos a página manda a fala recente para a IA (Anthropic ou Gemini)
   e recebe de 1 a 4 mensagens curtas dos personagens.
3. Cada mensagem passa pelo filtro (palavras proibidas, links, tamanho) e aparece no chat.

A IA só conhece o que você **fala**. Ela não vê a imagem da live.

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
(a instrução de como ele escreve). Publique a pasta de novo depois de editar.

## O que foi e o que não foi testado

- Testado: toda a lógica (95 testes automáticos, `npm test`, precisa de Node 22+)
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
- **Só aparece uma mensagem a cada 45 s**: a transcrição não está chegando
  (mesmas causas do item acima).
