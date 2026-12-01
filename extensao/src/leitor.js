/*
 * Lê os comentários que já estão na página. Só lê: não clica, não escreve, não envia nada.
 */
(function (raiz) {
  'use strict';

  const S = raiz.CT_SELETORES;
  const { converterData } = raiz.CT_ANALISE;

  /** Texto de um elemento, sem espaços a mais. */
  function textoDe(el) {
    if (!el) return '';
    // textContent não obriga o browser a recalcular o layout (innerText obriga):
    // muito mais rápido quando há milhares de comentários.
    return (el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  /** Bloco de um comentário a partir do elemento do texto. */
  function blocoDoComentario(elTexto) {
    const direto = elTexto.closest(S.conteudo);
    if (direto) return direto;
    // Recurso: subir até um antepassado que tenha também o nome de quem escreveu.
    let el = elTexto.parentElement;
    for (let i = 0; el && i < 6; i++, el = el.parentElement) {
      if (el.querySelector(S.utilizador)) return el;
    }
    return elTexto.parentElement || elTexto;
  }

  /** Procura a data num bloco quando o data-e2e da data não existe. */
  function procurarData(bloco, elTexto) {
    const el = bloco.querySelector(S.data);
    if (el) return textoDe(el);
    for (const span of bloco.querySelectorAll('span')) {
      if (elTexto.contains(span)) continue;
      const t = textoDe(span);
      if (t && t.length <= 24 && converterData(t) != null) return t;
    }
    return '';
  }

  /** Contagem de gostos do comentário (nunca a de uma resposta). */
  function procurarGostos(bloco) {
    const dentro = bloco.querySelector(S.gostos);
    if (dentro) return dentro;
    // Em algumas versões o coração fica fora do bloco, ao lado, dentro do item.
    const item = bloco.closest(S.item);
    if (!item) return null;
    for (const el of item.querySelectorAll(S.gostos)) {
      if (!el.closest(S.respostas)) return el;
    }
    return null;
  }

  /** Gera um id estável quando o TikTok não põe o id do comentário no bloco. */
  function idDeRecurso(utilizador, texto) {
    let h = 0;
    const s = utilizador + '\u0000' + texto;
    for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
    return 'ct-' + (h >>> 0).toString(36);
  }

  /** O @nome da conta de quem escreveu, tirado da ligação do avatar ou do nome. */
  function procurarConta(bloco) {
    const ligacao = bloco.querySelector(S.conta);
    const m = ligacao && /\/@([\w.-]+)/.exec(ligacao.getAttribute('href') || '');
    return m ? m[1] : '';
  }

  /**
   * Lê um comentário a partir do elemento do texto ([data-e2e="comment-level-1"]).
   * Devolve { id, utilizador, conta, texto, gostosTexto, dataTexto, elGostos }.
   * elGostos fica guardado para depois só se voltar a ler a contagem de gostos.
   */
  function lerElemento(elTexto) {
    const bloco = blocoDoComentario(elTexto);
    const utilizador = textoDe(bloco.querySelector(S.utilizador));
    const texto = textoDe(elTexto);
    const elGostos = procurarGostos(bloco);
    return {
      id: /^\d{6,}$/.test(bloco.id) ? bloco.id : idDeRecurso(utilizador, texto),
      utilizador,
      conta: procurarConta(bloco),
      texto,
      gostosTexto: elGostos ? textoDe(elGostos) : '',
      dataTexto: procurarData(bloco, elTexto),
      elGostos,
    };
  }

  /** Só o id (rápido): serve para perceber se a lista mudou de vídeo. */
  function idRapido(elTexto) {
    const bloco = elTexto.closest(S.conteudo);
    return bloco && /^\d{6,}$/.test(bloco.id) ? bloco.id : lerElemento(elTexto).id;
  }

  /** Os elementos de texto dos comentários principais que estão agora no DOM. */
  function elementos(documento = raiz.document) {
    return documento.querySelectorAll(S.texto);
  }

  /**
   * Devolve os comentários principais que estão agora no DOM, pela ordem em que aparecem.
   * Cada um: { id, utilizador, texto, gostosTexto, dataTexto }.
   */
  function ler(documento = raiz.document) {
    const resultado = [];
    const vistos = new Set();
    for (const elTexto of elementos(documento)) {
      const c = lerElemento(elTexto);
      if (vistos.has(c.id)) continue;
      vistos.add(c.id);
      delete c.elGostos;
      resultado.push(c);
    }
    return resultado;
  }

  /** Diz o que há na página, para explicar à pessoa quando não aparecem comentários. */
  function diagnostico(documento = raiz.document) {
    return {
      emVideo: raiz.CT_VIDEO_URL.test(raiz.location.pathname),
      zona: Boolean(documento.querySelector(S.zona)),
      comentarios: documento.querySelectorAll(S.texto).length,
      pedidoSessao: Boolean(documento.querySelector(S.pedidoSessao)),
      desligados: Boolean(documento.querySelector(S.desligados)),
    };
  }

  /** O primeiro elemento da zona dos comentários (serve para saber quando muda de vídeo). */
  function zonaAtual(documento = raiz.document) {
    return documento.querySelector(S.zona);
  }

  function rolavel(el) {
    if (!el || el === documento().body) return false;
    const estilo = raiz.getComputedStyle(el);
    return /(auto|scroll)/.test(estilo.overflowY) && el.scrollHeight > el.clientHeight + 10;
  }
  function documento() { return raiz.document; }

  /** O elemento que se rola para o TikTok carregar mais comentários (ou null = a janela). */
  function elementoDeRolagem() {
    const lista = documento().querySelector(S.lista);
    if (rolavel(lista)) return lista;
    const primeiro = documento().querySelector(S.texto);
    for (let el = primeiro && primeiro.parentElement; el; el = el.parentElement) {
      if (rolavel(el)) return el;
    }
    return null;
  }

  /** O bloco original de um comentário, se ainda estiver na página. */
  function elementoOriginal(id) {
    const porId = /^\d{6,}$/.test(id) ? documento().getElementById(id) : null;
    if (porId) return porId;
    for (const elTexto of documento().querySelectorAll(S.texto)) {
      const bloco = blocoDoComentario(elTexto);
      const utilizador = textoDe(bloco.querySelector(S.utilizador));
      if (idDeRecurso(utilizador, textoDe(elTexto)) === id) return bloco;
    }
    return null;
  }

  /**
   * O que o TikTok mostra logo a seguir à lista: se ainda tem mais comentários
   * (o marcador existe) e se está a carregar (esqueleto). Em versões do TikTok sem
   * marcador, temMais fica sempre false; por isso só se confia nele depois de o ver.
   */
  function estadoDaLista() {
    let temMais = false;
    let aCarregar = false;
    for (const lista of documento().querySelectorAll(S.lista)) {
      for (let irmao = lista.nextElementSibling; irmao; irmao = irmao.nextElementSibling) {
        if (irmao.matches(S.fimDaLista) && !irmao.firstElementChild) temMais = true;
        else if (irmao.matches(S.esqueleto) && !irmao.querySelector(S.texto)) aCarregar = true;
      }
    }
    return { temMais, aCarregar };
  }

  raiz.CT_LEITOR = Object.freeze({ estadoDaLista, ler, lerElemento, idRapido, elementos, textoDe, diagnostico, zonaAtual, elementoDeRolagem, elementoOriginal });
})(globalThis);
