# Chat IA para live na Kick — design

## Intenção
Um painel de chat com "espectadores" de IA que reagem ao que o streamer fala,
exibido na live via OBS como parte assumida do show. Serve para ter com quem
interagir e preencher silêncio em lives com pouca gente.

## Objetivos
- Mensagens curtas, em português, com cara de chat de live, reagindo ao que foi
  dito nos últimos segundos.
- Personagens fixos e reconhecíveis (8 a 12), para o streamer responder pelo nome.
- Controle ao vivo: velocidade, nível de zoeira, pausar, palavras/assuntos proibidos.
- Rodar no PC do streamer com um comando.

## Fora do escopo
- Postar no chat real da Kick ou usar contas da Kick (qualquer forma).
- Enxergar a tela do jogo e misturar o chat real da Kick (possíveis depois).

## Anti-objetivos
- Parecer chat de gente real: o overlay sempre mostra o selo "chat IA"
  (não há opção para removê-lo).
- Mensagens ofensivas no ar: filtro de palavras aplicado antes de exibir.

## Abordagens consideradas
1. **Servidor local + painel no Chrome que transcreve o microfone (escolhida).**
   O painel de controle, aberto no Chrome, usa o reconhecimento de fala do
   navegador (pt-BR, grátis) e envia o texto ao servidor; o servidor pede as
   mensagens à IA e as envia ao overlay. Simples, sem instalar modelo de voz.
   Limite: o painel precisa ficar aberto no Chrome/Edge durante a live.
2. Transcrição local com Whisper. Independe do navegador, mas exige instalação
   pesada e GPU/CPU disputando com o jogo e o OBS.
3. Transcrição por serviço pago em nuvem. Melhor qualidade, mas custo e mais
   uma chave para configurar.

A fonte de navegador do OBS não tem reconhecimento de fala, por isso a
transcrição fica no painel e não no overlay.

## Como funciona
- `servidor` (Node): serve as duas páginas, mantém o estado (config, fala
  recente, histórico das últimas mensagens) e fala com as páginas por WebSocket.
- `/painel` (Chrome): captura a fala, mostra a transcrição, controles e uma
  caixa para digitar contexto manual ("comecei uma ranked"), útil também como
  reserva se o microfone falhar.
- `/overlay` (fonte de navegador no OBS): fundo transparente, mensagens subindo,
  nicks coloridos, selo "chat IA".
- Ciclo: a cada N segundos (conforme a velocidade), se houve fala nova, o
  servidor envia à IA os personagens, a fala recente e as últimas mensagens, e
  recebe de 1 a 4 mensagens em JSON. Sem fala nova por um tempo, gera no máximo
  uma mensagem ociosa ocasional. As mensagens saem espaçadas, não em bloco.
- IA: API da Anthropic, modelo `claude-haiku-5-5` (rápido e barato), chave em
  `.env`. Sem chave, o servidor roda em modo demonstração com mensagens prontas.
- Filtro: lista de palavras proibidas (configurável no painel) descarta a
  mensagem inteira; assuntos proibidos entram na instrução da IA.

## Decisões minhas (não discutidas)
- Node + `ws` + SDK da Anthropic; páginas em HTML/JS puro, sem build.
- Personagens em `personagens.json`, editável à mão.
- Config salva em arquivo local para persistir entre lives.

## Fica para quem constrói
Visual exato do overlay, texto dos personagens, intervalos padrão.
