/*
 * Imitação da lista de comentários do TikTok, para testar a extensão sem o site real.
 * Os dados são inventados.
 *
 * Parâmetros no endereço:
 *   ?n=5000        quantos comentários o vídeo tem (por omissão 60)
 *   ?virtual=0     lista normal, com todos os comentários carregados no DOM
 *                  (por omissão a lista é virtualizada, como numa versão do TikTok:
 *                  só ~10 comentários no DOM, posicionados com translateY)
 *   ?inicial=5000  quantos já vêm carregados ao abrir (por omissão 20)
 *   ?atraso=600    milissegundos do "pedido à rede" quando se chega ao fim (carrega mais 20)
 *   ?modo=io       como a versão atual do TikTok: no fim da lista há um marcador de 1 px
 *                  (só existe enquanto há mais) e o pedido só parte quando ele ENTRA no ecrã
 *                  (IntersectionObserver); enquanto carrega aparece um "esqueleto"; depois de
 *                  3 pedidos falhados o TikTok desiste (como no código dele)
 *   ?falha=0.3     probabilidade de um pedido não trazer nada
 *   ?lento=5000    espera extra, ao acaso, até estes milissegundos por pedido
 * O botão "Vídeo seguinte" muda o endereço sem recarregar e troca a zona dos comentários.
 * O botão "Ver perfil" vai para /@teste sem recarregar (a zona dos comentários desaparece);
 * o "voltar" do browser regressa ao vídeo, que volta a ter só os primeiros comentários carregados.
 */
