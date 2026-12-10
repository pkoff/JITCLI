# JITCLI — Roadmap e status

> Documento vivo. Quem terminar uma tarefa marca o `[x]`, anota no **Log** (no fim) e atualiza o **Status atual**.
> Escrito em português porque é o documento de trabalho do autor; o README é em inglês (público do GitHub).

## Status atual

| Parte | Escopo | Status |
| --- | --- | --- |
| 1 | Núcleo / MVP: motor TUI, tema, i18n, busca, detalhes, tracker básico, config, testes, README | **feito** (autor: rodou bem no Artix; falta Windows) |
| 1.1 | Visual inspirado no TORLINK: tela inicial, sidebar, rodapé colorido | **feito** |
| 1.2 | Logo original (prompt `❯ JIT▂`), sem o raio do TORLINK | **feito** (falta o autor aprovar) |
| 2 | Tracker completo: notas, data de entrevista, próxima entrevista, exportar CSV/JSON | **feito** |
| 3 | Stacks + "For you", mais fontes (Arbeitnow, Remote OK, Adzuna) e guia da API externa dentro do programa | **feito** (APIs ainda não testadas ao vivo) |
| 4 | Empacotamento e CI: GitHub Actions, npm, AUR (`-git` e estável), Scoop | a fazer |
| 5 | Polimento e v1.0: cores adaptativas via OSC, filtros, `style: framed`, README pt-BR, screenshots | a fazer |

**Próximo passo:** autor testa a v0.2.0 no Artix com internet (checklist "Validar" abaixo). O que mais importa: as APIs reais (Remotive, Arbeitnow, Remote OK, Adzuna) nunca foram chamadas ao vivo, só testadas com respostas de exemplo. Depois, Parte 4 (empacotamento).

## Decisões tomadas (não mudar sem conversar)

- Linguagem: **Node.js ≥ 20, JavaScript puro (ESM)**, tipos só em JSDoc, **zero dependências**
- Estética: flat, **sem molduras**, sem fundo invertido. Única linha desenhada: uma régua `─` dim sob o cabeçalho (igual ao TORLINK). Nada de `┌ │ └` em volta do conteúdo
  - o TORLINK de referência usa painéis com borda e título; isso foi **deliberadamente deixado de fora** (ver Parte 5: opção `style: framed`)
  - só texto padrão, `bold`, `dim` e **uma** cor de destaque (padrão: ciano) para cursor ativo e itens selecionados
  - 3 zonas: topo compacto (marca + abas separadas por `·` + input inline), corpo em lista alinhada com `padEnd`/`padStart`, `›` no item focado e `…` no truncamento, rodapé de 1 linha em `dim` com atalhos separados por `·`
- Motor: Alternate Screen (`\x1b[?1049h`), cursor oculto, rawMode, **um único `stdout.write` por quadro**
- Fonte de vagas: uma API pública sem chave por padrão (Remotive) + API externa opcional com chave, com tutorial no programa
- Escopo: busca **+ tracker** de candidaturas
- Armazenamento: JSON em pastas padrão (XDG no Linux, `%APPDATA%`/`%LOCALAPPDATA%` no Windows)
- Idioma: **inglês por padrão**, `pt-BR` opcional (`auto` lê o `LANG`)
- Licença MIT; AUR começando por `jitcli-git`
- Logo: um **prompt de shell que soletra o nome**, `❯ JIT▂`, desenhado com pixels de meio bloco (`▀ ▄ █`). Chevron e cursor em bloco usam a cor de destaque; as letras usam a cor de texto do próprio terminal com degradê de negrito → normal → dim. Três tamanhos: L (tela inicial), M (cabeçalho, 24+ linhas) e `❯ JIT▂` de uma linha. **Decisão do autor:** a logo não pode lembrar a do TORLINK (sem raio, sem degradê roxo)
- Layout: tela inicial centralizada (logo, tagline, campo de busca, atalhos) ao abrir e quando não há resultados; depois, cabeçalho com logo + régua, **sidebar** (Search / Tracker / Config) à esquerda e conteúdo à direita; abaixo de 64 colunas a sidebar vira uma linha de abas
- Ao abrir, **nenhuma busca é feita**: `enter` busca o digitado, `tab` explora as vagas mais recentes, `ctrl+t` abre o tracker
- Rodapé: tecla em destaque (acento) e descrição em dim; cursor `❯`, marcador de salva `✓`
- A cor de destaque é uma cor **da paleta ANSI** (slot 6 = ciano), não RGB fixo. Por isso temas que injetam a paleta do wallpaper no terminal (pywal, matugen etc.) recolorem o app e a logo sozinhos. `#rrggbb` fica disponível para quem quiser cor fixa.

