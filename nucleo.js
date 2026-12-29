/* Funciones puras de Mundum: trabajan sobre el texto, sin tocar la página. */
(() => {
  /* Aplica fn a cada línea que no esté dentro de un bloque de código. */
  function fueraDeCodigo(texto, fn) {
    let valla = '';
    return texto.split('\n').map(linea => {
      const m = /^[\s>]*(`{3,}|~{3,})/.exec(linea);
      if (m) {
        if (!valla) valla = m[1];
        else if (m[1][0] === valla[0] && m[1].length >= valla.length) valla = '';
        return linea;
      }
      return valla ? linea : fn(linea);
    }).join('\n');
  }

  /* Separa las propiedades iniciales (frontmatter) del cuerpo. */
  function separar(texto) {
    const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(texto);
    const props = [];
    const limpio = s => s.trim().replace(/^(["'])(.*)\1$/, '$2');
    for (const linea of m ? m[1].split(/\r?\n/) : []) {
      const par = /^([^\s:#-][^:]*):\s*(.*)$/.exec(linea);
      const item = /^\s*-\s+(.*)$/.exec(linea);
      if (par) {
        const lista = /^\[(.*)\]$/.exec(par[2]);
        props.push([par[1], (lista ? lista[1].split(',') : [par[2]]).map(limpio).filter(Boolean)]);
      } else if (item && props.length) props.at(-1)[1].push(limpio(item[1]));
    }
    return { props, cuerpo: m ? texto.slice(m[0].length) : texto };
  }

  /* Saca del cuerpo las definiciones de notas al pie: [^1]: texto */
  function notas(cuerpo) {
    const lista = [];
    const texto = fueraDeCodigo(cuerpo, linea => {
      const m = /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(linea);
      if (!m) return linea;
      lista.push({ clave: m[1], texto: m[2] });
      return '';
    });
    return { texto, lista };
  }

  /* Marca o desmarca la tarea número n y deja intacto el resto del archivo. */
  function marcarTarea(texto, n) {
    const { cuerpo } = separar(texto);
    let i = 0;
    return texto.slice(0, texto.length - cuerpo.length) + fueraDeCodigo(cuerpo, linea =>
      linea.replace(/^([\s>]*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s)/, (todo, a, b, c) =>
        i++ === n ? a + (b === ' ' ? 'x' : ' ') + c : todo));
  }

  /* El editor trabaja con \n; al guardar se devuelve el salto de línea original. */
  const abrirTexto = crudo => ({ t: crudo.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), crlf: /\r\n/.test(crudo), bom: crudo[0] === '\uFEFF' });
  const cerrarTexto = doc => (doc.bom ? '\uFEFF' : '') + (doc.crlf ? doc.t.replace(/\n/g, '\r\n') : doc.t);

  const nombreBase = ruta => ruta.split('/').pop().replace(/\.(md|markdown|mdown|mdx|txt)$/i, '').toLowerCase();
  const ancla = s => s.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

  const api = { fueraDeCodigo, separar, notas, marcarTarea, abrirTexto, cerrarTexto, nombreBase, ancla };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.Nucleo = api;
})();
