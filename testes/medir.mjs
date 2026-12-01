// Mede os tempos da extensão na página de teste, num Chrome sem janela (headless).
// Uso:
//   1) node testes/servidor.mjs            (noutra janela; com VERSAO_ANTIGA=pasta para comparar)
//   2) node testes/medir.mjs [versoes] [cpu]
//      versoes: "nova" (por omissão) ou "antiga,nova"; cpu: abrandamento do processador (ex.: 4 = 4x mais lento)
// Precisa do Chrome instalado (ou CHROME=caminho do executável).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const versoes = (process.argv[2] || 'nova').split(',');
const cpu = Number(process.argv[3] || 1);
const repeticoes = Number(process.env.REPETICOES || 3);
const servidor = process.env.SERVIDOR || 'http://localhost:4360';
const PORTA = 9444;

const candidatos = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const chrome = candidatos.find((c) => existsSync(c));
if (!chrome) { console.error('Chrome não encontrado. Indicar com CHROME=caminho.'); process.exit(1); }

const perfil = mkdtempSync(join(tmpdir(), 'ct-medir-'));
const proc = spawn(chrome, [
  '--headless=new', `--remote-debugging-port=${PORTA}`, `--user-data-dir=${perfil}`,
  '--no-first-run', '--window-size=1280,800', 'about:blank',
], { stdio: 'ignore' });

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
let alvo;
for (let i = 0; i < 50 && !alvo; i++) {
  try { alvo = (await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json()).find((t) => t.type === 'page'); } catch { await esperar(200); }
}

const ws = new WebSocket(alvo.webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await new Promise((r) => (ws.onopen = r));
const enviar = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await enviar('Page.enable');
await enviar('Runtime.enable');
if (cpu > 1) await enviar('Emulation.setCPUThrottlingRate', { rate: cpu });

async function medir(url) {
  await enviar('Page.navigate', { url });
  for (let i = 0; i < 400; i++) {
    await esperar(250);
    const r = await enviar('Runtime.evaluate', { expression: 'JSON.stringify(window.__resultados || null)', returnByValue: true });
    const v = r && r.result && JSON.parse(r.result.value);
    if (v) return v;
  }
  return { erro: 'sem resultado', url };
}

const mediana = (xs) => { const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : '–'; };

const linhas = [];
for (const n of [2000, 5000]) {
  for (const versao of versoes) {
    const base = `${servidor}/?medir=1&versao=${versao}`;
    const runs = [];
    for (let k = 0; k < repeticoes; k++) runs.push(await medir(`${base}&cenario=painel&virtual=0&n=${n}&inicial=${n}`));
    const erro = runs.find((r) => r.erro);
    if (erro) console.error(erro);
    for (const passo of ['recolhaInicial', 'abrirPainel', 'ordemGostos', 'filtroEscrito']) {
      linhas.push({
        n, versao, passo,
        ms: mediana(runs.map((r) => r[passo] && r[passo].ms)),
        bloqueioMs: mediana(runs.map((r) => r[passo] && r[passo].bloqueioMs)),
        maiorTarefaMs: mediana(runs.map((r) => r[passo] && r[passo].maiorTarefaMs)),
      });
    }
    const c = await medir(`${base}&cenario=carregar&n=${n}&atraso=300`);
    linhas.push({ n, versao, passo: 'carregarMais', ...c.carregarMais, recolhidos: JSON.stringify(c.carregarMais && c.carregarMais.recolhidos) });
  }
}

console.log(`\nCPU ${cpu}x, mediana de ${repeticoes} repetições (carregarMais: 1 repetição)`);
console.table(linhas);
ws.close();
proc.kill();
await esperar(500);
try { rmSync(perfil, { recursive: true, force: true }); } catch { /* o Chrome pode ainda ter ficheiros abertos */ }
process.exit(0);
