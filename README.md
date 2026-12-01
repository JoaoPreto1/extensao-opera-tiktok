# Extensão Opera para TikTok — Comentários Organizados

Extensão para o **Opera** (e outros browsers baseados em Chromium, como o Chrome e o Edge) que organiza os comentários de um vídeo no **tiktok.com**.

**Para que serve:** num vídeo com milhares de comentários, o TikTok mostra-os pela ordem dele e vai carregando aos poucos. Esta extensão junta todos os comentários que o TikTok vai mostrando num painel próprio, onde se podem **ordenar** (mais recentes ou mais gostos), **pesquisar** e **filtrar** (esconder repetidos, só emojis ou palavras), e carrega mais comentários sozinha até ao número que se escolher. Tudo acontece no browser: não envia nada a lado nenhum e nunca dá gostos nem responde em nome de ninguém.

O que tem:

- **Pesquisar** nos comentários (texto ou nome), sem ligar a acentos, com as palavras encontradas realçadas.
- **Ordenar** com um clique: ordem original, **mais recentes** ou **mais gostos**.
- **Filtrar** enquanto se escreve: botões rápidos **Sem repetidos** e **Sem só emojis**, **deslizador** de gostos mínimos, palavras a esconder e palavras obrigatórias.
- **Carregar mais** sozinho até um limite (200 a 5000, ou todos), com barra de progresso e botão **Parar**.
- Os comentários do vídeo onde se carregou em **Carregar mais** ficam **guardados**: ao ir a um perfil (ou recarregar a página) e voltar ao vídeo, aparecem logo todos, sem carregar outra vez. Só se guarda um vídeo de cada vez (o último pedido); o botão **Esquecer** apaga-os.
- **Atalhos de teclado** (ver abaixo).
- Feita para vídeos com **milhares de comentários**: não bloqueia a página (ver [Rapidez](#rapidez)).
- Um botão **Organizar** no canto da página abre um painel escuro (ao estilo do TikTok). As preferências também se mudam no **popup** da extensão e ficam iguais nos dois.

![Painel com 3000 comentários: pesquisa "receita" realçada, mais gostos, sem repetidos e 100 mil gostos ou mais](docs/painel.png)

| Popup da extensão | Extensão carregada no Opera GX (modo de programador, sem erros) |
| --- | --- |
| ![Popup](docs/popup.png) | ![Página de extensões do Opera](docs/extensoes-opera.png) |

> As capturas foram feitas no Opera GX com a extensão verdadeira, numa **página de teste local que imita o TikTok** (os nomes e comentários são inventados), não no TikTok real.

## Como instalar no Opera

1. Descarregar este repositório: botão verde **Code → Download ZIP** (e descompactar) ou `git clone`.
2. Abrir o endereço `opera://extensions` (no Chrome é `chrome://extensions`, no Edge `edge://extensions`).
3. Ligar o **Modo de programador** (interruptor no canto superior direito).
4. Clicar em **Carregar sem compactação** (no Opera GX chama-se **Carregar expandida**; no Chrome **Carregar expandida** / *Load unpacked*).
5. Escolher a pasta **`extensao`** que está dentro do repositório (a que tem o ficheiro `manifest.json`), não a pasta de cima.
6. Se o TikTok já estava aberto, **recarregar a página** do TikTok.

Para **atualizar** para uma versão nova: substituir os ficheiros, carregar no botão ↻ da extensão em `opera://extensions` e recarregar a página do TikTok (não é preciso remover nem voltar a instalar).

Para usar: abrir um vídeo no tiktok.com, abrir os comentários e carregar no botão **Organizar** (canto inferior direito), em **Alt+Shift+C**, ou no ícone da extensão na barra do browser.

### Atalhos de teclado

| Tecla | O que faz |
| --- | --- |
| **Alt+Shift+C** | abre e fecha o painel (em qualquer sítio da página do TikTok) |
| **/** | vai para a pesquisa |
| **1**, **2**, **3** | ordem original, mais recentes, mais gostos |
| **R** | liga/desliga "Sem repetidos" |
| **E** | liga/desliga "Sem só emojis" |
| **M** | carregar mais / parar |
| **Esc** | limpa a pesquisa (se estiver a escrever nela) ou fecha o painel |
| setas no deslizador | sobem ou descem os gostos mínimos |

Os atalhos de uma letra só funcionam com o painel aberto e fora das caixas de texto. As teclas carregadas dentro do painel não chegam ao TikTok (por exemplo, as setas não mudam de vídeo).

Para atualizar depois de mudar o código: em `opera://extensions`, carregar no botão de recarregar da extensão e recarregar a página do TikTok.

## Como funciona

- A extensão **só lê os comentários que já estão carregados na página**. Não pede nada aos servidores do TikTok.
- O TikTok carrega mais comentários à medida que se rola a lista e, numa das versões do site, **só mantém no DOM os ~10 comentários que estão no ecrã** (lista "virtualizada"). Por isso a extensão não mexe na lista do TikTok: vai **guardando** cada comentário que aparece (com um `MutationObserver`) e mostra-os ordenados e filtrados no seu próprio painel.
- O botão **Carregar mais** rola a lista de comentários do TikTok sozinho até chegar ao limite escolhido. Passa depressa pelos comentários já carregados e, no fim da lista, espera que o próprio TikTok traga mais (como quando uma pessoa rola). Para quando chega ao limite, quando o TikTok diz que não tem mais, quando se muda de vídeo ou quando se carrega em **Parar**. Só rola; não clica em nada e não faz pedidos.
- Como o TikTok decide carregar mais (visto no código dele a 30-11-2026): no fim da lista há um marcador invisível de 1 px que só existe enquanto há mais comentários; o TikTok pede mais quando esse marcador **entra** no ecrã e, enquanto espera, mostra um "esqueleto" (blocos cinzentos). Por isso, no fim da lista, a extensão:
  - se o TikTok está a carregar (esqueleto), espera sem contar como tentativa;
  - se nada chega, sobe o suficiente para o marcador sair do ecrã e volta, para o TikTok pedir outra vez; cada tentativa espera mais do que a anterior (3, 4, 6, 8, 10, 15, 20 e 25 s, cerca de 1,5 min ao todo) antes de desistir;
  - se o marcador desaparece, o TikTok não tem mais: para logo e diz isso.
- No fim, o painel diz porque parou: chegou ao limite, o TikTok não tem mais, ou o TikTok deixou de enviar (nesse caso: esperar um minuto e carregar outra vez; se não vier nada, fechar e voltar a abrir os comentários — os já carregados ficam guardados). O próprio TikTok desiste ao fim de 3 pedidos falhados até se voltar a abrir os comentários.
- Quando a aba do TikTok deixa de estar à vista (outra aba, Alt+Tab para uma janela que a tapa, janela minimizada), o browser deixa de desenhar a página e o TikTok não traz comentários novos (só os pede quando "vê" o fim da lista). Nessa altura o "Carregar mais" fica **em pausa** e o painel diz isso; quando se volta à aba, **continua sozinho** de onde estava. Para carregar enquanto se faz outra coisa, deixar a janela do TikTok visível ao lado (por exemplo com Win+← e a outra janela com Win+→): uma janela visível, mesmo sem estar ativa, continua a carregar.
- **Ver no TikTok** leva ao comentário original e realça-o, para poderes pôr gosto, responder ou abrir a conta com os botões do próprio TikTok. O TikTok só mantém na página os comentários perto do ecrã; se o comentário já saiu, a extensão rola a lista do TikTok sozinha até ele voltar a aparecer (sabe se está acima ou abaixo pela ordem em que apareceu). Se a página foi recarregada e o TikTok ainda não o voltou a trazer, vai pedindo mais até lá chegar.
- **O nome de quem escreveu** é uma ligação para a conta no TikTok e abre numa aba nova, para não perderes o sítio onde estavas.
- A extensão nunca põe gostos nem responde sozinha: só te leva ao comentário.
- Quando se muda de vídeo (o TikTok muda de vídeo sem recarregar a página), a recolha recomeça.
- Contagens como `1,2K`, `3.4M`, `12 mil`, `1.234` e datas como `há 3 h`, `Há 3 d`, `2d ago`, `ontem`, `11-28` (mês-dia, este ano) ou `2023-11-28` são convertidas em números para ordenar. Comentários sem data vão para o fim em "Mais recentes".
- No TikTok em português de Portugal, "s" quer dizer **semana** e também **segundos** (`Há 1 s`). No código do próprio TikTok a semana só aparece como "1" (comentários com 7 dias) e os segundos vão de 2 a 60, por isso `Há 1 s` conta como **1 semana** e `Há 30 s` como 30 segundos.
- Nos repetidos (mesmo texto, ignorando maiúsculas, acentos e pontuação) fica o que tem mais gostos.
- Só se leem os comentários principais; as respostas não entram na lista.
- A pesquisa não fica guardada (é só para o vídeo aberto); as outras escolhas ficam guardadas.

## Rapidez

Para aguentar milhares de comentários:

- cada comentário da página só é lido **uma vez** (os elementos já vistos ficam marcados) e lê-se com `textContent`, que não obriga o browser a recalcular a página;
- os comentários novos são lidos **em lotes de ~8 ms**, deixando a página respirar entre lotes;
- o texto sem acentos, a chave de "repetido" e o "só emojis" de cada comentário calculam-se **uma vez** e ficam guardados;
- mudar a **ordem não volta a filtrar**, e mudar um filtro não volta a ler a página;
- os filtros aplicam-se no ecrã logo (com um intervalo de 100–120 ms enquanto se escreve) e só depois se guardam;
- a lista do painel desenha **80 comentários de cada vez** (mais quando se rola) e **reaproveita** os elementos já criados;
- o observador ignora as mudanças da página que não têm a ver com comentários (o tempo do vídeo, animações).

### Medições (antes e depois)

Medido com `npm run medir` num Chrome sem janela (headless), na página de teste, mediana de 3 repetições. Nas ações do painel, todos os comentários já estão na página. "Bloqueio" é o tempo em que a página fica sem responder (soma do que passa de 50 ms em cada tarefa longa; menos é melhor). "Carregar mais" usa a lista virtualizada, com 300 ms de espera por cada 20 comentários novos (a rapidez real depende da rede e do TikTok).

**Processador 4× mais lento** (simula um computador modesto):

| Ação | Comentários | Antes | Depois |
| --- | --- | --- | --- |
| Recolha inicial | 2000 | 302 ms (bloqueio 105 ms) | 278 ms (bloqueio 0) |
| Recolha inicial | 5000 | 670 ms (bloqueio 297 ms) | 542 ms (bloqueio 0) |
| Abrir o painel | 2000 | 848 ms (bloqueio 637 ms) | 105 ms (bloqueio 3 ms) |
| Abrir o painel | 5000 | 1127 ms (bloqueio 726 ms) | 159 ms (bloqueio 58 ms) |
| Mudar para "Mais gostos" | 2000 | 1085 ms (bloqueio 211 ms) | 71 ms (bloqueio 0) |
| Mudar para "Mais gostos" | 5000 | 1342 ms (bloqueio 726 ms) | 75 ms (bloqueio 0) |
| Filtro escrito (desde a última letra) | 2000 | 867 ms (bloqueio 144 ms) | 236 ms (bloqueio 124 ms) |
| Filtro escrito (desde a última letra) | 5000 | 788 ms (bloqueio 235 ms) | 105 ms (bloqueio 0) |
| Carregar mais: recolhidos em 30 s | 5000 | 84 | 480 |

**Processador normal**:

| Ação | Comentários | Antes | Depois |
| --- | --- | --- | --- |
| Abrir o painel | 5000 | 134 ms | 31 ms |
| Mudar para "Mais gostos" | 5000 | 158 ms | 15 ms |
| Filtro escrito (desde a última letra) | 5000 | 492 ms (bloqueio 97 ms) | 73 ms (bloqueio 0) |
| Carregar mais: recolhidos em 30 s | 5000 | 88 | 700 |

Notas: os números variam um pouco de corrida para corrida (o 236 ms com 2000 comentários é uma dessas variações). A versão antiga do "Carregar mais" fazia um passo a cada 1,5 s e parava ao fim de 60 passos, por isso nunca passava de umas centenas de comentários.

### Quando não aparecem comentários

O painel e o popup dizem o que se passa:

- *"O TikTok está a pedir para iniciar sessão…"* – aparece a janela de login do TikTok.
- *"Os comentários deste vídeo estão desligados."*
- *"Encontrei a zona dos comentários, mas não consigo ler nenhum…"* – é o sinal de que o TikTok mudou o site. Os seletores estão todos num só ficheiro: [`extensao/src/seletores.js`](extensao/src/seletores.js).

## Privacidade e permissões

- Permissões: só **`storage`** (para guardar as preferências) e o script corre só em `https://www.tiktok.com/*`. Não tem acesso a outros sites nem aos endereços dos separadores.
- Não faz pedidos a servidores, não recolhe dados e não tem código remoto (a política de segurança das páginas da extensão bloqueia ligações: `connect-src 'none'`).
- As preferências ficam em `chrome.storage.sync` (no browser da pessoa).
- Os comentários guardados (só os do último vídeo onde se carregou em "Carregar mais": nome, texto, gostos e data) ficam em `chrome.storage.local`, só neste computador. Ao pedir outro vídeo são substituídos; **Esquecer** apaga-os.
- Não dá gostos, não responde e não faz nada em nome da pessoa.

## Estrutura

```
extensao-opera-tiktok/
├── extensao/                ← a pasta que se carrega no browser
│   ├── manifest.json        Manifest V3
│   ├── src/
│   │   ├── seletores.js     tudo o que depende da estrutura do TikTok
│   │   ├── analise.js       contagens, datas, filtros e ordenação (funções puras, testadas em Node)
│   │   ├── preferencias.js  ler e guardar em chrome.storage
│   │   ├── leitor.js        lê os comentários do DOM
│   │   ├── painel-estilo.js CSS do painel (dentro de um Shadow DOM)
│   │   └── conteudo.js      observador, painel e "Carregar mais"
│   ├── popup/               popup da extensão
│   └── icones/              ícones PNG (gerados por ferramentas/gerar-icones.mjs)
├── testes/
│   ├── analise.test.mjs     testes das conversões, pesquisa, filtros e ordenação
│   ├── preferencias.test.mjs testes das preferências guardadas
│   ├── servidor.mjs         servidor da página de teste
│   ├── medir.mjs            medição de tempos num Chrome sem janela
│   └── pagina/              página local que imita o TikTok (e medir.js, usado só nas medições)
├── ferramentas/gerar-icones.mjs
└── docs/                    capturas
```

## Testes

Precisa de Node.js 22 ou mais recente (não há dependências para instalar).

```powershell
npm test
```

São 21 testes: contagens (`1,2K`, `3.4M`, `12 mil`, `1.234`, vazio…), datas relativas e absolutas em português e inglês (incluindo o "s" de semana/segundos do pt-PT), ordenação entre formatos de data, emojis, repetidos, pesquisa sem acentos, realce, filtros combinados, preferências inválidas e um teste de rapidez com 5000 comentários.

### Página de teste que imita o TikTok

```powershell
npm run pagina-teste
```

Abre `http://localhost:4350`. A página imita a estrutura do TikTok (atributos `data-e2e`, classes geradas, lista virtualizada, mais 20 comentários quando se chega ao fim, botão **Vídeo seguinte** que muda o endereço sem recarregar, botão **Ver perfil** que sai do vídeo e "voltar" do browser para regressar). Nesta página os scripts da extensão são carregados diretamente, com um substituto de `chrome.storage` em `localStorage`.

Parâmetros úteis no endereço: `?n=5000` (quantos comentários), `&virtual=0` (lista normal, todos no DOM), `&inicial=5000` (quantos vêm já carregados), `&atraso=300` (espera em ms por cada 20 novos), `&modo=io` (como a versão atual do TikTok: marcador de 1 px no fim, esqueleto a carregar e desiste aos 3 pedidos falhados), `&lento=7000` (espera extra ao acaso até 7 s por pedido), `&falha=0.3` (30 % dos pedidos não trazem nada).

### Medir os tempos

Arrancar o servidor na porta 4360 (a que o script de medição usa):

```powershell
$env:PORTA = '4360'; npm run pagina-teste
```

Noutra janela (precisa do Chrome instalado, ou da variável `CHROME` com o caminho):

```powershell
npm run medir -- nova 4
```

O `4` abranda o processador 4×. Para comparar com uma versão antiga, arrancar o servidor também com `$env:VERSAO_ANTIGA = 'pasta-com-os-src-antigos'` e medir com `npm run medir -- antiga,nova 4`.

## O que foi e não foi confirmado

Confirmado:

- Os testes em Node passam (21/21).
- Na página de teste, com até 5000 comentários: recolha com a lista virtualizada e com a lista normal, pesquisa com realce, as três ordens, botões rápidos, deslizador, palavras, "Carregar mais" com limite (parou nos 200 pedidos), **Parar** e fim da lista (parou sozinho nos 150 que havia), gostos que mudam depois de lidos, troca de vídeo sem recarregar, atalhos de teclado e ecrã estreito.
- O texto das datas do TikTok em pt-PT (`Há {num} {unit}`, semana = `s`, segundos = `s`) e a regra de quando aparece cada um foram confirmados no código público do TikTok (30-11-2026).
- "Carregar mais" com um TikTok difícil (página de teste em `modo=io`, num Chrome sem janela):
  - pedidos lentos, até 7 s: carregou os **300 de 300** e parou sozinho ("O TikTok não tem mais comentários");
  - pedidos muito lentos, até 12 s: chegou ao **limite de 1000** sem parar a meio (antes desistia ao fim de ~10 s sem novidades);
  - metade dos pedidos a falhar (o TikTok desiste ao 3.º falhado): parou ao fim de ~1,5 min com o aviso para esperar e tentar outra vez;
  - versão antiga sem marcador de fim: leu os 150 e parou ao fim de ~1,5 min a dizer que talvez já estejam todos.
- Aba escondida (página de teste): a meio do "Carregar mais" mudou-se de aba durante 20 s; ficou em pausa (sem desistir) e, ao voltar, continuou sozinho de 180 até 400 e mais.
- Comentários guardados (página de teste): carregados 267, ida ao perfil e regresso → voltam os 267 logo; página recarregada → voltam os 267; **Esquecer** → fica só com os 9 da página; carregar noutro vídeo substitui o guardado.
- A extensão carrega no **Opera GX 140** (Chromium 157) sem erros: o script entra na página, recolhe 3000 comentários, o atalho Alt+Shift+C abre o painel, "/", "3" e "R" funcionam, o painel usa o `chrome.storage` verdadeiro e o popup mostra as mesmas preferências.
- Os atributos usados (`comment-level-1`, `comment-username-1`, `comment-time-1`, `comment-like-count`) e as classes (`DivCommentContentContainer`, `DivCommentItemContainer`, `DivCommentListContainer`, `DivReplyContainer`) foram confirmados no código público do TikTok a 30-11-2026.

**Não** confirmado:

- As medições são na página de teste, não no TikTok real (que é bem mais pesado). A rapidez do "Carregar mais" no TikTok depende da rede e de quão depressa o TikTok responde.
- Se o Opera ou o TikTok já usam **Alt+Shift+C** para outra coisa nalgum caso (no Opera GX de teste funcionou).
- **Não foi testada no TikTok real com comentários à vista.** Sem sessão iniciada, ao abrir os comentários o TikTok mostra a janela de login, por isso é muito provável que seja preciso **ter sessão iniciada**. Não foi criada nenhuma conta para testar.
- Se a data de cada comentário vem sempre no atributo `comment-time-1` (há uma versão do código do TikTok sem ele; nesse caso a extensão procura um texto com ar de data dentro do comentário).
- O feed "Para ti" com a gaveta de comentários: a mudança de vídeo deteta-se pelo endereço ou pela troca da zona dos comentários, mas não foi testada no site real.
- Não foi testado no Opera "normal" (só no Opera GX), nem no Chrome (o Chrome 137+ não deixa carregar extensões pela linha de comandos, que foi o método usado no teste automático). O código é Manifest V3 padrão.
