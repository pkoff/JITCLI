# Publicando o JobInTerminal no GitHub (do zero)

Tutorial passo a passo, pensado para Linux (Artix com Dinit; os comandos servem para qualquer distro com `pacman`, `apt` etc.).
Tempo estimado: 20 a 30 minutos na primeira vez.

Os comandos de git deste guia foram testados num repositório local de ensaio (init, commit, remote, push e tag).
Os passos que dependem do site do GitHub (criar conta, chave SSH, criar repositório, release) seguem o fluxo atual da
interface, que pode mudar de lugar com o tempo: se um botão tiver outro nome, procure o equivalente.

## Visão geral

1. Instalar `git` (e opcionalmente o `gh`)
2. Criar a conta no GitHub e ativar a verificação em duas etapas
3. Configurar sua identidade no git
4. Criar uma chave SSH e cadastrá-la no GitHub
5. Criar o repositório vazio no GitHub
6. Preparar o projeto (trocar `OWNER`, rodar os testes)
7. Primeiro commit e primeiro push
8. Configurar a página do repositório
9. Criar a primeira versão (tag + release)
10. Rotina do dia a dia
11. (Opcional) Testes automáticos com GitHub Actions
12. Problemas comuns

---

## 1. Instalar as ferramentas

```sh
sudo pacman -S git openssh github-cli     # Artix / Arch
# Debian/Ubuntu: sudo apt install git openssh-client gh
```

O `github-cli` (comando `gh`) é opcional: ele automatiza login, criação do repositório e releases.
O guia mostra o caminho manual (site) e, quando existe, o atalho com `gh`.

Confira:

```sh
git --version
ssh -V
```

## 2. Criar a conta

1. Acesse <https://github.com/signup> e crie a conta. O **nome de usuário** vira parte do endereço
   do projeto (`github.com/SEU-USUARIO/JobInTerminal`), então escolha com calma.
2. Ative a verificação em duas etapas: *Settings → Password and authentication → Two-factor authentication*.
   Guarde os códigos de recuperação num lugar seguro.
3. Privacidade do e-mail: em *Settings → Emails*, marque **Keep my email addresses private** e
   **Block command line pushes that expose my email**. Anote o e-mail que termina em
   `@users.noreply.github.com`, você vai usá-lo no passo 3 para não expor o seu e-mail real nos commits.

## 3. Configurar sua identidade no git

Isto aparece em todo commit que você fizer:

```sh
git config --global user.name  "Seu Nome"
git config --global user.email "ID+SEU-USUARIO@users.noreply.github.com"   # o e-mail noreply do passo 2
git config --global init.defaultBranch main
git config --global pull.rebase true
```

Confira com `git config --global --list`.

## 4. Chave SSH

A chave SSH permite enviar código sem digitar senha toda hora.

```sh
ssh-keygen -t ed25519 -C "seu-email-ou-noreply"
```

Aceite o caminho padrão (`~/.ssh/id_ed25519`) e **defina uma senha** para a chave (passphrase).

Carregue a chave no agente SSH da sessão atual:

```sh
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
```

> Sem systemd isso não inicia sozinho: ou rode os dois comandos acima quando for dar push, ou
> coloque-os no seu `~/.bashrc` / `~/.zshrc` (ou no script de autostart da sua sessão gráfica).

Copie a chave **pública** (o arquivo que termina em `.pub`):

```sh
cat ~/.ssh/id_ed25519.pub
```

No GitHub: *Settings → SSH and GPG keys → New SSH key*. Dê um título (ex.: `artix-desktop`),
cole o conteúdo e salve. Nunca compartilhe o arquivo sem `.pub`: ele é a sua chave privada.

Teste:

```sh
ssh -T git@github.com
```

Na primeira vez ele pergunta se confia no host: confira se a impressão digital bate com a
publicada em <https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints>
e responda `yes`. A resposta esperada é `Hi SEU-USUARIO! You've successfully authenticated...`.

