/*
 * Preferências guardadas em chrome.storage.sync (só no browser da pessoa; nada sai daqui).
 * Usado pelo painel na página e pelo popup.
 */
(function (raiz) {
  'use strict';

  const CHAVE = 'preferencias';
  const PADRAO = raiz.CT_ANALISE.PREFERENCIAS_PADRAO;
  const ORDENS = ['original', 'recentes', 'gostos'];
  const LIMITES = [200, 500, 1000, 2000, 5000, 0]; // 0 = sem limite

  function limpar(p) {
    const r = { ...PADRAO, ...(p || {}) };
    return {
      ordem: ORDENS.includes(r.ordem) ? r.ordem : 'original',
      excluir: String(r.excluir).slice(0, 500),
      incluir: String(r.incluir).slice(0, 500),
      minGostos: Math.min(1e9, Math.max(0, Math.floor(Number(r.minGostos) || 0))),
      semRepetidos: Boolean(r.semRepetidos),
      semEmojis: Boolean(r.semEmojis),
      limite: LIMITES.includes(Number(r.limite)) ? Number(r.limite) : PADRAO.limite,
    };
  }

  async function carregar() {
    try {
      const dados = await chrome.storage.sync.get(CHAVE);
      return limpar(dados[CHAVE]);
    } catch {
      return limpar();
    }
  }

  async function guardar(parcial) {
    const atuais = await carregar();
    const novas = limpar({ ...atuais, ...parcial });
    await chrome.storage.sync.set({ [CHAVE]: novas });
    return novas;
  }

  /** Chama fn(novasPreferencias) sempre que mudam (noutro separador, no popup ou no painel). */
  function aoMudar(fn) {
    chrome.storage.onChanged.addListener((mudancas, area) => {
      if (area === 'sync' && mudancas[CHAVE]) fn(limpar(mudancas[CHAVE].newValue));
    });
  }

  raiz.CT_PREFERENCIAS = Object.freeze({ carregar, guardar, aoMudar, limpar, PADRAO, LIMITES });
})(globalThis);
