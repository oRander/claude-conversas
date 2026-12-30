// Só para conferência visual: CONVERSAS_FOTO=<pasta> npm start
const fs = require('fs'), path = require('path');
module.exports = async (janela) => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (c) => janela.webContents.executeJavaScript(c);
  const foto = async (n) => fs.writeFileSync(path.join(process.env.CONVERSAS_FOTO, n + '.png'), (await janela.webContents.capturePage()).toPNG());
  await espera(2500);
  // O leitor precisa acompanhar cada clique em projeto e em conversa.
  const falhas = await js(`(async () => {
    const falhas = [], pausa = () => new Promise((r) => setTimeout(r, 400));
    const titulo = () => document.querySelector('#leitor h1')?.textContent;
    const marcado = () => document.querySelector('.item[aria-current] strong')?.textContent;
    const total = document.querySelectorAll('#projetos button').length;
    for (let i = 0; i < total; i++) {
      document.querySelectorAll('#projetos button')[i].click(); await pausa();
      if (titulo() !== marcado()) falhas.push('projeto ' + i + ': ' + titulo() + ' / ' + marcado());
      const outro = [...document.querySelectorAll('.item')].find((x) => !x.hasAttribute('aria-current'));
      if (!outro) continue;
      const nome = outro.querySelector('strong').textContent;
      outro.click();
      if (document.querySelector('#leitor button')) falhas.push('botão antigo continuou em ' + nome);
      await pausa();
      if (titulo() !== nome || marcado() !== nome) falhas.push('conversa: ' + nome);
    }
    document.querySelectorAll('#projetos button')[0].click(); await pausa();
    return total + ' filtros testados; falhas: ' + (falhas.join(' | ') || 'nenhuma');
  })()`);
  console.log(falhas);
  console.log(await js(`(async () => {
    const falhas = [], pausa = (ms = 450) => new Promise((r) => setTimeout(r, ms));
    const ok = (nome, v) => { if (!v) falhas.push(nome); };
    const botao = (t) => [...document.querySelectorAll('#leitor button, #projetos button')].find((b) => b.textContent.startsWith(t));
    const primeiro = () => document.querySelector('.item strong').textContent;
    const itens = () => document.querySelectorAll('.item').length;
    const n = itens();
    [...document.querySelectorAll('.item')].at(-1).click(); await pausa();
    botao('Renomear').click();
    const campo = document.querySelector('.nome'); campo.value = 'Presentes da Ana';
    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await pausa();
    ok('renomear', document.querySelector('#leitor h1').textContent === 'Presentes da Ana');
    botao('Fixar').click(); await pausa(); ok('fixar', primeiro() === 'Presentes da Ana');
    botao('Arquivar').click(); await pausa(); ok('arquivar', itens() === n - 1 && !botao('Continuar'));
    busca.value = 'presentes ana'; busca.oninput(); await pausa(700); ok('busca acha arquivada pelo apelido', itens() === 1);
    busca.value = ''; busca.oninput(); await pausa(700);
    botao('Arquivadas').click(); await pausa(); botao('Desarquivar').click(); await pausa();
    botao('Todas').click(); await pausa(); ok('desarquivar', itens() === n);
    busca.value = 'agulha'; busca.oninput(); await pausa(900);
    const r = [...CSS.highlights.get('busca')][0]?.getBoundingClientRect();
    ok('busca leva ao trecho', r && r.top > document.querySelector('.topo').getBoundingClientRect().bottom && r.bottom < innerHeight - 40);
    busca.value = ''; busca.oninput(); await pausa(700); ok('destaque some', CSS.highlights.get('busca').size === 0);
    ok('login liga', await window.api.acao('iniciarComWindows', true) === true);
    return 'recursos novos; falhas: ' + (falhas.join(' | ') || 'nenhuma');
  })()`));
  console.log(require('child_process').execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'claude-conversas-teste']).toString().trim());
  console.log('login desliga:', await js(`window.api.acao('iniciarComWindows', false)`) === false);
  await js(`document.querySelectorAll('.item')[0].click()`); await espera(800); await foto('1-leitor');
  await js(`document.getElementById('retomar').click()`); await espera(400); await foto('2-retomar');
  await js(`document.getElementById('dlg').close('nao'); busca.value='agulha'; busca.oninput()`); await espera(900); await foto('3-busca');
  await js(`busca.value=''; busca.oninput(); tema.click(); leitor.scrollTop = leitor.scrollHeight`); await espera(900); await foto('4-tema');
  janela.setSize(860, 560);
  await js(`(async()=>{for(let i=0;i<12;i++){maior.click();await new Promise(r=>setTimeout(r,60))}})()`); await espera(500); await foto('5-letra-maxima');
  fs.writeFileSync(path.join(process.env.CONVERSAS_FOTO, 'estado.json'), JSON.stringify(await js(`window.api.acao('estado')`)));
};