**Atalho com `gh`** (alternativa à chave manual): `gh auth login` e siga o assistente; ele cuida da autenticação (via HTTPS ou SSH).

## 5. Criar o repositório vazio

No site: botão **+ → New repository**.

| Campo | Valor |
| --- | --- |
| Repository name | `JobInTerminal` |
| Description | `Minimal terminal UI to search jobs, rank them by your stacks and track applications` |
| Public / Private | **Public** (para o AUR e o npm depois) |
| Add a README file | **desmarcado** (o projeto já tem) |
| Add .gitignore | **None** (já tem) |
| Choose a license | **None** (já tem a MIT no arquivo `LICENSE`) |

Marcar README/licença/gitignore aqui cria um commit no GitHub que não existe no seu computador e
atrapalha o primeiro push. Deixe tudo desmarcado.

**Atalho com `gh`**, depois do passo 7 (dentro da pasta do projeto): `gh repo create JobInTerminal --public --source=. --remote=origin --push`.

## 6. Preparar o projeto

Descompacte o pacote e entre na pasta:

```sh
tar xzf JobInTerminal-v0.2.0.tar.gz
cd JobInTerminal
```

**Troque o marcador `OWNER` pelo seu usuário do GitHub.** Ele aparece no `README.md`, no `package.json` e em
`src/util/http.js` (o User-Agent das requisições):

```sh
grep -rn OWNER --exclude-dir=.git .                      # veja onde está
sed -i 's/OWNER/SEU-USUARIO/g' README.md package.json src/util/http.js
grep -rn OWNER --exclude-dir=.git .                      # só deve sobrar a nota no ROADMAP.md
```

Rode os testes e uma olhada rápida no programa:

```sh
npm test
node bin/jit.js
```

Revise o `LICENSE`: a linha `Copyright (c) 2026 JobInTerminal contributors` pode virar `Copyright (c) 2026 Seu Nome`.

**Nunca coloque no repositório:** chaves de API (Adzuna etc.), senhas, tokens. Suas chaves ficam em
`~/.config/jobinterminal/config.json`, fora da pasta do projeto, então não vão por engano. Se um dia
copiar esse arquivo para dentro do projeto, **não o envie**.

## 7. Primeiro commit e push

Dentro da pasta do projeto:

```sh
git init -b main
git add .
git status            # revise a lista: não deve aparecer node_modules, .tar.gz, .zip nem arquivos seus
git commit -m "Initial commit: JobInTerminal v0.2.0"
git remote add origin git@github.com:SEU-USUARIO/JobInTerminal.git
git push -u origin main
```

Se pedir a passphrase da chave, digite. Atualize a página do repositório no GitHub: os arquivos devem
aparecer e o `README.md` é exibido na página inicial.

Se você prefere HTTPS em vez de SSH: troque a URL por `https://github.com/SEU-USUARIO/JobInTerminal.git` e use `gh auth login`
(o GitHub não aceita mais a senha da conta no `git push`; é preciso token ou `gh`).

## 8. Configurar a página do repositório

No site, na página do projeto:

- **About** (engrenagem à direita): preencha a descrição, o site (opcional) e os **topics**:
  `tui`, `terminal`, `cli`, `jobs`, `job-search`, `nodejs`, `career`
- **Settings → General → Features**: deixe *Issues* ligado (é onde chegam os relatos de bug)
- **Settings → Branches → Add branch ruleset** (opcional, para quando houver colaboradores):
  proteger a `main` exigindo Pull Request
- Confira que o GitHub reconheceu a licença: ela aparece como *MIT license* na lateral

## 9. Primeira versão (tag e release)

