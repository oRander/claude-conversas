// Entende o básico de Markdown e devolve blocos de dados; quem desenha é o app.js, sempre como texto.
function linhaDeTabela(l) {
  return l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

function blocos(texto) {
  const L = texto.replace(/\r/g, '').split('\n'), res = [];
  const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  let par = [];
  const fechar = () => { if (par.length) res.push({ tipo: 'p', texto: par.join('\n') }); par = []; };
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    let m;
    if ((m = /^\s*(```+|~~~+)/.exec(l))) {
      fechar();
      const corpo = [];
      while (++i < L.length && !L[i].trim().startsWith(m[1])) corpo.push(L[i]);
      res.push({ tipo: 'codigo', texto: corpo.join('\n') });
    } else if (!l.trim()) fechar();
    else if ((m = /^#{1,6}\s+(.+)$/.exec(l))) { fechar(); res.push({ tipo: 'titulo', texto: m[1] }); }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { fechar(); res.push({ tipo: 'linha' }); }
    else if (l.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(L[i + 1] || '') && L[i + 1].includes('|')) {
      fechar();
      const linhas = [linhaDeTabela(l)];
      i++;
      while (i + 1 < L.length && L[i + 1].includes('|') && L[i + 1].trim()) linhas.push(linhaDeTabela(L[++i]));
      res.push({ tipo: 'tabela', linhas });
    } else if ((m = item.exec(l))) {
      fechar();
      const itens = [];
      do {
        itens.push({ nivel: Math.min(4, Math.floor(m[1].length / 2)), marca: /\d/.test(m[2]) ? m[2] : '•', texto: m[3] });
        while (i + 1 < L.length && /^\s{2,}\S/.test(L[i + 1]) && !item.test(L[i + 1]) && !/^\s*```/.test(L[i + 1])) itens.at(-1).texto += '\n' + L[++i].trim();
        m = item.exec(L[i + 1] || '');
        if (m) i++;
      } while (m);
      res.push({ tipo: 'lista', itens });
    } else par.push(l);
  }
  fechar();
  return res;
}

// Pedaços dentro de uma linha: código, negrito e links http(s).
function pedacos(texto) {
  return texto.split(/(`[^`\n]+`|\*\*[^\n]+?\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/).filter(Boolean).map((p) => {
    let m;
    if ((m = /^`([^`]+)`$/.exec(p))) return { tipo: 'code', texto: m[1] };
    if ((m = /^\*\*(.+)\*\*$/.exec(p))) return { tipo: 'strong', texto: m[1] };
    if ((m = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(p))) return { tipo: 'link', texto: m[1], url: m[2] };
    return { tipo: 'texto', texto: p };
  });
}

if (typeof module !== 'undefined') module.exports = { blocos, pedacos };
