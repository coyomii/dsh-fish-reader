# DSH Fish Reader User Guide

DSH Fish Reader is a local TXT / EPUB reader for DeepSeek Harness. It shows a novel inside the composer placeholder without adding a row or changing the composer height.

Books and progress stay on your machine. Reading never sends a chat message or calls a model.

![DSH Fish Reader example](images/reader-example.png)

The text appears in the composer placeholder, with the page controls beside **Full access** and progress/search on the right.

## Features

- Import local TXT / EPUB novels.
- Detect UTF-8, UTF-16, UTF-32, GB18030 and Big5 encodings.
- Remember a separate reading position for each book.
- Fit one line to the composer width.
- Previous / next page, show / hide, auto-hide.
- Plain-text search, regex search, find previous / next.
- Jump by percentage, such as `12%`, `12.5%` or `100%`.
- Customizable shortcuts.
- Deleting a library entry does not delete the original file.

## Quick start

1. Click the book icon at the bottom of the left sidebar to open the **DSH Fish Reader library**.
2. Click **Batch import TXT / EPUB** and choose one or more novels, or drop multiple files into the library. Importing does not switch the current book automatically.
3. Click **Start reading** (never opened) or **Resume reading** (opened before); the library closes automatically.
4. When the composer is empty, unfocused and the reader is not hidden, the novel appears in the composer placeholder.
5. Click the composer to enter input mode; the novel hides and you can type normally.

## Batch management

- **Batch import**: click **Batch import TXT / EPUB** to select multiple files, or drag multiple TXT/EPUB files into the library.
- **Import result dialog**: it opens after every file has been read and lists each one as imported or failed; progress during the import stays in the library; imported rows show the title and the encoding that was detected.
- **Duplicate import**: importing the same file again (same name and character count) is marked “already imported” and skipped; click **Add anyway** when a copy is really wanted.
- **Wrong encoding**: pick an encoding for that one file and click **Re-decode** to read it again in place, keeping the title and progress; failed rows show the reason and offer **Retry** with the chosen encoding.
- **Batch delete**: click **Select**, check several books, then click **Delete selected** and confirm in the dialog.
- Single-book deletion uses the same confirmation dialog.
- **Undo delete**: for five seconds the notice offers **Undo**, which restores the book together with its reading progress.
- Deleting removes only the imported copies and reading progress; **original files are untouched**.
- **Select all** selects every book in the current filter results.

## Library backup

Open **Library → Settings → Library backup**:

- **Export library** creates a ZIP with every book's text and reading progress; the estimated size is shown next to the button, and exports over 200 MB ask first.
- **Export selected** exports the books checked on the Books tab (useful for splitting large libraries).
- The file is saved to the system download folder as `dsh-fish-reader-backup-YYYYMMDD-HHmm.zip`.
- **Import library** reads such a ZIP and first shows how many books will be added/skipped and how many positions restored; nothing is written before you confirm.
- Books already present (same id, or same filename and character count) are skipped and their progress is not overwritten; title conflicts get ` (2)`. For a duplicate during a normal import, use **Add anyway** in the result to keep a copy.
- Backups exclude settings and shortcuts; the file is created and read only on this device.

## Library search and sort

Above the book list you can:

- search by **title or original filename**;
- sort by **recently read / import time / title**;
- while searching, **Select all** only selects the matching books.

## Input mode and reading mode

- **Reading mode**: the novel is shown in the composer placeholder.
- **Input mode**: clicking the composer hides the novel and restores the native placeholder.
- After entering input mode, clicking outside the composer does **not** automatically return to the novel.
- To resume reading, use one of these explicit actions:
  - the eye button in the composer toolbar;
  - `Alt+/`;
  - open / continue a book from the library;
  - previous / next while reading is hidden but you are not in input mode.

In input mode, previous / next do nothing and never advance the book silently.

## Toolbar

The composer toolbar has three buttons beside **Full access**:

- **Previous**: go back one page.
- **Next**: go forward one page.
- **Eye**: show / hide the reader.

When no book is open, the three buttons are hidden; they appear after you open a book from the library. While a book is open, their appearance stays the same in reading, hidden and input modes.

