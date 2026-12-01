import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const A = require('../extensao/src/analise.js');

test('contagens com sufixo (K, M, mil, mi)', () => {
  const casos = {
    '1,2K': 1200,
    '1.2K': 1200,
    '3.4M': 3_400_000,
    '3,4 M': 3_400_000,
    '12 mil': 12_000,
    '1,5 mil': 1_500,
    '2 mi': 2_000_000,
    '1,2 milhões': 1_200_000,
    '1 milhão': 1_000_000,
    '2 mil milhões': 2_000_000_000,
    '1.1B': 1_100_000_000,
    '999k': 999_000,
    '1,2 mil gostos': 1_200,
    '10,3K likes': 10_300,
  };
  for (const [texto, esperado] of Object.entries(casos)) {
    assert.equal(A.converterContagem(texto), esperado, texto);
  }
});

test('contagens sem sufixo e com separadores de milhares', () => {
  assert.equal(A.converterContagem('12'), 12);
  assert.equal(A.converterContagem('0'), 0);
  assert.equal(A.converterContagem('1.234'), 1234);
  assert.equal(A.converterContagem('1,234'), 1234);
  assert.equal(A.converterContagem('12.345.678'), 12_345_678);
  assert.equal(A.converterContagem('1 234'), 1234);
  assert.equal(A.converterContagem('1 234'), 1234);
  assert.equal(A.converterContagem(' 5 gostos '), 5);
});

test('contagens vazias ou sem número', () => {
  assert.equal(A.converterContagem(''), 0, 'o TikTok deixa vazio quando há 0 gostos');
  assert.equal(A.converterContagem('   '), 0);
  assert.equal(A.converterContagem('Gosto'), null);
  assert.equal(A.converterContagem(null), null);
  assert.equal(A.converterContagem(undefined), null);
});

// 30-11-2026 às 15:00 (hora local)
const AGORA = new Date(2026, 10, 30, 15, 0, 0).getTime();
const MIN = 60_000;
const H = 60 * MIN;
const D = 24 * H;

test('datas relativas em português e inglês', () => {
  const casos = {
    'há 3 h': AGORA - 3 * H,
    'Há 3 d': AGORA - 3 * D,
    'há 5 min': AGORA - 5 * MIN,
    'há 2 semanas': AGORA - 14 * D,
    'Há 1 sem': AGORA - 7 * D,
    'há 2 meses': AGORA - 60 * D,
    'há 1 ano': AGORA - 365 * D,
    '3 h atrás': AGORA - 3 * H,
    '2d ago': AGORA - 2 * D,
    '5m ago': AGORA - 5 * MIN,
    '1w ago': AGORA - 7 * D,
    '3h': AGORA - 3 * H,
    '30s ago': AGORA - 30_000,
    '2 hours ago': AGORA - 2 * H,
    'agora': AGORA,
    'Just now': AGORA,
    'ontem': AGORA - D,
    'Yesterday': AGORA - D,
  };
  for (const [texto, esperado] of Object.entries(casos)) {
    assert.equal(A.converterData(texto, AGORA), esperado, texto);
  }
});

test('datas absolutas (mês-dia deste ano, anos anteriores)', () => {
  assert.equal(A.converterData('11-28', AGORA), new Date(2026, 10, 28).getTime());
  assert.equal(A.converterData('11-2', AGORA), new Date(2026, 10, 2).getTime());
  assert.equal(A.converterData('· 11-2', AGORA), new Date(2026, 10, 2).getTime());
  // Um mês-dia "no futuro" é do ano passado.
  assert.equal(A.converterData('12-25', AGORA), new Date(2025, 11, 25).getTime());
  assert.equal(A.converterData('2023-11-28', AGORA), new Date(2023, 10, 28).getTime());
  assert.equal(A.converterData('28/11/2023', AGORA), new Date(2023, 10, 28).getTime());
  assert.equal(A.converterData('28-11', AGORA), new Date(2026, 10, 28).getTime(), 'dia-mês quando o primeiro número não pode ser mês');
});

test('datas inválidas devolvem null', () => {
  assert.equal(A.converterData('', AGORA), null);
  assert.equal(A.converterData('Responder', AGORA), null);
  assert.equal(A.converterData('13-45', AGORA), null);
  assert.equal(A.converterData('2023-02-30', AGORA), null);
  assert.equal(A.converterData('3 bananas', AGORA), null);
});