## Mapa do código

```
bin/jitcli.js              ponto de entrada (só chama src/main.js)
src/main.js             argumentos da CLI, monta tudo e inicia o App
src/app.js              estado, despacho de teclas, composição do quadro (render é puro, testável sem TTY)
src/tui/ansi.js         sequências ANSI, largura, truncate/pad/fit, wrap, clip, fitHints, asciiize
src/tui/keys.js         bytes do stdin -> eventos de tecla
src/tui/screen.js       tela cheia: raw mode, alt screen, restauração em saída/sinal/crash, draw()
src/tui/theme.js        bold / dim / acento (cores de paleta, NO_COLOR)
src/tui/logo.js         logo em pixels (L/M) e logo compacto (prompt + nome + cursor)
src/ui/list.js          cursor, scroll, estado vazio (compartilhado pelas telas)
src/views/*.js          uma tela por arquivo: home (tela inicial), search, stacks, tracker, config, detail, help, guide (tutorial de API)
                        contrato: { top(app, w, h)?, body(app, w, h), hints(app), onKey(app, key) }
                        (`top` = linhas fixas acima da lista; `w` é a largura da área de conteúdo, já sem a sidebar)
src/providers/*.js      fontes de vagas (remotive, arbeitnow, remoteok, adzuna); index.js registra; util.js tem ConfigError e filtros. Contrato abaixo
src/search.js           cache -> provider -> fallback offline; searchMany junta várias fontes, remove duplicatas e tolera falha parcial
src/stacks.js           stacks do usuário: parse, regex por palavra inteira, pontuação (título 3, tags 2, descrição 1) e ranking
src/export.js           tracker -> CSV (com proteção contra fórmulas) ou JSON
src/cache.js            cache em arquivo com TTL
src/tracker.js          candidaturas: status, notas, data de entrevista, próxima entrevista (JSON)
src/config.js           configuração (JSON) com validação
src/store.js            caminhos por plataforma + leitura/escrita atômica de JSON
src/i18n/*.js           en.js e pt-BR.js (mesmas chaves; um teste garante)
src/util/*.js           http (timeout/erros), open (navegador sem shell), text (HTML->texto, datas)
test/*.test.js          node:test (npm test)
```

Contrato de um provider (`src/providers/<id>.js`):

```js
export default {
  id: 'remotive', name: 'Remotive', requiresKey: false,
  async search({ query, signal, config }) { /* -> Job[] ; lançar ConfigError se faltar chave */ },
};
// Job: { id: '<provider>:<id>', provider, title, company, location, remote,
//        url, posted (ISO), salary, tags[], description (HTML ou texto) }
```

## Regras para contribuir

1. Rodar `npm test` antes de qualquer entrega. Tudo deve passar.
2. Texto visível ao usuário sempre via `t('chave')`, nas **duas** línguas (o teste de i18n quebra se faltar chave).
3. Em listas: truncar/alinhar o texto **puro** (`fit`, `fitStart`) e só depois aplicar estilo.
4. Nenhuma linha do quadro pode passar da largura do terminal (há teste para vários tamanhos).
5. Sem dependências novas. Se for inevitável, discutir antes.
6. Nada de caixas, fundo invertido ou segunda cor de destaque.
7. Falhas de disco/rede nunca derrubam o app: mostrar mensagem no rodapé/corpo (`app.safely`, `describeError`).
8. Ao terminar um item: marcar `[x]`, atualizar "Status atual" e escrever no Log.

## Parte 1 — Núcleo / MVP (feito)

- [x] Estrutura do projeto, `package.json`, MIT, `.gitignore`
- [x] Motor TUI: alt screen, cursor oculto, raw mode, quadro em um único write, restauração segura (exit, sinais, exceção)
- [x] Parser de teclas (setas, PgUp/PgDn, Home/End, Tab/Shift+Tab, ctrl, unicode)
- [x] Tema: bold/dim/acento, `NO_COLOR`, modo `--ascii`
- [x] Logo compacto (`JIT`) e grande (`jitcli` com pingos coloridos)
- [x] i18n: inglês (padrão) e pt-BR, plural simples, `auto`
- [x] Provider Remotive + cache em arquivo + fallback offline
- [x] Telas: busca (input inline com `/`), detalhes com scroll, ajuda, tracker (status, filtro, remover), config
- [x] Abrir link no navegador (xdg-open / open / rundll32, só http/https, sem shell)
- [x] Config e tracker em JSON atômico, caminhos Linux/Windows
- [x] 44 testes automatizados + teste em pseudo-terminal (alt screen entra/sai, erro de rede tratado, saída limpa)
- [x] README.md

