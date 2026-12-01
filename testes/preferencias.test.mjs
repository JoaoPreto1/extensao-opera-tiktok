import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// preferencias.js espera CT_ANALISE no globalThis (como no browser).
const require = createRequire(import.meta.url);
globalThis.CT_ANALISE = require('../extensao/src/analise.js');
await import('../extensao/src/preferencias.js');
const P = globalThis.CT_PREFERENCIAS;

test('limpar corrige valores inválidos e mantém os bons', () => {
  assert.deepEqual(P.limpar({}), { ...P.PADRAO });
  const p = P.limpar({ ordem: 'xpto', minGostos: '-5', limite: 1234, semRepetidos: 1, excluir: 'a'.repeat(900) });
  assert.equal(p.ordem, 'original');
  assert.equal(p.minGostos, 0);
  assert.equal(p.limite, P.PADRAO.limite, 'limite fora da lista volta ao padrão');
  assert.equal(p.semRepetidos, true);
  assert.equal(p.excluir.length, 500);
  assert.equal(P.limpar({ limite: '0' }).limite, 0, '0 = sem limite');
  assert.equal(P.limpar({ limite: 5000, ordem: 'gostos' }).ordem, 'gostos');
});
