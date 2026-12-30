![Mundum: open your Markdown and read it as a well-made document](docs/cover.png)

# Mundum

Open a Markdown file and read it as a well-made document. The file stays yours: a plain `.md` on your disk. *Mundum* is Latin for "clean, neat, elegant".

**[Open Mundum](https://ludodelot.github.io/mundum/)** · [Español](README.es.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/reading-dark.png"><img src="docs/reading.png" alt="A document open in Mundum, with the outline on the left"></picture>

## What it does

- **Reads well.** Three looks (Book, Modern and Page), adjustable text size, an outline, search, foldable sections and dark mode.
- **Understands your Markdown.** Tables, tasks, highlighted code, footnotes, `$formulas$`, front matter and Obsidian's syntax: `[[links]]`, `==highlights==` and `> [!note]` callouts.
- **Edits and saves.** Write on one side and see the result on the other. Chrome, Edge and the Mac app save to the original file. Safari and Firefox download a copy.
- **Shows what changed.** When another program or an AI agent edits the open file, Mundum refreshes it, marks the new parts and takes you to each one.
- **Opens and exports Word files.** A `.docx` becomes Markdown with its tables, pictures, footnotes and formulas, and the original is never touched. Any document goes back out as a real `.docx`.
- **Goes elsewhere.** Save a PDF from the print dialog, or copy with formatting and paste into an email.
- **Keeps unsaved work.** Close the window or lose power: what you had not saved is there when you come back.
- **Leaves your file alone.** Opening never changes it, and ticking a task changes one character. If the file changed on disk while you were editing, Mundum asks before replacing it.
- **Speaks English and Spanish.** It follows your system language, and you can switch under **Aa**.

## Privacy

Your documents never leave your computer. There is no server, no account and no analytics. Fonts and libraries ship with the project, and images hosted on the web load only when you click them.

## Install

### Mac app

You need macOS 14 and Apple's command line tools (`xcode-select --install`).

```bash
git clone https://github.com/ludodelot/mundum.git
cd mundum && ./mac/build.sh --install
```

Then right-click any `.md` file and choose **Open With > Mundum**. The app saves to the original file, opens whole folders with their images, and refreshes when another program changes the document.

If you use Homebrew, the installer also adds a `mundum` command:

```bash
mundum plan.md          # open a file, or a whole folder
git log -5 | mundum     # read the output of any command
```

There is no ready-made download yet, because the app is not notarized by Apple. Building it on your own Mac takes one command.

### From the browser

In Chrome or Edge, open Mundum and click the install icon in the address bar. It works offline.

## Shortcuts

| Key | Action |
|---|---|
| ⌘O | Open files |
| ⌘E | Switch between reading and editing |
| ⌘S | Save |
| ⌘F | Find in the document |
| ⌘B, ⌘I | Bold and italic while editing |

On Windows and Linux, use Ctrl. You can also drop files on the window or paste text.

## Development

There is nothing to compile and nothing to install.

```bash
npm start   # http://localhost:8000 (needs Python 3)
npm test    # needs Node 20 or later
```

| Path | What it holds |
|---|---|
| `src/core.js` | Text functions, with tests |
| `src/render.js` | From Markdown to the page you read |
| `src/files.js` | Files, folders and images |
| `src/writing.js`, `src/editor.js` | Lists, tables and shortcuts while you write |
| `src/paste.js` | From formatted text to Markdown |
| `src/docx.js`, `src/formulas.js`, `src/zip.js` | Reading and writing Word files |
| `src/app.js` | The interface, opening and saving |
| `src/glass.js` | The glass that bends what is behind it, for Chromium |
| `src/motion.js` | Animations: what changes place slides there |
| `src/strings.js` | English and Spanish text |
| `src/style.css` | The app, the three looks and printing |
| `mac/` | The Mac app, its installer and its end-to-end test |
| `vendor/`, `fonts/` | Libraries and typefaces, with their licences |

## What comes next

[ROADMAP.md](ROADMAP.md) lists what people ask of Markdown apps, what Mundum already does about it, and what is missing.

To help, start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). Mundum includes [marked](https://github.com/markedjs/marked), [DOMPurify](https://github.com/cure53/DOMPurify), [highlight.js](https://github.com/highlightjs/highlight.js) and [KaTeX](https://github.com/KaTeX/KaTeX), and the Literata, Instrument Sans and JetBrains Mono typefaces, each under its own licence.
