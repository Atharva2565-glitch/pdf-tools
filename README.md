# PDF Tools

Free PDF utilities that run **100% in your browser** — merge PDFs, turn images into a PDF, split/extract pages, compress files to a target size, rotate/delete pages, and convert PDF pages to images. No uploads, no signup, no watermark, no file-size tricks: your documents never leave your device.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-2ea44f?style=for-the-badge)](https://atharva2565-glitch.github.io/pdf-tools/)
[![GitHub Stars](https://img.shields.io/github/stars/Atharva2565-glitch/pdf-tools?style=for-the-badge)](https://github.com/Atharva2565-glitch/pdf-tools/stargazers)
![License](https://img.shields.io/github/license/Atharva2565-glitch/pdf-tools?style=for-the-badge)

![Demo: touring Merge, Rotate/Delete with page thumbnails, PDF to Images results, and Compress with the 100 KB online-forms preset](docs/demo.gif)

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
- Presets named by use-case: **100 KB · online forms**, 200 KB · college forms, 500 KB · email, 1 MB · WhatsApp
- If still too large, pages are progressively re-rendered as JPEGs at decreasing quality/scale (PDF.js) until the file fits — or the smallest possible version is offered and labelled honestly
- Already under target? It says so and offers the original. You can also disable image conversion to stay lossless-only

### 🧭 Rotate / Delete Pages
- Every page shown as a thumbnail (rendered locally with PDF.js)
- **Rotate** any page 90° per click — original page rotation is preserved and added to yours
- **Delete** pages you don't need (with Undo), then download the rebuilt PDF

### 🖼️ PDF to Images
- Convert every page to **PNG or JPG** at 1× / 2× / 3× resolution
- Download pages individually, or **all pages as one ZIP**

## Privacy

Everything is processed locally with [pdf-lib](https://pdf-lib.js.org). Files are read with the File API and never sent anywhere — you can even disconnect after the page loads and keep working. The site is also a **PWA**: after the first visit it installs like an app and all six tools work offline.

## Run locally

```bash
git clone https://github.com/Atharva2565-glitch/pdf-tools.git
cd pdf-tools
python -m http.server 8000
# visit http://localhost:8000   (pdf-lib loads from CDN once)
```

## Project structure

```
index.html   # tabbed tools layout (merge / images / split / compress /
             # organize / pdf-to-images) + SEO meta, FAQ + structured data
styles.css   # warm paper theme, dropzones, file lists, page thumbnails, FAQ
script.js    # pdf-lib operations + PDF.js thumbnails/rendering, JSZip export,
             # drag & drop handling, validation and downloads
sw.js + manifest.webmanifest + icons/   # PWA offline support
sitemap.xml  # search engines
docs/        # demo.gif, screenshot.png, social-preview.png
```

## Tech

HTML · CSS · Vanilla JavaScript · pdf-lib + PDF.js + JSZip (CDNs) — no backend, no build step.

## ⭐ Star this repo

If this saved you an upload (and the "sign up to download" wall), a star helps others find it — thank you!

## Author

**Atharva Suryawanshi** — BCA student & developer
Portfolio: https://atharva2565-glitch.github.io/code-with-atharva-portfolio/

## License

MIT — see [LICENSE](LICENSE).
