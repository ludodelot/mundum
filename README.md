![Mundum: abre tu Markdown y léelo como un documento bien hecho](docs/portada.png)

# Mundum

Abre un archivo Markdown y léelo como un documento bien hecho. El archivo sigue siendo tuyo: un `.md` normal, en tu disco. *Mundum* es «limpio, cuidado, elegante» en latín.

**[Abrir Mundum](https://ludodelot.github.io/mundum/)** · [English](README.en.md)

![Un documento abierto en Mundum, con el índice a la izquierda](docs/lectura.png)

## Qué hace

- **Lee bien.** Tres estilos (Libro, Moderno y Hoja), tamaño ajustable, índice, búsqueda y modo oscuro.
- **Entiende tu Markdown.** Tablas, tareas, código con color, notas al pie, propiedades iniciales y la sintaxis de Obsidian: `[[enlaces]]`, `==resaltado==` y avisos `> [!note]`.
- **Edita y guarda.** Escribes a un lado y ves el resultado al otro. En Chrome y Edge guarda en el archivo original; en Safari y Firefox descarga una copia.
- **Sale a otros sitios.** PDF desde el diálogo de impresión, o copiado con formato para pegarlo en Word o en un correo.
- **Respeta el archivo.** Marcar una tarea cambia un solo carácter. Si el archivo cambió en el disco mientras lo tenías abierto, avisa antes de reemplazarlo.

## Privacidad

Tus documentos no salen del navegador. No hay servidor, cuentas ni analítica. Las fuentes y las librerías van dentro del proyecto, y las imágenes de internet solo se cargan si las pulsas.

## Instalarlo como aplicación

1. Abre Mundum en Chrome o Edge.
2. Pulsa el icono de instalar de la barra de direcciones.
3. En el Finder, haz clic derecho en un `.md` y elige **Abrir con > Mundum**.

Una vez abierto la primera vez, funciona sin conexión.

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
| `nucleo.js` | Funciones de texto, con pruebas |
| `app.js` | Interfaz, apertura y guardado |
| `estilo.css` | La app, los tres estilos y la impresión |
| `vendor/`, `fuentes/` | Librerías y tipografías, con sus licencias |

## Lo que falta

- Escribir directamente sobre el texto con formato, sin panel de Markdown
- Abrir una carpeta entera, con sus imágenes
- Exportar a `.docx` con plantillas
- Interfaz en inglés

Si quieres ayudar, empieza por [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE). Incluye [marked](https://github.com/markedjs/marked), [DOMPurify](https://github.com/cure53/DOMPurify) y [highlight.js](https://github.com/highlightjs/highlight.js), y las tipografías Literata, Instrument Sans y JetBrains Mono, cada una con su propia licencia.
