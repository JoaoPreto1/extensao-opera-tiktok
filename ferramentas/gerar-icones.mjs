// Gera os ícones PNG da extensão (16, 32, 48 e 128 px) sem dependências.
// Uso: node ferramentas/gerar-icones.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const pasta = fileURLToPath(new URL('../extensao/icones/', import.meta.url));
mkdirSync(pasta, { recursive: true });

// Distância a um retângulo arredondado (negativo = dentro). Coordenadas de 0 a 1.
function retArredondado(x, y, cx, cy, meiaL, meiaA, raio) {
  const qx = Math.abs(x - cx) - meiaL + raio;
  const qy = Math.abs(y - cy) - meiaA + raio;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - raio;
}

function balao(x, y, dx = 0, dy = 0) {
  x -= dx; y -= dy;
  const corpo = retArredondado(x, y, 0.5, 0.45, 0.32, 0.25, 0.1);
  // "bico" do balão em baixo à esquerda
  const dentroBico = y > 0.62 && y < 0.82 && x > 0.3 && x < 0.42 - (y - 0.62) * 0.6;
  return corpo < 0 || dentroBico;
}

function cor(x, y) {
  const fundo = retArredondado(x, y, 0.5, 0.5, 0.5, 0.5, 0.22);
  if (fundo > 0) return [0, 0, 0, 0];
  let c = [22, 24, 35, 255]; // fundo escuro
  if (balao(x, y, 0.035, 0.03)) c = [37, 244, 238, 255]; // sombra ciano
  if (balao(x, y)) c = [254, 44, 85, 255]; // balão vermelho
  // três barras brancas de tamanhos diferentes (ordenar)
  const barras = [[0.36, 0.3], [0.45, 0.22], [0.54, 0.14]];
  for (const [by, meia] of barras) {
    if (retArredondado(x, y, 0.5 - (0.3 - meia), by, meia, 0.03, 0.03) < 0) c = [255, 255, 255, 255];
  }
  return c;
}

function png(tamanho) {
  const amostras = 4; // anti-serrilhado
  const linhas = [];
  for (let py = 0; py < tamanho; py++) {
    const linha = Buffer.alloc(1 + tamanho * 4);
    for (let px = 0; px < tamanho; px++) {
      const soma = [0, 0, 0, 0];
      for (let sy = 0; sy < amostras; sy++) {
        for (let sx = 0; sx < amostras; sx++) {
          const c = cor((px + (sx + 0.5) / amostras) / tamanho, (py + (sy + 0.5) / amostras) / tamanho);
          soma[0] += c[0] * c[3]; soma[1] += c[1] * c[3]; soma[2] += c[2] * c[3]; soma[3] += c[3];
        }
      }
      const a = soma[3] / (amostras * amostras);
      const i = 1 + px * 4;
      linha[i] = a ? Math.round(soma[0] / soma[3]) : 0;
      linha[i + 1] = a ? Math.round(soma[1] / soma[3]) : 0;
      linha[i + 2] = a ? Math.round(soma[2] / soma[3]) : 0;
      linha[i + 3] = Math.round(a);
    }
    linhas.push(linha);
  }
  const crcTabela = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTabela[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const bloco = (tipo, dados) => {
    const t = Buffer.from(tipo, 'ascii');
    const out = Buffer.alloc(12 + dados.length);
    out.writeUInt32BE(dados.length, 0);
    t.copy(out, 4);
    dados.copy(out, 8);
    out.writeUInt32BE(crc(Buffer.concat([t, dados])), 8 + dados.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', ihdr),
    bloco('IDAT', deflateSync(Buffer.concat(linhas))),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}

for (const t of [16, 32, 48, 128]) {
  writeFileSync(pasta + `icone-${t}.png`, png(t));
  console.log(`icone-${t}.png`);
}
