// Leitura das conversas (.jsonl) que o Claude Code grava em ~/.claude/projects.
const fs = require('fs');
const path = require('path');

const VERSAO_CACHE = 2;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const IGNORAR_NO_DISCO = /^(\$|\.|system volume information|projetos$|windows|program|recovery|users$|usuarios$|perflogs|msocache|intel$|onedrivetemp)/i;

const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const codificarPasta = (p) => p.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();

function subpastas(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch { return []; }
}

// Projetos conhecidos: D:\Projetos\* e as pastas soltas na raiz do disco (ex.: D:\meu-app).
function listarProjetos(raiz) {
  const mapa = new Map();
  const disco = path.dirname(raiz);
  // Só olha ao lado se a pasta estiver na raiz do disco; senão entrariam Downloads, Imagens etc.
  if (path.dirname(disco) === disco) for (const n of subpastas(disco)) if (!IGNORAR_NO_DISCO.test(n)) mapa.set(n, path.join(disco, n));
  for (const n of subpastas(raiz)) if (!n.startsWith('.')) mapa.set(n, path.join(raiz, n));
  return mapa;
}

function limparTexto(t) {
  return t
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<\/?pasted_content[^>]*>/g, '')
    .trim();
}

const ehInterno = (t) => /^<(command-|local-command|task-notification|bash-|user-prompt)/.test(t) || /^\[Request interrupted/.test(t);

function textosDe(content) {
  if (typeof content === 'string') return [content];
  if (!Array.isArray(content)) return [];
  return content.filter((b) => b.type === 'text' && b.text).map((b) => b.text);
}

// Extrai de uma conversa só o que interessa: título, pasta, mensagens e caminhos usados.
function lerConversa(arquivo) {
  const pastaCodificada = path.basename(path.dirname(arquivo)).toLowerCase();
  const r = { titulo: null, pasta: null, mensagens: [], caminhos: {}, contexto: 0, inicio: null, fim: null };
  let tituloManual = null, primeiraPasta = null;
  const anotar = (s) => {
    for (const seg of s.split(/[\\/"'`\s;:,()]+/)) {
      if (seg.length > 1 && seg.length < 60) r.caminhos[seg.toLowerCase()] = (r.caminhos[seg.toLowerCase()] || 0) + 1;
    }
  };
  const visitar = (v) => {
    if (typeof v === 'string') { for (const m of v.matchAll(/(?:[a-z]:|~|\/)[^\s"'`<>|]*/gi)) anotar(m[0]); }
    else if (v && typeof v === 'object') Object.values(v).forEach(visitar);
  };

  for (const linha of fs.readFileSync(arquivo, 'utf8').split('\n')) {
    if (!linha) continue;
    let o;
    try { o = JSON.parse(linha); } catch { continue; } // última linha pode estar pela metade
    if (o.customTitle) tituloManual = o.customTitle;
    if (o.aiTitle) r.titulo = o.aiTitle;
    if (o.isSidechain) continue;
    if (o.cwd) {
      primeiraPasta ??= o.cwd;
      if (!r.pasta && codificarPasta(o.cwd) === pastaCodificada) r.pasta = o.cwd;
    }
    if ((o.type !== 'user' && o.type !== 'assistant') || !o.message) continue;
    if (o.timestamp) { r.inicio ??= o.timestamp; r.fim = o.timestamp; }
    const u = o.type === 'assistant' && o.message.usage;
    if (u) { // tamanho da conversa na última resposta: é o que será relido ao reabrir
      const n = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0);
      if (n) r.contexto = n;
    }
    if (o.type === 'assistant' && Array.isArray(o.message.content)) {
      for (const b of o.message.content) if (b.type === 'tool_use') visitar(b.input);
    }
    if (o.isMeta || o.toolUseResult || o.isCompactSummary) continue;
    const texto = textosDe(o.message.content).map(limparTexto).filter((t) => t && !ehInterno(t)).join('\n\n');
    if (!texto) continue;
    if (o.type === 'user') visitar(texto);
    const de = o.type === 'user' ? 'eu' : 'claude';
    const ultima = r.mensagens[r.mensagens.length - 1];
    if (de === 'claude' && ultima && ultima.de === de) ultima.texto += '\n\n' + texto;
    else r.mensagens.push({ de, texto, em: o.timestamp || null });
  }
  r.titulo = tituloManual || r.titulo;
  r.pasta ??= primeiraPasta;
  return r;
}

// O projeto é o mais citado nos caminhos usados; se nenhum pesar, procura o nome no título.
function descobrirProjeto(conv, nomes) {
  let melhor = null, pontos = 2;
  for (const n of nomes) {
    const c = conv.caminhos[n.toLowerCase()] || 0;
    if (c > pontos) { melhor = n; pontos = c; }
  }
  if (melhor) return melhor;
  const alvo = ' ' + semAcento(`${conv.titulo || ''}`).replace(/[^a-z0-9]+/g, ' ') + ' ';
  for (const n of nomes) if (alvo.includes(' ' + semAcento(n).replace(/[^a-z0-9]+/g, ' ') + ' ')) return n;
  return null;
}

function arquivosDe(raiz) {
  const lista = [];
  for (const dir of subpastas(raiz)) {
    for (const f of fs.readdirSync(path.join(raiz, dir))) {
      const id = f.slice(0, -6);
      if (f.endsWith('.jsonl') && UUID.test(id)) lista.push({ id, dir, arquivo: path.join(raiz, dir, f) });
    }
  }
  return lista;
}

class Indice {
  constructor({ origem, backup, cache }) {
    Object.assign(this, { origem, backup, cache });
    this.itens = new Map();
    try {
      const c = JSON.parse(fs.readFileSync(cache, 'utf8'));
      if (c.versao === VERSAO_CACHE) this.itens = new Map(c.itens);
    } catch { /* sem cache: lê tudo de novo */ }
  }

  async atualizar() {
    const achados = new Map();
    for (const a of arquivosDe(this.backup)) achados.set(a.id, { ...a, soBackup: true });
    for (const a of arquivosDe(this.origem)) achados.set(a.id, { ...a, soBackup: false });
    let mudou = false;
    for (const id of [...this.itens.keys()]) if (!achados.has(id)) { this.itens.delete(id); mudou = true; }
    for (const [id, a] of achados) {
      let st;
      try { st = fs.statSync(a.arquivo); } catch { continue; }
      const velho = this.itens.get(id);
      const marca = `${st.size}:${Math.round(st.mtimeMs)}`;
      if (velho && velho.marca === marca) {
        if (velho.arquivo !== a.arquivo) { Object.assign(velho, a); mudou = true; }
        continue;
      }
      try {
        this.itens.set(id, { ...a, marca, mtime: st.mtimeMs, ...lerConversa(a.arquivo) });
        mudou = true;
      } catch (e) { console.error('Não consegui ler', a.arquivo, e.message); }
      await new Promise(setImmediate); // deixa a janela respirar entre arquivos grandes
    }
    if (mudou) {
      fs.mkdirSync(path.dirname(this.cache), { recursive: true });
      fs.writeFileSync(this.cache + '.tmp', JSON.stringify({ versao: VERSAO_CACHE, itens: [...this.itens] }));
      fs.renameSync(this.cache + '.tmp', this.cache);
    }
    return mudou;
  }

  // Devolve, por conversa, o trecho e a posição da última mensagem que tem todas as palavras.
  buscar(termo, titulos = {}) {
    const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
    const res = {};
    if (!palavras.length) return res;
    for (const [id, c] of this.itens) {
      const titulo = semAcento(`${titulos[id] || ''} ${c.titulo || ''}`);
      for (let n = c.mensagens.length - 1; n >= 0; n--) {
        const m = c.mensagens[n];
        const t = semAcento(m.texto);
        if (palavras.every((p) => t.includes(p))) {
          const i = Math.max(0, t.indexOf(palavras[0]) - 50);
          res[id] = { trecho: (i ? '…' : '') + m.texto.slice(i, i + 170).replace(/\s+/g, ' '), mensagem: n };
          break;
        }
      }
      if (!(id in res) && palavras.every((p) => titulo.includes(p))) res[id] = { trecho: '', mensagem: null };
    }
    return res;
  }
}

// Cópia incremental. Nunca apaga nada do backup; se um arquivo encolheu, guarda a versão antiga.
async function fazerBackup(origem, destino) {
  let copiados = 0;
  const andar = async (de, para) => {
    for (const e of fs.readdirSync(de, { withFileTypes: true })) {
      const a = path.join(de, e.name), b = path.join(para, e.name);
      if (e.isDirectory()) { await andar(a, b); continue; }
      if (!e.isFile()) continue;
      try {
        const sa = fs.statSync(a);
        const sb = fs.existsSync(b) ? fs.statSync(b) : null;
        if (sb && sb.size === sa.size && Math.abs(sb.mtimeMs - sa.mtimeMs) < 2000) continue;
        if (sb && e.name.endsWith('.jsonl') && sa.size < sb.size) fs.renameSync(b, `${b}.${Date.now()}.antigo`);
        fs.mkdirSync(para, { recursive: true });
        await fs.promises.copyFile(a, b + '.tmp');
        fs.renameSync(b + '.tmp', b);
        fs.utimesSync(b, sa.atime, sa.mtime);
        copiados++;
      } catch (err) { console.error('Backup falhou em', a, err.message); }
    }
  };
  await andar(origem, destino);
  return copiados;
}

module.exports = { Indice, listarProjetos, descobrirProjeto, lerConversa, fazerBackup, semAcento, UUID };
