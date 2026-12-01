/*
 * Tudo o que depende da estrutura das páginas do TikTok está neste ficheiro.
 * Quando o TikTok mudar o site e a extensão deixar de encontrar os comentários,
 * é aqui que se mexe.
 *
 * Preferem-se os atributos data-e2e (usados pelo TikTok nos testes dele, mudam pouco).
 * As classes do TikTok são geradas (ex.: "css-1a2b3c-7937d88b--DivCommentItemContainer");
 * por isso só se usa a parte final e estável do nome, com [class*="..."].
 *
 * Confirmado no código do TikTok a 30-11-2026.
 */
(function (raiz) {
  'use strict';

  raiz.CT_SELETORES = Object.freeze({
    // Texto de um comentário principal (as respostas usam "comment-level-2").
    texto: '[data-e2e="comment-level-1"]',
    // Nome de quem escreveu, data e contagem de gostos.
    utilizador: '[data-e2e="comment-username-1"]',
    // Ligação para a conta de quem escreveu (href="/@nome"): o avatar e o nome.
    conta: 'a[href*="/@"]',
    data: '[data-e2e="comment-time-1"]',
    gostos: '[data-e2e="comment-like-count"]',

    // Bloco de um comentário (avatar + nome + texto + data + gostos). Tem id = id do comentário.
    conteudo: '[class*="DivCommentContentContainer"]',
    // Bloco de um comentário com as respostas.
    item: '[class*="DivCommentItemContainer"], [class*="DivCommentObjectWrapper"]',
    // Caixa das respostas dentro de um item (para não confundir os gostos das respostas).
    respostas: '[class*="DivReplyContainer"]',

    // Zona dos comentários e a lista que tem a barra de rolagem.
    zona: '[data-e2e="search-comment-container"], [data-e2e="comment-sidebar"], [class*="DivCommentListContainer"], [class*="DivCommentContainer"]',
    lista: '[class*="DivCommentListContainer"]',

    // Logo a seguir à lista (no código do TikTok a 30-11-2026):
    // - um marcador <div style="height: 1px"> que só existe enquanto o TikTok tem mais
    //   comentários para dar; quando ele entra no ecrã, o TikTok pede mais;
    // - um "esqueleto" (blocos cinzentos) enquanto o pedido está a decorrer.
    fimDaLista: 'div[style*="height: 1px"]',
    esqueleto: '[class*="DivCommentObjectWrapper"]',

    // Situações em que não há comentários para ler.
    pedidoSessao: '[data-e2e="login-modal"]',
    desligados: '[data-e2e="comment-turned-off"], [class*="DivCommentOff"]',
  });

  // Endereços de vídeo: /@utilizador/video/123 ou /@utilizador/photo/123
  raiz.CT_VIDEO_URL = /\/(?:video|photo)\/(\d+)/;
})(globalThis);