(function () {
  'use strict';

  const q = new URLSearchParams(location.search);
  const TOTAL = Math.max(1, Number(q.get('n')) || 60);
  const VIRTUAL = q.get('virtual') !== '0';
  const INICIAL = Math.min(TOTAL, Number(q.get('inicial')) || 20);
  const ATRASO = Number(q.get('atraso') ?? 600);
  const LOTE = 20;
  const MODO_IO = q.get('modo') === 'io';
  const FALHA = Number(q.get('falha')) || 0;
  const LENTO = Number(q.get('lento')) || 0;

  const TEXTOS = [
    'Primeiro!', 'Que receita boa, vou fazer amanhã', '😂😂😂', 'primeiro', 'Isto é SPOILER do episódio 3',
    'A receita está na bio?', 'Alguém de Portugal? 🇵🇹', '🔥🔥', 'Não acredito que isto aconteceu',
    'Melhor vídeo da semana', 'Ahahah a parte do gato 😂', '❤️', 'Onde compraste isso?', 'Primeiro!!!',
    'link na bio é golpe, cuidado', 'Fiz e ficou ótimo, obrigada!', '👏👏👏', 'Parte 2 por favor',
    'Que música é esta?', 'É do álbum novo', 'Melhor vídeo da semana', 'Isto devia ter mais visualizações',
    '10/10 🔥', 'Já vi isto noutro lado', 'Quem está aqui em 2026?', '😍', 'A receita leva quanto açúcar?',
    'Eu tentei e queimei tudo 😭', 'O cão no fim 🥹', 'spoiler: ele volta', 'Bom dia a quem está a ler',
  ];
  const EXTRAS = ['', '', ' de verdade', ' hoje', ' outra vez', ' 😅', ' no Porto', ' em Lisboa', ' e mais', ' agora mesmo', ' lol', ' sem dúvida'];
  const GOSTOS = ['', '3', '12', '1.234', '1,2K', '12,5K', '3.4M', '87', '1,2 mil', '450', '9', '2K', '', '15', '33', '1', '2', '5'];
  const DATAS = ['agora', 'Há 12 min', 'Há 3 h', 'Há 5 h', 'Há 1 d', 'Há 3 d', 'Há 2 sem', '11-2', '11-20', '2025-08-14', '10-5', 'Há 20 h', 'Há 1 s', 'Há 40 s'];

  function gerar(video, quantos) {
    const lista = [];
    for (let i = 0; i < quantos; i++) {
      const n = i * 7 + video * 13;
      lista.push({
        cid: String(7_300_000_000_000_000_000n + BigInt(video * 100000 + i)),
        nome: `utilizador_${video}_${i}`,
        texto: TEXTOS[n % TEXTOS.length] + EXTRAS[(i * 5 + (i >> 3)) % EXTRAS.length],
        gostos: GOSTOS[(n * 3 + (i >> 2)) % GOSTOS.length],
        data: DATAS[(n * 5) % DATAS.length],
        resposta: i % 4 === 1 ? { nome: `resposta_${i}`, texto: 'Concordo! 1000%', gostos: '9,9K', data: 'Há 1 h' } : null,
      });
    }
    return lista;
  }

  const ALTURA = 110;
  const EXTRA = 3; // como o "overscan" do TikTok
  let video = 1;
  let dados = [];
  let inicios = [0]; // inicios[i] = posição y do comentário i (somas acumuladas)
  let carregados = 0;
  let aCarregar = false;
  let lista;
  let caixa;
  let rolo; // o elemento que tem a barra de rolagem
  let marcador = null; // modo io: marcador de 1 px no fim
  let falhas = 0; // modo io: pedidos falhados (o TikTok desiste aos 3)
  let observador = null;

  function el(tag, cls, e2e, texto) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (e2e) e.setAttribute('data-e2e', e2e);
    if (texto != null) e.textContent = texto;
    return e;
  }

  function blocoComentario(c, nivel) {
    const bloco = el('div', 'css-1a2b3c-7937d88b--DivCommentContentContainer e1ur1ktu0');
    if (nivel === 1) bloco.id = c.cid;
    const avatar = el('a', 'avatar', `comment-avatar-${nivel}`);
    const conteudo = el('div', 'css-x1-7937d88b--DivContentContainer e1ur1ktu1');
    const autor = el('a', 'css-x2-7937d88b--StyledUserLinkContent');
    autor.href = avatar.href = `/@${c.nome}`;
    autor.append(el('span', 'css-x3', `comment-username-${nivel}`, c.nome));
    const texto = el('span', 'css-x4-7937d88b--PCommentText', `comment-level-${nivel}`);
    texto.append(el('p', null, null, c.texto));
    const sub = el('p', 'css-x5-7937d88b--PCommentSubContent e1ur1ktu9');
    sub.append(el('span', 'css-x6-7937d88b--SpanCreatedTime', `comment-time-${nivel}`, c.data));
    const like = el('div', 'css-x7-7937d88b--DivLikeWrapper');
    like.append(el('span', 'css-x8-7937d88b--SpanCount', 'comment-like-count', c.gostos));
    sub.append(like, el('span', 'css-x9-7937d88b--SpanReplyButton', `comment-reply-${nivel}`, 'Responder'));
    conteudo.append(autor, texto, sub);
    bloco.append(avatar, conteudo);
    return bloco;
  }

  function item(c, indice) {
    const wrapper = el('div', 'css-ov1-7937d88b--DivCommentItemWrapper e1pto0412');
    wrapper.dataset.index = String(indice);
    if (VIRTUAL) wrapper.style.cssText = `position:absolute;top:0;left:0;width:100%;transform:translateY(${inicios[indice]}px)`;
    const cont = el('div', 'css-it1-7937d88b--DivCommentItemContainer');
    cont.append(blocoComentario(c, 1));
    if (c.resposta) {
      const resp = el('div', 'css-rp1-7937d88b--DivReplyContainer');
      resp.append(blocoComentario(c.resposta, 2));
      cont.append(resp);
    }
    wrapper.append(cont);
    return wrapper;
  }

  /** Primeiro índice cujo fim passa de y (pesquisa binária). */
  function indiceEm(y) {
    let a = 0;
    let b = carregados;
    while (a < b) { const m = (a + b) >> 1; if (inicios[m + 1] <= y) a = m + 1; else b = m; }
    return a;
  }

  function buscar() {
    if (aCarregar || carregados >= dados.length || (MODO_IO && falhas >= 3)) return;
    aCarregar = true;
    let esqueleto = null;
    if (MODO_IO) {
      esqueleto = el('div', 'css-sk1-7937d88b--DivCommentObjectWrapper esqueleto');
      esqueleto.append(el('div', 'bloco-cinzento'));
      lista.after(esqueleto);
    }
    const videoPedido = video;
    setTimeout(() => {
      if (esqueleto) esqueleto.remove();
      aCarregar = false;
      if (videoPedido !== video) return;
      if (Math.random() < FALHA) { falhas++; return; } // o pedido não trouxe nada
      const antes = carregados;
      carregados = Math.min(dados.length, carregados + LOTE);
      if (marcador && carregados >= dados.length) { marcador.remove(); marcador = null; }
      if (VIRTUAL) desenhar();
      else { for (let i = antes; i < carregados; i++) caixa.append(item(dados[i], i)); }
    }, ATRASO + Math.random() * LENTO);
  }

  function pedirMais(fundo, total) {
    if (!MODO_IO && fundo > total - 200) buscar();
  }

  function desenhar() {
    const topo = rolo.scrollTop;
    const fundo = topo + rolo.clientHeight;
    if (!VIRTUAL) return pedirMais(fundo, rolo.scrollHeight);
    const primeiro = Math.max(0, indiceEm(topo) - EXTRA);
    const ultimo = Math.min(carregados, indiceEm(fundo) + 1 + EXTRA);
    const total = inicios[carregados];
    caixa.style.height = `${total}px`;
    const filhos = [];
    for (let i = primeiro; i < ultimo; i++) filhos.push(item(dados[i], i));
    caixa.replaceChildren(...filhos); // como o React, os nós fora do ecrã desaparecem
    pedirMais(fundo, total);
  }

  function montar() {
    dados = gerar(video, video === 1 ? TOTAL : 25);
    inicios = [0];
    for (const c of dados) inicios.push(inicios[inicios.length - 1] + (c.resposta ? ALTURA + 90 : ALTURA));
    carregados = video === 1 ? INICIAL : Math.min(20, dados.length);
    const zona = el('div', 'css-oa1-7937d88b--DivCommentMain', 'search-comment-container');
    lista = el('div', 'css-of1-7937d88b--DivCommentListContainer e1pto048');
    caixa = el('div', (VIRTUAL ? 'css-oh1-7937d88b--DivVirtualListContainer' : 'css-ol1-7937d88b--DivCommentList') + ' e1pto0411');
    if (VIRTUAL) caixa.style.position = 'relative';
    else { const frag = document.createDocumentFragment(); for (let i = 0; i < carregados; i++) frag.append(item(dados[i], i)); caixa.append(frag); }
    lista.append(caixa);
    if (observador) observador.disconnect();
    falhas = 0;
    aCarregar = false;
    if (MODO_IO) {
      // Versão atual do TikTok: a lista não rola; rola um elemento por fora, e no fim
      // da lista há um marcador de 1 px enquanto houver mais comentários.
      lista.classList.add('sem-rolagem');
      rolo = el('div', 'css-sc1-7937d88b--DivCommentScroll rolo');
      rolo.append(lista);
      marcador = null;
      if (carregados < dados.length) {
        marcador = document.createElement('div');
        marcador.style.height = '1px';
        rolo.append(marcador);
        observador = new IntersectionObserver((entradas) => {
          if (entradas.some((e) => e.isIntersecting)) buscar();
        }, { root: rolo, threshold: [0.5] });
        observador.observe(marcador);
      }
      zona.append(rolo);
    } else {
      rolo = lista;
      zona.append(lista);
    }
    document.getElementById('coluna').replaceChildren(zona);
    document.getElementById('titulo-video').textContent = `Vídeo ${video}`;
    rolo.addEventListener('scroll', () => requestAnimationFrame(desenhar), { passive: true });
    desenhar();
  }

  document.getElementById('seguinte').addEventListener('click', () => {
    video++;
    history.pushState({}, '', `/@teste/video/${7_400_000_000_000_000_000n + BigInt(video)}${location.search}`);
    montar();
  });

  let urlVideo = location.pathname + location.search;
  document.getElementById('perfil').addEventListener('click', () => {
    urlVideo = location.pathname + location.search;
    history.pushState({ perfil: true }, '', `/@teste${location.search}`);
    document.getElementById('coluna').replaceChildren(el('p', 'perfil', null, 'Perfil de @teste (sem comentários aqui)'));
    document.getElementById('titulo-video').textContent = 'Perfil';
  });
  addEventListener('popstate', () => {
    if (location.pathname.startsWith('/@teste/video/') || location.pathname === '/pagina/tiktok-falso.html' || location.pathname === '/') montar();
  });

  montar();
})();
