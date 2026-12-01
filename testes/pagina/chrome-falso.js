/*
 * Substituto mínimo das APIs chrome.* usadas pela extensão, para a página de teste local.
 * Guarda as preferências em localStorage em vez de chrome.storage.
 */
(function () {
  'use strict';
  const ouvintes = [];
  const ler = () => { try { return JSON.parse(localStorage.getItem('ct-falso') || '{}'); } catch { return {}; } };
  const escrever = (v) => { try { localStorage.setItem('ct-falso', JSON.stringify(v)); } catch { /* sem armazenamento */ } };

  const lerLocal = () => { try { return JSON.parse(localStorage.getItem('ct-falso-local') || '{}'); } catch { return {}; } };
  const escreverLocal = (v) => { try { localStorage.setItem('ct-falso-local', JSON.stringify(v)); } catch { /* cheio */ } };

  globalThis.chrome = {
    storage: {
      sync: {
        async get(chave) { const d = ler(); return chave in d ? { [chave]: d[chave] } : {}; },
        async set(obj) {
          const d = ler();
          const mudancas = {};
          for (const [k, v] of Object.entries(obj)) { mudancas[k] = { oldValue: d[k], newValue: v }; d[k] = v; }
          escrever(d);
          setTimeout(() => ouvintes.forEach((f) => f(mudancas, 'sync')), 0);
        },
      },
      local: {
        async get(chave) { const d = lerLocal(); return chave in d ? { [chave]: d[chave] } : {}; },
        async set(obj) { const d = lerLocal(); Object.assign(d, obj); escreverLocal(d); },
        async remove(chave) { const d = lerLocal(); delete d[chave]; escreverLocal(d); },
      },
      onChanged: { addListener(f) { ouvintes.push(f); } },
    },
    runtime: {
      onMessage: {
        addListener(f) { globalThis.__ctMensagem = (msg) => new Promise((r) => f(msg, {}, r)); },
      },
    },
  };
})();
