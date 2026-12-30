# Conversas do Claude

App para Windows que encontra, lê e reabre suas conversas do [Claude Code](https://claude.com/claude-code), separadas por projeto.

Quem usa o Claude Code em vários terminais conhece o problema: você desliga o PC e, no dia seguinte, precisa descobrir qual conversa era de qual projeto. Aqui elas aparecem organizadas, e um clique abre de novo a que você quer.

![Lista de conversas por projeto, com o histórico aberto ao lado](docs/claro.png)

## O que ele faz

- **Separa por projeto.** Descobre o projeto pelos arquivos usados na conversa, mesmo que o terminal tenha sido aberto em outra pasta. Dá para corrigir na mão.
- **Continua uma conversa.** Abre uma aba do PowerShell com o Claude naquela conversa.
- **Retoma de onde você parou.** Reabre várias conversas de uma vez, uma por aba.
- **Busca em tudo.** Procura no texto de todas as conversas, com ou sem acento, e leva direto ao trecho, com a palavra destacada.
- **Organiza.** Fixe as conversas importantes, renomeie e arquive o que não quer ver na lista. Nada é apagado.
- **Avisa quando a conversa é longa.** Mostra o tamanho em tokens antes de reabrir, para você poupar seu limite.
- **Faz backup.** Copia as conversas a cada 15 minutos enquanto está aberto. O que o Claude Code apagar continua na cópia.
- **Modo escuro e tamanho da letra.** `Ctrl +`, `Ctrl −` e `Ctrl 0` também funcionam.

![O mesmo app no modo escuro](docs/escuro.png)

## Como instalar

### Pelo instalador

Baixe o `.exe` na [página da última versão](https://github.com/oRander/claude-conversas/releases/latest) e abra. A instalação leva cerca de um minuto. Você também precisa do [Windows Terminal](https://aka.ms/terminal) e do Claude Code.

O instalador não tem assinatura digital, então o Windows pode mostrar o aviso "O Windows protegeu o computador". Para continuar, clique em **Mais informações** e em **Executar assim mesmo**. Se preferir, use o app pelo código, abaixo.

### Pelo código

Você precisa do Windows, com [Node.js](https://nodejs.org), [Windows Terminal](https://aka.ms/terminal) e Claude Code instalados. O app foi testado no Windows 11 com Node 26.

```powershell
git clone https://github.com/oRander/claude-conversas.git
cd claude-conversas
npm install
node node_modules/electron/install.js
npm start
```

### Gerar um instalador

```powershell
npm run instalador
```

O `.exe` sai na pasta `dist/`. Ele não tem assinatura digital, então o Windows pode mostrar um aviso ao abrir.

### Onde ficam seus projetos

Clique em **Pasta dos projetos**, no rodapé, e escolha a sua. O padrão é `D:\Projetos`; se ela não existir, é a sua pasta de usuário.

Se preferir, use variáveis de ambiente:

| Variável | Para que serve | Padrão |
|---|---|---|
| `CONVERSAS_RAIZ` | Pasta onde ficam os projetos | A escolhida no app |
| `CONVERSAS_DADOS` | Onde guardar backup, índice e configuração | `dados`, dentro do app; pelo instalador, `%APPDATA%\Conversas do Claude` |
| `CLAUDE_CONFIG_DIR` | Pasta do Claude Code | `.claude`, na pasta do usuário |

## Privacidade

O app não envia suas conversas para a internet. Ele só lê os arquivos que o Claude Code já grava no seu PC.

O backup fica na pasta de dados do app, **sem criptografia**. Conversas podem conter senhas e tokens, então não compartilhe essa pasta. A `dados/` já está no `.gitignore`.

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
