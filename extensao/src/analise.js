/*
 * Funções puras (sem DOM): converter contagens e datas do TikTok, filtrar e ordenar.
 * Funcionam no browser (globalThis.CT_ANALISE) e no Node (module.exports), para os testes.
 */
(function (raiz, fabrica) {
  'use strict';
  const api = fabrica();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else raiz.CT_ANALISE = api;
})(globalThis, function () {
  'use strict';

  const MINUTO = 60 * 1000;
  const HORA = 60 * MINUTO;
  const DIA = 24 * HORA;

  /** Minúsculas, sem acentos e com espaços normais. */
  function normalizar(texto) {
    return String(texto ?? '')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[   ]/g, ' ')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ---------------------------------------------------------------- contagens

  const MULTIPLICADORES = [
    ['mil milhoes', 1e9],
    ['milhoes', 1e6],
    ['milhao', 1e6],
    ['mil', 1e3],
    ['mln', 1e6],
    ['mi', 1e6],
    ['bi', 1e9],
    ['k', 1e3],
    ['m', 1e6],
    ['b', 1e9],
  ];
  const REGEX_CONTAGEM = new RegExp(
    '(\\d[\\d .,]*)\\s*(' + MULTIPLICADORES.map(([s]) => s).join('|') + ')?(?![a-z])'
  );

  /**
   * "1,2K" → 1200, "3.4M" → 3400000, "12 mil" → 12000, "1.234" → 1234, "" → 0.
   * Devolve null se não houver número nenhum.
   */
  function converterContagem(texto) {
    if (texto == null) return null;
    const t = normalizar(texto);
    if (t === '') return 0; // o TikTok não mostra número quando há 0 gostos
    const m = t.match(REGEX_CONTAGEM);
    if (!m) return null;

    let numero = m[1].replace(/\s/g, '').replace(/[.,]+$/, '');
    const sufixo = m[2];
    const mult = sufixo ? MULTIPLICADORES.find(([s]) => s === sufixo)[1] : 1;

    if (sufixo) {
      // Com sufixo, o último separador é a vírgula/ponto decimal.
      const ultimo = Math.max(numero.lastIndexOf('.'), numero.lastIndexOf(','));
      if (ultimo >= 0) {
        numero = numero.slice(0, ultimo).replace(/[.,]/g, '') + '.' + numero.slice(ultimo + 1);
      }
    } else if (/^\d{1,3}([.,]\d{3})+$/.test(numero)) {
      // "1.234", "1,234" ou "12.345.678": separadores de milhares.
      numero = numero.replace(/[.,]/g, '');
    } else {
      numero = numero.replace(',', '.');
    }

    const valor = parseFloat(numero);
    if (!Number.isFinite(valor)) return null;
    return Math.round(valor * mult);
  }

  // -------------------------------------------------------------------- datas

  const UNIDADES = [
    [/^(s|seg|segs|segundos?|sec|secs|seconds?)$/, 1000],
    [/^(m|min|mins|minutos?|minutes?)$/, MINUTO],
    [/^(h|hr|hrs|horas?|hours?)$/, HORA],
    [/^(d|dia|dias|days?)$/, DIA],
    [/^(sem|semanas?|w|wk|wks|weeks?)$/, 7 * DIA],
    [/^(mes|meses|mo|mos|months?)$/, 30 * DIA],
    [/^(a|ano|anos|y|yr|yrs|years?)$/, 365 * DIA],
  ];

  function meiaNoite(ano, mes, dia) {
    const d = new Date(ano, mes - 1, dia);
    if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) return null;
    return d.getTime();
  }

  /**
   * Converte a data mostrada pelo TikTok num número (milissegundos) que dá para ordenar.
   * Aceita "há 3 h", "Há 3 d", "2d ago", "5m", "agora", "ontem", "11-28" (mês-dia, este ano),
   * "2023-11-28" e "28/11/2023". Devolve null se não perceber.
   */
  function converterData(texto, agora = Date.now()) {
    let t = normalizar(texto).replace(/^[·•\s]+|[·•\s]+$/g, '');
    if (!t) return null;

    if (/^(agora( mesmo)?|ha instantes|ha pouco|just now|now|a moment ago)$/.test(t)) return agora;
    if (/^(ontem|yesterday)$/.test(t)) return agora - DIA;

    // Relativas: "ha 3 h", "3 h atras", "2d ago", "1 semana"
    t = t.replace(/^ha\s+/, '').replace(/\s+(atras|ago)$/, '');
    const rel = t.match(/^(\d+(?:[.,]\d+)?)\s*([a-z]+)\.?$/);
    if (rel) {
      const n = parseFloat(rel[1].replace(',', '.'));
      // O TikTok em português de Portugal usa "s" para segundos E para semanas ("Há 1 s").
      // No código do TikTok a semana só aparece como "1" (comentários com 7 dias), e os
      // segundos são "n+1", por isso "1 s" seria um comentário com menos de 1 segundo.
      // Logo: "1 s" é uma semana; "2 s" a "60 s" são segundos.
      if (rel[2] === 's' && n === 1) return agora - 7 * DIA;
      const unidade = UNIDADES.find(([re]) => re.test(rel[2]));
      if (unidade) return agora - n * unidade[1];
      return null;
    }

    // Absolutas
    let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return meiaNoite(+m[1], +m[2], +m[3]);

    m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (m) {
      let dia = +m[1];
      let mes = +m[2];
      if (mes > 12 && dia <= 12) [dia, mes] = [mes, dia];
      return meiaNoite(+m[3], mes, dia);
    }

    m = t.match(/^(\d{1,2})[-/.](\d{1,2})$/);
    if (m) {
      // O TikTok escreve mês-dia ("11-28"). Se o primeiro número não pode ser mês, é dia-mês.
      let mes = +m[1];
      let dia = +m[2];
      if (mes > 12 && dia <= 12) [mes, dia] = [dia, mes];
      const hoje = new Date(agora);
      let ts = meiaNoite(hoje.getFullYear(), mes, dia);
      if (ts == null) return null;
      if (ts > agora + DIA) ts = meiaNoite(hoje.getFullYear() - 1, mes, dia);
      return ts;
    }

    return null;
  }

  // ------------------------------------------------------------------ filtros

  /** "gato, cão; olá" → ["gato", "cao", "ola"] */
  function dividirPalavras(texto) {
    return String(texto ?? '')
      .split(/[,;\n]+/)
      .map(normalizar)
      .filter(Boolean);
  }

  /** Verdadeiro se o texto não tem letras nem números (só emojis, símbolos ou nada). */
  function soEmojis(texto) {
    return !/[\p{L}\p{N}]/u.test(String(texto ?? '').replace(/[⃣️]/g, ''));
  }

  /** Chave para detetar comentários repetidos: ignora maiúsculas, acentos, espaços e pontuação. */
  function chaveRepetido(texto) {
    return normalizar(texto).replace(/[\s\p{P}]+/gu, ' ').trim();
  }

  const PREFERENCIAS_PADRAO = Object.freeze({
    ordem: 'original', // original | recentes | gostos
    excluir: '',
    incluir: '',
    minGostos: 0,
    semRepetidos: false,
    semEmojis: false,
    limite: 1000, // "Carregar mais" para quando chega a este número (0 = sem limite)
  });

  /** Valores do deslizador de gostos mínimos. */
  const ESCALA_GOSTOS = Object.freeze([0, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 50000, 100000, 1000000]);

  /**
   * Calcula uma vez, e guarda no próprio comentário, o que os filtros precisam
   * (texto normalizado, chave de repetido, só emojis). Assim filtrar milhares é rápido.
   */
  function preparar(c) {
    if (c._preparado === c.texto) return c;
    c._norm = normalizar(c.texto);
    c._normAutor = normalizar(c.utilizador);
    c._chave = c._norm.replace(/[\s\p{P}]+/gu, ' ').trim();
    c._soEmojis = soEmojis(c.texto);
    c._preparado = c.texto;
    return c;
  }

  /** "Gato  preto" → ["gato", "preto"]: todas as palavras têm de aparecer (no texto ou no nome). */
  function termosDePesquisa(texto) {
    return normalizar(texto).split(' ').filter(Boolean);
  }

  /**
   * Filtra (sem ordenar). preferencias.pesquisa é opcional.
   * Devolve { lista, escondidos: {pesquisa, palavra, incluir, gostos, emojis, repetidos} }.
   */
  function filtrar(comentarios, preferencias) {
    const p = { ...PREFERENCIAS_PADRAO, ...preferencias };
    const excluir = dividirPalavras(p.excluir);
    const incluir = dividirPalavras(p.incluir);
    const termos = termosDePesquisa(p.pesquisa);
    const minimo = Math.max(0, Number(p.minGostos) || 0);
    const escondidos = { pesquisa: 0, palavra: 0, incluir: 0, gostos: 0, emojis: 0, repetidos: 0 };

    // Nos repetidos fica o que tem mais gostos (em empate, o que apareceu primeiro).
    const melhorRepetido = new Map();
    if (p.semRepetidos) {
      for (const c of comentarios) {
        const chave = preparar(c)._chave;
        if (!chave) continue;
        const atual = melhorRepetido.get(chave);
        if (!atual || (c.gostos ?? 0) > (atual.gostos ?? 0) ||
            ((c.gostos ?? 0) === (atual.gostos ?? 0) && c.seq < atual.seq)) {
          melhorRepetido.set(chave, c);
        }
      }
    }

    const lista = [];
    for (const c of comentarios) {
      preparar(c);
      const texto = c._norm;
      if (termos.length && !termos.every((t) => texto.includes(t) || c._normAutor.includes(t))) { escondidos.pesquisa++; continue; }
      if (excluir.length && excluir.some((w) => texto.includes(w))) { escondidos.palavra++; continue; }
      if (incluir.length && !incluir.some((w) => texto.includes(w))) { escondidos.incluir++; continue; }
      if (minimo > 0 && (c.gostos ?? 0) < minimo) { escondidos.gostos++; continue; }
      if (p.semEmojis && c._soEmojis) { escondidos.emojis++; continue; }
      if (p.semRepetidos && c._chave && melhorRepetido.get(c._chave) !== c) { escondidos.repetidos++; continue; }
      lista.push(c);
    }
    return { lista, escondidos };
  }

  /** Devolve uma cópia ordenada (não mexe na lista recebida). */
  function ordenar(lista, ordem) {
    if (ordem !== 'gostos' && ordem !== 'recentes') {
      // A lista filtrada já vem pela ordem original; só copia se for preciso.
      let ordenada = true;
      for (let i = 1; i < lista.length && ordenada; i++) ordenada = lista[i - 1].seq < lista[i].seq;
      return ordenada ? lista.slice() : lista.slice().sort(comparador('original'));
    }
    return lista.slice().sort(comparador(ordem));
  }

  /**
   * Filtra e ordena. Devolve { visiveis, escondidos }.
   */
  function aplicar(comentarios, preferencias) {
    const { lista, escondidos } = filtrar(comentarios, preferencias);
    return { visiveis: ordenar(lista, (preferencias || {}).ordem), escondidos };
  }

  function comparador(ordem) {
    const porSeq = (a, b) => a.seq - b.seq;
    if (ordem === 'gostos') {
      return (a, b) => (b.gostos ?? -1) - (a.gostos ?? -1) || porSeq(a, b);
    }
    if (ordem === 'recentes') {
      return (a, b) => {
        if (a.data == null && b.data == null) return porSeq(a, b);
        if (a.data == null) return 1; // sem data vai para o fim
        if (b.data == null) return -1;
        return b.data - a.data || porSeq(a, b);
      };
    }
    return porSeq;
  }

  const VARIANTES = { a: 'aàáâãäå', e: 'eèéêë', i: 'iìíîï', o: 'oòóôõö', u: 'uùúûü', c: 'cç', n: 'nñ' };
  /**
   * Divide o texto original em partes, marcando as que correspondem aos termos (ignora acentos).
   * Devolve [{ texto, marca }].
   */
  function partesRealcadas(texto, termos) {
    const original = String(texto ?? '');
    if (!termos || !termos.length) return [{ texto: original, marca: false }];
    const padrao = termos
      .map((t) => [...t].map((ch) => (VARIANTES[ch] ? `[${VARIANTES[ch]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join(''))
      .sort((a, b) => b.length - a.length)
      .join('|');
    const re = new RegExp(padrao, 'giu');
    const partes = [];
    let ultimo = 0;
    for (const m of original.matchAll(re)) {
      if (!m[0]) continue;
      if (m.index > ultimo) partes.push({ texto: original.slice(ultimo, m.index), marca: false });
      partes.push({ texto: m[0], marca: true });
      ultimo = m.index + m[0].length;
    }
    if (ultimo < original.length) partes.push({ texto: original.slice(ultimo), marca: false });
    return partes.length ? partes : [{ texto: original, marca: false }];
  }

  /** Número curto para mostrar: 1234 → "1,2 mil", 3400000 → "3,4 M". */
  function formatarNumero(n) {
    if (n == null) return '–';
    if (n < 1000) return String(n);
    const fmt = (v) => v.toLocaleString('pt-PT', { maximumFractionDigits: 1 });
    if (n < 1e6) return fmt(n / 1e3) + ' mil';
    return fmt(n / 1e6) + ' M';
  }

  return {
    normalizar,
    converterContagem,
    converterData,
    dividirPalavras,
    soEmojis,
    chaveRepetido,
    aplicar,
    filtrar,
    ordenar,
    preparar,
    termosDePesquisa,
    partesRealcadas,
    formatarNumero,
    PREFERENCIAS_PADRAO,
    ESCALA_GOSTOS,
  };
});
