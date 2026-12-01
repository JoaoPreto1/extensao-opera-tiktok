/* Popup da extensão: mesmas preferências do painel + estado da página aberta. */
(function () {
  'use strict';

  const P = globalThis.CT_PREFERENCIAS;
  const form = document.getElementById('formulario');
  const elEstado = document.getElementById('estado');
  const btAbrir = document.getElementById('abrir');
  const btCarregar = document.getElementById('carregar');

  function mostrar(p) {
    form.elements.ordem.value = p.ordem;
    if (document.activeElement !== form.elements.excluir) form.elements.excluir.value = p.excluir;
    if (document.activeElement !== form.elements.incluir) form.elements.incluir.value = p.incluir;
    if (document.activeElement !== form.elements.minGostos) form.elements.minGostos.value = p.minGostos || '';
    form.elements.semRepetidos.checked = p.semRepetidos;
    form.elements.semEmojis.checked = p.semEmojis;
    form.elements.limite.value = String(p.limite);
  }

  // Cada alteração guarda o formulário todo, para nunca se perder o que se está a escrever.
  function lerFormulario() {
    const f = form.elements;
    return {
      ordem: f.ordem.value || 'original',
      excluir: f.excluir.value,
      incluir: f.incluir.value,
      minGostos: f.minGostos.value,
      semRepetidos: f.semRepetidos.checked,
      semEmojis: f.semEmojis.checked,
      limite: Number(f.limite.value),
    };
  }
  let atraso = null;
  const guardarJa = () => { clearTimeout(atraso); atraso = null; P.guardar(lerFormulario()).then(pedirEstado); };
  form.addEventListener('input', (e) => {
    clearTimeout(atraso);
    if (e.target.type === 'text' || e.target.type === 'number') atraso = setTimeout(guardarJa, 300);
    else guardarJa();
  });
  form.addEventListener('change', (e) => {
    if (e.target.type === 'text' || e.target.type === 'number') guardarJa();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  document.getElementById('limpar').addEventListener('click', () => {
    P.guardar({ excluir: '', incluir: '', minGostos: 0, semRepetidos: false, semEmojis: false })
      .then((p) => { mostrar(p); pedirEstado(); });
  });

  async function separadorAtivo() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  async function enviar(mensagem) {
    const tab = await separadorAtivo();
    if (!tab) throw new Error('sem separador');
    return chrome.tabs.sendMessage(tab.id, mensagem);
  }

  function mostrarEstado(r) {
    if (!r) return;
    elEstado.textContent = r.mensagem.texto;
    elEstado.classList.toggle('aviso', r.mensagem.aviso);
    btAbrir.disabled = false;
    btCarregar.disabled = false;
    btCarregar.textContent = r.aCarregar ? 'A carregar…' : 'Carregar mais';
  }

  async function pedirEstado() {
    try {
      mostrarEstado(await enviar({ tipo: 'estado' }));
    } catch {
      // Não há script da extensão neste separador: não é o TikTok, ou a página já estava aberta.
      elEstado.textContent = 'Abre um vídeo em tiktok.com para usar a extensão. Se o TikTok já estava aberto antes de instalares a extensão, recarrega a página.';
      elEstado.classList.add('aviso');
      btAbrir.disabled = true;
      btCarregar.disabled = true;
    }
  }

  btAbrir.addEventListener('click', async () => {
    try { await enviar({ tipo: 'abrirPainel' }); window.close(); } catch { pedirEstado(); }
  });
  btCarregar.addEventListener('click', async () => {
    try { mostrarEstado(await enviar({ tipo: 'carregarMais' })); } catch { pedirEstado(); }
  });

  P.carregar().then(mostrar);
  P.aoMudar(mostrar);
  pedirEstado();
  setInterval(pedirEstado, 1500);
})();
