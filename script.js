/*
 * PDF Tools — merge, images-to-PDF, split/extract and compress,
 * 100% client-side with pdf-lib. Files are read via FileReader/
 * arrayBuffer and never uploaded anywhere.
 */
(function () {
  'use strict';

  var libReady = typeof window.PDFLib !== 'undefined' && !!window.PDFLib.PDFDocument;
  if (!libReady) {
    $('libError').hidden = false;
  }

  function $(id) { return document.getElementById(id); }

  function fmtSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  var toastTimer = null;
  function showToast(message) {
    var toast = $('toast');
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 3400);
  }

  function downloadBlob(bytes, filename, mime) {
    var blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime || 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return url;
  }

  function makeDownloadButton(label, bytes, filename) {
    var a = document.createElement('a');
    a.className = 'btn primary small';
    a.textContent = label;
    a.download = filename;
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    return a;
  }

  function makeBlobDownloadButton(label, blob, filename) {
    var a = document.createElement('a');
    a.className = 'btn primary small';
    a.textContent = label;
    a.download = filename;
    a.href = URL.createObjectURL(blob);
    return a;
  }

  function canvasToBlobData(canvas, mime, quality) {
    return new Promise(function (resolve) {
      canvas.toBlob(function (b) { resolve(b); }, mime, quality);
    });
  }

  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) {
      btn.dataset.label = btn.textContent;
      btn.disabled = true;
      btn.textContent = busyText || 'Working…';
    } else {
      btn.disabled = false;
      btn.textContent = btn.dataset.label || btn.textContent;
    }
  }

  function guardLib() {
    if (libReady) return true;
    showToast('PDF engine failed to load — check your internet and reload.');
    return false;
  }

  /* ---------------- tabs ---------------- */

  document.querySelectorAll('.tool-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var tool = tab.getAttribute('data-tool');
      document.querySelectorAll('.tool-tab').forEach(function (t) {
        t.classList.toggle('active', t === tab);
      });
      document.querySelectorAll('.tool-panel').forEach(function (panel) {
        panel.hidden = panel.id !== 'panel-' + tool;
      });
    });
  });

  /* ---------------- dropzone + file inputs ---------------- */

  function bindDropzone(zoneId, inputId, onFiles) {
    var zone = $(zoneId);
    var input = $(inputId);
    zone.addEventListener('click', function () { input.click(); });
    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (evt) {
      zone.addEventListener(evt, function (e) {
        e.preventDefault();
        zone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      zone.addEventListener(evt, function (e) {
        e.preventDefault();
        zone.classList.remove('drag-over');
      });
    });
    zone.addEventListener('drop', function (e) {
      var files = Array.from(e.dataTransfer.files || []);
      if (files.length) onFiles(files);
    });
    input.addEventListener('change', function () {
      var files = Array.from(input.files || []);
      input.value = '';
      if (files.length) onFiles(files);
    });
  }

  function isPdfFile(file) {
    return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  }
  function isImageFile(file) {
    return /^image\/(png|jpeg)$/.test(file.type) || /\.(png|jpe?g)$/i.test(file.name);
  }

  /* ---------------- merge ---------------- */

  var mergeFiles = []; // File[]

  function renderMergeList() {
    var list = $('mergeList');
    list.innerHTML = '';
    mergeFiles.forEach(function (file, idx) {
      var li = document.createElement('li');
      li.className = 'file-item';

      var icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.textContent = '📕';

      var main = document.createElement('div');
      main.className = 'file-main';
      var name = document.createElement('div');
      name.className = 'file-name';
      name.textContent = (idx + 1) + '. ' + file.name;
      var meta = document.createElement('div');
      meta.className = 'file-meta';
      meta.textContent = fmtSize(file.size);
      main.appendChild(name);
      main.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'file-actions';
      var up = document.createElement('button');
      up.type = 'button';
      up.className = 'mini-btn';
      up.textContent = '↑';
      up.title = 'Move up';
      up.disabled = idx === 0;
      up.addEventListener('click', function () { moveItem(mergeFiles, idx, -1); renderMergeList(); });
      var down = document.createElement('button');
      down.type = 'button';
      down.className = 'mini-btn';
      down.textContent = '↓';
      down.title = 'Move down';
      down.disabled = idx === mergeFiles.length - 1;
      down.addEventListener('click', function () { moveItem(mergeFiles, idx, 1); renderMergeList(); });
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'mini-btn';
      remove.textContent = '✕';
      remove.title = 'Remove';
      remove.addEventListener('click', function () {
        mergeFiles.splice(idx, 1);
        renderMergeList();
        $('mergeResult').hidden = true;
      });
      actions.appendChild(up);
      actions.appendChild(down);
      actions.appendChild(remove);

      li.appendChild(icon);
      li.appendChild(main);
      li.appendChild(actions);
      list.appendChild(li);
    });

    $('mergeEmpty').hidden = mergeFiles.length > 0;
    $('mergeBtn').disabled = mergeFiles.length < 2 || !libReady;
    $('mergeClearBtn').disabled = mergeFiles.length === 0;
  }

  function moveItem(arr, idx, dir) {
    var j = idx + dir;
    if (j < 0 || j >= arr.length) return;
    var t = arr[idx];
    arr[idx] = arr[j];
    arr[j] = t;
  }

  function addMergeFiles(files) {
    var added = 0;
    files.forEach(function (f) {
      if (isPdfFile(f)) { mergeFiles.push(f); added++; }
    });
    if (!added) {
      showToast('Only PDF files are supported here.');
      return;
    }
    if (added < files.length) showToast('Skipped ' + (files.length - added) + ' non-PDF file(s).');
    $('mergeResult').hidden = true;
    renderMergeList();
  }

  $('mergeClearBtn').addEventListener('click', function () {
    mergeFiles = [];
    $('mergeResult').hidden = true;
    renderMergeList();
  });

  $('mergeBtn').addEventListener('click', async function () {
    if (!guardLib() || mergeFiles.length < 2) return;
    var btn = $('mergeBtn');
    setBusy(btn, true, 'Merging…');
    try {
      var out = await PDFLib.PDFDocument.create();
      var totalPages = 0;
      for (var i = 0; i < mergeFiles.length; i++) {
        var bytes = await mergeFiles[i].arrayBuffer();
        var src;
        try {
          src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        } catch (e) {
          throw new Error('Could not read "' + mergeFiles[i].name + '" — it may be corrupted or password-protected.');
        }
        var pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(function (p) { out.addPage(p); });
        totalPages += src.getPageCount();
      }
      var outBytes = await out.save();
      var box = $('mergeResult');
      box.hidden = false;
      box.innerHTML = '';
      var msg = document.createElement('div');
      msg.innerHTML = 'Merged <b>' + mergeFiles.length + ' files</b> into <b>' + totalPages + ' pages</b> · ' + fmtSize(outBytes.length);
      box.appendChild(msg);
      box.appendChild(makeDownloadButton('⬇ Download merged.pdf', outBytes, 'merged.pdf'));
      showToast('Merged PDF ready.');
    } catch (e) {
      showToast(e.message || 'Merge failed.');
    } finally {
      setBusy(btn, false);
    }
  });

  /* ---------------- images to PDF ---------------- */

  var imageFiles = []; // { file, url }

  function renderImagesList() {
    var list = $('imagesList');
    list.innerHTML = '';
    imageFiles.forEach(function (entry, idx) {
      var li = document.createElement('li');
      li.className = 'file-item';

      var img = document.createElement('img');
      img.className = 'thumb';
      img.src = entry.url;
      img.alt = '';

      var main = document.createElement('div');
      main.className = 'file-main';
      var name = document.createElement('div');
      name.className = 'file-name';
      name.textContent = (idx + 1) + '. ' + entry.file.name;
      var meta = document.createElement('div');
      meta.className = 'file-meta';
      meta.textContent = fmtSize(entry.file.size);
      main.appendChild(name);
      main.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'file-actions';
      var up = document.createElement('button');
      up.type = 'button'; up.className = 'mini-btn'; up.textContent = '↑'; up.title = 'Move up';
      up.disabled = idx === 0;
      up.addEventListener('click', function () { moveItem(imageFiles, idx, -1); renderImagesList(); });
      var down = document.createElement('button');
      down.type = 'button'; down.className = 'mini-btn'; down.textContent = '↓'; down.title = 'Move down';
      down.disabled = idx === imageFiles.length - 1;
      down.addEventListener('click', function () { moveItem(imageFiles, idx, 1); renderImagesList(); });
      var remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'mini-btn'; remove.textContent = '✕'; remove.title = 'Remove';
      remove.addEventListener('click', function () {
        URL.revokeObjectURL(entry.url);
        imageFiles.splice(idx, 1);
        $('imagesResult').hidden = true;
        renderImagesList();
      });
      actions.appendChild(up);
      actions.appendChild(down);
      actions.appendChild(remove);

      li.appendChild(img);
      li.appendChild(main);
      li.appendChild(actions);
      list.appendChild(li);
    });

    $('imagesEmpty').hidden = imageFiles.length > 0;
    $('imagesBtn').disabled = imageFiles.length === 0 || !libReady;
    $('imagesClearBtn').disabled = imageFiles.length === 0;
  }

  function addImageFiles(files) {
    var added = 0;
    files.forEach(function (f) {
      if (isImageFile(f)) {
        imageFiles.push({ file: f, url: URL.createObjectURL(f) });
        added++;
      }
    });
    if (!added) {
      showToast('Only PNG and JPG images are supported here.');
      return;
    }
    if (added < files.length) showToast('Skipped ' + (files.length - added) + ' unsupported file(s).');
    $('imagesResult').hidden = true;
    renderImagesList();
  }

  $('imagesClearBtn').addEventListener('click', function () {
    imageFiles.forEach(function (e) { URL.revokeObjectURL(e.url); });
    imageFiles = [];
    $('imagesResult').hidden = true;
    renderImagesList();
  });

  function detectImageKind(bytes, file) {
    if (bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
    if (bytes.length > 3 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) return 'png';
    return /png/i.test(file.type || '') ? 'png' : 'jpg';
  }

  $('imagesBtn').addEventListener('click', async function () {
    if (!guardLib() || !imageFiles.length) return;
    var btn = $('imagesBtn');
    setBusy(btn, true, 'Creating PDF…');
    try {
      var doc = await PDFLib.PDFDocument.create();
      var A4 = { w: 595.28, h: 841.89 };
      var margin = parseInt($('imagesMargin').value, 10) || 0;
      var orient = $('imagesOrientation').value;

      for (var i = 0; i < imageFiles.length; i++) {
        var entry = imageFiles[i];
        var bytes = new Uint8Array(await entry.file.arrayBuffer());
        var kind = detectImageKind(bytes, entry.file);
        var image = kind === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

        var pageW = A4.w, pageH = A4.h;
        if (orient === 'landscape' || (orient === 'auto' && image.width > image.height)) {
          pageW = A4.h; pageH = A4.w;
        }
        var availW = Math.max(10, pageW - margin * 2);
        var availH = Math.max(10, pageH - margin * 2);
        var scale = Math.min(availW / image.width, availH / image.height);
        var w = image.width * scale;
        var h = image.height * scale;
        var page = doc.addPage([pageW, pageH]);
        page.drawImage(image, {
          x: (pageW - w) / 2,
          y: (pageH - h) / 2,
          width: w,
          height: h
        });
      }
      var outBytes = await doc.save();
      var box = $('imagesResult');
      box.hidden = false;
      box.innerHTML = '';
      var msg = document.createElement('div');
      msg.innerHTML = 'Created a <b>' + imageFiles.length + '-page PDF</b> · ' + fmtSize(outBytes.length);
      box.appendChild(msg);
      box.appendChild(makeDownloadButton('⬇ Download images.pdf', outBytes, 'images.pdf'));
      showToast('PDF created from images.');
    } catch (e) {
      showToast('Could not create that PDF — one of the images may be corrupted.');
    } finally {
      setBusy(btn, false);
    }
  });

  /* ---------------- split / extract ---------------- */

  var splitFile = null;
  var splitPageCount = 0;

  function renderSingleFile(infoEl, file, pages) {
    infoEl.hidden = !file;
    if (!file) { infoEl.innerHTML = ''; return; }
    infoEl.innerHTML = '';
    var icon = document.createElement('span');
    icon.className = 'file-icon';
    icon.textContent = '📕';
    var main = document.createElement('div');
    main.className = 'file-main';
    var name = document.createElement('div');
    name.className = 'file-name';
    name.textContent = file.name;
    var meta = document.createElement('div');
    meta.className = 'file-meta';
    meta.textContent = fmtSize(file.size) + (pages ? ' · ' + pages + (pages === 1 ? ' page' : ' pages') : '');
    main.appendChild(name);
    main.appendChild(meta);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'mini-btn';
    remove.textContent = '✕';
    remove.title = 'Remove file';
    remove.addEventListener('click', function () {
      if (infoEl.id === 'splitFileInfo') { splitFile = null; splitPageCount = 0; $('splitBtn').disabled = true; $('splitResult').hidden = true; }
      else if (infoEl.id === 'compressFileInfo') { compressFile = null; $('compressBtn').disabled = true; $('compressResult').hidden = true; }
      else if (infoEl.id === 'organizeFileInfo') {
        organizeFile = null; organizePages = []; organizeLoadToken++;
        $('organizeGrid').innerHTML = ''; $('organizeGrid').hidden = true;
        $('organizeEmpty').hidden = false; $('organizeBtn').disabled = true; $('organizeResult').hidden = true;
      } else { toimagesFile = null; $('toimagesBtn').disabled = true; $('toimagesResult').hidden = true; }
      renderSingleFile(infoEl, null);
    });

    infoEl.appendChild(icon);
    infoEl.appendChild(main);
    infoEl.appendChild(remove);
  }

  async function loadSinglePdf(file, infoEl) {
    var bytes = await file.arrayBuffer();
    var doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    return doc.getPageCount();
  }

  async function handleSplitFiles(files) {
    var pdfs = files.filter(isPdfFile);
    if (!pdfs.length) { showToast('Only PDF files are supported here.'); return; }
    if (!guardLib()) return;
    var file = pdfs[0];
    try {
      var pages = await loadSinglePdf(file, $('splitFileInfo'));
      splitFile = file;
      splitPageCount = pages;
      renderSingleFile($('splitFileInfo'), file, pages);
      $('splitBtn').disabled = false;
      $('splitResult').hidden = true;
      $('splitError').hidden = true;
    } catch (e) {
      showToast('Could not read that PDF — it may be corrupted or password-protected.');
    }
  }

  function parsePageRange(text, total) {
    var picked = new Set();
    var tokens = text.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
    if (!tokens.length) throw new Error('Enter pages like 1-3, 5');
    tokens.forEach(function (tok) {
      var m = tok.match(/^(\d+)\s*-\s*(\d+)$/);
      var single = tok.match(/^(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a < 1 || b < a || b > total) throw new Error('Pages must be between 1 and ' + total + '.');
        for (var i = a; i <= b; i++) picked.add(i - 1);
      } else if (single) {
        var n = parseInt(single[1], 10);
        if (n < 1 || n > total) throw new Error('Pages must be between 1 and ' + total + '.');
        picked.add(n - 1);
      } else {
        throw new Error('Page format looks wrong — use like 1-3, 5');
      }
    });
    return Array.from(picked).sort(function (a, b) { return a - b; });
  }

  $('splitBtn').addEventListener('click', async function () {
    if (!guardLib() || !splitFile) return;
    var btn = $('splitBtn');
    var mode = document.querySelector('input[name="splitMode"]:checked').value;
    var errEl = $('splitError');
    errEl.hidden = true;
    setBusy(btn, true, 'Splitting…');
    try {
      var bytes = await splitFile.arrayBuffer();
      var src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      var box = $('splitResult');
      box.hidden = false;
      box.innerHTML = '';

      if (mode === 'extract') {
        var indices = parsePageRange($('splitRange').value, src.getPageCount());
        var out = await PDFLib.PDFDocument.create();
        var pages = await out.copyPages(src, indices);
        pages.forEach(function (p) { out.addPage(p); });
        var outBytes = await out.save();
        var msg = document.createElement('div');
        msg.innerHTML = 'Extracted <b>' + indices.length + ' page(s)</b> · ' + fmtSize(outBytes.length);
        box.appendChild(msg);
        box.appendChild(makeDownloadButton('⬇ Download extracted.pdf', outBytes, 'extracted.pdf'));
      } else {
        var msg2 = document.createElement('div');
        msg2.innerHTML = 'Split into <b>' + src.getPageCount() + ' single-page PDFs</b> — download each below:';
        box.appendChild(msg2);
        var wrap = document.createElement('div');
        wrap.className = 'page-downloads';
        for (var i = 0; i < src.getPageCount(); i++) {
          var single = await PDFLib.PDFDocument.create();
          var copied = await single.copyPages(src, [i]);
          copied.forEach(function (p) { single.addPage(p); });
          var singleBytes = await single.save();
          wrap.appendChild(makeDownloadButton('Page ' + (i + 1), singleBytes, 'page-' + (i + 1) + '.pdf'));
        }
        box.appendChild(wrap);
      }
      showToast('Split done.');
    } catch (e) {
      errEl.textContent = e.message || 'Split failed.';
      errEl.hidden = false;
      if (mode === 'extract') {
        // keep result box hidden on parse errors
        $('splitResult').hidden = true;
      }
    } finally {
      setBusy(btn, false);
    }
  });

  document.querySelectorAll('input[name="splitMode"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      var isExtract = radio.value === 'extract' && radio.checked;
      $('splitRange').disabled = !isExtract;
      $('splitBtn').textContent = isExtract ? 'Extract pages' : 'Split all pages';
      $('splitRange').closest('label').style.opacity = isExtract ? '1' : '0.5';
    });
  });

  /* ---------------- compress ---------------- */

  var compressFile = null;

  async function handleCompressFiles(files) {
    var pdfs = files.filter(isPdfFile);
    if (!pdfs.length) { showToast('Only PDF files are supported here.'); return; }
    if (!guardLib()) return;
    var file = pdfs[0];
    try {
      var pages = await loadSinglePdf(file, $('compressFileInfo'));
      compressFile = file;
      renderSingleFile($('compressFileInfo'), file, pages);
      $('compressBtn').disabled = false;
      $('compressResult').hidden = true;
    } catch (e) {
      showToast('Could not read that PDF — it may be corrupted or password-protected.');
    }
  }

  /* Target-size compression:
     1) already under target  -> offer the original
     2) lossless structural squeeze (object streams) if it fits
     3) otherwise re-render pages as JPEGs at decreasing quality/scale
        (PDF.js) until the target is met — text becomes non-selectable
        in that mode, so it only happens when the user opts in. */
  var pdfjsPromise = null;

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(window.pdfjsLib); };
      s.onerror = function () { reject(new Error('Could not load the PDF renderer.')); };
      document.head.appendChild(s);
    });
  }

  function loadPdfJs() {
    if (!pdfjsPromise) {
      pdfjsPromise = loadScriptOnce('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js')
        .then(function (lib) {
          lib.GlobalWorkerOptions.workerSrc =
            'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
          return lib;
        });
    }
    return pdfjsPromise;
  }

  function canvasToJpegBlob(canvas, quality) {
    return canvasToBlobData(canvas, 'image/jpeg', quality);
  }

  async function rasterCompressToTarget(bytes, targetBytes) {
    var pdfjs = await loadPdfJs();
    var src = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
    var attempts = [
      { scale: 2, q: 0.85 }, { scale: 1.5, q: 0.75 }, { scale: 1.25, q: 0.65 },
      { scale: 1, q: 0.55 }, { scale: 0.85, q: 0.45 }, { scale: 0.7, q: 0.35 },
      { scale: 0.55, q: 0.25 }, { scale: 0.4, q: 0.18 }
    ];
    var best = null;
    for (var a = 0; a < attempts.length; a++) {
      var attempt = attempts[a];
      var out = await PDFLib.PDFDocument.create();
      for (var i = 1; i <= src.numPages; i++) {
        var page = await src.getPage(i);
        var viewport = page.getViewport({ scale: attempt.scale });
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        var ctx2 = canvas.getContext('2d');
        ctx2.fillStyle = '#ffffff';
        ctx2.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx2, viewport: viewport }).promise;
        if (page.cleanup) page.cleanup();
        var blob = await canvasToJpegBlob(canvas, attempt.q);
        var imgBytes = new Uint8Array(await blob.arrayBuffer());
        var emb = await out.embedJpg(imgBytes);
        var newPage = out.addPage([viewport.width, viewport.height]);
        newPage.drawImage(emb, { x: 0, y: 0, width: viewport.width, height: viewport.height });
      }
      var saved = await out.save();
      if (!best || saved.length < best.bytes.length) {
        best = { bytes: saved, quality: attempt.q, scale: attempt.scale, hit: saved.length <= targetBytes };
      }
      if (saved.length <= targetBytes) return best;
    }
    if (src.destroy) src.destroy();
    return best;
  }

  document.querySelectorAll('.preset[data-kb]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      $('compressTargetKb').value = chip.getAttribute('data-kb');
      document.querySelectorAll('.preset[data-kb]').forEach(function (c) {
        c.classList.toggle('active', c === chip);
      });
    });
  });

  $('compressBtn').addEventListener('click', async function () {
    if (!guardLib() || !compressFile) return;
    var btn = $('compressBtn');
    var targetKb = parseFloat($('compressTargetKb').value);
    if (!Number.isFinite(targetKb) || targetKb < 10) {
      showToast('Enter a target size of at least 10 KB.');
      return;
    }
    var targetBytes = Math.round(targetKb * 1024);
    var allowImages = $('compressAllowImages').checked;
    setBusy(btn, true, 'Compressing…');
    try {
      var bytes = await compressFile.arrayBuffer();
      var before = bytes.byteLength;
      var box = $('compressResult');
      box.hidden = false;
      box.innerHTML = '';
      var msg = document.createElement('div');

      function showResult(html, outBytes, label, filename) {
        msg.innerHTML = html;
        box.appendChild(msg);
        box.appendChild(makeDownloadButton(label, outBytes, filename));
      }

      if (before <= targetBytes) {
        showResult(
          'Before: <b>' + fmtSize(before) + '</b> · After: <b>' + fmtSize(before) + '</b> — this file is already under your ' +
          fmtSize(targetBytes) + ' target, so no compression is needed.',
          new Uint8Array(bytes), '⬇ Download original.pdf', 'original.pdf');
        showToast('Already under your target size.');
        return;
      }

      var doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      var structural = await doc.save({ useObjectStreams: true });

      if (structural.length <= targetBytes) {
        var pct1 = Math.round((1 - structural.length / before) * 100);
        showResult(
          'Before: <b>' + fmtSize(before) + '</b> · After: <b>' + fmtSize(structural.length) + '</b> · saved <b>' + pct1 + '%</b>' +
          ' · Mode: lossless structural compression — target met ✓',
          structural, '⬇ Download compressed.pdf', 'compressed.pdf');
        showToast('Compressed to your target size.');
        return;
      }

      if (!allowImages) {
        var useStructural = structural.length < before;
        var afterNoImg = useStructural ? structural.length : before;
        var pct2 = Math.round((1 - afterNoImg / before) * 100);
        showResult(
          'Before: <b>' + fmtSize(before) + '</b> · After: <b>' + fmtSize(afterNoImg) + '</b> · saved <b>' + pct2 + '%</b>' +
          ' — still above your ' + fmtSize(targetBytes) + ' target. Enable image conversion to go smaller.',
          useStructural ? structural : new Uint8Array(bytes),
          useStructural ? '⬇ Download compressed.pdf' : '⬇ Download original.pdf',
          useStructural ? 'compressed.pdf' : 'original.pdf');
        showToast('Lossless compression could not reach the target.');
        return;
      }

      btn.textContent = 'Re-rendering pages…';
      var raster = await rasterCompressToTarget(bytes, targetBytes);
      if (!raster || !raster.bytes) throw new Error('Image recompression failed.');

      var useRaster = raster.bytes.length < structural.length;
      var finalBytes = useRaster ? raster.bytes : structural;
      var savedPct = Math.round((1 - finalBytes.length / before) * 100);
      var modeText = useRaster
        ? 'Image recompression (quality ' + Math.round(raster.quality * 100) + '%, scale ' + raster.scale + '×) — page text is no longer selectable'
        : 'Lossless structural compression';
      var targetText = finalBytes.length <= targetBytes
        ? 'target met ✓'
        : 'closest possible to your ' + fmtSize(targetBytes) + ' target';

      showResult(
        'Before: <b>' + fmtSize(before) + '</b> · After: <b>' + fmtSize(finalBytes.length) + '</b> · saved <b>' + savedPct + '%</b>' +
        '<br>Mode: ' + modeText + ' · ' + targetText,
        finalBytes, '⬇ Download compressed.pdf', 'compressed.pdf');
      showToast(finalBytes.length <= targetBytes ? 'Compressed to your target size.' : 'Smallest possible version ready.');
    } catch (e) {
      showToast('Could not compress that PDF: ' + (e.message || e));
    } finally {
      setBusy(btn, false);
    }
  });

  /* ---------------- organize: rotate / delete pages ---------------- */

  var organizeFile = null;
  var organizePages = []; // { index, rotation (user-added), baseRotation, deleted, canvas }
  var organizePdfjsDoc = null;
  var organizeLoadToken = 0;

  function organizeTotalRotation(p) {
    return ((p.baseRotation || 0) + (p.rotation || 0)) % 360;
  }

  async function renderOrganizeThumb(p) {
    if (!organizePdfjsDoc || !p.canvas) return;
    try {
      var page = await organizePdfjsDoc.getPage(p.index + 1);
      var base = page.getViewport({ scale: 1 });
      var scale = 320 / base.width;
      var viewport = page.getViewport({ scale: scale, rotation: organizeTotalRotation(p) });
      p.canvas.width = Math.max(1, Math.floor(viewport.width));
      p.canvas.height = Math.max(1, Math.floor(viewport.height));
      var ctx = p.canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
      await page.render({ canvasContext: ctx, viewport: viewport }).promise;
      if (page.cleanup) page.cleanup();
    } catch (e) { /* blank tile is fine */ }
  }

  function updateOrganizeButton() {
    var alive = organizePages.filter(function (p) { return !p.deleted; }).length;
    $('organizeBtn').disabled = !organizeFile || !libReady || alive === 0;
  }

  function renderOrganizeGrid() {
    var grid = $('organizeGrid');
    grid.innerHTML = '';
    organizePages.forEach(function (p) {
      var tile = document.createElement('div');
      tile.className = 'page-tile' + (p.deleted ? ' deleted' : '');

      var canvas = document.createElement('canvas');
      p.canvas = canvas;
      tile.appendChild(canvas);

      var label = document.createElement('div');
      label.className = 'page-label';
      function paintLabel() {
        label.textContent = 'Page ' + (p.index + 1) + (p.rotation ? ' · rotated ' + p.rotation + '°' : '');
      }
      paintLabel();
      tile.appendChild(label);

      var actions = document.createElement('div');
      actions.className = 'page-actions';

      var rotateBtn = document.createElement('button');
      rotateBtn.type = 'button';
      rotateBtn.className = 'mini-btn';
      rotateBtn.textContent = '⟳ Rotate';
      rotateBtn.title = 'Rotate this page 90 degrees';
      rotateBtn.addEventListener('click', async function () {
        p.rotation = (p.rotation + 90) % 360;
        paintLabel();
        $('organizeResult').hidden = true;
        await renderOrganizeThumb(p);
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'mini-btn';
      function paintDelete() { deleteBtn.textContent = p.deleted ? 'Undo' : '✕ Delete'; }
      paintDelete();
      deleteBtn.addEventListener('click', function () {
        p.deleted = !p.deleted;
        tile.classList.toggle('deleted', p.deleted);
        paintDelete();
        $('organizeResult').hidden = true;
        updateOrganizeButton();
      });

      actions.appendChild(rotateBtn);
      actions.appendChild(deleteBtn);
      tile.appendChild(actions);
      grid.appendChild(tile);
    });

    grid.hidden = organizePages.length === 0;
    $('organizeEmpty').hidden = organizePages.length > 0;
    updateOrganizeButton();
    organizePages.forEach(function (p) { renderOrganizeThumb(p); });
  }

  async function handleOrganizeFiles(files) {
    var pdfs = files.filter(isPdfFile);
    if (!pdfs.length) { showToast('Only PDF files are supported here.'); return; }
    if (!guardLib()) return;
    var token = ++organizeLoadToken;
    var file = pdfs[0];
    try {
      var pageCount = await loadSinglePdf(file, $('organizeFileInfo'));
      var bytes = await file.arrayBuffer();
      var doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      var pdfjs = await loadPdfJs();
      organizePdfjsDoc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
      if (token !== organizeLoadToken) return;
      organizeFile = file;
      organizePages = [];
      for (var i = 0; i < pageCount; i++) {
        organizePages.push({
          index: i,
          rotation: 0,
          baseRotation: doc.getPage(i).getRotation().angle || 0,
          deleted: false,
          canvas: null
        });
      }
      renderSingleFile($('organizeFileInfo'), file, pageCount);
      $('organizeResult').hidden = true;
      renderOrganizeGrid();
    } catch (e) {
      if (token === organizeLoadToken) {
        showToast('Could not read that PDF — it may be corrupted or password-protected.');
      }
    }
  }

  $('organizeBtn').addEventListener('click', async function () {
    if (!guardLib() || !organizeFile) return;
    var alive = organizePages.filter(function (p) { return !p.deleted; });
    if (!alive.length) { showToast('Keep at least one page.'); return; }
    var btn = $('organizeBtn');
    setBusy(btn, true, 'Creating PDF…');
    try {
      var bytes = await organizeFile.arrayBuffer();
      var src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      var out = await PDFLib.PDFDocument.create();
      var copied = await out.copyPages(src, alive.map(function (p) { return p.index; }));
      copied.forEach(function (page, j) {
        page.setRotation(PDFLib.degrees(organizeTotalRotation(alive[j])));
        out.addPage(page);
      });
      var outBytes = await out.save();
      var rotatedCount = alive.filter(function (p) { return p.rotation !== 0; }).length;
      var removedCount = organizePages.length - alive.length;
      var box = $('organizeResult');
      box.hidden = false;
      box.innerHTML = '';
      var msg = document.createElement('div');
      msg.innerHTML = 'Created a <b>' + alive.length + '-page PDF</b> · ' + fmtSize(outBytes.length) +
        (rotatedCount ? ' · <b>' + rotatedCount + '</b> page(s) rotated' : '') +
        (removedCount ? ' · <b>' + removedCount + '</b> page(s) removed' : '');
      box.appendChild(msg);
      box.appendChild(makeDownloadButton('⬇ Download organized.pdf', outBytes, 'organized.pdf'));
      showToast('Organized PDF ready.');
    } catch (e) {
      showToast('Could not create that PDF: ' + (e.message || e));
    } finally {
      setBusy(btn, false);
    }
  });

  /* ---------------- PDF to images ---------------- */

  var toimagesFile = null;
  var jszipPromise = null;

  function loadJsZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (!jszipPromise) {
      jszipPromise = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
        s.onload = function () { resolve(window.JSZip); };
        s.onerror = function () { reject(new Error('Could not load the ZIP library.')); };
        document.head.appendChild(s);
      });
    }
    return jszipPromise;
  }

  async function handleToImagesFiles(files) {
    var pdfs = files.filter(isPdfFile);
    if (!pdfs.length) { showToast('Only PDF files are supported here.'); return; }
    if (!guardLib()) return;
    var file = pdfs[0];
    try {
      var pages = await loadSinglePdf(file, $('toimagesFileInfo'));
      toimagesFile = file;
      renderSingleFile($('toimagesFileInfo'), file, pages);
      $('toimagesBtn').disabled = false;
      $('toimagesResult').hidden = true;
    } catch (e) {
      showToast('Could not read that PDF — it may be corrupted or password-protected.');
    }
  }

  $('toimagesBtn').addEventListener('click', async function () {
    if (!toimagesFile) return;
    var btn = $('toimagesBtn');
    var format = $('toimagesFormat').value;
    var scale = parseFloat($('toimagesScale').value) || 2;
    var mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    var ext = format === 'jpg' ? 'jpg' : 'png';
    setBusy(btn, true, 'Converting…');
    try {
      var pdfjs = await loadPdfJs();
      var bytes = await toimagesFile.arrayBuffer();
      var src = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
      var box = $('toimagesResult');
      box.hidden = false;
      box.innerHTML = '';
      var msg = document.createElement('div');
      msg.innerHTML = 'Converted <b>' + src.numPages + ' page(s)</b> to ' + ext.toUpperCase() + ' at ' + scale + '× resolution:';
      box.appendChild(msg);

      var wrap = document.createElement('div');
      wrap.className = 'page-downloads';
      var blobs = [];
      for (var i = 1; i <= src.numPages; i++) {
        btn.textContent = 'Converting page ' + i + ' of ' + src.numPages + '…';
        var page = await src.getPage(i);
        var viewport = page.getViewport({ scale: scale });
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
        if (page.cleanup) page.cleanup();
        var blob = await canvasToBlobData(canvas, mime, 0.92);
        var name = 'page-' + (i < 10 ? '0' : '') + i + '.' + ext;
        blobs.push({ blob: blob, name: name });
        wrap.appendChild(makeBlobDownloadButton('Page ' + i + ' · ' + fmtSize(blob.size), blob, name));
      }
      if (src.destroy) src.destroy();
      box.appendChild(wrap);

      if (blobs.length > 1) {
        var zipBtn = document.createElement('button');
        zipBtn.type = 'button';
        zipBtn.className = 'btn primary small';
        zipBtn.textContent = '⬇ Download all pages (.zip)';
        zipBtn.addEventListener('click', async function () {
          zipBtn.disabled = true;
          var old = zipBtn.textContent;
          zipBtn.textContent = 'Zipping…';
          try {
            var JSZipLib = await loadJsZip();
            var archive = new JSZipLib();
            blobs.forEach(function (b) { archive.file(b.name, b.blob); });
            var zipBlob = await archive.generateAsync({ type: 'blob' });
            downloadBlob(zipBlob, 'pdf-pages-images.zip', 'application/zip');
            showToast('ZIP ready — all ' + blobs.length + ' pages included.');
          } catch (e) {
            showToast('Could not create the ZIP: ' + (e.message || e));
          } finally {
            zipBtn.disabled = false;
            zipBtn.textContent = old;
          }
        });
        box.appendChild(zipBtn);
      }
      showToast('Pages converted to images.');
    } catch (e) {
      showToast('Could not convert that PDF: ' + (e.message || e));
    } finally {
      setBusy(btn, false);
    }
  });

  /* ---------------- wire dropzones ---------------- */

  bindDropzone('mergeDrop', 'mergeInput', addMergeFiles);
  bindDropzone('imagesDrop', 'imagesInput', addImageFiles);
  bindDropzone('splitDrop', 'splitInput', handleSplitFiles);
  bindDropzone('compressDrop', 'compressInput', handleCompressFiles);
  bindDropzone('organizeDrop', 'organizeInput', handleOrganizeFiles);
  bindDropzone('toimagesDrop', 'toimagesInput', handleToImagesFiles);

  /* ---------------- init ---------------- */

  renderMergeList();
  renderImagesList();
  if (!libReady) {
    ['mergeBtn', 'imagesBtn', 'splitBtn', 'compressBtn', 'organizeBtn', 'toimagesBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = true;
    });
  }

  /* Offline support (PWA): register the service worker over http(s). */
  if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline is a bonus, never fatal */ });
    });
  }

  /* Test/automation hook */
  window.PdfTools = {
    ready: libReady,
    getState: function () {
      return {
        mergeCount: mergeFiles.length,
        imageCount: imageFiles.length,
        hasSplit: !!splitFile,
        splitPages: splitPageCount,
        hasCompress: !!compressFile,
        hasOrganize: !!organizeFile,
        organizePages: organizePages.length,
        organizeAlive: organizePages.filter(function (p) { return !p.deleted; }).length,
        hasToImages: !!toimagesFile
      };
    }
  };
})();
