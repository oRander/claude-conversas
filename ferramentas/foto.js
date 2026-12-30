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
  await js(`document.querySelectorAll('.item')[0].click()`); await espera(800); await foto('1-leitor');
  await js(`document.getElementById('retomar').click()`); await espera(400); await foto('2-retomar');
  await js(`document.getElementById('dlg').close('nao'); busca.value='deploy render'; busca.oninput()`); await espera(900); await foto('3-busca');
  await js(`busca.value=''; busca.oninput(); tema.click()`); await espera(900); await foto('4-tema');
  janela.setSize(860, 560);
  await js(`(async()=>{for(let i=0;i<12;i++){maior.click();await new Promise(r=>setTimeout(r,60))}})()`); await espera(500); await foto('5-letra-maxima');
  fs.writeFileSync(path.join(process.env.CONVERSAS_FOTO, 'estado.json'), JSON.stringify(await js(`window.api.acao('estado')`)));
};
