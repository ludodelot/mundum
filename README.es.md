![Mundum: abre tu Markdown y léelo como un documento bien hecho](docs/cover.png)

# Mundum

Abre un archivo Markdown y léelo como un documento bien hecho. El archivo sigue siendo tuyo: un `.md` normal, en tu disco. *Mundum* es «limpio, cuidado, elegante» en latín.

**[Abrir Mundum](https://ludodelot.github.io/mundum/)** · [English](README.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/reading-dark.png"><img src="docs/reading.png" alt="Un documento abierto en Mundum, con el índice a la izquierda"></picture>

## Qué hace

- **Lee bien.** Tres estilos (Libro, Moderno y Hoja), tamaño ajustable, índice, búsqueda, secciones que se pliegan y modo oscuro.
- **Entiende tu Markdown.** Tablas, tareas, código con color, notas al pie, fórmulas `$x^2$`, propiedades iniciales y la sintaxis de Obsidian: `[[enlaces]]`, `==resaltado==` y avisos `> [!note]`.
- **Edita y guarda.** Escribes a un lado y ves el resultado al otro. En Chrome y Edge guarda en el archivo original; en Safari y Firefox descarga una copia.
- **Enseña qué cambió.** Si otro programa o un agente de IA edita el archivo abierto, Mundum lo actualiza, marca lo nuevo y te lleva a cada cambio.
- **Abre y exporta archivos de Word.** Un `.docx` pasa a Markdown con sus tablas, imágenes, notas al pie y fórmulas, y el original no se toca. Cualquier documento vuelve a salir como `.docx` de verdad.
- **Sale a otros sitios.** PDF desde el diálogo de impresión, o copiado con formato para pegarlo en un correo.
- **Guarda lo que no guardaste.** Si cierras la ventana o se va la luz, lo que no habías guardado sigue ahí al volver.
- **Habla inglés y español.** Usa el idioma de tu equipo y se cambia en **Aa**.
- **Respeta el archivo.** Marcar una tarea cambia un solo carácter. Si el archivo cambió en el disco mientras lo tenías abierto, avisa antes de reemplazarlo.

## Privacidad

Tus documentos no salen del navegador. No hay servidor, cuentas ni analítica. Las fuentes y las librerías van dentro del proyecto, y las imágenes de internet solo se cargan si las pulsas.

## Instalarlo

### App para Mac

Necesita macOS 14 y las herramientas de línea de comandos de Apple (`xcode-select --install`).

```bash
git clone https://github.com/ludodelot/mundum.git
cd mundum && ./mac/build.sh --install
```

Después, haz clic derecho en un `.md` y elige **Abrir con > Mundum**. La app guarda en el archivo original, abre carpetas enteras con sus imágenes y se actualiza sola cuando otro programa cambia el documento.

Si usas Homebrew, el instalador añade también el comando `mundum`:

```bash
mundum plan.md          # abre un archivo o una carpeta entera
git log -5 | mundum     # lee el resultado de cualquier comando
```

### Desde el navegador

En Chrome o Edge, abre Mundum y pulsa el icono de instalar de la barra de direcciones. Funciona sin conexión.

## Atajos

| Tecla | Acción |
|---|---|
| ⌘O | Abrir archivos |
| ⌘E | Cambiar entre leer y editar |
| ⌘S | Guardar |
| ⌘F | Buscar en el documento |
| ⌘B, ⌘I | Negrita y cursiva al editar |

En Windows y Linux, usa Ctrl. También puedes arrastrar archivos a la ventana o pegar texto.

## Desarrollo

No hay compilación ni dependencias que instalar.

```bash
npm start   # http://localhost:8000 (necesita Python 3)
npm test    # necesita Node 20 o posterior
```

| Archivo | Contenido |
|---|---|
| `src/core.js` | Funciones de texto, con pruebas |
| `src/render.js` | De Markdown a la página que lees |
| `src/files.js` | Archivos, carpetas e imágenes |
| `src/writing.js`, `src/editor.js` | Listas, tablas y atajos al escribir |
| `src/paste.js` | De texto con formato a Markdown |
| `src/docx.js`, `src/formulas.js`, `src/zip.js` | Lectura y escritura de archivos de Word |
| `src/app.js` | Interfaz, apertura y guardado |
| `src/glass.js` | El vidrio que curva lo que tiene detrás, para Chromium |
| `src/motion.js` | Animaciones: lo que cambia de sitio se desliza |
| `src/strings.js` | Textos en inglés y español |
| `mac/` | La app para Mac, su instalador y su prueba con archivos reales |
| `src/style.css` | La app, los tres estilos y la impresión |
| `vendor/`, `fonts/` | Librerías y tipografías, con sus licencias |

## Lo que viene

[ROADMAP.md](ROADMAP.md) (en inglés) recoge lo que la gente pide a las apps de Markdown, lo que Mundum ya resuelve y lo que falta.

Si quieres ayudar, empieza por [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE). Incluye [marked](https://github.com/markedjs/marked), [DOMPurify](https://github.com/cure53/DOMPurify), [highlight.js](https://github.com/highlightjs/highlight.js) y [KaTeX](https://github.com/KaTeX/KaTeX), y las tipografías Literata, Instrument Sans y JetBrains Mono, cada una con su propia licencia.