## Parte 1.1 — Visual estilo TORLINK (feito)

- [x] Logo em pixels com degradê + raio sobre o I (tamanhos L, M e compacto); segue a paleta do terminal
- [x] Tela inicial centralizada (logo, tagline, campo `❯`, atalhos) e estado "sem resultados" reaproveitando-a
- [x] Sidebar à esquerda com marcador `▌`; linha de abas em terminais estreitos
- [x] Régua sob o cabeçalho, títulos de seção em destaque, cabeçalho de colunas dim
- [x] Rodapé com teclas em destaque e descrições em dim; `❯` e `✓`
- [x] Opção `spark` (cor do raio) na config e no arquivo
- [x] Testes de layout para vários tamanhos, incluindo a tela inicial
- [ ] Autor validar no terminal real (cores do degradê com o tema por wallpaper)

### Validar no Artix (Partes 1 a 3)

Marque conforme for testando e anote problemas no Log.

- [x] `node bin/jitcli.js` abre em tela cheia e sai limpo (autor: "rodou de boa")
- [ ] A busca traz vagas reais do Remotive (**o formato da API foi escrito pela documentação pública, sem teste ao vivo**; se falhar, ver `src/providers/remotive.js`)
- [ ] Setas, `j/k`, `enter`, `s`, `o` (abre o navegador), `/`, `r`, `?`, `tab`
- [ ] A cor de destaque e os pingos da logo acompanham o tema do terminal (teste com seu sistema de cores por wallpaper); anotar qual slot da paleta fica melhor
- [ ] Redimensionar a janela não quebra o layout
- [ ] Sem rede: aparece a mensagem de erro; com cache antigo, mostra "offline, showing cache"
- [ ] `jitcli --lang pt-BR` e troca de idioma na aba config
- [ ] Fonte/terminal usado (kitty, foot, alacritty...) renderiza `›`, `·`, `…` e `•` bem
- [ ] Arbeitnow e Remote OK trazem vagas (se algum campo vier diferente, ajustar `normalize` em `src/providers/<id>.js`)
- [ ] Adzuna com chaves reais: busca funciona e o guia (Config → `t`) está claro
- [ ] Stacks: adicionar `rust, linux` e usar `f`/`ctrl+f` traz resultados coerentes
- [ ] Notas (`n`) e entrevista (`i`) persistem; `jitcli --export csv` abre bem no LibreOffice
- [ ] A logo nova (`❯ JIT▂`) agrada; cores seguem o tema do wallpaper
- [ ] (quando possível) Windows Terminal: abrir, buscar, abrir link, salvar no tracker

## Parte 2 — Tracker completo (feito)

- [x] Notas por candidatura (`n`, prompt de uma linha no rodapé; também na tela de detalhes, salvando a vaga antes se preciso)
- [x] Data/hora da entrevista (`i`; aceita `YYYY-MM-DD HH:MM` e `DD/MM HH:MM`; vazio limpa). Marca a vaga como *interview*
- [x] Lista ordenada por data dentro de *interview*; coluna "Interview" na lista; nota da vaga focada no pé da lista
- [x] Notas e entrevista (com "em 3d") na tela de detalhes
- [x] Tela inicial lembra a **próxima entrevista**
- [x] `x` marca como recusada (lista e detalhes)
- [x] Exportar: `jitcli --export csv|json [--out arquivo]`
- [x] Testes
- [ ] (ideia) exportar também de dentro do app; lembrete quando a entrevista for hoje

## Parte 3 — Stacks, mais fontes e API externa (feito)

### Stacks (pedido do autor)

- [x] Lista de stacks no config (`stacks`) e aba **Stacks** (`a` adiciona, separado por vírgula; `d` remove com confirmação)
- [x] **For you** (`f` na busca, `ctrl+f` na tela inicial, `enter` na aba Stacks): busca cada stack (até 8) em todas as fontes ligadas, remove duplicatas
- [x] Pontuação: título 3, tags 2, descrição 1 por stack; só entram vagas com pelo menos 1 ponto; ordena por pontuação e depois por data
- [x] Coluna "Match" mostra quais stacks bateram; destaque na tela de detalhes
- [ ] Peso por stack (ex.: `rust:3`), filtros de preferência (somente remoto, país, senioridade)
- [ ] Buscas salvas (nome + consulta) e atalho para repetir a última

