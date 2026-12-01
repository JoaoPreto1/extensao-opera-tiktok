/*
 * Script que corre nas páginas do TikTok.
 * Recolhe os comentários que vão aparecendo e mostra-os ordenados e filtrados num painel.
 * Não mexe na lista do TikTok (que é refeita pelo próprio site e, por vezes, só tem no DOM
 * os comentários visíveis), não clica em nada e não envia dados para lado nenhum.
 *
 * Pensado para vídeos com milhares de comentários:
 * - cada comentário só é lido uma vez (os elementos já vistos ficam marcados);
 * - os comentários novos são lidos em lotes curtos, deixando a página respirar entre lotes;
 * - o texto normalizado de cada comentário é calculado uma vez (CT_ANALISE.preparar);
 * - mudar a ordem não volta a filtrar; mudar um filtro não volta a ler a página;
 * - a lista do painel só desenha o que está à vista e reaproveita os elementos já criados.
 */
(function (raiz) {
  'use strict';

  if (raiz.__ctAtivo) return; // evita correr duas vezes na mesma página
  raiz.__ctAtivo = true;

  const doc = raiz.document;
  const A = raiz.CT_ANALISE;
  const L = raiz.CT_LEITOR;
  const P = raiz.CT_PREFERENCIAS;

  const reduzido = raiz.matchMedia('(prefers-reduced-motion: reduce)');
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const ceder = () => (raiz.scheduler && raiz.scheduler.yield ? raiz.scheduler.yield() : esperar(0));
  const agora = () => raiz.performance.now();

  const ORDENS = [['original', 'Original'], ['recentes', 'Mais recentes'], ['gostos', 'Mais gostos']];
  const POR_PAGINA = 80; // comentários desenhados de cada vez na lista do painel

  const estado = {
    prefs: { ...P.PADRAO },
    pesquisa: '',
    comentarios: new Map(), // id → comentário
    seq: 0,
    chaveVideo: null,
    zona: null,
    versaoDados: 0, // muda quando entram comentários ou mudam gostos
    aCarregar: false,
    parar: false,
    alvoCarregar: 0,
    tentativa: 0, // tentativas no fim da lista à espera do TikTok
    fimCarregar: '', // porque parou o último "Carregar mais": limite, fim ou desistiu
    emPausa: false, // "Carregar mais" à espera de que a aba volte a estar à vista
    resultado: { visiveis: [], escondidos: {} },
    // Vídeo cujos comentários ficam guardados (o último onde se carregou em "Carregar mais").
    // Ao sair para um perfil e voltar, os comentários voltam logo, sem carregar outra vez.
    guardado: null, // { chave, comentarios: Map, seq }
  };

  // ------------------------------------------------------------ recolha

  let registos = new WeakMap(); // elemento do texto → { id, elGostos, gostosTexto }
  let fila = [];
  let posFila = 0;
  let aProcessar = false;

  function chaveDoVideo() {
    const m = raiz.location.pathname.match(raiz.CT_VIDEO_URL);
    return m ? m[1] : raiz.location.pathname;
  }

  function limparRecolha() {
    // Se este é o vídeo guardado, o Map fica com o guardado; aqui só se começa um novo.
    if (estado.guardado && estado.guardado.comentarios === estado.comentarios) {
      estado.guardado.seq = estado.seq;
      gravarGuardado(); // grava os gostos atualizados antes de sair do vídeo
    }
    estado.comentarios = new Map();
    estado.fimCarregar = '';
    estado.seq = 0;
    estado.parar = true;
    estado.versaoDados++;
    registos = new WeakMap();
    fila = [];
    posFila = 0;
    nos.clear();
    mostrados = POR_PAGINA;
  }

  /** Vê o que há de novo na página. Rápido: os comentários já lidos só têm os gostos revistos. */
  function recolher() {
    const elementos = L.elementos();
    const chave = chaveDoVideo();
    const zona = L.zonaAtual();

    // Mudou de vídeo: endereço diferente, ou a zona dos comentários foi trocada por outra
    // e o primeiro comentário que lá está não é conhecido (acontece no feed "Para ti").
    // (Só conta com o mesmo endereço; se o endereço mudou já se sabe que é outro vídeo.)
    const zonaTrocada = chave === estado.chaveVideo && estado.zona && !estado.zona.isConnected && zona && zona !== estado.zona &&
      elementos.length > 0 && !estado.comentarios.has(L.idRapido(elementos[0]));
    if (chave !== estado.chaveVideo || zonaTrocada) {
      if (estado.chaveVideo !== null) limparRecolha();
      estado.chaveVideo = chave;
      const g = estado.guardado;
      if (!zonaTrocada && g && g.chave === chave) {
        // Voltou ao vídeo guardado: os comentários voltam todos, e os que o TikTok
        // mostrar outra vez só atualizam os gostos.
        estado.comentarios = g.comentarios;
        estado.seq = g.seq;
        estado.versaoDados++;
        agendarAtualizar();
      }
    }
    if (zona) estado.zona = zona;

    let mudou = false;
    for (const el of elementos) {
      const reg = registos.get(el);
      if (!reg) { fila.push(el); continue; }
      if (!reg.elGostos) continue;
      const t = reg.elGostos.textContent;
      if (t === reg.gostosTexto) continue;
      reg.gostosTexto = t;
      const c = estado.comentarios.get(reg.id);
      const g = A.converterContagem(t);
      if (c && g != null && g !== c.gostos) { c.gostos = g; mudou = true; }
    }
    if (mudou) { estado.versaoDados++; agendarAtualizar(); }
    if (fila.length > posFila) processarFila();
    else agendarAtualizar();
  }

  /** Lê os elementos novos em lotes de ~8 ms, para nunca bloquear a página. */
  async function processarFila() {
    if (aProcessar) return;
    aProcessar = true;
    const video = estado.chaveVideo;
    while (posFila < fila.length) {
      const limite = agora() + 8;
      const tempo = Date.now();
      let novos = 0;
      while (posFila < fila.length && agora() < limite) {
        const el = fila[posFila++];
        if (!el.isConnected || registos.has(el)) continue;
        const c = L.lerElemento(el);
        registos.set(el, { id: c.id, elGostos: c.elGostos, gostosTexto: c.elGostos ? c.elGostos.textContent : null });
        const gostos = A.converterContagem(c.gostosTexto);
        const existente = estado.comentarios.get(c.id);
        if (existente) {
          if (gostos != null && gostos !== existente.gostos) { existente.gostos = gostos; novos++; }
          continue;
        }
        estado.comentarios.set(c.id, A.preparar({
          id: c.id,
          utilizador: c.utilizador,
          conta: c.conta,
          texto: c.texto,
          gostosTexto: c.gostosTexto,
          dataTexto: c.dataTexto,
          seq: estado.seq++,
          gostos,
          data: A.converterData(c.dataTexto, tempo),
          lido: tempo,
        }));
        novos++;
      }
      if (novos) { estado.versaoDados++; agendarAtualizar(); }
      if (posFila < fila.length) await ceder();
      if (estado.chaveVideo !== video) break;
    }
    fila = [];
    posFila = 0;
    aProcessar = false;
    avisarFilaVazia();
  }

  let quemEspera = [];
  function avisarFilaVazia() { const l = quemEspera; quemEspera = []; l.forEach((f) => f()); }
  /** Espera que os comentários pendentes estejam lidos. */
  function filaLida() { return aProcessar || fila.length > posFila ? new Promise((r) => quemEspera.push(r)) : Promise.resolve(); }

  /**
   * O TikTok mexe no DOM a toda a hora (tempo do vídeo, animações). Só interessa quando
   * aparecem elementos novos ou muda o texto de uma contagem de gostos.
   */
  const SELETOR_GOSTOS = raiz.CT_SELETORES.gostos;
  function mudancasNaPagina(registosMudanca) {
    if (agendado) return;
    for (const m of registosMudanca) {
      if (m.type === 'childList') {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1) return agendar();
          const pai = n.parentElement;
          if (pai && pai.closest(SELETOR_GOSTOS)) return agendar();
        }
        if (m.removedNodes.length && m.target.closest && m.target.closest(SELETOR_GOSTOS)) return agendar();
      } else if (m.type === 'characterData') {
        const pai = m.target.parentElement;
        if (pai && pai.closest(SELETOR_GOSTOS)) return agendar();
      }
    }
    if (raiz.location.pathname !== ultimoCaminho) agendar();
  }
  let ultimoCaminho = raiz.location.pathname;

  let agendado = null;
  function agendar() {
    ultimoCaminho = raiz.location.pathname;
    if (agendado) return;
    agendado = setTimeout(() => { agendado = null; recolher(); }, 200);
  }

  // ------------------------------------------------------------ filtrar e ordenar (com cache)

  const cache = { chaveFiltro: null, versaoFiltro: -1, filtrados: [], escondidos: {}, ordem: null, base: null, ordenados: [] };

  function calcular() {
    const p = estado.prefs;
    const chaveFiltro = JSON.stringify([p.excluir, p.incluir, p.minGostos, p.semRepetidos, p.semEmojis, estado.pesquisa]);
    // A ordem por gostos depende dos gostos, que mudam com os dados.
    if (chaveFiltro !== cache.chaveFiltro || cache.versaoFiltro !== estado.versaoDados) {
      const r = A.filtrar([...estado.comentarios.values()], { ...p, pesquisa: estado.pesquisa });
      cache.filtrados = r.lista;
      cache.escondidos = r.escondidos;
      cache.chaveFiltro = chaveFiltro;
      cache.versaoFiltro = estado.versaoDados;
    }
    if (cache.base !== cache.filtrados || cache.ordem !== p.ordem) {
      cache.ordenados = A.ordenar(cache.filtrados, p.ordem);
      cache.base = cache.filtrados;
      cache.ordem = p.ordem;
    }
    estado.resultado = { visiveis: cache.ordenados, escondidos: cache.escondidos };
  }

  // ------------------------------------------------------------ mensagens de estado

  function mensagem() {
    const total = estado.comentarios.size;
    if (total === 0) {
      const d = L.diagnostico();
      if (d.pedidoSessao) return { aviso: true, texto: 'O TikTok está a pedir para iniciar sessão. Os comentários só aparecem com a sessão iniciada.' };
      if (d.desligados) return { aviso: true, texto: 'Os comentários deste vídeo estão desligados.' };
      if (d.zona) return { aviso: true, texto: 'Encontrei a zona dos comentários, mas não consigo ler nenhum. Se o vídeo tem comentários, o TikTok pode ter mudado o site (é preciso atualizar src/seletores.js).' };
      return { aviso: false, texto: 'Abre os comentários de um vídeo para os organizar.' };
    }
    const { visiveis, escondidos } = estado.resultado;
    const partes = [];
    if (escondidos.pesquisa) partes.push(`${escondidos.pesquisa} fora da pesquisa`);
    if (escondidos.palavra) partes.push(`${escondidos.palavra} com palavras escondidas`);
    if (escondidos.incluir) partes.push(`${escondidos.incluir} sem a palavra pedida`);
    if (escondidos.gostos) partes.push(`${escondidos.gostos} com poucos gostos`);
    if (escondidos.emojis) partes.push(`${escondidos.emojis} só com emojis`);
    if (escondidos.repetidos) partes.push(`${escondidos.repetidos} repetidos`);
    let texto = `A mostrar ${visiveis.length} de ${total} comentários ${videoGuardado() ? 'guardados' : 'carregados'}.`;
    if (partes.length) texto += ` Escondidos: ${partes.join(', ')}.`;
    return { aviso: false, texto };
  }

  function resumo() {
    const d = L.diagnostico();
    return {
      emVideo: d.emVideo || d.zona || estado.comentarios.size > 0,
      total: estado.comentarios.size,
      visiveis: estado.resultado.visiveis.length,
      aCarregar: estado.aCarregar,
      guardado: videoGuardado(),
      emPausa: estado.emPausa,
      mensagem: { ...mensagem(), texto: ultimaMensagem || mensagem().texto },
    };
  }

  // ------------------------------------------------------------ carregar mais (automático)

  /** Espera até a condição ser verdadeira ou passar o tempo. Devolve true se se cumpriu. */
  async function esperarAte(condicao, ms) {
    const fim = agora() + ms;
    while (agora() < fim) {
      if (condicao()) return true;
      await esperar(100);
    }
    return condicao();
  }

  /**
   * Vai rolando a lista do TikTok até chegar ao limite escolhido, sem pedir nada ao servidor:
   * é o próprio TikTok que carrega mais quando a lista chega ao fim, como se a pessoa rolasse.
   * Passa depressa pelos comentários já carregados e, no fim da lista, espera pelo TikTok.
   * Para sozinho quando o TikTok deixa de dar comentários novos.
   */
  /*
   * Com a aba escondida (outra aba, Alt+Tab para uma janela por cima, janela minimizada)
   * o browser deixa de desenhar a página. O TikTok só pede mais comentários quando "vê"
   * o fim da lista, por isso nessa altura não vem nada. Em vez de pensar que a lista
   * acabou, o "Carregar mais" fica em pausa e continua sozinho quando a aba volta.
   * Deteta-se pela visibilidade da página e também por os frames pararem (há casos em
   * que o browser para de desenhar sem mudar a visibilidade).
   */
  let ultimoFrame = agora();
  function batimento() {
    ultimoFrame = agora();
    if (estado.aCarregar) raiz.requestAnimationFrame(batimento);
  }
  function paginaParada() {
    return doc.hidden || agora() - ultimoFrame > 1000;
  }
  function esperarPaginaVisivel(video) {
    return new Promise((resolver) => {
      const ver = () => {
        if (paginaParada() && !estado.parar && estado.chaveVideo === video) return;
        doc.removeEventListener('visibilitychange', ver);
        clearInterval(intervalo);
        resolver();
      };
      doc.addEventListener('visibilitychange', ver);
      const intervalo = setInterval(ver, 500);
    });
  }

  // Esperas no fim da lista antes de desistir (cerca de 1,5 min no total, com empurrões).
  const ESPERAS_NO_FIM = [3000, 4000, 6000, 8000, 10000, 15000, 20000, 25000];

  async function carregarMais() {
    if (estado.aCarregar) { estado.parar = true; return; }
    estado.aCarregar = true;
    estado.parar = false;
    const video = estado.chaveVideo;
    guardarEsteVideo();
    const limite = estado.prefs.limite || Infinity;
    estado.alvoCarregar = limite;
    ultimoFrame = agora();
    raiz.requestAnimationFrame(batimento);
    atualizar(true);

    let tentativasNoFim = 0;
    let esperasACarregar = 0;
    let vistoMarcador = false; // o TikTok mostrou o marcador de "há mais"
    let ultimoGravado = estado.comentarios.size;
    estado.fimCarregar = '';
    // O TikTok acabou mesmo: já se viu o marcador de "há mais" e agora não está lá
    // (nem a carregar). Em versões do TikTok sem marcador isto nunca é verdade.
    const acabou = () => { const e = L.estadoDaLista(); if (e.temMais) vistoMarcador = true; return vistoMarcador && !e.temMais && !e.aCarregar; };
    while (!estado.parar && estado.chaveVideo === video && estado.comentarios.size < limite) {
      if (paginaParada()) {
        estado.emPausa = true;
        atualizar(true);
        gravarGuardado();
        await esperarPaginaVisivel(video);
        estado.emPausa = false;
        tentativasNoFim = 0;
        await esperar(300); // deixa o TikTok voltar a desenhar
        atualizar(true);
        continue;
      }
      const el = L.elementoDeRolagem() || doc.scrollingElement;
      if (!el) break;
      const noFim = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
      if (!noFim) {
        el.scrollTop += Math.max(200, el.clientHeight * 0.9);
        await esperar(reduzido.matches ? 200 : 120); // deixa o TikTok desenhar os comentários
        recolher();
        await filaLida();
        atualizar();
        if (estado.comentarios.size - ultimoGravado >= 200) { ultimoGravado = estado.comentarios.size; gravarGuardado(); }
        continue;
      }
      // No fim da lista: espera que o TikTok traga mais. Cada tentativa espera mais
      // tempo que a anterior (o TikTok às vezes demora ou limita os pedidos).
      const altura = el.scrollHeight;
      const antes = estado.comentarios.size;
      const espera = ESPERAS_NO_FIM[Math.min(tentativasNoFim, ESPERAS_NO_FIM.length - 1)];
      estado.tentativa = tentativasNoFim;
      const veio = await esperarAte(() => el.scrollHeight > altura + 4 || estado.comentarios.size > antes || estado.parar || paginaParada() || acabou(), espera);
      recolher();
      await filaLida();
      if (paginaParada()) continue; // a aba ficou escondida: não conta como "acabou"
      if (acabou()) {
        // O último lote pode ter acabado de chegar abaixo: primeiro lê-se até ao fundo.
        if (el.scrollTop + el.clientHeight < el.scrollHeight - 4) continue;
        // Confirma passado um bocado (o marcador pode sumir por instantes ao redesenhar).
        await esperar(1500);
        recolher();
        await filaLida();
        if (acabou()) { estado.fimCarregar = 'fim'; break; }
        continue;
      }
      if (veio) { tentativasNoFim = 0; esperasACarregar = 0; estado.tentativa = 0; continue; }
      // O TikTok está a carregar (esqueleto à vista): espera sem contar como tentativa.
      if (L.estadoDaLista().aCarregar && ++esperasACarregar < 20) continue;
      if (++tentativasNoFim >= ESPERAS_NO_FIM.length) { estado.fimCarregar = vistoMarcador ? 'desistiu' : 'semMais'; break; }
      atualizar();
      // Empurrão: o TikTok só pede mais quando o fim da lista ENTRA no ecrã. Sobe o
      // suficiente para o fim sair do ecrã, espera que o TikTok note e volta ao fim.
      // Volta à posição onde estava (e não ao fundo): se entretanto chegaram comentários,
      // ficam abaixo e são lidos nos passos seguintes, em vez de se saltar por cima deles.
      const ondeEstava = el.scrollTop;
      el.scrollTop = Math.max(0, ondeEstava - Math.max(400, el.clientHeight * (tentativasNoFim > 2 ? 2 : 1)));
      await esperar(500);
      recolher();
      el.scrollTop = ondeEstava;
      await esperar(300);
    }
    if (!estado.fimCarregar && estado.comentarios.size >= limite) estado.fimCarregar = 'limite';
    estado.tentativa = 0;
    estado.aCarregar = false;
    estado.emPausa = false;
    estado.parar = false;
    gravarGuardado();
    atualizar(true);
  }

  // ------------------------------------------------------------ comentários guardados

  const CHAVE_GUARDADO = 'comentariosGuardados';
  const CAMPOS = ['id', 'utilizador', 'texto', 'gostosTexto', 'dataTexto', 'seq', 'gostos', 'data', 'lido', 'conta'];

  /** Só os endereços de um vídeo (/video/123 ou /photo/123) podem ser guardados. */
  function eVideo(chave) { return /^\d+$/.test(String(chave)); }

  /** Passa a guardar o vídeo aberto (substitui o que estava guardado antes). */
  function guardarEsteVideo() {
    if (!eVideo(estado.chaveVideo)) return;
    if (estado.guardado && estado.guardado.chave === estado.chaveVideo) {
      estado.guardado.comentarios = estado.comentarios;
      return;
    }
    estado.guardado = { chave: estado.chaveVideo, comentarios: estado.comentarios, seq: estado.seq };
    gravarGuardado();
  }

  /**
   * Grava também em chrome.storage.local (só neste computador), para os comentários
   * voltarem mesmo que a página do TikTok seja recarregada.
   */
  let atrasoGravar = null;
  function gravarGuardado() {
    clearTimeout(atrasoGravar);
    atrasoGravar = setTimeout(async () => {
      const g = estado.guardado;
      try {
        if (!g) { await chrome.storage.local.remove(CHAVE_GUARDADO); return; }
        if (g.comentarios === estado.comentarios) g.seq = estado.seq;
        const lista = [...g.comentarios.values()].map((c) => CAMPOS.map((k) => c[k]));
        await chrome.storage.local.set({ [CHAVE_GUARDADO]: { chave: g.chave, seq: g.seq, lista } });
      } catch { /* sem espaço ou sem armazenamento: fica só na memória da página */ }
    }, 500);
  }

  async function lerGuardado() {
    try {
      const d = (await chrome.storage.local.get(CHAVE_GUARDADO))[CHAVE_GUARDADO];
      if (!d || !eVideo(d.chave) || !Array.isArray(d.lista)) return;
      const mapa = new Map();
      for (const linha of d.lista) {
        if (!Array.isArray(linha)) continue;
        const c = {};
        CAMPOS.forEach((k, i) => { c[k] = linha[i]; });
        if (typeof c.id !== 'string' || typeof c.texto !== 'string') continue;
        // A data volta a ser calculada a partir do texto e da hora em que foi lido
        // (assim os guardados também ficam certos quando a conversão é corrigida).
        if (typeof c.dataTexto === 'string') c.data = A.converterData(c.dataTexto, Number(c.lido) || Date.now());
        mapa.set(c.id, A.preparar(c));
      }
      estado.guardado = { chave: String(d.chave), comentarios: mapa, seq: Number(d.seq) || mapa.size };
    } catch { /* nada guardado */ }
  }

  /** "Esquecer": apaga os guardados e volta a ler só o que está na página. */
  function esquecerGuardado() {
    estado.parar = true;
    estado.guardado = null;
    gravarGuardado();
    const chave = estado.chaveVideo;
    limparRecolha();
    estado.chaveVideo = chave;
    recolher();
    atualizar(true);
  }

  function videoGuardado() {
    return Boolean(estado.guardado && estado.guardado.chave === estado.chaveVideo && estado.guardado.comentarios === estado.comentarios);
  }

  // ------------------------------------------------------------ interface

  const SVG = 'http://www.w3.org/2000/svg';
  function icone(caminho) {
    const svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const p = doc.createElementNS(SVG, 'path');
    p.setAttribute('d', caminho);
    p.setAttribute('fill', 'currentColor');
    svg.append(p);
    return svg;
  }
  const ICONES = {
    ordenar: 'M3 6h11v2H3V6Zm0 5h8v2H3v-2Zm0 5h5v2H3v-2Zm14-10h2v9.2l2.3-2.3 1.4 1.4-4.7 4.7-4.7-4.7 1.4-1.4 2.3 2.3V6Z',
    fechar: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z',
    coracao: 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.2 0 3.7 1.2 5.2 3 1.5-1.8 3-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21Z',
    baixo: 'M11 4h2v11.2l4.3-4.3 1.4 1.4L12 19 5.3 12.3l1.4-1.4 4.3 4.3V4Z',
    parar: 'M7 7h10v10H7V7Z',
    lupa: 'M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  };

  /** Pequeno ajudante para criar elementos sem innerHTML. */
  function h(tag, atributos = {}, ...filhos) {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(atributos)) {
      if (v == null || v === false) continue;
      if (k === 'texto') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos.flat()) if (f != null) el.append(f);
    return el;
  }

  const ui = {};

  // --- alterar preferências: aplica logo no ecrã e guarda no browser um pouco depois
  let atrasoGuardar = null;
  let atrasoAplicar = null;
  function mudar(parcial, { imediato = true } = {}) {
    estado.prefs = P.limpar({ ...estado.prefs, ...parcial });
    mostrarPreferencias(estado.prefs);
    clearTimeout(atrasoAplicar);
    if (imediato) aplicarMudanca();
    else atrasoAplicar = setTimeout(aplicarMudanca, 120); // enquanto se escreve
    clearTimeout(atrasoGuardar);
    atrasoGuardar = setTimeout(() => P.guardar(estado.prefs), 600);
  }
  function aplicarMudanca() {
    mostrados = POR_PAGINA;
    atualizar(true);
    // Se a pessoa estava lá em baixo na lista, volta ao início dos resultados.
    if (ui.painel.scrollTop > ui.lista.offsetTop) ui.painel.scrollTop = ui.lista.offsetTop - 8;
  }

  function criarInterface() {
    const host = h('div', { id: 'ct-comentarios-organizados' });
    const sombra = host.attachShadow({ mode: 'closed' });
    const folha = new CSSStyleSheet();
    folha.replaceSync(raiz.CT_ESTILO);
    sombra.adoptedStyleSheets = [folha];

    ui.contador = h('span', { class: 'contador', texto: '0' });
    ui.abrir = h('button', {
      class: 'abrir', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'ct-painel',
      title: 'Organizar comentários (Alt+Shift+C)',
      onclick: () => (ui.painel.hidden ? abrirPainel() : fecharPainel()),
    }, icone(ICONES.ordenar), h('span', { texto: 'Organizar' }), ui.contador,
    h('span', { class: 'so-leitores', texto: ' comentários carregados' }));

    // Pesquisa (não fica guardada: é só para este vídeo)
    let atrasoPesquisa = null;
    ui.pesquisa = h('input', {
      type: 'search', name: 'pesquisa', placeholder: 'Pesquisar nos comentários', autocomplete: 'off',
      'aria-label': 'Pesquisar nos comentários (texto ou nome)',
      oninput: () => {
        clearTimeout(atrasoPesquisa);
        atrasoPesquisa = setTimeout(() => { estado.pesquisa = ui.pesquisa.value; aplicarMudanca(); }, 100);
      },
    });
    const pesquisa = h('label', { class: 'pesquisa' }, icone(ICONES.lupa), ui.pesquisa);

    // Ordem: um clique
    ui.ordem = ORDENS.map(([valor]) => h('input', {
      type: 'radio', name: 'ordem', value: valor, onchange: () => mudar({ ordem: valor }),
    }));
    const segmentos = h('div', { class: 'segmentos' },
      ORDENS.map(([, rotulo], i) => h('label', {}, ui.ordem[i], h('span', { texto: rotulo }), h('kbd', { 'aria-hidden': 'true', texto: String(i + 1) }))));

    // Filtros rápidos (botões que ligam e desligam)
    ui.semRepetidos = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => mudar({ semRepetidos: !estado.prefs.semRepetidos }) }, 'Sem repetidos');
    ui.semEmojis = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => mudar({ semEmojis: !estado.prefs.semEmojis }) }, 'Sem só emojis');

    // Gostos mínimos: deslizador
    const escala = A.ESCALA_GOSTOS;
    ui.gostosSaida = h('output', { class: 'saida' });
    ui.minGostos = h('input', {
      type: 'range', name: 'minGostosEscala', min: '0', max: String(escala.length - 1), step: '1', value: '0',
      'aria-label': 'Gostos mínimos',
      oninput: () => mudar({ minGostos: escala[Number(ui.minGostos.value)] }, { imediato: false }),
    });
    const deslizador = h('div', { class: 'deslizador' },
      h('div', { class: 'linha-rotulo' }, h('span', { texto: 'Gostos mínimos' }), ui.gostosSaida),
      ui.minGostos);

    // Palavras (filtram enquanto se escreve)
    ui.excluir = h('input', { type: 'text', name: 'excluir', placeholder: 'ex.: spoiler, link', autocomplete: 'off', oninput: () => mudar({ excluir: ui.excluir.value }, { imediato: false }) });
    ui.incluir = h('input', { type: 'text', name: 'incluir', placeholder: 'ex.: receita', autocomplete: 'off', oninput: () => mudar({ incluir: ui.incluir.value }, { imediato: false }) });
    ui.ativos = h('span', { class: 'ativos' });
    ui.filtros = h('details', {},
      h('summary', {}, h('span', { texto: 'Palavras' }), ui.ativos),
      h('div', { class: 'campos' },
        h('label', { class: 'campo' }, 'Esconder se tiver (separar por vírgulas)', ui.excluir),
        h('label', { class: 'campo' }, 'Mostrar só se tiver', ui.incluir),
        h('div', { class: 'linha' },
          h('button', { class: 'botao', type: 'button', texto: 'Limpar filtros', onclick: limparFiltros }))));

    // Carregar mais, até um limite, com progresso
    ui.limite = h('select', { name: 'limite', 'aria-label': 'Carregar até', onchange: () => mudar({ limite: Number(ui.limite.value) }) },
      P.LIMITES.map((n) => h('option', { value: String(n), texto: n ? `até ${n.toLocaleString('pt-PT')}` : 'todos' })));
    ui.carregarTexto = h('span', { texto: 'Carregar mais' });
    ui.carregarIcone = h('span', { class: 'icone' }, icone(ICONES.baixo));
    ui.carregar = h('button', { class: 'botao principal carregar', type: 'button', onclick: carregarMais }, ui.carregarIcone, ui.carregarTexto);
    ui.esquecer = h('button', {
      class: 'botao esquecer', type: 'button', hidden: true, onclick: esquecerGuardado,
      title: 'Apagar os comentários guardados deste vídeo e ler só os que estão na página',
    }, 'Esquecer');
    ui.progresso = h('progress', { max: '1', value: '0', 'aria-label': 'Progresso do carregamento', hidden: true });

    ui.estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
    ui.contagem = h('p', { class: 'contagem', 'aria-hidden': 'true' });

    ui.lista = h('ol', { class: 'lista', 'aria-label': 'Comentários ordenados e filtrados' });
    ui.lista.addEventListener('focusout', () => setTimeout(() => desenharLista(), 0));
    ui.sentinela = h('li', { class: 'sentinela', 'aria-hidden': 'true' });

    ui.titulo = h('h2', { id: 'ct-titulo', tabindex: '-1' }, 'Comentários ', h('span', { class: 'marca', texto: 'organizados' }));
    ui.painel = h('section', { id: 'ct-painel', class: 'painel', role: 'region', 'aria-labelledby': 'ct-titulo', hidden: true },
      h('div', { class: 'topo' }, ui.titulo, ui.contagem,
        h('button', { class: 'fechar', type: 'button', 'aria-label': 'Fechar painel', onclick: () => fecharPainel() }, icone(ICONES.fechar))),
      h('div', { class: 'controlos' },
        pesquisa,
        h('fieldset', {}, h('legend', { class: 'so-leitores', texto: 'Ordenar por' }), segmentos),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtros rápidos' }, ui.semRepetidos, ui.semEmojis),
        deslizador,
        ui.filtros,
        h('div', { class: 'linha carregamento' }, ui.carregar, ui.limite, ui.esquecer),
        ui.progresso,
        ui.estado),
      ui.lista,
      h('p', { class: 'atalhos' },
        h('kbd', { texto: '/' }), ' pesquisar · ', h('kbd', { texto: '1' }), h('kbd', { texto: '2' }), h('kbd', { texto: '3' }), ' ordem · ',
        h('kbd', { texto: 'R' }), ' repetidos · ', h('kbd', { texto: 'E' }), ' emojis · ', h('kbd', { texto: 'M' }), ' carregar · ',
        h('kbd', { texto: 'Esc' }), ' fechar · ', h('kbd', { texto: 'Alt+Shift+C' }), ' abrir'));

    ui.painel.addEventListener('keydown', teclasDoPainel);
    // Teclas escritas no painel não chegam aos atalhos do TikTok (ex.: setas mudam de vídeo).
    for (const tipo of ['keydown', 'keyup', 'keypress']) ui.painel.addEventListener(tipo, (e) => e.stopPropagation());

    // Desenha mais comentários quando se chega ao fim da lista do painel.
    ui.observador = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting) && mostrados < estado.resultado.visiveis.length) {
        mostrados += POR_PAGINA;
        desenharLista(true);
      }
    }, { root: ui.painel, rootMargin: '600px 0px' });
    ui.observador.observe(ui.sentinela);

    sombra.append(ui.abrir, ui.painel);
    ui.host = host;
    ui.sombra = sombra;
    host.hidden = true;
    (doc.body || doc.documentElement).append(host);

    // Atalho global para abrir e fechar o painel.
    raiz.addEventListener('keydown', (e) => {
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyC' && !ui.host.hidden) {
        e.preventDefault();
        e.stopPropagation();
        if (ui.painel.hidden) abrirPainel(); else fecharPainel();
      }
    }, true);
  }

  function aEscrever(el) {
    return el && (el.tagName === 'INPUT' && !['radio', 'checkbox', 'range', 'button'].includes(el.type) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
  }

  function teclasDoPainel(e) {
    if (e.key === 'Escape') {
      if (e.target === ui.pesquisa && ui.pesquisa.value) return; // o Esc limpa a pesquisa
      e.preventDefault();
      fecharPainel();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || aEscrever(e.target)) return;
    const tecla = e.key.toLowerCase();
    if (tecla === '/') { e.preventDefault(); ui.pesquisa.focus(); ui.pesquisa.select(); }
    else if (['1', '2', '3'].includes(tecla)) { e.preventDefault(); const r = ui.ordem[Number(tecla) - 1]; r.checked = true; r.focus(); mudar({ ordem: r.value }); }
    else if (tecla === 'r') { e.preventDefault(); ui.semRepetidos.click(); }
    else if (tecla === 'e') { e.preventDefault(); ui.semEmojis.click(); }
    else if (tecla === 'm') { e.preventDefault(); carregarMais(); }
  }

  function abrirPainel() {
    ui.host.hidden = false;
    ui.painel.hidden = false;
    ui.abrir.setAttribute('aria-expanded', 'true');
    desenhada = null;
    atualizar(true);
    ui.titulo.focus();
  }

  function fecharPainel(devolverFoco = true) {
    ui.painel.hidden = true;
    ui.abrir.setAttribute('aria-expanded', 'false');
    if (devolverFoco) ui.abrir.focus();
  }

  function limparFiltros() {
    ui.pesquisa.value = '';
    estado.pesquisa = '';
    mudar({ excluir: '', incluir: '', minGostos: 0, semRepetidos: false, semEmojis: false });
  }

  function mostrarPreferencias(p) {
    ui.ordem.forEach((r) => { r.checked = r.value === p.ordem; });
    // Não reescrever o campo onde a pessoa está a escrever.
    const ativo = ui.sombra.activeElement;
    if (ativo !== ui.excluir && ui.excluir.value !== p.excluir) ui.excluir.value = p.excluir;
    if (ativo !== ui.incluir && ui.incluir.value !== p.incluir) ui.incluir.value = p.incluir;
    const escala = A.ESCALA_GOSTOS;
    let i = 0;
    while (i + 1 < escala.length && escala[i + 1] <= p.minGostos) i++;
    if (ativo !== ui.minGostos) ui.minGostos.value = String(i);
    const textoGostos = p.minGostos ? `${A.formatarNumero(p.minGostos)} ou mais` : 'todos';
    ui.gostosSaida.textContent = textoGostos;
    ui.minGostos.setAttribute('aria-valuetext', textoGostos);
    ui.semRepetidos.setAttribute('aria-pressed', String(p.semRepetidos));
    ui.semEmojis.setAttribute('aria-pressed', String(p.semEmojis));
    ui.limite.value = String(p.limite);
    const n = [p.excluir.trim(), p.incluir.trim()].filter(Boolean).length;
    ui.ativos.textContent = n ? `${n} ${n === 1 ? 'ativo' : 'ativos'}` : '';
  }

  // --- lista do painel: só desenha o que está à vista e reaproveita os elementos

  const nos = new Map(); // id → { li, texto, gostos, realce, gostosMostrados }
  let mostrados = POR_PAGINA;
  let desenhada = null; // [lista, quantos, versão da pesquisa] já desenhados
  let termosAtuais = [];
  let chaveTermos = '';

  function noDe(c) {
    let n = nos.get(c.id);
    if (!n) {
      const texto = h('p', { class: 'texto' });
      const gostos = h('span', { 'aria-hidden': 'true' });
      const gostosLeitor = h('span', { class: 'so-leitores' });
      const li = h('li', {},
        h('article', { class: 'comentario' },
          h('div', { class: 'cabeca' },
            c.conta
              ? h('a', {
                class: 'autor', href: `https://www.tiktok.com/@${encodeURIComponent(c.conta)}`,
                target: '_blank', rel: 'noopener noreferrer',
                title: `Abrir a conta @${c.conta} numa aba nova`, texto: c.utilizador || '@' + c.conta,
              })
              : h('span', { class: 'autor', texto: c.utilizador || 'Sem nome' }),
            h('span', { class: 'quando', texto: c.dataTexto || 'sem data' })),
          texto,
          h('div', { class: 'pe' },
            h('span', { class: 'gostos' }, icone(ICONES.coracao), gostos, gostosLeitor),
            h('button', {
              class: 'ver', type: 'button', texto: 'Ver no TikTok',
              'aria-label': `Ver no TikTok o comentário de ${c.utilizador || 'sem nome'}`,
              onclick: () => verOriginal(c.id),
            }))));
      n = { li, texto, gostos, gostosLeitor, realce: null, gostosMostrados: undefined };
      nos.set(c.id, n);
    }
    if (n.realce !== chaveTermos) {
      n.realce = chaveTermos;
      const partes = A.partesRealcadas(c.texto || '(sem texto: autocolante ou imagem)', termosAtuais);
      n.texto.replaceChildren(...partes.map((p) => (p.marca ? h('mark', { texto: p.texto }) : p.texto)));
    }
    if (n.gostosMostrados !== c.gostos) {
      const g = c.gostos ?? 0;
      n.gostosMostrados = c.gostos;
      n.gostos.textContent = A.formatarNumero(g);
      n.gostosLeitor.textContent = `${g} ${g === 1 ? 'gosto' : 'gostos'}`;
    }
    return n.li;
  }

  function desenharLista(forcar = false) {
    if (ui.painel.hidden) return;
    // Se o foco está na lista (teclado), espera que saia para não o perder.
    if (ui.lista.contains(ui.sombra.activeElement) && !forcar) return;
    const { visiveis } = estado.resultado;
    const quantos = Math.min(mostrados, visiveis.length);
    const chave = chaveTermos;
    if (desenhada && desenhada[0] === visiveis && desenhada[1] === quantos && desenhada[2] === chave &&
        desenhada[3] === estado.versaoDados) return;

    const filhos = [];
    if (visiveis.length === 0) {
      filhos.push(h('li', { class: 'vazio', texto: estado.comentarios.size ? 'Nenhum comentário passa nos filtros.' : 'Ainda não há comentários carregados.' }));
    }
    for (let i = 0; i < quantos; i++) filhos.push(noDe(visiveis[i]));
    if (visiveis.length > quantos) {
      ui.sentinela.textContent = `A mostrar ${quantos} de ${visiveis.length}. Rola para ver mais.`;
      filhos.push(ui.sentinela);
    }
    ui.lista.replaceChildren(...filhos);
    desenhada = [visiveis, quantos, chave, estado.versaoDados];
  }

  // O TikTok só mantém na página os comentários perto do ecrã. Para mostrar um que
  // já saiu, rola-se a lista do TikTok até ele voltar a aparecer. Cada comentário tem
  // o número de ordem em que apareceu (seq): pelos que estão à vista sabe-se se ele
  // está acima ou abaixo e mais ou menos a que distância.
  let procura = 0;
  let aProcurar = ''; // mensagem que fica no estado enquanto se procura
  function avisar(texto, aviso = false) {
    ultimaMensagem = texto;
    ui.estado.textContent = texto;
    ui.estado.classList.toggle('aviso', aviso);
  }

  /** Os comentários à vista que já se conhecem: [{ seq, topo }] ordenados por seq. */
  function referencias() {
    const refs = [];
    for (const t of L.elementos()) {
      const c = estado.comentarios.get(L.idRapido(t));
      if (c && typeof c.seq === 'number') refs.push({ seq: c.seq, topo: t.getBoundingClientRect().top });
    }
    return refs.sort((a, b) => a.seq - b.seq);
  }

  async function procurarNoTikTok(id, minha) {
    const alvo = estado.comentarios.get(id);
    const limite = agora() + 45000;
    let parado = 0;
    while (agora() < limite && minha === procura && !ui.painel.hidden) {
      const el = L.elementoOriginal(id);
      if (el) return el;
      const rolo = L.elementoDeRolagem() || doc.scrollingElement;
      if (!rolo) return null;
      const refs = referencias();
      let salto = Math.max(300, rolo.clientHeight * 0.8);
      if (alvo && refs.length) {
        const primeiro = refs[0];
        const ultimo = refs[refs.length - 1];
        const porComentario = ultimo.seq > primeiro.seq ? (ultimo.topo - primeiro.topo) / (ultimo.seq - primeiro.seq) : 120;
        const ref = alvo.seq < primeiro.seq ? primeiro : ultimo;
        const distancia = (alvo.seq - ref.seq) * Math.max(40, porComentario);
        salto = Math.sign(distancia) * Math.min(Math.abs(distancia), rolo.clientHeight * 6) || salto;
      }
      const antes = rolo.scrollTop;
      rolo.scrollTop = antes + salto;
      if (Math.abs(rolo.scrollTop - antes) < 2) {
        if (salto < 0) return null; // já está no topo e não apareceu
        // No fim do que o TikTok carregou: o comentário ainda não voltou (ex.: depois
        // de recarregar a página). Espera que o TikTok traga mais.
        aProcurar = 'A pedir mais comentários ao TikTok até chegar a este…';
        avisar(aProcurar);
        const altura = rolo.scrollHeight;
        await esperarAte(() => rolo.scrollHeight > altura + 4 || minha !== procura, 4000);
        if (rolo.scrollHeight <= altura + 4) {
          if (++parado >= 4) return null;
          rolo.scrollTop -= 400; // sai e volta ao fim, para o TikTok pedir outra vez
          await esperar(300);
          rolo.scrollTop = rolo.scrollHeight;
        } else parado = 0;
      }
      await esperar(140); // deixa o TikTok desenhar os comentários desta zona
      recolher();
    }
    return null;
  }

  async function verOriginal(id) {
    const minha = ++procura;
    let el = L.elementoOriginal(id);
    if (!el) {
      if (estado.aCarregar) {
        avisar('Este comentário não está à vista no TikTok. Carrega em Parar e depois outra vez em "Ver no TikTok" para o ir buscar.', true);
        return;
      }
      aProcurar = 'A procurar o comentário na lista do TikTok…';
      avisar(aProcurar);
      try { el = await procurarNoTikTok(id, minha); } finally { if (minha === procura) aProcurar = ''; }
      if (minha !== procura) return;
      if (!el) {
        avisar('Não consegui encontrar este comentário na lista do TikTok (o TikTok pode tê-lo apagado ou ainda não o voltou a carregar). Tenta outra vez daqui a pouco.', true);
        return;
      }
      avisar('');
    }
    fecharPainel(false);
    el.scrollIntoView({ block: 'center', behavior: reduzido.matches ? 'auto' : 'smooth' });
    const antes = el.style.outline;
    el.style.outline = '2px solid #25f4ee';
    el.style.outlineOffset = '4px';
    setTimeout(() => { el.style.outline = antes; el.style.outlineOffset = ''; }, 2000);
  }

  // --- atualizar o ecrã: no máximo uma vez por frame

  let pedidoAtualizar = 0;
  function agendarAtualizar() {
    if (pedidoAtualizar) return;
    pedidoAtualizar = setTimeout(() => { pedidoAtualizar = 0; atualizar(); }, 50);
  }

  let ultimaMensagem = '';
  let carregarMostrado = null;
  function atualizar(forcar = false) {
    termosAtuais = A.termosDePesquisa(estado.pesquisa);
    chaveTermos = termosAtuais.join(' ');
    calcular();
    const total = estado.comentarios.size;
    const emVideo = total > 0 || resumo().emVideo;

    if (ui.host.hidden !== !emVideo) ui.host.hidden = !emVideo;
    if (ui.contador.textContent !== String(total)) ui.contador.textContent = String(total);
    const visiveis = estado.resultado.visiveis.length;
    ui.contagem.textContent = total ? `${visiveis.toLocaleString('pt-PT')} / ${total.toLocaleString('pt-PT')}` : '';

    const guardado = videoGuardado() && !estado.aCarregar;
    if (ui.esquecer.hidden === guardado) ui.esquecer.hidden = !guardado;
    if (carregarMostrado !== estado.aCarregar) {
      carregarMostrado = estado.aCarregar;
      ui.carregarTexto.textContent = estado.aCarregar ? 'Parar' : 'Carregar mais';
      ui.carregarIcone.replaceChildren(icone(estado.aCarregar ? ICONES.parar : ICONES.baixo));
      ui.carregar.classList.toggle('a-carregar', estado.aCarregar);
      ui.progresso.hidden = !estado.aCarregar;
    }
    if (estado.aCarregar) {
      const alvo = estado.alvoCarregar;
      if (Number.isFinite(alvo)) { ui.progresso.max = alvo; ui.progresso.value = Math.min(total, alvo); }
      else ui.progresso.removeAttribute('value'); // sem limite: barra indeterminada
    }

    const m = mensagem();
    let texto = m.texto;
    if (!estado.aCarregar && estado.fimCarregar) {
      const fim = {
        limite: `Chegou ao limite: ${total.toLocaleString('pt-PT')} comentários.`,
        fim: 'O TikTok não tem mais comentários neste vídeo.',
        semMais: 'Não vieram mais comentários: talvez já estejam todos. Se achas que há mais, carrega outra vez em Carregar mais.',
        desistiu: 'O TikTok deixou de enviar comentários (pode estar lento ou a limitar pedidos). Espera um minuto e carrega outra vez em Carregar mais. Se mesmo assim não vier nada, fecha e volta a abrir os comentários do vídeo: os já carregados ficam guardados.',
      }[estado.fimCarregar];
      if (fim) texto = `${fim} ${m.texto}`;
    }
    if (estado.emPausa) {
      texto = `Em pausa (${total.toLocaleString('pt-PT')} carregados): o browser para o TikTok quando a aba não está à vista. Continua sozinho quando voltares a esta aba.`;
    } else if (estado.aCarregar) {
      texto = Number.isFinite(estado.alvoCarregar)
        ? `A carregar… ${total.toLocaleString('pt-PT')} de ${estado.alvoCarregar.toLocaleString('pt-PT')}. ${m.texto}`
        : `A carregar… ${total.toLocaleString('pt-PT')}. ${m.texto}`;
      if (estado.tentativa > 0) texto = `À espera do TikTok (tentativa ${estado.tentativa + 1} de ${ESPERAS_NO_FIM.length})… ${texto}`;
    }
    if (aProcurar) texto = aProcurar;
    if (texto !== ultimaMensagem || forcar) {
      ultimaMensagem = texto;
      ui.estado.textContent = texto;
      ui.estado.classList.toggle('aviso', m.aviso);
    }
    desenharLista(forcar && !ui.lista.contains(ui.sombra.activeElement));
  }

  // ------------------------------------------------------------ arranque

  async function iniciar() {
    criarInterface();
    estado.prefs = await P.carregar();
    await lerGuardado();
    mostrarPreferencias(estado.prefs);
    P.aoMudar((p) => {
      // Ignora o eco das próprias gravações; aplica o que vier do popup ou de outro separador.
      if (JSON.stringify(p) === JSON.stringify(estado.prefs)) return;
      estado.prefs = p;
      mostrarPreferencias(p);
      aplicarMudanca();
    });

    chrome.runtime.onMessage.addListener((msg, _remetente, responder) => {
      if (msg && msg.tipo === 'estado') responder(resumo());
      else if (msg && msg.tipo === 'abrirPainel') { abrirPainel(); responder(resumo()); }
      else if (msg && msg.tipo === 'carregarMais') { carregarMais(); responder(resumo()); }
      else if (msg && msg.tipo === 'esquecer') { esquecerGuardado(); responder(resumo()); }
      return false;
    });

    new MutationObserver(mudancasNaPagina).observe(doc.documentElement, {
      childList: true, subtree: true, characterData: true,
    });
    raiz.addEventListener('popstate', agendar);
    recolher();
  }

  iniciar();
})(globalThis);
