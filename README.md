# Conversas do Claude

App para Windows que encontra, lê e reabre suas conversas do [Claude Code](https://claude.com/claude-code), separadas por projeto.

Quem usa o Claude Code em vários terminais conhece o problema: você desliga o PC e, no dia seguinte, precisa descobrir qual conversa era de qual projeto. Aqui elas aparecem organizadas, e um clique abre de novo a que você quer.

![Lista de conversas por projeto, com o histórico aberto ao lado](docs/claro.png)

## O que ele faz

- **Separa por projeto.** Descobre o projeto pelos arquivos usados na conversa, mesmo que o terminal tenha sido aberto em outra pasta. Dá para corrigir na mão.
- **Continua uma conversa.** Abre uma aba do PowerShell com o Claude naquela conversa.
- **Retoma de onde você parou.** Reabre várias conversas de uma vez, uma por aba.
- **Busca em tudo.** Procura no texto de todas as conversas, com ou sem acento.
- **Faz backup.** Copia as conversas a cada 15 minutos enquanto está aberto. O que o Claude Code apagar continua na cópia.
- **Modo escuro e tamanho da letra.** `Ctrl +`, `Ctrl −` e `Ctrl 0` também funcionam.

![O mesmo app no modo escuro](docs/escuro.png)

## Como instalar

Você precisa do Windows, com [Node.js](https://nodejs.org), [Windows Terminal](https://aka.ms/terminal) e Claude Code instalados. O app foi testado no Windows 11 com Node 26.

```powershell
git clone https://github.com/oRander/claude-conversas.git
cd claude-conversas
npm install
node node_modules/electron/install.js
npm start
```

### Onde ficam seus projetos

O app procura projetos em `D:\Projetos` e nas pastas da raiz do mesmo disco. Para usar outra pasta, defina a variável antes de abrir:

```powershell
$env:CONVERSAS_RAIZ = "C:\meus-projetos"
npm start
```

| Variável | Para que serve | Padrão |
|---|---|---|
| `CONVERSAS_RAIZ` | Pasta onde ficam os projetos | `D:\Projetos` |
| `CONVERSAS_DADOS` | Onde guardar backup, índice e configuração | `dados`, dentro do app |
| `CLAUDE_CONFIG_DIR` | Pasta do Claude Code | `.claude`, na pasta do usuário |

## Privacidade

O app não envia suas conversas para a internet. Ele só lê os arquivos que o Claude Code já grava no seu PC.

O backup fica na pasta `dados/`, **sem criptografia**. Conversas podem conter senhas e tokens, então não compartilhe essa pasta. Ela já está no `.gitignore`.

As imagens acima usam conversas inventadas.

## Dica: guarde as conversas por mais tempo

Por padrão, o Claude Code apaga conversas com mais de 30 dias. Para guardar por um ano, adicione ao `settings.json` da pasta `.claude`:

```json
{ "cleanupPeriodDays": 365 }
```

## Como funciona

| Arquivo | Papel |
|---|---|
| `main.js` | Janela, ícone perto do relógio e ações do app |
| `lib/conversas.js` | Leitura das conversas, descoberta do projeto, busca e backup |
| `lib/sessoes.js` | Conversas abertas agora e abertura do terminal |
| `ui/` | Interface em HTML, CSS e JavaScript, sem framework |

Rode os testes com `npm test`.

O Electron está fixado na versão 44.13.3 porque a 45.8.2 fechava sozinha no Windows em que o app foi testado.

---

Projeto independente, sem vínculo com a Anthropic.
