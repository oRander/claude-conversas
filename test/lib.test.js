const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Indice, lerConversa, descobrirProjeto, fazerBackup } = require('../lib/conversas');
const { separar, sugerirRetomada, argumentosWt } = require('../lib/sessoes');

const ID = '11111111-2222-3333-4444-555555555555';
function montar() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-'));
  const origem = path.join(tmp, 'o'), backup = path.join(tmp, 'b');
  fs.mkdirSync(path.join(origem, 'C--Users-x'), { recursive: true });
  fs.mkdirSync(backup);
  const arq = path.join(origem, 'C--Users-x', ID + '.jsonl');
  const L = [
    { type: 'user', cwd: 'D:\\outra', message: { content: '<system-reminder>D:\\Projetos\\ruido</system-reminder>Arruma o violão' } },
    { type: 'user', isMeta: true, message: { content: 'interno' } },
    { type: 'assistant', cwd: 'C:\\Users\\x', message: { content: [{ type: 'text', text: 'Feito' }, ...Array(3).fill({ type: 'tool_use', input: { file_path: 'D:\\Projetos\\app\\a.js' } })] } },
    { aiTitle: 'Título' },
  ];
  fs.writeFileSync(arq, L.map((l) => JSON.stringify(l)).join('\n') + '\n{"quebrad');
  return { tmp, origem, backup, arq };
}

test('lê mensagens, título, pasta e projeto', () => {
  const c = lerConversa(montar().arq);
  assert.deepEqual(c.mensagens.map((m) => m.texto), ['Arruma o violão', 'Feito']);
  assert.equal(c.titulo, 'Título');
  assert.equal(c.pasta, 'C:\\Users\\x');
  assert.equal(descobrirProjeto(c, ['ruido', 'app']), 'app');
  assert.equal(descobrirProjeto({ caminhos: {}, titulo: 'Marginália: stories' }, ['marginalia']), 'marginalia');
});

test('busca sem acento e backup sobrevive à exclusão do original', async () => {
  const m = montar();
  assert.equal(await fazerBackup(m.origem, m.backup), 1);
  assert.equal(await fazerBackup(m.origem, m.backup), 0);
  fs.unlinkSync(m.arq);
  const i = new Indice({ origem: m.origem, backup: m.backup, cache: path.join(m.tmp, 'c.json') });
  await i.atualizar();
  assert.equal(i.itens.get(ID).soBackup, true);
  assert.ok(ID in i.buscar('VIOLAO'));
  assert.deepEqual(i.buscar('inexistente'), {});
});

test('arquivo que encolheu não apaga a versão maior do backup', async () => {
  const m = montar();
  await fazerBackup(m.origem, m.backup);
  fs.writeFileSync(m.arq, '{}');
  await fazerBackup(m.origem, m.backup);
  assert.ok(fs.readdirSync(path.join(m.backup, 'C--Users-x')).some((f) => f.endsWith('.antigo')));
});

test('retomada marca as que estavam abertas e ignora as que já estão', () => {
  const s = separar([{ pid: 1, sessionId: 'viva' }, { pid: 2, sessionId: 'caiu' }], new Set([1]));
  const agora = 1e12, h = 3600e3;
  const conversas = [['viva', 0], ['caiu', 1], ['vista', 2], ['solta', 3], ['velha', 90]].map(([id, x]) => ({ id, mtime: agora - x * h }));
  const r = sugerirRetomada({ conversas, ...s, vistas: { vista: agora, velha: agora - 80 * h }, ultimoRegistro: agora + 1000 });
  assert.deepEqual(r, [{ id: 'caiu', marcada: true }, { id: 'vista', marcada: true }, { id: 'solta', marcada: false }]);
});

test('título não injeta comandos no terminal', () => {
  const a = argumentosWt([{ id: ID, titulo: 'a; calc & "b"', pasta: 'C:\\', claude: 'claude' }, { titulo: 'x', pasta: 'D:\\', claude: 'claude' }]);
  assert.equal(a.filter((x) => x === ';').length, 1);
  assert.ok(!/[;&"]/.test(a[a.indexOf('--title') + 1]));
});