test('"s" do TikTok em pt-PT: "Há 1 s" é uma semana, "Há 30 s" são segundos', () => {
  // Textos exatos do TikTok em pt-PT: time_ago "Há {num} {unit} ", unit_week "s", unit_sec "s".
  assert.equal(A.converterData('Há 1 s ', AGORA), AGORA - 7 * D);
  assert.equal(A.converterData('1s', AGORA), AGORA - 7 * D);
  assert.equal(A.converterData('Há 30 s', AGORA), AGORA - 30_000);
  assert.equal(A.converterData('Há 60 s', AGORA), AGORA - 60_000);
  assert.equal(A.converterData('Há 1 seg', AGORA), AGORA - 1000);
  // A semana fica depois dos dias e antes das datas, e muito longe dos segundos.
  const textos = ['Há 1 s', 'Há 45 s', 'Há 6 d', '11-2', 'Há 2 min'];
  const ordenados = [...textos].sort((a, b) => A.converterData(b, AGORA) - A.converterData(a, AGORA));
  assert.deepEqual(ordenados, ['Há 45 s', 'Há 2 min', 'Há 6 d', 'Há 1 s', '11-2']);
});

test('as datas ordenam-se corretamente entre formatos', () => {
  const textos = ['2023-11-28', 'há 3 h', '11-2', 'agora', 'Há 3 d', '2d ago', 'há 2 semanas'];
  const ordenados = [...textos].sort((a, b) => A.converterData(b, AGORA) - A.converterData(a, AGORA));
  assert.deepEqual(ordenados, ['agora', 'há 3 h', '2d ago', 'Há 3 d', 'há 2 semanas', '11-2', '2023-11-28']);
});

test('só emojis', () => {
  assert.equal(A.soEmojis('😂😂😂'), true);
  assert.equal(A.soEmojis('❤️ 🔥 !!!'), true);
  assert.equal(A.soEmojis('👍🏽'), true);
  assert.equal(A.soEmojis(''), true);
  assert.equal(A.soEmojis('ok 😂'), false);
  assert.equal(A.soEmojis('10/10 🔥'), false);
  assert.equal(A.soEmojis('ação'), false);
});

test('dividir palavras e normalizar', () => {
  assert.deepEqual(A.dividirPalavras(' Spoiler, LINK ; ação ,, '), ['spoiler', 'link', 'acao']);
  assert.deepEqual(A.dividirPalavras(''), []);
  assert.equal(A.chaveRepetido('Primeiro!!!'), A.chaveRepetido('  primeiro '));
  assert.equal(A.chaveRepetido('Olá, mundo'), A.chaveRepetido('ola mundo'));
});

function comentarios() {
  return [
    { id: 'a', seq: 0, texto: 'Primeiro!', gostos: 3, data: AGORA - 5 * D },
    { id: 'b', seq: 1, texto: 'Que receita boa, vou fazer', gostos: 1200, data: AGORA - 2 * H },
    { id: 'c', seq: 2, texto: '😂😂😂', gostos: 50, data: AGORA - 1 * H },
    { id: 'd', seq: 3, texto: 'primeiro', gostos: 10, data: AGORA - 3 * D },
    { id: 'e', seq: 4, texto: 'Isto é SPOILER do episódio', gostos: 99, data: null },
    { id: 'f', seq: 5, texto: 'A receita está na bio?', gostos: 0, data: AGORA - 10 * MIN },
  ];
}
const ids = (r) => r.visiveis.map((c) => c.id).join('');

test('ordem original, mais recentes e mais gostos', () => {
  assert.equal(ids(A.aplicar(comentarios(), { ordem: 'original' })), 'abcdef');
  assert.equal(ids(A.aplicar(comentarios(), { ordem: 'gostos' })), 'becdaf');
  // sem data vai para o fim
  assert.equal(ids(A.aplicar(comentarios(), { ordem: 'recentes' })), 'fcbdae');
});

test('filtros de palavras, gostos, emojis e repetidos', () => {
  let r = A.aplicar(comentarios(), { excluir: 'spoiler' });
  assert.equal(ids(r), 'abcdf');
  assert.equal(r.escondidos.palavra, 1);

  r = A.aplicar(comentarios(), { incluir: 'receita' });
  assert.equal(ids(r), 'bf');
  assert.equal(r.escondidos.incluir, 4);

  r = A.aplicar(comentarios(), { minGostos: 50 });
  assert.equal(ids(r), 'bce');
  assert.equal(r.escondidos.gostos, 3);

  r = A.aplicar(comentarios(), { semEmojis: true });
  assert.equal(ids(r), 'abdef');
  assert.equal(r.escondidos.emojis, 1);

  // Fica o repetido com mais gostos ("primeiro" com 10 gostos).
  r = A.aplicar(comentarios(), { semRepetidos: true });
  assert.equal(ids(r), 'bcdef');
  assert.equal(r.escondidos.repetidos, 1);
});

