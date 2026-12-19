/**
 * ColdBend Pro - Local Project & Bend Log Database (IndexedDB + Memory Fallback)
 * Zero dependencies: dual-mode UMD for browser (<script src="db.js">) and Node.js tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColdBendDB = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const DB_NAME = 'ColdBendProDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'bends';
  const SCHEMA_VERSION = 1;

  const memoryStore = new Map();
  let dbPromise = null;
  let activeBackend = 'memory';

  function hasIndexedDB() {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'bend_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function openDB() {
    if (!hasIndexedDB()) {
      activeBackend = 'memory';
      return Promise.resolve(null);
    }
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
            store.createIndex('projectName', 'projectName', { unique: false });
            store.createIndex('pipeNo', 'pipeNo', { unique: false });
            store.createIndex('chainageKP', 'chainageKP', { unique: false });
          }
        };
        req.onsuccess = (e) => {
          activeBackend = 'indexeddb';
          const db = e.target.result;
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          activeBackend = 'memory';
          dbPromise = null;
          resolve(null);
        };
        req.onblocked = () => {
          activeBackend = 'memory';
          resolve(null);
        };
      } catch (err) {
        activeBackend = 'memory';
        dbPromise = null;
        resolve(null);
      }
    });

    return dbPromise;
  }

  function getBackendType() {
    return activeBackend;
  }

  function sanitizeStateSnapshot(st) {
    const src = st || {};
    const snap = cloneData(src);
    delete snap.theme;
    delete snap.isTreeBendMode;
    return snap;
  }

  function buildRecordFromState(st, calc, asBuiltEval, existingId = null) {
    const s = st || {};
    const c = calc || {};
    const ab = asBuiltEval || {};
    const now = new Date().toISOString();

    return {
      id: existingId || generateId(),
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
      projectName: String(s.projectName || 'Adsız Proje').trim(),
      lineSection: String(s.lineSection || '').trim(),
      chainageKP: String(s.chainageKP || '').trim(),
      pipeNo: String(s.pipeNo || '').trim(),
      heatNo: String(s.heatNo || '').trim(),
      reportNo: String(s.reportNo || '').trim(),
      standard: String(s.standard || 'BOTAS_SPEC'),
      od: Number(s.od) || 0,
      npsLabel: String(s.npsLabel || ''),
      t_nom: Number(s.t_nom) || 0,
      length: Number(s.length) || 0,
      bendType: String(s.bendType || 'overbend'),
      targetAngle: Number(s.targetAngle) || 0,
      radiusMultiplier: Number(s.radiusMultiplier) || 0,
      numPulls: Number(c.numPulls) || 0,
      overallPass: Boolean(c.overallPass),
      asBuiltStatus: String(ab.overallStatus || 'neutral'),
      state: sanitizeStateSnapshot(s)
    };
  }

  async function saveBendRecord(record) {
    if (!record || typeof record !== 'object') {
      throw new Error('Geçersiz büküm kaydı.');
    }
    const now = new Date().toISOString();
    const id = record.id || generateId();

    const db = await openDB();
    if (!db) {
      const existing = memoryStore.get(id);
      const toSave = cloneData({
        ...record,
        id,
        schemaVersion: SCHEMA_VERSION,
        createdAt: (existing && existing.createdAt) || record.createdAt || now,
        updatedAt: now
      });
      memoryStore.set(id, toSave);
      return cloneData(toSave);
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        let savedRecord = null;
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result;
          savedRecord = cloneData({
            ...record,
            id,
            schemaVersion: SCHEMA_VERSION,
            createdAt: (existing && existing.createdAt) || record.createdAt || now,
            updatedAt: now
          });
          store.put(savedRecord);
        };
        getReq.onerror = () => reject(getReq.error || new Error('Veritabanı okuma hatası.'));
        tx.oncomplete = () => resolve(cloneData(savedRecord));
        tx.onerror = () => reject(tx.error || new Error('Veritabanı yazma hatası.'));
        tx.onabort = () => reject(tx.error || new Error('Veritabanı işlemi iptal edildi.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function getBendRecord(id) {
    if (!id) return null;
    const db = await openDB();
    if (!db) {
      const hit = memoryStore.get(id);
      return hit ? cloneData(hit) : null;
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_NAME], 'readonly');
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () => resolve(req.result ? cloneData(req.result) : null);
        req.onerror = () => reject(req.error || new Error('Kayıt okuma hatası.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function applyFilterAndSort(rows, filter = {}) {
    const q = String(filter.query || '').trim().toLowerCase();
    const verdict = filter.verdict || 'all';
    const projectName = filter.projectName || 'all';

    return rows
      .filter((r) => {
        if (projectName && projectName !== 'all' && String(r.projectName || '') !== projectName) return false;
        if (verdict === 'pass' && !r.overallPass) return false;
        if (verdict === 'fail' && r.overallPass) return false;
        if (!q) return true;
        const haystack = [
          r.projectName,
          r.lineSection,
          r.chainageKP,
          r.pipeNo,
          r.heatNo,
          r.reportNo,
          r.standard,
          r.npsLabel
        ].join(' ').toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  function getProjectNames(records) {
    const set = new Set();
    (records || []).forEach((r) => {
      const name = String((r && r.projectName) || '').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }

  function summarizeBendRecords(records) {
    const list = Array.isArray(records) ? records : [];
    const total = list.length;
    let passCount = 0;
    let failCount = 0;
    let asBuiltDone = 0;
    let asBuiltPass = 0;
    list.forEach((r) => {
      if (r && r.overallPass) passCount += 1;
      else failCount += 1;
      const ab = r && r.asBuiltStatus;
      if (ab === 'pass' || ab === 'warn' || ab === 'fail') {
        asBuiltDone += 1;
        if (ab === 'pass') asBuiltPass += 1;
      }
    });
    const asBuiltPct = total > 0 ? Math.round((asBuiltDone / total) * 100) : 0;
    return { total, passCount, failCount, asBuiltDone, asBuiltPass, asBuiltPct };
  }

  function findDuplicatePipeRecord(records, pipeNo, projectName = '', excludeId = null) {
    const normPipe = String(pipeNo || '').trim().toLowerCase();
    if (!normPipe) return null;
    const normProj = String(projectName || '').trim().toLowerCase();
    for (const r of (records || [])) {
      if (!r || r.id === excludeId) continue;
      const rPipe = String(r.pipeNo || '').trim().toLowerCase();
      if (rPipe !== normPipe) continue;
      if (normProj && String(r.projectName || '').trim().toLowerCase() !== normProj) continue;
      return r;
    }
    return null;
  }

  async function listBendRecords(filter = {}) {
    const db = await openDB();
    if (!db) {
      return applyFilterAndSort(Array.from(memoryStore.values()).map(cloneData), filter);
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_NAME], 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve(applyFilterAndSort(req.result || [], filter));
        req.onerror = () => reject(req.error || new Error('Kayıt listeleme hatası.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function deleteBendRecord(id) {
    if (!id) return false;
    const db = await openDB();
    if (!db) {
      return memoryStore.delete(id);
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_NAME], 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error || new Error('Kayıt silme hatası.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function clearAllRecords() {
    const db = await openDB();
    if (!db) {
      memoryStore.clear();
      return true;
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_NAME], 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error || new Error('Veritabanı temizleme hatası.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function exportDatabasePayload(records, appVersion = '2.6.5') {
    return {
      application: 'ColdBend Pro Database',
      schemaVersion: SCHEMA_VERSION,
      appVersion: String(appVersion),
      exportedAt: new Date().toISOString(),
      count: Array.isArray(records) ? records.length : 0,
      records: Array.isArray(records) ? records.map(cloneData) : []
    };
  }

  function parseDatabasePayload(json) {
    if (!json || typeof json !== 'object') {
      throw new Error('Geçersiz veritabanı dosyası: JSON nesnesi bekleniyor.');
    }
    if (!Array.isArray(json.records)) {
      throw new Error('Geçersiz veritabanı dosyası: "records" dizisi bulunamadı.');
    }
    return json.records.filter((r) => r && typeof r === 'object' && r.state && typeof r.state === 'object');
  }

  async function importRecordsBulk(records) {
    if (!Array.isArray(records)) return { imported: 0, skipped: 0 };
    const valid = [];
    let skipped = 0;
    for (const rec of records) {
      if (!rec || typeof rec !== 'object' || !rec.state || typeof rec.state !== 'object') {
        skipped += 1;
      } else {
        valid.push(rec);
      }
    }
    if (valid.length === 0) return { imported: 0, skipped };

    const now = new Date().toISOString();
    const db = await openDB();
    if (!db) {
      valid.forEach((rec) => {
        const id = rec.id || generateId();
        const existing = memoryStore.get(id);
        const toSave = cloneData({
          ...rec,
          id,
          schemaVersion: SCHEMA_VERSION,
          createdAt: (existing && existing.createdAt) || rec.createdAt || now,
          updatedAt: now
        });
        memoryStore.set(id, toSave);
      });
      return { imported: valid.length, skipped };
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        valid.forEach((rec) => {
          const id = rec.id || generateId();
          const getReq = store.get(id);
          getReq.onsuccess = () => {
            const existing = getReq.result;
            const toSave = cloneData({
              ...rec,
              id,
              schemaVersion: SCHEMA_VERSION,
              createdAt: (existing && existing.createdAt) || rec.createdAt || now,
              updatedAt: now
            });
            store.put(toSave);
          };
        });
        tx.oncomplete = () => resolve({ imported: valid.length, skipped });
        tx.onerror = () => reject(tx.error || new Error('Toplu içe aktarma veritabanı hatası.'));
        tx.onabort = () => reject(tx.error || new Error('Toplu içe aktarma işlemi iptal edildi.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function buildBendLogCSV(records, csvCellFn) {
    const esc = typeof csvCellFn === 'function'
      ? csvCellFn
      : (v) => {
          let s = v === null || v === undefined ? '' : String(v).replace(/\r?\n/g, ' ');
          if (/^[=@]/.test(s) || (/^[+-]/.test(s) && /[a-zA-Z(|!]/.test(s))) s = "'" + s;
          return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
    const row = (arr) => arr.map(esc).join(';');
    const lines = [
      'sep=;',
      row([
        'Proje Adı',
        'Hat / Lot',
        'KP',
        'Boru No',
        'Heat No',
        'Rapor No',
        'Standart',
        'Çap (OD mm)',
        'Et Kalınlığı (mm)',
        'Boy (m)',
        'Büküm Tipi',
        'Hedef Açı (°)',
        'Yarıçap (D)',
        'Paso Sayısı',
        'Genel Hüküm',
        'As-Built QC',
        'Güncelleme Tarihi'
      ])
    ];

    (records || []).forEach((r) => {
      const abLabel = r.asBuiltStatus === 'pass'
        ? 'KABUL'
        : r.asBuiltStatus === 'warn'
          ? 'ŞARTLI'
          : r.asBuiltStatus === 'fail'
            ? 'RET'
            : 'BEKLENİYOR';
      lines.push(row([
        r.projectName || '-',
        r.lineSection || '-',
        r.chainageKP || '-',
        r.pipeNo || '-',
        r.heatNo || '-',
        r.reportNo || '-',
        r.standard || '-',
        Number(r.od || 0).toFixed(1),
        Number(r.t_nom || 0).toFixed(2),
        Number(r.length || 0).toFixed(2),
        r.bendType || '-',
        Number(r.targetAngle || 0).toFixed(2),
        r.radiusMultiplier ? `${r.radiusMultiplier}D` : '-',
        String(r.numPulls || 0),
        r.overallPass ? 'KABUL' : 'RET',
        abLabel,
        r.updatedAt ? String(r.updatedAt).slice(0, 19).replace('T', ' ') : '-'
      ]));
    });

    return '\uFEFF' + lines.join('\r\n');
  }

  return {
    SCHEMA_VERSION,
    getBackendType,
    openDB,
    buildRecordFromState,
    saveBendRecord,
    getBendRecord,
    listBendRecords,
    deleteBendRecord,
    clearAllRecords,
    exportDatabasePayload,
    parseDatabasePayload,
    importRecordsBulk,
    buildBendLogCSV,
    getProjectNames,
    summarizeBendRecords,
    findDuplicatePipeRecord
  };
});
