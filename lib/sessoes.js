// Quais conversas estão abertas agora, quais estavam abertas antes, e como reabrir.
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

function pidsDoClaude() {
  return new Promise((ok) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq claude.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (e, out) => {
      ok(new Set(e ? [] : [...out.matchAll(/^"[^"]+","(\d+)"/gm)].map((m) => Number(m[1]))));
    });
  });
}

// Separa os registros do Claude Code em abertas (processo vivo) e interrompidas (PC desligou no meio).
function separar(registros, pids) {
  const abertas = new Set(), interrompidas = new Set();
  for (const r of registros) if (r.sessionId) (pids.has(r.pid) ? abertas : interrompidas).add(r.sessionId);
  for (const id of abertas) interrompidas.delete(id);
  return { abertas, interrompidas };
}

async function lerSessoes(dir) {
  const registros = [];
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      try { registros.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch { /* sendo gravado */ }
    }
  } catch { /* pasta ainda não existe */ }
  return separar(registros, await pidsDoClaude());
}

const MIN = 60e3, DIA = 24 * 60 * MIN;

// vistas: { id: últimaVezAberta }, ultimoRegistro: última vez que o app olhou, na execução anterior.
function sugerirRetomada({ conversas, abertas, interrompidas, vistas = {}, ultimoRegistro = 0 }) {
  const livres = conversas.filter((c) => !abertas.has(c.id));
  const certas = livres.filter((c) => interrompidas.has(c.id) || (vistas[c.id] && ultimoRegistro - vistas[c.id] < 10 * MIN));
  const recente = Math.max(0, ...livres.map((c) => c.mtime));
  const marcadas = new Set(certas.map((c) => c.id));
  return livres
    .filter((c) => marcadas.has(c.id) || recente - c.mtime < DIA)
    .sort((a, b) => b.mtime - a.mtime)
    .map((c) => ({ id: c.id, marcada: marcadas.has(c.id) }));
}

function argumentosWt(abas) {
  const args = ['-w', 'conversas-claude'];
  abas.forEach((a, i) => {
    if (i) args.push(';');
    const titulo = a.titulo.replace(/[;"\r\n%&|<>^]/g, ' ').slice(0, 60).trim() || 'Claude';
    args.push('new-tab', '-p', 'Windows PowerShell', '--title', titulo, '-d', a.pasta, 'powershell.exe', '-NoLogo', '-NoExit', '-Command', a.claude);
    if (a.id) args.push('--resume', a.id);
  });
  return args;
}

function abrirTerminal(abas) {
  // Sem as variáveis do Claude Code, para a conversa nova não achar que está dentro de outra.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ELECTRON)/i.test(k)));
  return new Promise((ok, erro) => {
    const p = spawn('wt.exe', argumentosWt(abas), { env, detached: true, stdio: 'ignore' });
    p.once('error', erro);
    p.once('spawn', () => { p.unref(); ok(); });
  });
}

module.exports = { lerSessoes, separar, sugerirRetomada, argumentosWt, abrirTerminal };
