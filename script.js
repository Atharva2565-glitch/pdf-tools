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
      else { compressFile = null; $('compressBtn').disabled = true; $('compressResult').hidden = true; }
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

  $('compressBtn').addEventListener('click', async function () {
    if (!guardLib() || !compressFile) return;
    var btn = $('compressBtn');
    setBusy(btn, true, 'Compressing…');
    try {
      var bytes = await compressFile.arrayBuffer();
      var doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      var outBytes = await doc.save({ useObjectStreams: true });
      var before = bytes.byteLength;
      var after = outBytes.length;
      var box = $('compressResult');
      box.hidden = false;
      box.innerHTML = '';
      var msg = document.createElement('div');
      if (after < before) {
        var savedPct = Math.round((1 - after / before) * 100);
        msg.innerHTML = 'Before: <b>' + fmtSize(before) + '</b> · After: <b>' + fmtSize(after) + '</b> · saved <b>' + savedPct + '%</b>';
        box.appendChild(msg);
        box.appendChild(makeDownloadButton('⬇ Download compressed.pdf', outBytes, 'compressed.pdf'));
      } else {
        msg.innerHTML = 'Before: <b>' + fmtSize(before) + '</b> · After: <b>' + fmtSize(after) + '</b> — this file is already optimized, so compressing would not shrink it.';
        box.appendChild(msg);
        box.appendChild(makeDownloadButton('⬇ Download original.pdf', new Uint8Array(bytes), 'original.pdf'));
      }
      showToast('Compression done.');
    } catch (e) {
      showToast('Could not compress that PDF.');
    } finally {
      setBusy(btn, false);
    }
  });

  /* ---------------- wire dropzones ---------------- */

  bindDropzone('mergeDrop', 'mergeInput', addMergeFiles);
  bindDropzone('imagesDrop', 'imagesInput', addImageFiles);
  bindDropzone('splitDrop', 'splitInput', handleSplitFiles);
  bindDropzone('compressDrop', 'compressInput', handleCompressFiles);

  /* ---------------- init ---------------- */

  renderMergeList();
  renderImagesList();
  if (!libReady) {
    ['mergeBtn', 'imagesBtn', 'splitBtn', 'compressBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = true;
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
        hasCompress: !!compressFile
      };
    }
  };
})();