test('filtros juntos e acentos ignorados', () => {
  const r = A.aplicar(comentarios(), { excluir: 'episodio', semEmojis: true, semRepetidos: true, ordem: 'gostos' });
  assert.equal(ids(r), 'bdf');
});

test('formatar números', () => {
  assert.equal(A.formatarNumero(0), '0');
  assert.equal(A.formatarNumero(999), '999');
  assert.equal(A.formatarNumero(1200), '1,2 mil');
  assert.equal(A.formatarNumero(3_400_000), '3,4 M');
  assert.equal(A.formatarNumero(null), '–');
});

test('pesquisa: todas as palavras, sem acentos, no texto ou no nome', () => {
  const lista = [
    { id: 'a', seq: 0, utilizador: 'ana_cozinha', texto: 'A receita leva quanto açúcar?', gostos: 1 },
    { id: 'b', seq: 1, utilizador: 'rui', texto: 'Que receita boa', gostos: 5 },
    { id: 'c', seq: 2, utilizador: 'marta', texto: 'Sem açúcar fica melhor', gostos: 2 },
  ];
  let r = A.aplicar(lista, { pesquisa: 'receita acucar' });
  assert.deepEqual(r.visiveis.map((c) => c.id), ['a']);
  assert.equal(r.escondidos.pesquisa, 2);
  r = A.aplicar(lista, { pesquisa: 'RUI' });
  assert.deepEqual(r.visiveis.map((c) => c.id), ['b'], 'procura também no nome');
  r = A.aplicar(lista, { pesquisa: '   ' });
  assert.equal(r.visiveis.length, 3, 'pesquisa vazia não esconde nada');
});

test('filtrar e ordenar em separado; ordenar não mexe na lista original', () => {
  const lista = comentarios();
  const { lista: filtrados } = A.filtrar(lista, { semEmojis: true });
  const copia = filtrados.slice();
  const porGostos = A.ordenar(filtrados, 'gostos');
  assert.deepEqual(filtrados, copia, 'a lista filtrada ficou igual');
  assert.equal(porGostos.map((c) => c.id).join(''), 'bedaf');
  assert.notEqual(A.ordenar(filtrados, 'original'), filtrados, 'devolve sempre uma cópia');
});

test('preparar guarda os campos calculados e refaz se o texto mudar', () => {
  const c = A.preparar({ id: 'x', seq: 0, utilizador: 'Zé', texto: 'Olá!!' });
  assert.equal(c._norm, 'ola!!');
  assert.equal(c._chave, 'ola');
  assert.equal(c._normAutor, 'ze');
  assert.equal(c._soEmojis, false);
  c.texto = '😂';
  A.preparar(c);
  assert.equal(c._soEmojis, true);
});

test('realce da pesquisa no texto original (ignora acentos e maiúsculas)', () => {
  const partes = A.partesRealcadas('A Receita leva açúcar (muito)', A.termosDePesquisa('receita acucar (muito)'));
  assert.deepEqual(partes.filter((p) => p.marca).map((p) => p.texto), ['Receita', 'açúcar', '(muito)']);
  assert.equal(partes.map((p) => p.texto).join(''), 'A Receita leva açúcar (muito)', 'o texto fica igual');
  assert.deepEqual(A.partesRealcadas('abc', []), [{ texto: 'abc', marca: false }]);
});

test('escala do deslizador de gostos', () => {
  assert.equal(A.ESCALA_GOSTOS[0], 0);
  for (let i = 1; i < A.ESCALA_GOSTOS.length; i++) assert.ok(A.ESCALA_GOSTOS[i] > A.ESCALA_GOSTOS[i - 1]);
});

test('5000 comentários: filtrar e ordenar em pouco tempo', () => {
  const muitos = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i), seq: i, utilizador: `u${i}`, texto: `Comentário número ${i % 300} sobre a receita ${i % 7 ? '' : '😂'}`,
    gostos: (i * 7919) % 10000, data: AGORA - i * MIN,
  }));
  A.aplicar(muitos, { semRepetidos: true }); // primeira vez: prepara os campos
  const t0 = performance.now();
  const r = A.aplicar(muitos, { ordem: 'gostos', semRepetidos: true, semEmojis: true, excluir: 'numero 1', pesquisa: 'receita' });
  const ms = performance.now() - t0;
  assert.ok(r.visiveis.length > 0);
  assert.ok(ms < 100, `demorou ${ms.toFixed(1)} ms`);
});