The right side of the reading line shows the progress (for example `12.5%`) and a search button.

## Search and jumps

Press `Alt+F`, or click the search icon at the right of the reading line.

### Plain search

- Type text and click **Search** to run the first search; use the left / right arrows to find previous / next.
- `Enter` finds next; `Shift+Enter` finds previous.
- The search box stays open after a hit and shows the current match, for example `3/17`.
- After jumping to a match (or by percentage), the toolbar's previous / next segment buttons continue from the new position instead of returning to the pre-search location.
- Search does not wrap around.

### Regex search

- Click **Regex** in the search box.
- Enter a JavaScript regular expression without `/.../`; it uses the `u` flag and is case-sensitive.
- Examples: `\d+`, `Chapter\s+\d+`.
- In regex mode, `12.5%` is treated as a regex, not a percentage jump.

### Percentage jump

In plain mode:

- `0%`: beginning;
- `12%` / `12.5%`: jump to that position;
- `100%`: last page.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+,` | Previous page |
| `Alt+.` | Next page |
| `Alt+/` | Show / hide reading |
| `Alt+F` | Search / percentage jump |

Change them in **Library → Settings → Shortcuts**. A custom shortcut must include Alt, Ctrl or Meta.

## Settings

The library **Settings** page is grouped into three cards:

- **Reading & display**: maximum characters per segment (default 50; reduced automatically in narrow windows), auto-hide delay (default 30 seconds; 0 disables it), and whether the next segment trims surrounding whitespace;
- **Shortcuts**: previous, next, show/hide and search, changeable individually or reset to defaults;
- **Library backup**: export/import the ZIP with size estimate and progress;
- the title bar shows `DSH Fish Reader vX.Y.Z Library`; the settings footer keeps only the local-only note.

## Data and privacy

- Book text is stored in local IndexedDB.
- Settings, library metadata and progress are stored in localStorage.
- No chat messages, network requests or model calls.
- Deleting a library entry removes only the imported copy and progress, never the original file.
- Different browser profiles do not share a library.

## FAQ

### The novel disappeared after I clicked the composer

That is input mode. The native composer placeholder returns so you can type.

### Clicking outside did not bring the novel back

Input mode is intentionally sticky. Use the eye button, `Alt+/`, or open / continue from the library.

### Do the three toolbar buttons disappear while a reply generates

No. DSH 0.3.0-rc.1 only collapses the tool row when the host expands its activity panel (currently only the experimental voice input does that); during a normal reply the previous / next / eye buttons stay visible.

### Import failed

- If every file fails, an error summary is shown.
- TXT import rejects obvious binary or heavily corrupted content.
- EPUB import extracts text only; DRM, images, CSS layout and EPUB navigation are not supported.
- Very large books are limited by browser memory.

### Where are the books and progress stored

In the DSH Desktop renderer's own browser storage, not in the plugin folder and not as regular files:

- imported text copies: `%APPDATA%\@deepseek-ai\dsh-desktop\IndexedDB\` (database `dsh-fish-reader`, with large values in the sibling `*.indexeddb.blob`);
- library, progress, settings and last-opened book: `%APPDATA%\@deepseek-ai\dsh-desktop\Local Storage\leveldb\`.

On macOS use `~/Library/Application Support/@deepseek-ai/dsh-desktop/`, on Linux `~/.config/@deepseek-ai/dsh-desktop/`. Both are locked leveldb folders while DSH runs: quit DSH first, then copy the two folders to back up, and quit DSH before restoring. Uninstalling the plugin keeps the data; clearing site data or deleting the app data folder removes it. The Web GUI opened in a browser is a separate origin with its own library.

### Regex search is slow

Regex search scans the whole book. The scan runs in a disposable worker and is stopped after 1.5 seconds with a “search timed out” message instead of freezing the composer; use a more specific pattern.

### How do I check the plugin version

Open the library and go to **Settings**; the version is shown at the bottom as `DSH Fish Reader vX.Y.Z`.

## Compatibility

Supports DSH `0.2.2-rc.5` through `0.3.x`; loads on `0.3.0-rc.1` Desktop (Windows). Host layout changes may require adapting the overlay position.
