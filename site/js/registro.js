// Registro da live: guarda o que foi falado, o que o chat respondeu, a memória e o
// que a IA viu, e grava num repositório PRIVADO do GitHub do streamer, um arquivo
// por live. Serve para revisar depois o que soou natural e o que não soou.
//
// De dentro do Moblin não dá para baixar arquivo; por isso o envio. O arquivo inteiro
// é regravado a cada minuto (se mudou), então no máximo o último minuto se perde.

export const SALVAR_CADA_MS = 60_000;
const LINHAS_MAX = 20_000;

const doisDigitos = (n) => String(n).padStart(2, '0');
function carimbo(data) {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`
    + `_${doisDigitos(data.getHours())}h${doisDigitos(data.getMinutes())}`;
}
const horaDe = (data) => `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}:${doisDigitos(data.getSeconds())}`;

function paraBase64(texto) {
  const bytes = new TextEncoder().encode(texto);
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

// "dono/repositorio", sem espaços nem barras a mais.
export const repoValido = (repo) => /^[\w.-]+\/[\w.-]+$/.test(String(repo ?? ''));

export function linhaDoRegistro(item, data) {
  const quem = item.tipo === 'fala' ? 'STREAMER'
    : item.tipo === 'memoria' ? 'MEMÓRIA'
    : item.tipo === 'cena' ? 'IMAGEM'
    : item.tipo === 'momento' ? 'IA'
    : item.tipo === 'real' ? `${item.nick} (real)`
    : item.nick;
  return `[${horaDe(data)}] ${quem}: ${item.texto}`;
}

export function criarRegistro({
  token = '', repo = '', cabecalho = [],
  buscar = (...a) => fetch(...a), agora = () => Date.now(),
} = {}) {
  const inicio = new Date(agora());
  const linhas = [];
  const remoto = Boolean(token) && repoValido(repo);
  const caminho = `lives/${carimbo(inicio)}.txt`;
  const url = `https://api.github.com/repos/${repo}/contents/${caminho}`;
  let salvas = 0;        // quantas linhas já foram gravadas
  let sha = null;        // versão do arquivo no GitHub, exigida para regravar
  let salvando = false;
  let estado = remoto ? 'nada gravado ainda' : 'desligado (sem repositório ou chave do GitHub)';
  let timer = null;

  const texto = () => [`Registro da live — início em ${carimbo(inicio)}`, ...cabecalho, '', ...linhas].join('\n') + '\n';

  async function salvar() {
    if (!remoto || salvando || linhas.length === salvas) return;
    salvando = true;
    const quantas = linhas.length;
    try {
      const resposta = await buscar(url, {
        method: 'PUT',
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ message: `Registro ${carimbo(inicio)} (${quantas} linhas)`, content: paraBase64(texto()), ...(sha ? { sha } : {}) }),
      });
      if (!resposta.ok) {
        estado = resposta.status === 401 || resposta.status === 403 ? `chave do GitHub recusada (status ${resposta.status})`
          : resposta.status === 404 ? 'repositório não encontrado (confira o nome e se a chave tem acesso a ele)'
          : `falhou às ${horaDe(new Date(agora()))} (status ${resposta.status})`;
        return;
      }
      const dados = await resposta.json();
      sha = dados?.content?.sha ?? sha;
      salvas = quantas;
      estado = `gravado às ${horaDe(new Date(agora()))} (${quantas} linhas em ${caminho})`;
    } catch {
      estado = `sem conexão com o GitHub às ${horaDe(new Date(agora()))}`;
    } finally {
      salvando = false;
    }
  }

  return {
    anotar(item) {
      linhas.push(linhaDoRegistro(item, new Date(agora())));
      if (linhas.length > LINHAS_MAX) linhas.shift();
    },
    texto,
    salvar,
    estado: () => estado,
    caminho: () => caminho,
    iniciar() {
      if (remoto && !timer) timer = setInterval(salvar, SALVAR_CADA_MS);
    },
    parar() {
      clearInterval(timer);
      timer = null;
    },
  };
}