### Fontes e API externa

- [x] Arbeitnow e Remote OK (sem chave; a consulta é aplicada localmente porque as APIs não têm busca confiável)
- [x] Adzuna (app id + app key + país; erro claro se faltar chave; nunca usa cache antigo para esconder chave errada)
- [x] Várias fontes ao mesmo tempo (`sources`), mescladas e sem duplicatas; falha parcial aparece no subtítulo ("failed: Adzuna (HTTP 401)")
- [x] Config: liga/desliga cada fonte (nunca a última), campos da Adzuna com chave mascarada e validação do país
- [x] **Tutorial dentro do programa**: Config → `t` abre o guia passo a passo da Adzuna (`o` abre o site de cadastro); PT-BR e EN
- [ ] Provider genérico "JSON personalizado" (URL com `{query}` + mapeamento de campos no config)
- [ ] Mais fontes (ex.: Himalayas, Jooble)

## Parte 4 — Empacotamento e CI

- [x] Tutorial de GitHub do zero: `docs/GITHUB.md` (conta, SSH, repositório, push, tag/release, rotina, CI opcional, problemas comuns)
- [ ] Trocar `pkoff` pelo usuário real do GitHub (`README.md`, `package.json`, `src/util/http.js`; o PKGBUILD quando existir) — comando pronto no tutorial
- [ ] GitHub Actions: `npm test` em Linux e Windows, Node 20 e 22
- [ ] `npm publish` (conferir se o nome `jitcli` está livre) e tags de versão
- [ ] `PKGBUILD` do `jitcli-git`, testado no Artix com `makepkg -si` e `namcap`
- [x] Conflito de nome: o comando `jit` já existe no AUR (`jit-cli`, Jira), então o projeto virou `jitcli`; `jit` fica só como atalho via `npm link`, fora do pacote do AUR
- [ ] Conta no AUR, chave SSH, publicar `jitcli-git`; depois `jitcli` estável a partir de uma tag
- [ ] Manifest do Scoop (Windows) e instruções de instalação no README
- [ ] Nota: o Dinit não interfere em nada (é um app de terminal, não um serviço)

## Parte 5 — Polimento e v1.0

- [ ] Opção `style: framed` (painéis com borda arredondada e título, como o TORLINK de referência) mantendo o modo flat como padrão

- [ ] Cores adaptativas: consultar a paleta real do terminal (OSC 4/10/11) para escolher o melhor slot de destaque automaticamente (opcional, com fallback para o slot configurado)
- [ ] Filtros (somente remoto, período) e ordenação; "carregar mais" além da primeira página
- [ ] Limpeza automática de cache antigo
- [ ] `--debug` com log em arquivo para facilitar relatos de bug
- [ ] `README.pt-BR.md`, screenshots/asciinema, CHANGELOG
- [ ] Testes manuais em Windows Terminal e conhost antigo
- [ ] Lançar v1.0.0

## Riscos e pontos de atenção

- APIs externas mudam: manter o parser defensivo (já descarta itens inválidos) e testes com amostras
- Respeitar limites e termos de cada fonte (por isso o cache de 60 min por padrão)
- Terminais com fonte sem `›` `·` `…` `•`: usar `--ascii` / opção na config
- Windows: o Node usa a entrada VT em raw mode; precisa de teste real em Windows Terminal e conhost

## Log

- **Tutorial do GitHub** — adicionado `docs/GITHUB.md`; `package.json` ganhou `repository`/`bugs`/`homepage` com o marcador `pkoff`.
- **Partes 2 e 3 + logo nova (v0.2.0)** — logo original em forma de prompt (sem raio); notas, entrevistas, próxima entrevista na tela inicial, exportação CSV/JSON; stacks e *For you*; fontes Arbeitnow, Remote OK e Adzuna com busca em várias fontes; guia da Adzuna dentro do app; aba Stacks; teclas 1-4. Removido o recurso `spark`. 73 testes. APIs ainda sem teste ao vivo.
- **Parte 1.1** — visual refeito a pedido do autor (referência: prints do TORLINK): logo em pixels com degradê, tela inicial, sidebar, rodapé colorido. Removida a busca automática ao abrir. Stacks adicionadas ao roadmap (Parte 3). 50 testes passando.
- **Parte 1** — projeto criado do zero: motor TUI, tema/logo, i18n, Remotive, telas, tracker básico, config, testes e docs. Testado só em ambiente sem rede (APIs não verificadas ao vivo) e sem Windows.
