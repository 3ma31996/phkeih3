// WorkTrack — datasafety.js : status sinkron, backup 3 lapis, export/import & pemulihan
// Lapis 1: folder backup di laptop (File System Access API, Chrome/Edge desktop) — lokasinya bisa diganti.
// Lapis 2: riwayat versi di browser (IndexedDB, 20 versi terakhir + 1 versi terlengkap).
// Lapis 3: tombol Export / Import JSON manual.
(function () {
  "use strict";

  var DATA_KEYS = ['tasks', 'discussions', 'todoList', 'manualRecall', 'categoryCodes', 'presences', 'contacts', 'accounts'];
  var MAX_VERSIONS = 20;
  var FOLDER_MIN_INTERVAL_MS = 10 * 60 * 1000; // tulis file folder maks. tiap 10 menit
  var lastData = null;
  var lastFolderWrite = 0;
  var lastBackupSig = '';
  var backupTimer = null;

  function esc(s) { return ('' + (s == null ? '' : s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function cu() { return window.currentUser; }
  function canRestore() { return cu() && (cu().role === 'admin' || cu().role === 'koordinator'); }
  function total(c) { if (!c) return 0; return (c.tasks || 0) + (c.manualRecall || 0) + (c.discussions || 0) + (c.todoList || 0) + (c.contacts || 0) + (c.presences || 0); }
  function counts(d) { return window._wtCounts ? window._wtCounts(d) : {}; }
  function pickData(src) {
    var o = {};
    DATA_KEYS.forEach(function (k) { o[k] = Array.isArray(src && src[k]) ? src[k] : []; });
    return o;
  }
  function currentData() { return pickData(window); }
  function fmtDate(ts) { try { return new Date(ts).toLocaleString('id-ID'); } catch (e) { return '' + ts; } }
  function ymd(d) { d = d || new Date(); var m = ('0' + (d.getMonth() + 1)).slice(-2), dd = ('0' + d.getDate()).slice(-2); return d.getFullYear() + '-' + m + '-' + dd; }
  function wrap(data, note) {
    return {
      app: 'WorkTrack', format: 1,
      exportedAt: new Date().toISOString(),
      exportedBy: cu() ? cu().name : '',
      note: note || '',
      counts: counts(data),
      data: data
    };
  }

  /* ---------------- IndexedDB ---------------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('IndexedDB tidak tersedia')); return; }
      var r = indexedDB.open('worktrack_safety', 1);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('backups')) d.createObjectStore('backups', { keyPath: 'id', autoIncrement: true });
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), s = t.objectStore(store), out;
        out = fn(s);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error); };
      });
    });
  }
  function kvGet(k) { return tx('kv', 'readonly', function (s) { return s.get(k); }); }
  function kvSet(k, v) { return tx('kv', 'readwrite', function (s) { s.put(v, k); }); }
  function listBackups() {
    return tx('backups', 'readonly', function (s) { return s.getAll(); }).then(function (arr) {
      return (arr || []).sort(function (a, b) { return b.ts - a.ts; });
    });
  }
  function addBackup(data, reason) {
    var rec = { ts: Date.now(), by: cu() ? cu().name : '', reason: reason || 'auto', counts: counts(data), total: total(counts(data)), data: data };
    return tx('backups', 'readwrite', function (s) { s.add(rec); }).then(pruneBackups).then(function () { return rec; });
  }
  function pruneBackups() {
    return listBackups().then(function (arr) {
      if (arr.length <= MAX_VERSIONS) return;
      var keep = {};
      arr.slice(0, MAX_VERSIONS).forEach(function (b) { keep[b.id] = true; });
      // Selalu simpan versi terlengkap, supaya backup baik tidak terdorong keluar oleh data kosong.
      var best = arr.reduce(function (m, b) { return (!m || b.total > m.total) ? b : m; }, null);
      if (best) keep[best.id] = true;
      return tx('backups', 'readwrite', function (s) {
        arr.forEach(function (b) { if (!keep[b.id]) s.delete(b.id); });
      });
    });
  }

  /* ---------------- Folder backup (File System Access API) ---------------- */
  var folderSupported = typeof window.showDirectoryPicker === 'function';
  function getFolder() { return kvGet('folderHandle').catch(function () { return null; }); }
  function folderPerm(h, ask) {
    if (!h || !h.queryPermission) return Promise.resolve('denied');
    var o = { mode: 'readwrite' };
    return h.queryPermission(o).then(function (p) {
      if (p === 'granted' || !ask) return p;
      return h.requestPermission(o);
    });
  }
  function writeFile(dir, name, text) {
    return dir.getFileHandle(name, { create: true }).then(function (fh) {
      return fh.createWritable().then(function (w) { return w.write(text).then(function () { return w.close(); }); });
    });
  }
  function writeFolderBackup(data, force) {
    if (!folderSupported) return Promise.resolve(false);
    if (!force && Date.now() - lastFolderWrite < FOLDER_MIN_INTERVAL_MS) return Promise.resolve(false);
    return getFolder().then(function (h) {
      if (!h) return false;
      return folderPerm(h, false).then(function (p) {
        if (p !== 'granted') { setFolderNeedsPermission(true); return false; }
        setFolderNeedsPermission(false);
        var text = JSON.stringify(wrap(data, 'backup otomatis'), null, 1);
        return writeFile(h, 'worktrack-backup-' + ymd() + '.json', text)
          .then(function () { return writeFile(h, 'worktrack-backup-terbaru.json', text); })
          .then(function () {
            lastFolderWrite = Date.now();
            return kvSet('folderLastWrite', lastFolderWrite).then(function () { return true; });
          });
      });
    }).catch(function (e) { console.warn('Backup folder gagal:', e); return false; });
  }
  function chooseFolder() {
    if (!folderSupported) { alert('Browser ini belum mendukung backup ke folder.\nGunakan Chrome atau Edge versi desktop, atau pakai tombol Export JSON.'); return; }
    window.showDirectoryPicker({ id: 'worktrack-backup', mode: 'readwrite', startIn: 'documents' }).then(function (h) {
      return kvSet('folderHandle', h).then(function () { return kvSet('folderName', h.name); }).then(function () {
        setFolderNeedsPermission(false);
        if (window._dataReady) return writeFolderBackup(currentData(), true);
      });
    }).then(function () { renderModal(); toast('✅ Folder backup diatur. Backup otomatis akan disimpan di folder tersebut.', 'ok'); })
      .catch(function (e) { if (e && e.name !== 'AbortError') alert('Gagal memilih folder: ' + (e.message || e)); });
  }
  function grantFolder() {
    getFolder().then(function (h) {
      if (!h) { chooseFolder(); return; }
      return folderPerm(h, true).then(function (p) {
        if (p === 'granted') {
          setFolderNeedsPermission(false);
          return writeFolderBackup(currentData(), true).then(function () { renderModal(); toast('✅ Backup ke folder aktif kembali.', 'ok'); });
        }
      });
    });
  }
  var needsPerm = false;
  function setFolderNeedsPermission(v) { needsPerm = v; renderStatus(); }

  /* ---------------- Status / banner ---------------- */
  var statusState = 'idle', statusDetail = '', restoreHint = null;
  function ensureStatusEl() {
    var el = document.getElementById('wtSyncStatus');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wtSyncStatus';
      el.className = 'fixed top-2 left-1/2 -translate-x-1/2 z-[60] max-w-[95vw] text-xs font-semibold';
      document.body.appendChild(el);
    }
    return el;
  }
  function renderStatus() {
    var el = ensureStatusEl();
    if (!cu()) { el.innerHTML = ''; return; }
    var html = '';
    if (statusState === 'loading') html = pill('bg-amber-100 text-amber-800 border-amber-300', '⏳ Memuat data dari server… (penyimpanan dikunci sementara)');
    else if (statusState === 'offline') html = pill('bg-amber-100 text-amber-800 border-amber-300', '📶 Koneksi ke server terputus — penyimpanan dikunci agar data tidak tertimpa');
    else if (statusState === 'error') html = pill('bg-red-100 text-red-800 border-red-300', '❌ Sinkronisasi gagal (' + esc(statusDetail) + '). Data belum termuat — jangan input dulu, coba muat ulang halaman.');
    if (restoreHint && canRestore()) {
      html += pill('bg-red-600 text-white border-red-700', '🛑 Data di server jauh lebih sedikit dari backup di perangkat ini (' + esc(fmtDate(restoreHint.ts)) + ', ' + restoreHint.total + ' item). <button onclick="window.WTSafety.openModal()" class="underline ml-1">Buka Pemulihan</button>');
    }
    if (needsPerm) {
      html += pill('bg-blue-50 text-blue-800 border-blue-200', '💾 Backup ke folder laptop perlu izin ulang. <button onclick="window.WTSafety.grantFolder()" class="underline ml-1">Izinkan</button>');
    }
    el.innerHTML = html;
  }
  function pill(cls, text) { return '<div class="mb-1 px-3 py-1.5 rounded-xl border shadow ' + cls + '">' + text + '</div>'; }
  function toast(msg, type) {
    if (type === 'error') { alert(msg); return; }
    if (window.showSystemNotification) window.showSystemNotification(type === 'ok' ? 'Backup & Data' : 'Info', esc(msg), type === 'ok' ? '💾' : 'ℹ️');
  }

  /* ---------------- Hooks dari modul sinkron ---------------- */
  function onServerData(data) {
    lastData = pickData(data);
    clearTimeout(backupTimer);
    backupTimer = setTimeout(function () { runAutoBackup(lastData); }, 3000);
  }
  function runAutoBackup(data) {
    var c = counts(data), sig = JSON.stringify(c) + '|' + JSON.stringify(data).length;
    var p = Promise.resolve();
    if (sig !== lastBackupSig) {
      lastBackupSig = sig;
      p = addBackup(data, 'auto').catch(function (e) { console.warn('Backup browser gagal:', e); });
    }
    p.then(function () { return writeFolderBackup(data, false); }).then(checkRestoreHint);
  }
  function checkRestoreHint() {
    return listBackups().then(function (arr) {
      var best = arr.reduce(function (m, b) { return (!m || b.total > m.total) ? b : m; }, null);
      var now = total(window._serverCounts);
      restoreHint = (best && best.total >= 5 && now < best.total * 0.5) ? best : null;
      renderStatus();
    }).catch(function () {});
  }
  function beforeSave() { /* disediakan untuk perluasan */ }

  /* ---------------- Export / Import / Restore ---------------- */
  function download(obj, name) {
    var blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    if (window.saveAs) { window.saveAs(blob, name); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function exportNow() {
    if (!window._dataReady) { alert('Data server belum termuat, tunggu sebentar.'); return; }
    download(wrap(currentData(), 'export manual'), 'worktrack-export-' + ymd() + '.json');
  }
  function backupNow() {
    if (!window._dataReady) { alert('Data server belum termuat, tunggu sebentar.'); return; }
    var d = currentData();
    addBackup(d, 'manual').then(function () { return writeFolderBackup(d, true); }).then(function (wroteFolder) {
      renderModal();
      toast('✅ Backup tersimpan di browser' + (wroteFolder ? ' dan folder laptop.' : '.'), 'ok');
    });
  }
  function parseImport(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('File bukan JSON WorkTrack.');
    var src = obj.data && typeof obj.data === 'object' ? obj.data : obj;
    var found = DATA_KEYS.some(function (k) { return Array.isArray(src[k]); });
    if (!found) throw new Error('Tidak ditemukan data WorkTrack (tasks, manualRecall, dst.) di file ini.');
    var out = {};
    DATA_KEYS.forEach(function (k) { if (Array.isArray(src[k])) out[k] = src[k]; });
    return out;
  }
  function summary(d) { return DATA_KEYS.filter(function (k) { return d[k]; }).map(function (k) { return k + ': ' + d[k].length; }).join(', '); }

  function applyReplace(d, label) {
    if (!canRestore()) { alert('Hanya Koordinator/Admin yang dapat memulihkan data.'); return; }
    if (!window._dataReady) { alert('Data server belum termuat, tunggu indikator sinkron.'); return; }
    if (!confirm('PULIHKAN (GANTI SEMUA) dari ' + label + '?\n\nIsi: ' + summary(d) + '\n\nData saat ini akan diganti. Sebelum diganti, data saat ini otomatis dibackup dulu.')) return;
    var before = currentData();
    addBackup(before, 'sebelum-pulihkan').then(function () {
      DATA_KEYS.forEach(function (k) {
        if (k === 'accounts' && (!d.accounts || !d.accounts.length)) return; // jangan kosongkan akun
        if (d[k]) window[k] = JSON.parse(JSON.stringify(d[k]));
      });
      return window.saveData({ allowDrop: true });
    }).then(function (ok) {
      if (ok) { window.renderAll && window.renderAll(); restoreHint = null; renderStatus(); renderModal(); alert('✅ Data berhasil dipulihkan.'); }
    });
  }
  function idOf(k, x) { return k === 'categoryCodes' ? (x && x.code) : (x && x.id); }
  function applyMerge(d, label) {
    if (!canRestore()) { alert('Hanya Koordinator/Admin yang dapat mengimpor data.'); return; }
    if (!window._dataReady) { alert('Data server belum termuat, tunggu indikator sinkron.'); return; }
    var plan = {}, totalNew = 0;
    DATA_KEYS.forEach(function (k) {
      if (!d[k] || k === 'accounts') return;
      var have = {};
      (window[k] || []).forEach(function (x) { var i = idOf(k, x); if (i) have[i] = true; });
      var add = d[k].filter(function (x) { var i = idOf(k, x); return !i || !have[i]; });
      if (add.length) { plan[k] = add; totalNew += add.length; }
    });
    if (!totalNew) { alert('Tidak ada data baru — semua item di file sudah ada.'); return; }
    var lines = Object.keys(plan).map(function (k) { return '- ' + k + ': +' + plan[k].length; }).join('\n');
    if (!confirm('TAMBAHKAN data dari ' + label + '?\n\n' + lines + '\n\nData yang sudah ada tidak diubah.')) return;
    addBackup(currentData(), 'sebelum-impor').then(function () {
      Object.keys(plan).forEach(function (k) {
        window[k] = (window[k] || []).concat(plan[k].map(function (x) {
          x = JSON.parse(JSON.stringify(x));
          if (k !== 'categoryCodes' && !x.id) x.id = 'IMP-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
          return x;
        }));
      });
      return window.saveData();
    }).then(function (ok) { if (ok) { window.renderAll && window.renderAll(); renderModal(); alert('✅ Impor selesai: ' + totalNew + ' item ditambahkan.'); } });
  }
  function pickFile(mode) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = parseImport(JSON.parse(r.result));
          if (mode === 'replace') applyReplace(d, 'file "' + f.name + '"'); else applyMerge(d, 'file "' + f.name + '"');
        } catch (e) { alert('❌ ' + (e.message || e)); }
      };
      r.readAsText(f);
    };
    inp.click();
  }
  function restoreVersion(id) {
    listBackups().then(function (arr) {
      var b = arr.find(function (x) { return x.id === id; });
      if (b) applyReplace(b.data, 'backup browser ' + fmtDate(b.ts));
    });
  }
  function downloadVersion(id) {
    listBackups().then(function (arr) {
      var b = arr.find(function (x) { return x.id === id; });
      if (b) download(wrap(b.data, 'backup browser ' + fmtDate(b.ts)), 'worktrack-backup-browser-' + ymd(new Date(b.ts)) + '-' + b.id + '.json');
    });
  }

  /* ---------------- Modal ---------------- */
  function ensureModal() {
    var m = document.getElementById('wtSafetyModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'wtSafetyModal';
    m.className = 'hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4';
    m.innerHTML = '<div class="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">' +
      '<div class="flex justify-between items-center border-b pb-3"><h3 class="font-bold text-slate-900 text-sm sm:text-base">🛡️ Backup & Pemulihan Data</h3>' +
      '<button onclick="window.closeModal(\'wtSafetyModal\')" class="text-slate-400 hover:text-slate-600">✕</button></div>' +
      '<div id="wtSafetyBody" class="space-y-4 text-xs"></div></div>';
    document.body.appendChild(m);
    return m;
  }
  function renderModal() {
    var body = document.getElementById('wtSafetyBody');
    if (!body) return;
    Promise.all([getFolder(), kvGet('folderName').catch(function () { return ''; }), kvGet('folderLastWrite').catch(function () { return 0; }), listBackups().catch(function () { return []; })])
      .then(function (r) {
        var h = r[0], fname = r[1], flast = r[2], versions = r[3];
        var c = window._serverCounts || {};
        var meta = window._lastServerMeta || {};
        var syncTxt = window._dataReady ? '<span class="text-emerald-600 font-bold">● Tersinkron</span>' : '<span class="text-amber-600 font-bold">● Belum tersinkron</span>';
        var html = '';
        html += '<div class="bg-slate-50 border rounded-xl p-3 space-y-1">' +
          '<div class="flex justify-between"><b>Status server</b>' + syncTxt + '</div>' +
          '<div class="text-slate-600">Task: <b>' + (c.tasks || 0) + '</b> · Arsip manual: <b>' + (c.manualRecall || 0) + '</b> · Diskusi: <b>' + (c.discussions || 0) + '</b> · To-Do: <b>' + (c.todoList || 0) + '</b> · Kontak: <b>' + (c.contacts || 0) + '</b></div>' +
          (meta.lastUpdated ? '<div class="text-[11px] text-slate-400">Terakhir disimpan: ' + esc(fmtDate(meta.lastUpdated)) + (meta.lastUpdatedBy ? ' oleh ' + esc(meta.lastUpdatedBy) : '') + '</div>' : '') +
          '</div>';

        html += '<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-800">💾 Lapis 1 — Folder backup di laptop</div>';
        if (!folderSupported) {
          html += '<div class="text-amber-700">Browser ini belum mendukung. Gunakan Chrome/Edge desktop, atau pakai Export JSON di bawah.</div>';
        } else {
          html += '<div class="text-slate-600">' + (h ? 'Folder: <b>' + esc(fname || h.name) + '</b>' + (flast ? ' · terakhir ditulis ' + esc(fmtDate(flast)) : '') : 'Belum dipilih. Backup otomatis akan disimpan sebagai <code>worktrack-backup-TANGGAL.json</code>.') + '</div>' +
            '<div class="flex flex-wrap gap-2">' +
            '<button onclick="window.WTSafety.chooseFolder()" class="bg-slate-800 hover:bg-slate-900 text-white font-bold px-3 py-1.5 rounded-lg">' + (h ? '📁 Ganti Lokasi Folder' : '📁 Pilih Folder Backup') + '</button>' +
            (h && needsPerm ? '<button onclick="window.WTSafety.grantFolder()" class="bg-blue-600 text-white font-bold px-3 py-1.5 rounded-lg">🔓 Izinkan Lagi</button>' : '') +
            '</div><div class="text-[10px] text-slate-400">Bisa diarahkan ke hardisk eksternal/NAS kapan saja. Setelah browser dibuka ulang, browser akan meminta izin 1 klik.</div>';
        }
        html += '</div>';

        html += '<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-800">🗂️ Lapis 2 — Riwayat versi di browser ini (' + versions.length + ')</div>';
        if (!versions.length) html += '<div class="text-slate-400 italic">Belum ada versi tersimpan.</div>';
        else html += '<div class="space-y-1 max-h-48 overflow-y-auto pr-1">' + versions.map(function (b) {
          return '<div class="flex justify-between items-center gap-2 bg-slate-50 border rounded-lg px-2 py-1.5">' +
            '<div class="min-w-0"><div class="font-semibold text-slate-700">' + esc(fmtDate(b.ts)) + ' <span class="text-[10px] text-slate-400">(' + esc(b.reason) + ')</span></div>' +
            '<div class="text-[10px] text-slate-500">Task ' + (b.counts.tasks || 0) + ' · Arsip ' + (b.counts.manualRecall || 0) + ' · total ' + b.total + ' item</div></div>' +
            '<div class="flex gap-1 shrink-0"><button onclick="window.WTSafety.downloadVersion(' + b.id + ')" class="px-2 py-1 rounded bg-white border font-bold" title="Unduh">⬇️</button>' +
            (canRestore() ? '<button onclick="window.WTSafety.restoreVersion(' + b.id + ')" class="px-2 py-1 rounded bg-orange-50 border border-orange-200 text-orange-700 font-bold" title="Pulihkan versi ini">↩️</button>' : '') +
            '</div></div>';
        }).join('') + '</div>';
        html += '<button onclick="window.WTSafety.backupNow()" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg">💾 Backup Sekarang</button></div>';

        html += '<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-800">📤 Lapis 3 — Export / Import manual</div>' +
          '<div class="flex flex-wrap gap-2"><button onclick="window.WTSafety.exportNow()" class="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-lg">⬇️ Export JSON</button>' +
          (canRestore() ? '<button onclick="window.WTSafety.pickFile(\'merge\')" class="bg-amber-500 hover:bg-amber-600 text-white font-bold px-3 py-1.5 rounded-lg">➕ Impor (Tambahkan)</button>' +
            '<button onclick="window.WTSafety.pickFile(\'replace\')" class="bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-1.5 rounded-lg">♻️ Pulihkan (Ganti Semua)</button>' : '') +
          '</div><div class="text-[10px] text-slate-400">"Tambahkan" hanya menambah item yang belum ada (cocok untuk impor histori). "Ganti Semua" untuk pemulihan dari backup. Keduanya otomatis membuat backup sebelum dijalankan. Impor/pemulihan khusus Koordinator & Admin.</div></div>';
        body.innerHTML = html;
      });
  }
  function openModal() { ensureModal(); renderModal(); window.openModal('wtSafetyModal'); }

  function injectSidebarButton() {
    var pw = document.querySelector('button[onclick="window.changeMyPassword()"]');
    if (!pw || document.getElementById('btnWtSafety')) return;
    var b = document.createElement('button');
    b.id = 'btnWtSafety';
    b.className = 'text-xs text-slate-400 hover:text-emerald-400 p-1';
    b.title = 'Backup & Pemulihan Data';
    b.textContent = '🛡️';
    b.onclick = openModal;
    pw.parentNode.insertBefore(b, pw);
  }

  window.WTSafety = {
    setStatus: function (state, detail) { statusState = state; statusDetail = detail || ''; renderStatus(); },
    onServerData: onServerData,
    beforeSave: beforeSave,
    toast: toast,
    openModal: openModal,
    chooseFolder: chooseFolder,
    grantFolder: grantFolder,
    backupNow: backupNow,
    exportNow: exportNow,
    pickFile: pickFile,
    restoreVersion: restoreVersion,
    downloadVersion: downloadVersion,
    renderStatus: renderStatus,
    listBackups: listBackups
  };

  window.addEventListener('DOMContentLoaded', function () {
    injectSidebarButton();
    ensureModal();
    setInterval(renderStatus, 5000);
  });
})();
