// Servidor da página de teste que imita o TikTok.
//   node testes/servidor.mjs              → http://localhost:4350 (carrega os scripts da extensão na página)
//   MODO=extensao CERT=… CHAVE=… node …   → https, sem scripts: a extensão verdadeira é que os injeta
//   VERSAO_ANTIGA=pasta node …            → ?versao=antiga carrega os scripts dessa pasta (para comparar tempos)
// Parâmetros da página: ver testes/pagina/tiktok-falso.js. ?medir=1 junta testes/pagina/medir.js.
import { createServer as http } from 'node:http';
import { createServer as https } from 'node:https';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname } from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const porta = Number(process.env.PORTA || 4350);
const modoExtensao = process.env.MODO === 'extensao';

const FICHEIROS = ['seletores.js', 'analise.js', 'preferencias.js', 'leitor.js', 'painel-estilo.js', 'conteudo.js'];
const antiga = process.env.VERSAO_ANTIGA;

function scripts(url) {
  const base = antiga && url.searchParams.get('versao') === 'antiga' ? '/antiga/' : '/extensao/src/';
  const lista = ['/pagina/chrome-falso.js', ...FICHEIROS.map((f) => base + f)];
  if (url.searchParams.get('medir') === '1') lista.unshift('/pagina/medir.js');
  return lista.map((s) => `<script src="${s}"></script>`).join('\n  ');
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

async function responder(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let caminho = decodeURIComponent(url.pathname);

  if (caminho === '/') {
    res.writeHead(302, { location: '/@teste/video/7400000000000000001' + url.search });
    return res.end();
  }
  if (/^\/@[^/]+\/video\/\d+$/.test(caminho)) {
    let html = await readFile(join(raiz, 'testes/pagina/tiktok-falso.html'), 'utf8');
    html = html.replace('<!--SCRIPTS-->', modoExtensao ? '' : scripts(url));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(html);
  }

  let ficheiro = null;
  if (caminho.startsWith('/pagina/')) ficheiro = join(raiz, 'testes', normalize(caminho));
  else if (caminho.startsWith('/extensao/')) ficheiro = join(raiz, normalize(caminho));
  else if (antiga && caminho.startsWith('/antiga/')) ficheiro = join(antiga, normalize(caminho.slice('/antiga/'.length)));
  if (!ficheiro || !(ficheiro.startsWith(raiz) || (antiga && ficheiro.startsWith(antiga)))) { res.writeHead(404); return res.end('Não encontrado'); }
  try {
    const conteudo = await readFile(ficheiro);
    res.writeHead(200, { 'content-type': (TIPOS[extname(ficheiro)] || 'application/octet-stream') + '; charset=utf-8' });
    res.end(conteudo);
  } catch {
    res.writeHead(404);
    res.end('Não encontrado');
  }
}

const servidor = process.env.CERT
  ? https({ cert: readFileSync(process.env.CERT), key: readFileSync(process.env.CHAVE) }, responder)
  : http(responder);
servidor.listen(porta, () => console.log(`Página de teste em ${process.env.CERT ? 'https' : 'http'}://localhost:${porta}`));
