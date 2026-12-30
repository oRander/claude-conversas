const { app, BrowserWindow, dialog, ipcMain, Tray, Menu, nativeImage, nativeTheme, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Indice, listarProjetos, descobrirProjeto, fazerBackup } = require('./lib/conversas');
const { lerSessoes, sugerirRetomada, abrirTerminal } = require('./lib/sessoes');

const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const ORIGEM = path.join(CLAUDE, 'projects');
// Instalado pelo .exe, a pasta do programa é trocada a cada versão: os dados ficam fora dela.
const DADOS = process.env.CONVERSAS_DADOS ||
  (app.isPackaged ? path.join(app.getPath('appData'), 'Conversas do Claude') : path.join(__dirname, 'dados'));
const BACKUP = path.join(DADOS, 'backup');
const ICONE = path.join(__dirname, 'ui', 'icone.png');
const escondido = process.argv.includes('--escondido');

fs.mkdirSync(BACKUP, { recursive: true });
app.setPath('userData', path.join(DADOS, 'electron'));
// É também o nome no registro de início do Windows; o teste usa outro para não mexer no de verdade.
app.setAppUserModelId(process.env.CONVERSAS_FOTO ? 'claude-conversas-teste' : 'rander.claude-conversas');

const lerJson = (f, padrao) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return padrao; } };
const gravarJson = (f, v) => { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2)); fs.renameSync(f + '.tmp', f); };
const ARQ_CONFIG = path.join(DADOS, 'config.json');
const ARQ_VISTAS = path.join(DADOS, 'abertas.json');

const config = { projetoManual: {}, titulos: {}, fixadas: {}, arquivadas: {}, raiz: null, tema: 'system', fonte: 14, ...lerJson(ARQ_CONFIG, {}) };
nativeTheme.themeSource = config.tema; // muda também a barra de título
const anterior = lerJson(ARQ_VISTAS, { vistas: {}, ultimoRegistro: 0 }); // como estava antes de ligar
const raiz = () => process.env.CONVERSAS_RAIZ || config.raiz || (fs.existsSync('D:\\Projetos') ? 'D:\\Projetos' : os.homedir());
const tituloDe = (c) => config.titulos[c.id] || c.titulo || (c.mensagens.find((m) => m.de === 'eu')?.texto || 'Sem título').slice(0, 70);
const vistas = { ...anterior.vistas };
const indice = new Indice({ origem: ORIGEM, backup: BACKUP, cache: path.join(DADOS, 'indice.json') });
let sessoes = { abertas: new Set(), interrompidas: new Set() };
let janela, bandeja, saindo = false, ultimoBackup = null, pronto = null;

const claudeExe = () => {
  const p = path.join(os.homedir(), '.local', 'bin', 'claude.exe');
  return fs.existsSync(p) && !p.includes(' ') ? p : 'claude';
};
const iniciaComWindows = () => app.getLoginItemSettings(opcoesLogin()).openAtLogin;
const opcoesLogin = () => ({
  path: process.execPath,
  args: app.isPackaged ? ['--escondido'] : [__dirname, '--escondido'],
});

async function olharAbertas() {
  sessoes = await lerSessoes(path.join(CLAUDE, 'sessions'));
  const agora = Date.now();
  for (const id of sessoes.abertas) vistas[id] = agora;
  for (const id of Object.keys(vistas)) if (agora - vistas[id] > 30 * 864e5) delete vistas[id];
  gravarJson(ARQ_VISTAS, { vistas, ultimoRegistro: agora });
}

async function atualizar() {
  await olharAbertas();
  await indice.atualizar();
}

async function copiar() {
  try { await fazerBackup(ORIGEM, BACKUP); ultimoBackup = Date.now(); }
  catch (e) { console.error('Backup:', e.message); }
}

function estado() {
  const projetos = listarProjetos(raiz());
  const nomes = [...projetos.keys()];
  const conversas = [...indice.itens.values()].filter((c) => c.mensagens.length).map((c) => {
    const manual = config.projetoManual[c.id];
    const minhas = c.mensagens.filter((m) => m.de === 'eu');
    return {
      id: c.id,
      titulo: tituloDe(c),
      fixada: !!config.fixadas[c.id],
      arquivada: !!config.arquivadas[c.id],
      contexto: c.contexto,
      projeto: manual !== undefined ? manual : descobrirProjeto(c, nomes),
      ultima: (minhas.at(-1)?.texto || '').replace(/\s+/g, ' ').slice(0, 160),
      fim: c.fim || new Date(c.mtime).toISOString(),
      mtime: Date.parse(c.fim) || c.mtime,
      total: c.mensagens.length,
      aberta: sessoes.abertas.has(c.id),
      soBackup: c.soBackup,
    };
  }).sort((a, b) => b.mtime - a.mtime);
  return {
    conversas,
    projetos: nomes.sort((a, b) => a.localeCompare(b, 'pt-BR')),
    retomar: sugerirRetomada({ conversas: conversas.filter((c) => !c.arquivada), ...sessoes, ...anterior }),
    raiz: raiz(),
    ultimoBackup,
    iniciaComWindows: iniciaComWindows(),
  };
}

