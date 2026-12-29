# Contributing

Use Issues for bugs and proposals. English and Spanish are both welcome.

For a bug, include your browser (or "Mac app") and a piece of Markdown that reproduces it. Please do not paste private documents.

## Before you send a change

1. Run `npm test`.
2. If you change `src/core.js`, add a test in `tests/`.
3. If you change the interface, check it in light mode, in dark mode and at 375 px wide.
4. If you change `mac/` or `src/files.js`, run `./mac/build.sh && ./mac/e2e.sh` on a Mac.

## Rules of the project

- **The file comes first.** Mundum never rewrites or reorders anyone's Markdown.
- **Nothing goes to the network** unless the person asks for it.
- **No build step.** The code in the repository is the code that runs.
- HTML from documents always goes through DOMPurify.

## Translating

English text is the key and `src/strings.js` holds the other languages. To add one, copy the `es` block, translate the values, and add its button in `index.html`. A test fails if a text has no translation.

## The brand

Ink blue `#1f3fd6`, white and highlighter yellow `#ffec70`. The logo is `icons/mundum.svg`. Titles use Literata and the interface uses Instrument Sans.
