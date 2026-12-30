# Roadmap

Mundum aims to be the best place to read a Markdown file, and a calm place to edit one. This list comes from what people ask for, and complain about, in similar apps. Votes are reactions on public issues in December 2026.

## Already here

| What people ask for | Where | In Mundum |
|---|---|---|
| Do not rewrite my file | [MarkText, 44 votes](https://github.com/marktext/marktext/issues/2189) | Opening never changes a file, and ticking a task changes one character |
| Do not lose my text | [Typora](https://github.com/typora/typora-issues/issues/6618), [MarkText](https://github.com/marktext/marktext/issues/3803) | Unsaved work comes back after closing or crashing |
| Show what changed when an agent edits the file | [Hacker News](https://news.ycombinator.com/item?id=47795468) | New parts are marked, and a bar takes you to each one |
| Open any file, without a "vault" | [Hacker News](https://news.ycombinator.com/item?id=47795468) | Files, folders, pasted text and piped text |
| A command for the terminal | [Typora, 100 votes](https://github.com/typora/typora-issues/issues/1999) | `mundum file.md` |
| Fold sections | [Typora, 133 votes](https://github.com/typora/typora-issues/issues/499) | Arrow next to each heading |
| Wikilinks | [Typora, 104 votes](https://github.com/typora/typora-issues/issues/1765) | `[[Note]]`, `[[Note#Section]]` and `![[image.png]]` |
| Other languages | [MarkText, 91 votes](https://github.com/marktext/marktext/issues/138) | English and Spanish, one file to add more |
| Mermaid diagrams | Earlier "Next" on this list | Drawn on your computer, in a hidden frame, and shown as a picture |
| Backlinks | Earlier "Later" on this list | **Linked from** lists the notes that link to this one, with the line |
| Search across the folder | Earlier "Later" on this list | The folder box searches names and text, accents aside |

## Next

1. **A better text editor.** The browser's text box gets slow at around 1 MB and has no syntax colours. Moving to CodeMirror would fix both, and makes **Vim keys** possible ([Typora, 239 votes](https://github.com/typora/typora-issues/issues/187); [MarkText, 103](https://github.com/marktext/marktext/issues/596)).
2. **A download that just opens.** Today you build the Mac app yourself. A signed and notarized version needs an Apple Developer account.
3. **Export to `.docx`** with a template, beyond copying with formatting.

## Later

- Writing directly on the formatted page. It has to keep the rule of never rewriting the rest of the file, which is where other editors fail.
- Tabs or several windows ([Typora, 139 votes](https://github.com/typora/typora-issues/issues/1000)).
- Extensions ([Typora, 249 votes](https://github.com/typora/typora-issues/issues/162)). This comes last on purpose: an extension can run any code on private documents, so it needs a safe design first.

## Not planned

Accounts, sync, analytics, or anything that sends your documents somewhere. Your folder already works with iCloud, Dropbox or git.