function prepararAba(id) {
  const c = indice.itens.get(id);
  if (!c) throw new Error('Não encontrei essa conversa.');
  if (sessoes.abertas.has(id)) throw new Error(`"${tituloDe(c)}" já está aberta em outro terminal.`);
  if (c.soBackup) { // o Claude Code apagou: devolve do backup
    const destino = path.join(ORIGEM, c.dir, `${id}.jsonl`);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(c.arquivo, destino, fs.constants.COPYFILE_EXCL);
  }
  if (!c.pasta || !fs.existsSync(c.pasta)) throw new Error(`A pasta onde a conversa começou não existe mais: ${c.pasta}`);
  return { id, titulo: tituloDe(c), pasta: c.pasta, claude: claudeExe() };
}

const acoes = {
  estado: async () => { await (pronto ??= atualizar()); return estado(); },
  atualizar: async () => { await atualizar(); return estado(); },
  buscar: (termo) => indice.buscar(String(termo), config.titulos),
  ler: (id) => indice.itens.get(id)?.mensagens || [],
  continuar: async (ids) => {
    await olharAbertas();
    await abrirTerminal(ids.map(prepararAba));
    if (ids.some((id) => config.arquivadas[id])) { // voltou a usar: sai do arquivo
      for (const id of ids) delete config.arquivadas[id];
      gravarJson(ARQ_CONFIG, config);
    }
  },
  marcar: (id, { titulo, fixada, arquivada } = {}) => {
    if (!indice.itens.has(id)) throw new Error('Não encontrei essa conversa.');
    const por = (onde, valor) => { if (valor) onde[id] = valor; else delete onde[id]; };
    if (typeof titulo === 'string') por(config.titulos, titulo.trim().slice(0, 120)); // vazio volta ao automático
    if (typeof fixada === 'boolean') por(config.fixadas, fixada);
    if (typeof arquivada === 'boolean') { por(config.arquivadas, arquivada); if (arquivada) delete config.fixadas[id]; }
    gravarJson(ARQ_CONFIG, config);
    return estado();
  },
  abrirLink: async (url) => { if (/^https?:\/\//i.test(String(url))) await shell.openExternal(String(url)); },
  escolherRaiz: async () => {
    const r = await dialog.showOpenDialog(janela, { title: 'Pasta onde ficam seus projetos', defaultPath: raiz(), properties: ['openDirectory'] });
    if (!r.canceled) { config.raiz = r.filePaths[0]; gravarJson(ARQ_CONFIG, config); }
    return estado();
  },
  novaConversa: async (projeto) => {
    const pasta = listarProjetos(raiz()).get(projeto);
    if (!pasta) throw new Error('Pasta do projeto não encontrada.');
    await abrirTerminal([{ titulo: projeto, pasta, claude: claudeExe() }]);
  },
  abrirPasta: async (projeto) => {
    const pasta = listarProjetos(raiz()).get(projeto);
    if (pasta) await shell.openPath(pasta);
  },
  definirProjeto: (id, projeto) => { config.projetoManual[id] = projeto || null; gravarJson(ARQ_CONFIG, config); return estado(); },
  aparencia: ({ escuro, fonte } = {}) => {
    if (typeof escuro === 'boolean') nativeTheme.themeSource = config.tema = escuro ? 'dark' : 'light';
    if (Number.isFinite(fonte)) config.fonte = Math.min(24, Math.max(12, Math.round(fonte)));
    if (escuro !== undefined || fonte !== undefined) gravarJson(ARQ_CONFIG, config);
    return { escuro: nativeTheme.shouldUseDarkColors, fonte: config.fonte };
  },
  iniciarComWindows: (ligar) => {
    app.setLoginItemSettings({ ...opcoesLogin(), openAtLogin: !!ligar });
    ligar ? criarBandeja() : (bandeja?.destroy(), bandeja = null);
    return iniciaComWindows();
  },
};
ipcMain.handle('acao', async (_e, nome, ...args) => {
  if (!Object.hasOwn(acoes, nome)) return { erro: 'Ação desconhecida.' };
  try { return { valor: await acoes[nome](...args) }; } catch (e) { return { erro: e.message }; }
});

function criarBandeja() {
  if (bandeja) return;
  bandeja = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 16, height: 16 }));
  bandeja.setToolTip('Conversas do Claude');
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: mostrar },
    { label: 'Sair', click: () => { saindo = true; app.quit(); } },
  ]));
  bandeja.on('click', mostrar);
}

function mostrar() {
  if (!janela) return criarJanela(true);
  if (janela.isMinimized()) janela.restore();
  janela.show(); janela.focus();
}

function criarJanela(visivel) {
  janela = new BrowserWindow({
    width: 1280, height: 800, minWidth: 860, minHeight: 560, show: false, icon: ICONE,
    title: 'Conversas do Claude', autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141918' : '#eef1f0',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  janela.removeMenu();
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  janela.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (visivel) janela.once('ready-to-show', () => janela.show());
  janela.on('close', (e) => { if (bandeja && !saindo) { e.preventDefault(); janela.hide(); } });
  janela.on('closed', () => { janela = null; });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', mostrar);
  app.on('before-quit', () => { saindo = true; });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    if (iniciaComWindows()) criarBandeja();
    criarJanela(!escondido);
    await (pronto ??= atualizar());
    setInterval(() => olharAbertas().catch(console.error), 30e3);
    setInterval(copiar, 15 * 60e3);
    if (!process.env.CONVERSAS_FOTO) await copiar();
    janela?.webContents.send('mudou');
    if (process.env.CONVERSAS_FOTO) require('./ferramentas/foto')(janela);
  });
}
