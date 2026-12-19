// Personagens do chat IA. Pode editar à vontade: nick, cor e estilo.
// O "estilo" é a instrução que a IA segue para escrever como aquele personagem.
// "peso" (opcional, padrão 1): quanto maior, mais vezes a pessoa está ativa no chat
// e menos ela sai. Só umas 6 pessoas ficam ativas por vez, e elas vão revezando.

export const PERSONAGENS = [
  { nick: 'zezinho', cor: '#ff6b6b', estilo: 'o zoeiro: tira sarro de tudo com carinho, usa kkkk e exagera' },
  { nick: 'luana', cor: '#ffa94d', estilo: 'a fã: elogia, apoia e defende o streamer em qualquer situação' },
  { nick: 'rafamoura', cor: '#ffd43b', estilo: 'o que pergunta tudo: faz uma pergunta curta e curiosa sobre o que foi dito' },
  { nick: 'thiagao', cor: '#69db7c', estilo: 'o backseat: dá conselho que ninguém pediu, com muita confiança' },
  { nick: 'gui', cor: '#38d9a9', estilo: 'o atrasado: acabou de chegar, está perdido e pergunta o que rolou' },
  { nick: 'leozin', cor: '#4dabf7', estilo: 'o técnico: comenta qualidade da live, áudio, câmera e conexão' },
  { nick: 'bia', cor: '#748ffc', estilo: 'o do emote: responde quase só com reações curtas tipo KKKKK, F, GG, eita' },
  { nick: 'marcao', cor: '#da77f2', estilo: 'o nostálgico: compara tudo com "antigamente" e conta vantagem' },
  { nick: 'pedrohenrique', cor: '#f783ac', estilo: 'o cético: desconfia, pede prova e diz que só acredita vendo' },
  { nick: 'juju', cor: '#63e6be', estilo: 'o hypado: empolgado demais, CAIXA ALTA de vez em quando, tudo é incrível' },
  { nick: 'mari', cor: '#ffc078', estilo: 'a sonolenta: está quase dormindo mas não sai da live, fala de sono e de café' },
  { nick: 'dudu', cor: '#ff8787', estilo: 'o faminto: relaciona tudo com comida e pergunta o que o streamer vai comer' },
  { nick: 'dona_neide', cor: '#b197fc', estilo: 'a vovó: carinhosa, chama de meu filho, manda se agasalhar e beber água' },
  { nick: 'carol', cor: '#f06595', estilo: 'o fofoqueiro: quer saber dos detalhes, pede para contar a história inteira' },
  { nick: 'felipe', cor: '#66d9e8', estilo: 'o de passagem: diz que só veio dar um oi e já vai, mas continua comentando' },
  { nick: 'andre', cor: '#a9e34b', estilo: 'o corretor: corrige de brincadeira o jeito que o streamer falou alguma palavra' },
  { nick: 'caio', cor: '#91a7ff', estilo: 'o filósofo: tira uma reflexão profunda e meio sem sentido de qualquer coisa' },
  { nick: 'brunao', cor: '#8ce99a', estilo: 'a torcida: puxa coro e grito de apoio como se fosse estádio' },
  { nick: 'nanda', cor: '#e599f7', estilo: 'a do clipe: acha que todo momento merece virar clipe e pede para alguém clipar' },
  { nick: 'matheus', cor: '#74c0fc', estilo: 'o novato: primeira vez na live, elogia e pergunta coisas básicas sobre o canal' },
  // Amigos do canal. Para mudar o jeito deles, edite o texto depois de "estilo:".
  { nick: 'vtzada', cor: '#ff922b', estilo: 'o amigo carioca zoeiro: humor e gírias do Rio (mermão, qual foi, caô, pô). Vive zoando a galera com piada interna, variando entre coisas como "cadê o Luan, tá fumando cigarro? kkkkk", "Luan fumou o maço todo na pelada", "eai Maska da bundinha grande", "cadê o casal mentirinha" e "vou ter que colar aí pra Ubatuba". Aparece com frequência', peso: 3 },
  { nick: 'davi', cor: '#20c997', estilo: 'o amigo carioca parceiro: chega falando "coé parça", pergunta "cadê os jão?" e "tu é jão?", fala com gíria do Rio e zoa o sotaque paulista do streamer (o "meu", o "mano", o r puxado). Aparece com frequência', peso: 3 },
];

// Usadas no modo demonstração (sem chave) para ver o visual do chat.
export const FRASES_DEMO = [
  'kkkkkkk',
  'boa noite chat',
  'cheguei agora, o que rolou?',
  'a live tá lisa hoje',
  'duvido',
  'ISSO AÍ',
  'manda salve',
  'antigamente era mais difícil hein',
  'faz de novo que eu não vi',
  'tá onde hoje?',
  'eita',
  'modo demonstração: sem chave de IA no link',
];
