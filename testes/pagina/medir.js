/*
 * Medição de tempos na página de teste (só para testes; não faz parte da extensão).
 * Abrir com ?medir=1 e um cenário:
 *   &cenario=painel   (usar com &virtual=0&inicial=N: todos os comentários já no DOM)
 *                     mede a recolha inicial, abrir o painel, mudar a ordem e escrever um filtro
 *   &cenario=carregar (usar com lista virtualizada): mede quantos comentários o "Carregar mais"
 *                     recolhe em 30 segundos
 * O resultado fica em window.__resultados e aparece no canto da página.
 * "Bloqueio" = soma do tempo acima de 50 ms das tarefas longas (Total Blocking Time).
 */
(function () {
  'use strict';
  const inicio = performance.now();
  try { localStorage.removeItem('ct-falso'); } catch { /* sem armazenamento */ }

  // Para conseguir mexer no painel a partir daqui, o Shadow DOM fica aberto nesta página.
  const original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (opcoes) {
    const s = original.call(this, { ...opcoes, mode: 'open' });
    window.__ctSombra = s;
    return s;
  };

  const tarefas = [];
  new PerformanceObserver((l) => tarefas.push(...l.getEntries())).observe({ type: 'longtask', buffered: true });

  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const $ = (sel) => window.__ctSombra && window.__ctSombra.querySelector(sel);
  const contador = () => Number(($('.abrir .contador') || {}).textContent || 0);

  async function ate(condicao, limite = 120000) {
    const t0 = performance.now();
    while (!condicao()) {
      if (performance.now() - t0 > limite) return null;
      await esperar(5);
    }
    return performance.now() - t0;
  }

  function bloqueio(desde, ate_) {
    const ts = tarefas.filter((t) => t.startTime >= desde && t.startTime <= ate_);
    return {
      bloqueioMs: Math.round(ts.reduce((s, t) => s + Math.max(0, t.duration - 50), 0)),
      maiorTarefaMs: Math.round(ts.reduce((m, t) => Math.max(m, t.duration), 0)),
    };
  }

  async function passo(nome, acao, condicao, r) {
    const t0 = performance.now();
    await acao();
    const ms = await ate(condicao);
    await frame(); // inclui o desenho no ecrã
    const fim = performance.now();
    r[nome] = { ms: ms == null ? 'não terminou' : Math.round(fim - t0), ...bloqueio(t0 - 1, fim) };
  }

  function primeiroDaLista() {
    const li = $('.lista li');
    return li ? li.textContent : '';
  }

  async function cenarioPainel(n, r) {
    // 1) recolha inicial: desde que os scripts da extensão começam até o contador mostrar n
    const ms = await ate(() => contador() >= n);
    await frame();
    r.recolhaInicial = { ms: ms == null ? 'não terminou' : Math.round(performance.now() - inicio), ...bloqueio(inicio - 1, performance.now()) };

    // 2) abrir o painel
    await passo('abrirPainel', () => $('.abrir').click(), () => $('.lista') && $('.lista').children.length > 1, r);

    // 3) mudar a ordem para "Mais gostos"
    const antes = primeiroDaLista();
    await passo('ordemGostos', () => { const i = $('input[name="ordem"][value="gostos"]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); },
      () => primeiroDaLista() !== antes, r);

    // 4) escrever "receita" no filtro "Esconder se tiver", uma letra a cada 60 ms
    const campo = $('input[name="excluir"]');
    const tEscrita = performance.now();
    for (const letra of 'receita') {
      campo.value += letra;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      await esperar(60);
    }
    const tUltima = performance.now();
    const msF = await ate(() => /palavras/.test(($('.estado') || {}).textContent || ''));
    await frame();
    r.filtroEscrito = { ms: msF == null ? 'não terminou' : Math.round(performance.now() - tUltima), ...bloqueio(tEscrita - 1, performance.now()), nota: 'tempo desde a última letra até o resultado aparecer' };
  }

  async function cenarioCarregar(r) {
    await ate(() => contador() > 0);
    $('.abrir').click();
    await frame();
    const botao = [...window.__ctSombra.querySelectorAll('button')].find((b) => /^carregar/i.test(b.textContent.trim()));
    const t0 = performance.now();
    botao.click();
    const marcas = {};
    for (const s of [10, 20, 30]) {
      await esperar(t0 + s * 1000 - performance.now());
      marcas[`${s}s`] = contador();
    }
    r.carregarMais = { recolhidos: marcas, ...bloqueio(t0, performance.now()) };
    const parar = [...window.__ctSombra.querySelectorAll('button')].find((b) => /^parar/i.test(b.textContent.trim()));
    if (parar) parar.click();
  }

  window.addEventListener('load', async () => {
    const q = new URLSearchParams(location.search);
    const r = { versao: q.get('versao') || 'nova', n: Number(q.get('n')), cenario: q.get('cenario') };
    await esperar(50);
    try {
      if (q.get('cenario') === 'carregar') await cenarioCarregar(r);
      else await cenarioPainel(Number(q.get('inicial') || q.get('n')), r);
    } catch (e) { r.erro = String(e && e.stack || e); }
    window.__resultados = r;
    console.log('RESULTADOS', JSON.stringify(r));
    const pre = document.createElement('pre');
    pre.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#000c;color:#0f0;padding:8px;font:12px monospace;max-width:50vw;white-space:pre-wrap';
    pre.textContent = JSON.stringify(r, null, 1);
    document.body.append(pre);
  });
})();