Versões usam [SemVer](https://semver.org/lang/pt-BR/): `v0.2.0`. O número precisa bater com o `version` do `package.json`.

```sh
git tag -a v0.2.0 -m "JobInTerminal 0.2.0"
git push origin v0.2.0
```

Depois, no site: *Releases → Draft a new release* → escolha a tag `v0.2.0` → **Generate release notes** →
*Publish release*. Com `gh`: `gh release create v0.2.0 --generate-notes`.

A tag é o que o AUR (pacote estável) e o npm vão usar mais tarde (Parte 4 do `ROADMAP.md`).

## 10. Rotina do dia a dia

Para cada mudança (uma feature, um conserto, uma parte do ROADMAP):

```sh
git switch -c feat/nome-curto          # cria uma branch
# ...edite, teste com `npm test`...
git add -A
git commit -m "Adiciona filtro por país"
git push -u origin feat/nome-curto
```

No GitHub aparece um botão **Compare & pull request**. Abra o PR, confira o diff, faça o merge e depois:

```sh
git switch main
git pull
git branch -d feat/nome-curto
```

Dicas:

- Commits pequenos e com mensagem que diga **o que mudou** (`Corrige corte do título no tracker`)
- Ao terminar um item do `ROADMAP.md`, marque `[x]` e inclua isso no mesmo commit
- Nova versão: suba o `version` no `package.json`, faça commit, crie a tag (`vX.Y.Z`) e a release
- Desfazer o último commit ainda não enviado: `git reset --soft HEAD~1`
- Ver o que mudou: `git diff` (não enviado) e `git log --oneline` (histórico)

## 11. (Opcional) Testes automáticos com GitHub Actions

A cada push, o GitHub roda `npm test` em Linux e Windows. Crie o arquivo `.github/workflows/ci.yml`:

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
        node: [20, 22]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node }}
      - run: npm test
```

```sh
mkdir -p .github/workflows
# crie o arquivo acima, depois:
git add .github && git commit -m "Add CI" && git push
```

Veja o resultado na aba **Actions**. Este workflow é um ponto de partida e **ainda não foi executado de verdade**:
se o job do Windows falhar, isso é informação útil, porque o JIT ainda não foi testado lá. Anote o erro no
`ROADMAP.md` (ou abra uma Issue) e ajuste o código ou os testes.

## 12. Problemas comuns

| Sintoma | Causa e solução |
| --- | --- |
| `Permission denied (publickey)` | A chave não está no agente ou não foi cadastrada. Rode `ssh-add -l`; se vazio, `ssh-add ~/.ssh/id_ed25519`. Confirme a chave pública em *Settings → SSH keys* e teste `ssh -T git@github.com` |
| `remote: Repository not found` | Usuário ou nome do repositório errado na URL. Veja com `git remote -v` e corrija com `git remote set-url origin git@github.com:SEU-USUARIO/JobInTerminal.git` |
| `! [rejected] main -> main (fetch first)` ou `non-fast-forward` | O repositório foi criado com README/licença. Opção simples: apague o repositório no site (*Settings → Danger zone*) e crie vazio; ou `git pull --rebase origin main --allow-unrelated-histories` e tente o push de novo |
| `GH007: Your push would publish a private email address` | Você ligou o bloqueio do passo 2 mas o git usa seu e-mail real. Use o e-mail `noreply` (passo 3) e corrija o último commit com `git commit --amend --reset-author --no-edit` |
| `fatal: not a git repository` | Você não está dentro da pasta do projeto, ou falta o `git init` |
| Subiu um arquivo que não devia (chave, senha) | **Revogue/troque a chave imediatamente** (apagar o arquivo depois não resolve: ele fica no histórico). Só então limpe o histórico |
| `npm test` falha | Confira `node --version` (precisa ser 20 ou mais) |
| `git push` pede usuário e senha por HTTPS | O GitHub não aceita senha. Use SSH (passo 4) ou `gh auth login` |

## Próximos passos

Com o repositório publicado:

1. Troque também o `OWNER` do `PKGBUILD` quando ele existir (Parte 4 do `ROADMAP.md`)
2. Monte o `PKGBUILD` do `jobinterminal-git`, teste com `makepkg -si` no Artix e só então publique no AUR
3. Publique no npm (`npm publish`) depois de conferir se o nome `jobinterminal` está livre: `npm view jobinterminal`
