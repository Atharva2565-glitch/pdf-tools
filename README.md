# PDF Tools

Free PDF utilities that run **100% in your browser** — merge PDFs, turn images into a PDF, split/extract pages, and compress files. No uploads, no signup, no watermark, no file-size tricks: your documents never leave your device.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-2ea44f?style=for-the-badge)](https://atharva2565-glitch.github.io/pdf-tools/)
[![GitHub Stars](https://img.shields.io/github/stars/Atharva2565-glitch/pdf-tools?style=for-the-badge)](https://github.com/Atharva2565-glitch/pdf-tools/stargazers)
![License](https://img.shields.io/github/license/Atharva2565-glitch/pdf-tools?style=for-the-badge)

![Merge PDFs panel with two queued files, ready to merge](docs/screenshot.png)

**Live demo:** https://atharva2565-glitch.github.io/pdf-tools/

## Tools

### 🔗 Merge PDFs
- Drag & drop or browse for multiple PDFs, reorder with ↑/↓, remove any file
- Downloads one combined `merged.pdf` with the correct total page count

### 🖼️ Images to PDF
- PNG/JPG uploads with thumbnail preview and reordering
- Auto portrait/landscape per image (or force A4 orientation), margin options
- Crisp one-image-per-page output

### ✂️ Split / Extract Pages
- **Extract pages** by range — `1-3, 5, 8-10` syntax with validation against the real page count
- **Every page separate** — one downloadable PDF per page

### 🗜️ Compress PDF — to your target size
- Set the exact target (KB presets or a custom value): first tries **lossless structural compression** (object streams, text stays selectable) to hit it
- If still too large, pages are progressively re-rendered as JPEGs at decreasing quality/scale (PDF.js) until the file fits — or the smallest possible version is offered and labelled honestly
- Already under target? It says so and offers the original. You can also disable image conversion to stay lossless-only

## Privacy

Everything is processed locally with [pdf-lib](https://pdf-lib.js.org). Files are read with the File API and never sent anywhere — you can even disconnect after the page loads and keep working.

## Run locally

```bash
git clone https://github.com/Atharva2565-glitch/pdf-tools.git
cd pdf-tools
python -m http.server 8000
# visit http://localhost:8000   (pdf-lib loads from CDN once)
```

## Project structure

```
index.html   # tabbed tools layout (merge / images / split / compress)
styles.css   # warm paper theme, dropzones, file lists, result boxes
script.js    # pdf-lib operations (merge, embed images, split, target-size
             # compress with PDF.js re-render ladder),
             # drag & drop handling, validation and downloads
docs/        # screenshot used above
```

## Tech

HTML · CSS · Vanilla JavaScript · pdf-lib + PDF.js (CDNs) — no backend, no build step.

## ⭐ Star this repo

If this saved you an upload (and the "sign up to download" wall), a star helps others find it — thank you!

## Author

**Atharva Suryawanshi** — BCA student & developer
Portfolio: https://atharva2565-glitch.github.io/code-with-atharva-portfolio/

## License

MIT — see [LICENSE](LICENSE).
