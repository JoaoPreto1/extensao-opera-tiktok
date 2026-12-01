/*
 * Estilo do painel. Fica dentro de um Shadow DOM, por isso não mexe no TikTok
 * e o CSS do TikTok não mexe nele.
 */
globalThis.CT_ESTILO = `
:host {
  all: initial;
  --fundo: #121212;
  --superficie: #1e1e22;
  --superficie-2: #2a2a30;
  --borda: #3a3a42;
  --texto: #f1f1f2;
  --texto-2: #b9b9c0;
  --vermelho: #e0193f;
  --vermelho-claro: #ff5c7a;
  --ciano: #25f4ee;
  --raio: 12px;
  font-family: TikTokFont, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.4;
  color: var(--texto);
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }

button, input { font: inherit; color: inherit; }
button { cursor: pointer; }
:focus-visible { outline: 2px solid var(--ciano); outline-offset: 2px; }

.so-leitores {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap;
}

/* Botão flutuante */
.abrir {
  position: fixed; right: 16px; bottom: 96px; z-index: 2147483000;
  display: inline-flex; align-items: center; gap: 8px;
  min-height: 44px; padding: 8px 14px 8px 12px;
  background: var(--superficie); color: var(--texto);
  border: 1px solid var(--borda); border-radius: 999px;
  box-shadow: 0 6px 24px rgb(0 0 0 / .45);
  font-weight: 600;
  transition: transform .15s ease, border-color .15s ease;
}
.abrir:hover { border-color: var(--vermelho-claro); transform: translateY(-1px); }
.abrir svg { width: 20px; height: 20px; flex: none; }
.abrir .contador {
  min-width: 24px; padding: 1px 7px; border-radius: 999px;
  background: var(--vermelho); color: #fff; font-size: 12px; text-align: center;
}

/* Painel */
.painel {
  position: fixed; top: 72px; right: 16px; bottom: 16px; z-index: 2147483001;
  width: min(400px, calc(100vw - 32px));
  display: flex; flex-direction: column;
  background: var(--fundo);
  border: 1px solid var(--borda); border-radius: var(--raio);
  box-shadow: 0 16px 48px rgb(0 0 0 / .6);
  overflow-y: auto;
  overscroll-behavior: contain;
  animation: entrar .18s ease-out;
}
@keyframes entrar { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }

.topo {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 12px 8px 16px;
  position: sticky; top: 0; z-index: 1; background: var(--fundo);
}
.topo h2 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: .01em; }
.topo h2 .marca { color: var(--vermelho-claro); }
.fechar {
  width: 40px; height: 40px; display: grid; place-items: center;
  background: transparent; border: 0; border-radius: 50%; color: var(--texto-2);
}
.fechar:hover { background: var(--superficie-2); color: var(--texto); }
.fechar svg { width: 20px; height: 20px; }

.controlos { padding: 0 16px 12px; display: grid; gap: 10px; border-bottom: 1px solid var(--borda); }

fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
legend { padding: 0; margin-bottom: 6px; font-size: 12px; color: var(--texto-2); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }

.segmentos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; background: var(--superficie); border-radius: 10px; }
.segmentos label { position: relative; }
.segmentos input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.segmentos span {
  display: grid; place-items: center; min-height: 36px; padding: 4px 6px;
  border-radius: 7px; font-weight: 600; font-size: 13px; text-align: center; color: var(--texto-2);
  transition: background .15s ease, color .15s ease;
}
.segmentos input:hover + span { color: var(--texto); }
.segmentos input:checked + span { background: var(--vermelho); color: #fff; }
.segmentos input:focus-visible + span { outline: 2px solid var(--ciano); outline-offset: 1px; }

details { background: var(--superficie); border-radius: 10px; }
summary {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  min-height: 40px; padding: 8px 12px; cursor: pointer; font-weight: 600; list-style: none;
  border-radius: 10px;
}
summary::-webkit-details-marker { display: none; }
summary::after {
  content: ""; width: 8px; height: 8px; margin-left: auto;
  border-right: 2px solid var(--texto-2); border-bottom: 2px solid var(--texto-2);
  transform: rotate(45deg); transition: transform .15s ease;
}
details[open] summary::after { transform: rotate(-135deg); }
.ativos { font-size: 12px; font-weight: 600; color: var(--ciano); }

.campos { display: grid; gap: 10px; padding: 4px 12px 12px; }
.campo { display: grid; gap: 4px; font-size: 13px; color: var(--texto-2); }
.campo input {
  width: 100%; min-height: 38px; padding: 7px 10px;
  background: var(--fundo); border: 1px solid var(--borda); border-radius: 8px; color: var(--texto);
}
.campo input::placeholder { color: #8d8d96; }
.campo input:focus-visible { outline-offset: 0; border-color: var(--ciano); }

.opcao { display: flex; align-items: center; gap: 10px; min-height: 32px; cursor: pointer; }
.opcao input { width: 18px; height: 18px; margin: 0; accent-color: var(--vermelho); cursor: pointer; }

.linha { display: flex; gap: 8px; flex-wrap: wrap; }
.botao {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 38px; padding: 7px 14px; border-radius: 8px; font-weight: 600;
  background: var(--superficie-2); border: 1px solid var(--borda); color: var(--texto);
}
.botao:hover { border-color: var(--texto-2); }
.botao.principal { background: var(--vermelho); border-color: var(--vermelho); color: #fff; }
.botao.principal:hover { filter: brightness(1.1); }
.botao svg { width: 16px; height: 16px; }

.estado { margin: 0; font-size: 13px; color: var(--texto-2); }
.estado.aviso { color: #ffd479; }

.lista { list-style: none; margin: 0; padding: 4px 8px 12px; flex: 1 0 auto; }
.lista li + li { border-top: 1px solid #26262c; }
.comentario { padding: 10px 8px; }
.comentario .cabeca { display: flex; align-items: baseline; gap: 8px; font-size: 13px; }
.comentario .autor { font-weight: 700; color: var(--texto); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
a.autor { text-decoration: none; }
a.autor:hover, a.autor:focus-visible { text-decoration: underline; color: var(--ciano); }
.comentario .quando { color: var(--texto-2); white-space: nowrap; }
.comentario .texto { margin: 4px 0 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
.comentario .pe { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--texto-2); }
.comentario .gostos { display: inline-flex; align-items: center; gap: 4px; }
.comentario .gostos svg { width: 14px; height: 14px; color: var(--vermelho-claro); }
.ver {
  background: none; border: 0; padding: 6px 4px; color: var(--ciano);
  font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 2px;
}
.vazio { padding: 24px 12px; text-align: center; color: var(--texto-2); }

/* Contagem no topo */
.contagem { margin: 0 0 0 auto; font-size: 13px; font-variant-numeric: tabular-nums; color: var(--texto-2); white-space: nowrap; }
.contagem:empty { display: none; }

/* Pesquisa */
.pesquisa {
  display: flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 12px;
  background: var(--superficie); border: 1px solid var(--borda); border-radius: 10px; cursor: text;
}
.pesquisa:focus-within { border-color: var(--ciano); }
.pesquisa svg { width: 18px; height: 18px; color: var(--texto-2); flex: none; }
.pesquisa input { flex: 1; min-width: 0; height: 40px; background: none; border: 0; color: var(--texto); }
.pesquisa input:focus-visible { outline: none; }
.pesquisa input::placeholder { color: #8d8d96; }

/* Atalho mostrado nos botões de ordem */
.segmentos label { display: block; }
.segmentos kbd { position: absolute; top: 3px; right: 5px; font-size: 10px; opacity: .55; pointer-events: none; }

/* Filtros rápidos */
.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chip {
  min-height: 34px; padding: 6px 14px; border-radius: 999px; font-weight: 600; font-size: 13px;
  background: var(--superficie); border: 1px solid var(--borda); color: var(--texto-2);
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}
.chip:hover { color: var(--texto); border-color: var(--texto-2); }
.chip[aria-pressed="true"] { background: rgb(37 244 238 / .14); border-color: var(--ciano); color: var(--texto); }
.chip[aria-pressed="true"]::before { content: "✓ "; color: var(--ciano); }

/* Deslizador de gostos */
.deslizador { display: grid; gap: 4px; }
.linha-rotulo { display: flex; justify-content: space-between; font-size: 13px; color: var(--texto-2); }
.saida { color: var(--texto); font-weight: 600; font-variant-numeric: tabular-nums; }
input[type="range"] {
  -webkit-appearance: none; appearance: none;
  width: 100%; height: 28px; margin: 0; padding: 0; cursor: pointer; background: transparent;
}
input[type="range"]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: var(--superficie-2); border: 1px solid var(--borda); }
input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none; width: 20px; height: 20px; margin-top: -8px;
  border-radius: 50%; background: var(--vermelho); border: 2px solid #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .5);
}
input[type="range"]::-moz-range-track { height: 6px; border-radius: 3px; background: var(--superficie-2); border: 1px solid var(--borda); }
input[type="range"]::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: var(--vermelho); border: 2px solid #fff; }
input[type="range"]:focus-visible { outline: 2px solid var(--ciano); outline-offset: 2px; border-radius: 4px; }

/* Carregar mais */
.carregamento { align-items: center; }
.carregamento .botao.principal { flex: 1; }
.botao.a-carregar { background: var(--superficie-2); border-color: var(--vermelho-claro); color: var(--texto); }
select {
  min-height: 38px; padding: 6px 8px; border-radius: 8px; font: inherit;
  background: var(--superficie); color: var(--texto); border: 1px solid var(--borda); cursor: pointer;
}
progress { width: 100%; height: 6px; border: 0; border-radius: 3px; background: var(--superficie-2); overflow: hidden; appearance: none; }
progress::-webkit-progress-bar { background: var(--superficie-2); }
progress::-webkit-progress-value { background: linear-gradient(90deg, var(--vermelho), var(--ciano)); }
progress::-moz-progress-bar { background: var(--vermelho); }

/* Pesquisa realçada */
mark { background: rgb(37 244 238 / .28); color: inherit; border-radius: 3px; padding: 0 1px; }

.sentinela { padding: 16px 8px; text-align: center; color: var(--texto-2); font-size: 13px; }

/* Atalhos */
.atalhos { margin: 0; padding: 10px 16px 14px; font-size: 12px; color: var(--texto-2); border-top: 1px solid var(--borda); line-height: 1.9; }
kbd {
  display: inline-block; min-width: 18px; padding: 0 5px; margin: 0 1px; border-radius: 4px; text-align: center;
  font: 600 11px/18px ui-monospace, Consolas, monospace; background: var(--superficie-2); border: 1px solid var(--borda); color: var(--texto);
}
.segmentos kbd { background: none; border: 0; min-width: 0; padding: 0; color: inherit; }

@media (max-width: 480px) {
  .painel { top: 8px; right: 8px; bottom: 8px; width: calc(100vw - 16px); }
  .abrir { right: 8px; bottom: 80px; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`;
