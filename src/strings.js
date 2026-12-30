/* Interface text. English is the key; add a language by adding a dictionary. {0}, {1}… are replaced by arguments. */
(() => {
  const es = {
    'Documents and outline': 'Documentos e índice', 'Open files': 'Abrir archivos', 'Folder': 'Carpeta',
    'Find in document': 'Buscar en el documento', 'Outline': 'Índice', 'Documents': 'Documentos', 'New document': 'Nuevo documento',
    'Search the folder': 'Buscar en la carpeta', 'Search names and text in the folder': 'Buscar nombres y texto en la carpeta', 'Linked from': 'Enlazado desde',
    'Your files stay on this computer. Nothing is uploaded.': 'Tus archivos se quedan en este equipo: no se suben a ningún sitio.',
    'The three documents above are made-up examples.': 'Los tres documentos de arriba son ejemplos inventados.',
    'Show or hide the sidebar': 'Mostrar u ocultar el panel', 'Read': 'Leer', 'Edit': 'Editar', 'Save': 'Guardar', 'Text appearance': 'Aspecto del texto',
    'Style': 'Estilo', 'Book': 'Libro', 'Modern': 'Moderno', 'Page': 'Hoja', 'Size': 'Tamaño', 'Smaller text': 'Texto más pequeño', 'Larger text': 'Texto más grande',
    'Language': 'Idioma', 'Take it elsewhere': 'Llevar a otro sitio', 'Print or save as PDF': 'Imprimir o guardar en PDF',
    'Copy with formatting, for Word or email': 'Copiar con formato, para Word o correo', 'Copy the Markdown': 'Copiar el Markdown',
    'Formatting': 'Formato', 'Markdown text': 'Texto en Markdown', 'Drop your Markdown files here': 'Suelta aquí tus archivos Markdown',
    'Bold': 'Negrita', 'Italic': 'Cursiva', 'Highlight': 'Resaltar', 'Heading': 'Título', 'List': 'Lista', 'Task': 'Tarea', 'Quote': 'Cita', 'Link': 'Enlace', 'Code': 'Código', 'Table': 'Tabla', 'Column': 'Columna',
    'Note': 'Nota', 'Tip': 'Consejo', 'Warning': 'Atención', 'Important': 'Importante', 'Caution': 'Cuidado', 'Danger': 'Peligro', 'Info': 'Información', 'Example': 'Ejemplo', 'Question': 'Pregunta',
    'Copy': 'Copiar', 'Code copied': 'Código copiado', 'Markdown copied': 'Markdown copiado', 'Copied with formatting': 'Copiado con formato',
    'The browser did not allow copying': 'El navegador no permitió copiar',
    'Image': 'Imagen', '{0}. Hosted at {1}: click to load it': '{0}. Está en {1}: pulsa para cargarla',
    '{0}. Open the image or its folder too to see it': '{0}. Abre también la imagen o su carpeta para verla', '{0}. Could not be loaded': '{0}. No se pudo cargar',
    'This document is empty. Choose Edit to write.': 'Este documento está vacío. Pulsa Editar para escribir.',
    '{0} words, {1} min': '{0} palabras, {1} min', 'Close {0}': 'Cerrar {0}', 'Untitled.md': 'Sin título.md', 'Pasted text.md': 'Texto pegado.md',
    'Could not open it: only Markdown, text and images': 'No se pudo abrir: solo archivos Markdown, texto e imágenes',
    '“{0}” has unsaved changes. Close it and lose them?': '«{0}» tiene cambios sin guardar. ¿Cerrarlo y perderlos?',
    '“{0}” changed on disk after you opened it. Replace it with your version?': '«{0}» ha cambiado en el disco desde que lo abriste. ¿Reemplazarlo por tu versión?',
    'Reading the folder…': 'Leyendo la carpeta…', 'Could not open the folder': 'No se pudo abrir la carpeta',
    '1 file': '1 archivo', '{0} files': '{0} archivos', '{0} of {1}': '{0} de {1}', 'No results': 'Sin resultados', '{0} of {1}. Enter for the next one': '{0} de {1}. Intro para el siguiente',
    'This browser cannot search here': 'Este navegador no permite buscar aquí',
    'Unsaved changes': 'Cambios sin guardar', 'Recovered your unsaved work': 'Recuperado lo que no habías guardado',
    'Fold or unfold {0}': 'Plegar o desplegar {0}', 'Click to fold. Option-click to fold every section of this level': 'Pulsa para plegar. Con Opción, pliega todas las secciones de este nivel',
    '1 change': '1 cambio', '{0} changes': '{0} cambios', 'Next': 'Siguiente', 'Got it': 'Entendido',
    'Saved': 'Guardado', 'Downloaded with your changes': 'Descargado con tus cambios', 'Could not save. Your text is still here': 'No se pudo guardar. Tu texto sigue aquí',
    'Searching the text…': 'Buscando en el texto…', 'No note has it in its text': 'Ninguna nota lo tiene en su texto',
    'In the text of 1 note': 'En el texto de 1 nota', 'In the text of {0} notes': 'En el texto de {0} notas', 'In the text of {0} notes or more': 'En el texto de {0} notas o más',
    'Diagram': 'Diagrama', 'This diagram could not be drawn: {0}': 'No se pudo dibujar este diagrama: {0}', 'The diagram tool did not start': 'La herramienta de diagramas no arrancó',
    '“{0}” is not in the folder': '«{0}» no está en la carpeta', '“{0}” is not open': '«{0}» no está abierto', 'Markdown, text and images': 'Markdown, texto e imágenes',
  };
  const dictionaries = { en: {}, es };
  let lang = 'en';

  const t = (key, ...args) => (dictionaries[lang][key] ?? key).replace(/\{(\d)\}/g, (_, i) => args[i]);

  /* Translates the static text of the page. The English original is kept so the language can change again. */
  const originals = new Map();
  function translatePage() {
    const set = (id, node, read, write) => {
      const seen = originals.get(node) ?? originals.set(node, {}).get(node);
      seen[id] ??= read();
      if (seen[id].trim()) write(t(seen[id].trim()));
    };
    for (const el of document.querySelectorAll('[data-t]')) set('text', el, () => el.textContent, v => el.textContent = v);
    for (const name of ['placeholder', 'aria-label', 'title'])
      for (const el of document.querySelectorAll(`#app [${name}]`)) if (!el.closest('#docs,#tree,#doc,#tools')) set(name, el, () => el.getAttribute(name), v => el.setAttribute(name, v));
  }

  globalThis.Strings = {
    t, translatePage, languages: Object.keys(dictionaries), get lang() { return lang },
    use(wanted) { lang = dictionaries[wanted] ? wanted : (navigator.languages ?? [navigator.language]).map(l => l.slice(0, 2)).find(l => dictionaries[l]) ?? 'en'; document.documentElement.lang = lang; },
  };
})();
