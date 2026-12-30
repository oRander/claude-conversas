const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...filhos.filter((f) => f !== null && f !== undefined));
  return n;
};
const { acao } = window.api;
const TODAS = '*', SEM = '';
const POR_VEZ = 60;

let dados = { conversas: [], projetos: [], retomar: [] };
let filtro = TODAS, atual = null, achados = null, tempoAviso;

function avisar(texto) {
  $('aviso').textContent = texto;
  clearTimeout(tempoAviso);
  tempoAviso = setTimeout(() => { $('aviso').textContent = ''; }, 5000);
}
const tentar = async (fn) => { try { return await fn(); } catch (e) { avisar(e.message); } };

const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function dia(d) {
  const inicio = (x) => new Date(x).setHours(0, 0, 0, 0);
  const n = Math.round((inicio(Date.now()) - inicio(d)) / 864e5);
  if (n <= 0) return 'Hoje';
  if (n === 1) return 'Ontem';
  return new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

// Só negrito, código e títulos; sempre como texto, nunca como HTML.
function formatar(texto) {
  return texto.split(/(```[\s\S]*?```|`[^`\n]+`|\*\*[^*\n]+\*\*|^#{1,4} .+$)/m).filter(Boolean).map((p) => {
    if (p.startsWith('```') && p.length > 6) return el('pre', { textContent: p.slice(3, -3).replace(/^\w*\n/, '').trimEnd() });
    if (/^`[^`]+`$/.test(p)) return el('code', { textContent: p.slice(1, -1) });
    if (/^\*\*[^*]+\*\*$/.test(p)) return el('strong', { textContent: p.slice(2, -2) });
    if (/^#{1,4} .+$/.test(p)) return el('strong', { textContent: p.replace(/^#+ /, '') });
    return p;
  });
}

function visiveis() {
  return dados.conversas.filter((c) =>
    (filtro === TODAS || (c.projeto || SEM) === filtro) && (!achados || c.id in achados));
}

function desenharProjetos() {
  const conta = {};
  const base = achados ? dados.conversas.filter((c) => c.id in achados) : dados.conversas;
  for (const c of base) conta[c.projeto || SEM] = (conta[c.projeto || SEM] || 0) + 1;
  const botao = (valor, nome, n) => {
    const b = el('button', { onclick: () => { filtro = valor; $('lista').scrollTop = 0; desenhar(); acompanhar(); } }, el('span', { textContent: nome }), el('span', { textContent: n || '' }));
    if (filtro === valor) b.setAttribute('aria-current', 'true');
    return b;
  };
  // Projetos com conversa mais recente primeiro; os sem conversa vão para o fim.
  const recente = {};
  for (const c of dados.conversas) if (c.projeto) recente[c.projeto] ??= c.mtime;
  const nomes = dados.projetos.filter((p) => recente[p] || filtro === p).sort((a, b) => (recente[b] || 0) - (recente[a] || 0));
  const outros = dados.projetos.filter((p) => !nomes.includes(p));
  $('projetos').replaceChildren(
    botao(TODAS, 'Todas', base.length), ...nomes.map((p) => botao(p, p, conta[p])), botao(SEM, 'Sem projeto', conta[SEM]),
    ...(outros.length ? [el('hr'), ...outros.map((p) => botao(p, p, 0))] : []));
}

function desenharLista() {
  const itens = visiveis(), nos = [];
  if (filtro !== TODAS && filtro !== SEM) {
    nos.push(el('div', { className: 'acoes' },
      el('button', { textContent: 'Nova conversa', title: 'Abre o Claude já na pasta do projeto', onclick: () => tentar(() => acao('novaConversa', filtro)) }),
      el('button', { textContent: 'Abrir pasta', onclick: () => tentar(() => acao('abrirPasta', filtro)) })));
  }
  let ultimo;
  for (const c of itens) {
    const d = dia(c.mtime);
    if (d !== ultimo) nos.push(el('h2', { textContent: ultimo = d }));
    const situacao = c.aberta ? el('span', { className: 'viva', textContent: ' · aberta agora' }) : c.soBackup ? ' · só no backup' : null;
    const b = el('button', { className: 'item', onclick: () => abrir(c.id) },
      el('strong', { textContent: c.titulo }),
      el('p', { textContent: (achados && achados[c.id]) || c.ultima }),
      el('small', {}, `${hora(c.mtime)}${filtro === TODAS && c.projeto ? ' · ' + c.projeto : ''}`, situacao));
    if (c.id === atual) b.setAttribute('aria-current', 'true');
    nos.push(b);
  }
  if (!itens.length) nos.push(el('p', { className: 'vazio', textContent: achados ? 'Nada encontrado. Tente outra palavra ou escolha "Todas".' : 'Nenhuma conversa aqui ainda.' }));
  $('lista').replaceChildren(...nos);
}

const desenhar = () => { desenharProjetos(); desenharLista(); };

function esvaziarLeitor(texto) {
  $('leitor').replaceChildren(el('p', { className: 'vazio', textContent: texto }));
}

// O leitor nunca mostra uma conversa fora da lista: senão "Continuar" abriria a conversa errada.
function acompanhar() {
  const itens = visiveis();
  if (atual && itens.some((c) => c.id === atual)) return;
  if (itens.length && (filtro !== TODAS || achados)) { abrir(itens[0].id); return; }
  atual = null;
  esvaziarLeitor(itens.length ? 'Escolha uma conversa para ler o histórico e continuar de onde parou.' : 'Nenhuma conversa para mostrar aqui.');
}

async function abrir(id) {
  if (atual !== id) esvaziarLeitor('Abrindo a conversa…'); // tira já o "Continuar" da anterior
  atual = id;
  desenharLista();
  const c = dados.conversas.find((x) => x.id === id);
  const mensagens = await tentar(() => acao('ler', id));
  if (atual !== id || !c || !mensagens) return;
  const escolha = el('select', { title: 'Projeto desta conversa' }, el('option', { value: '', textContent: 'Sem projeto' }),
    ...dados.projetos.map((p) => el('option', { value: p, textContent: p })));
  escolha.value = c.projeto || '';
  escolha.onchange = () => tentar(async () => { dados = await acao('definirProjeto', id, escolha.value); desenhar(); acompanhar(); });

  const falas = el('div', { className: 'falas' });
  let ate = mensagens.length;
  const fala = (m) => el('div', { className: `fala ${m.de}` },
    el('b', { textContent: `${m.de === 'eu' ? 'Você' : 'Claude'}${m.em ? ` · ${dia(m.em)}, ${hora(m.em)}` : ''}` }), ...formatar(m.texto));
  const mais = el('button', { className: 'mais', textContent: 'Mostrar mensagens anteriores' });
  const carregar = () => {
    const de = Math.max(0, ate - POR_VEZ), altura = $('leitor').scrollHeight;
    mais.after(...mensagens.slice(de, ate).map(fala));
    ate = de;
    mais.hidden = de === 0;
    $('leitor').scrollTop += $('leitor').scrollHeight - altura;
  };
  mais.onclick = carregar;
  falas.append(mais);
  $('leitor').replaceChildren(
    el('div', { className: 'topo' }, el('h1', { textContent: c.titulo }),
      el('p', { className: 'quando', textContent: `Última mensagem: ${dia(c.mtime)}, ${hora(c.mtime)}` }),
      el('div', { className: 'acoes' },
        el('button', { className: 'principal', textContent: c.aberta ? 'Já está aberta' : 'Continuar esta conversa', disabled: c.aberta, onclick: () => continuar([id]) }), escolha)),
    falas);
  carregar();
  $('leitor').scrollTop = $('leitor').scrollHeight;
}

async function continuar(ids) {
  await tentar(async () => {
    await acao('continuar', ids);
    avisar(ids.length > 1 ? `Abrindo ${ids.length} conversas no terminal…` : 'Abrindo no terminal…');
    setTimeout(recarregar, 6000);
  });
}

function receber(novo) {
  dados = novo;
  $('login').checked = novo.iniciaComWindows;
  $('backup').textContent = novo.ultimoBackup ? `Backup feito às ${hora(novo.ultimoBackup)}` : 'Fazendo backup…';
  $('retomar').disabled = !novo.retomar.length;
  desenhar();
}
const recarregar = () => tentar(async () => {
  const antes = dados.conversas.find((c) => c.id === atual)?.aberta;
  receber(await acao('atualizar'));
  if (atual && antes !== dados.conversas.find((c) => c.id === atual)?.aberta) abrir(atual);
});

$('retomar').onclick = () => {
  const certeza = dados.retomar.some((r) => r.marcada);
  $('dlgTexto').textContent = certeza
    ? 'As marcadas estavam abertas da última vez. Cada uma abre em uma aba do terminal.'
    : 'Estas são do seu último dia de uso. Marque as que quer reabrir, cada uma em uma aba do terminal.';
  const caixas = dados.retomar.map(({ id, marcada }) => {
    const c = dados.conversas.find((x) => x.id === id);
    return el('label', {}, el('input', { type: 'checkbox', value: id, checked: marcada }),
      el('span', {}, c.titulo, el('small', { textContent: `${dia(c.mtime)}, ${hora(c.mtime)}${c.projeto ? ' · ' + c.projeto : ''}` })));
  });
  $('dlgLista').replaceChildren(...caixas);
  const contar = () => {
    const n = $('dlgLista').querySelectorAll(':checked').length;
    $('dlgSim').textContent = n ? `Reabrir ${n}` : 'Reabrir';
    $('dlgSim').disabled = !n;
  };
  $('dlgLista').onchange = contar;
  contar();
  $('dlg').returnValue = '';
  $('dlg').showModal();
};
$('dlg').onclose = () => {
  if ($('dlg').returnValue === 'sim') continuar([...$('dlgLista').querySelectorAll(':checked')].map((x) => x.value));
};

let aparencia = { escuro: false, fonte: 14 };
const mudarAparencia = (mudanca) => tentar(async () => {
  aparencia = await acao('aparencia', mudanca);
  document.documentElement.style.fontSize = aparencia.fonte + 'px';
  $('tema').textContent = aparencia.escuro ? 'Modo claro' : 'Modo escuro';
  $('menor').disabled = aparencia.fonte <= 12;
  $('maior').disabled = aparencia.fonte >= 24;
});
$('tema').onclick = () => mudarAparencia({ escuro: !aparencia.escuro });
$('menor').onclick = () => mudarAparencia({ fonte: aparencia.fonte - 1 });
$('maior').onclick = () => mudarAparencia({ fonte: aparencia.fonte + 1 });
addEventListener('keydown', (e) => {
  if (!e.ctrlKey) return;
  const fonte = { '+': aparencia.fonte + 1, '=': aparencia.fonte + 1, '-': aparencia.fonte - 1, 0: 14 }[e.key];
  if (fonte) { e.preventDefault(); mudarAparencia({ fonte }); }
});
mudarAparencia();

let espera;
$('busca').oninput = () => {
  clearTimeout(espera);
  espera = setTimeout(() => tentar(async () => {
    const t = $('busca').value.trim();
    achados = t ? await acao('buscar', t) : null;
    desenhar();
    acompanhar();
  }), 180);
};
$('login').onchange = () => tentar(async () => { $('login').checked = await acao('iniciarComWindows', $('login').checked); });
addEventListener('keydown', (e) => { if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); $('busca').select(); } });
addEventListener('focus', recarregar);
window.api.aoMudar(recarregar);

esvaziarLeitor('Escolha uma conversa para ler o histórico e continuar de onde parou.');
$('lista').replaceChildren(el('p', { className: 'vazio', textContent: 'Lendo suas conversas…' }));
tentar(async () => receber(await acao('estado')));
