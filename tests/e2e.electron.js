/**
 * ColdBend Pro — Gerçek Tarayıcı / Electron E2E Test Paketi
 * Çalıştırma: npm run test:e2e
 * Gerçek Chromium DOM, IndexedDB, Three.js WebGL, preload IPC ve A4 printToPDF üzerinde
 * 12 uçtan uca kullanıcı akışını izole geçici profil ile doğrular.
 */
'use strict';

const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'coldbend-e2e-'));
app.setPath('userData', tmpUserData);
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

function cleanupTemp() {
  try {
    fs.rmSync(tmpUserData, { recursive: true, force: true });
  } catch (_) {}
}

let passed = 0;
let failed = 0;

async function runStep(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}\n    ${err && err.stack ? err.stack : err}`);
  }
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const appConsoleErrors = [];
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    // Çevrimdışı testte harici CDN/API ağ hatalarını hariç tut, yerel uygulama hatalarını yakala
    const isExternalNet =
      !sourceId ||
      sourceId.startsWith('https://') ||
      /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to fetch/i.test(message);
    if (level >= 3 && !isExternalNet) {
      appConsoleErrors.push(`${sourceId}:${line} — ${message}`);
    }
  });

  const indexPath = path.join(__dirname, '..', 'index.html');
  await win.loadFile(indexPath);

  // Test kancalarını sayfa bağlamına kur
  await win.webContents.executeJavaScript(`
    (function () {
      window.__e2ePageErrors = [];
      window.__e2eAlertCalls = [];
      window.__capturedDownloads = [];
      window.addEventListener('error', (e) => {
        window.__e2ePageErrors.push(e.message || 'error');
      });
      window.addEventListener('unhandledrejection', (e) => {
        window.__e2ePageErrors.push(String(e.reason || 'unhandledrejection'));
      });
      window.alert = (msg) => {
        window.__e2eAlertCalls.push(String(msg || ''));
      };
      const origCreateObjectURL = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        window.__capturedDownloads.push({
          type: blob && blob.type ? blob.type : '',
          size: blob && typeof blob.size === 'number' ? blob.size : 0,
          blob
        });
        return origCreateObjectURL(blob);
      };
      HTMLAnchorElement.prototype.click = function () {};
      return true;
    })();
  `);

  const evalPage = (code) => win.webContents.executeJavaScript(code, true);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // İlk açılışın oturması için kısa bekleme
  await sleep(250);

  console.log('\nColdBend Pro E2E Test Paketi (Electron Chromium + Gerçek IndexedDB + WebGL):');

  await runStep('1. Açılış, Preload köprüsü, motor ve sürüm rozeti doğrulanır', async () => {
    const res = await evalPage(`({
      versionBadge: document.querySelector('.version-tag')?.textContent || '',
      hasEngine: Boolean(window.ColdBendEngine && typeof window.ColdBendEngine.runCalculations === 'function'),
      hasDB: Boolean(window.ColdBendDB && typeof window.ColdBendDB.saveBendRecord === 'function'),
      desktopVersion: window.coldBendDesktop ? window.coldBendDesktop.version : null,
      hasTriggerPrint: Boolean(window.coldBendDesktop && typeof window.coldBendDesktop.onTriggerPrint === 'function'),
      verdictText: document.getElementById('masterVerdictTitle')?.textContent || '',
      visibility: document.documentElement.style.visibility
    })`);
    assert.ok(res.versionBadge.includes('v2.6.7'), `Beklenen v2.6.7, gelen: ${res.versionBadge}`);
    assert.strictEqual(res.hasEngine, true);
    assert.strictEqual(res.hasDB, true);
    assert.strictEqual(res.desktopVersion, '2.6.7');
    assert.strictEqual(res.hasTriggerPrint, true);
    assert.ok(res.verdictText.includes('KABUL'), `Beklenen KABUL, gelen: ${res.verdictText}`);
    assert.notStrictEqual(res.visibility, 'hidden');
  });

  await runStep('2. Açık / Koyu tema geçişi DOM sınıflarını ve etiketi günceller', async () => {
    const res = await evalPage(`(() => {
      const btn = document.getElementById('btnToggleTheme');
      const wasLight = document.body.classList.contains('light-theme');
      btn.click();
      const firstIsLight = document.body.classList.contains('light-theme');
      const lblAfterFirst = document.getElementById('themeLabel')?.textContent || '';
      btn.click();
      const secondIsLight = document.body.classList.contains('light-theme');
      return { wasLight, firstIsLight, lblAfterFirst, secondIsLight };
    })()`);
    assert.strictEqual(res.firstIsLight, !res.wasLight);
    assert.ok(res.lblAfterFirst.includes(res.firstIsLight ? 'Koyu Tema' : 'Açık Tema'));
    assert.strictEqual(res.secondIsLight, res.wasLight);
  });

  await runStep('3. Hedef açı değişimi KPI, Hüküm, Yarıçap Önerisi, Paso Tablosu ve 2D SVG ile senkronize olur', async () => {
    const res = await evalPage(`(() => {
      const inp = document.getElementById('inpTargetAngle');
      inp.value = '18';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      const failVerdict = document.getElementById('masterVerdictTitle')?.textContent || '';
      const advBadge = document.getElementById('badgeRadiusAdvisor')?.textContent || '';
      const svgCountHigh = document.getElementById('svgDynamicGroup')?.children.length || 0;

      inp.value = '10';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      const passVerdict = document.getElementById('masterVerdictTitle')?.textContent || '';
      const pullsCount = document.getElementById('tbodyPulls')?.querySelectorAll('tr').length || 0;
      const svgCountNorm = document.getElementById('svgDynamicGroup')?.children.length || 0;
      return { failVerdict, advBadge, svgCountHigh, passVerdict, pullsCount, svgCountNorm };
    })()`);
    assert.ok(res.failVerdict.includes('RET'));
    assert.ok(res.advBadge.includes('TEK BORUYA SIĞMAZ'));
    assert.ok(res.svgCountHigh > 0);
    assert.ok(res.passVerdict.includes('KABUL'));
    assert.ok(res.pullsCount >= 2);
    assert.ok(res.svgCountNorm > 0);
  });

  await runStep('4. Yarıçap Öneri Kartı (ASME B31.8 @ 24D) tek tıkla 30D uygular ve KABUL verir', async () => {
    const res = await evalPage(`(() => {
      const std = document.getElementById('selStandard');
      std.value = 'ASME_B31_8';
      std.dispatchEvent(new Event('change', { bubbles: true }));

      const selR = document.getElementById('selRadiusMultiplier');
      selR.value = 'custom';
      selR.dispatchEvent(new Event('change', { bubbles: true }));

      const customR = document.getElementById('inpCustomRadius');
      customR.value = '24';
      customR.dispatchEvent(new Event('input', { bubbles: true }));

      const beforeBadge = document.getElementById('badgeRadiusAdvisor')?.textContent || '';
      document.getElementById('btnApplyRecommendedRadius').click();
      const afterMult = document.getElementById('selRadiusMultiplier')?.value || '';
      const afterVerdict = document.getElementById('masterVerdictTitle')?.textContent || '';

      // BOTAŞ 40D varsayılana dön
      std.value = 'BOTAS_SPEC';
      std.dispatchEvent(new Event('change', { bubbles: true }));
      selR.value = '40';
      selR.dispatchEvent(new Event('change', { bubbles: true }));
      return { beforeBadge, afterMult, afterVerdict };
    })()`);
    assert.ok(res.beforeBadge.includes('YARIÇAP ÖNERİSİ'));
    assert.strictEqual(res.afterMult, '30');
    assert.ok(res.afterVerdict.includes('KABUL'));
  });

  await runStep('5. Eğim (Slope) modalı ters KP sırasını reddeder, geçerli KP ile Overbend açısı aktarır', async () => {
    const res = await evalPage(`(() => {
      document.getElementById('btnOpenSlopeCalc').click();
      const opened = !document.getElementById('slopeModal').hidden;
      document.getElementById('tabSlopeElevation').click();

      const setNum = (id, v) => {
        const el = document.getElementById(id);
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };

      // Ters KP (kp2 < kp1)
      setNum('inpElevKp1', 150);
      setNum('inpElevZ1', 120);
      setNum('inpElevKp2', 100);
      setNum('inpElevZ2', 125);
      setNum('inpElevKp3', 200);
      setNum('inpElevZ3', 121);
      const badBadge = document.getElementById('badgeCalculatedBendType')?.textContent || '';
      const badBtnDisabled = document.getElementById('btnApplyCalculatedSlope').disabled;

      // Geçerli artan KP
      setNum('inpElevKp1', 100);
      setNum('inpElevZ1', 121.5);
      setNum('inpElevKp2', 130);
      setNum('inpElevZ2', 124.5);
      setNum('inpElevKp3', 160);
      setNum('inpElevZ3', 121.2);
      const goodBtnDisabled = document.getElementById('btnApplyCalculatedSlope').disabled;
      document.getElementById('btnApplyCalculatedSlope').click();

      const closed = document.getElementById('slopeModal').hidden;
      const appliedAngle = Number(document.getElementById('inpTargetAngle').value);
      const appliedType = document.getElementById('selBendType').value;

      // Açıyı 10° ye geri al
      setNum('inpTargetAngle', 10);
      return { opened, badBadge, badBtnDisabled, goodBtnDisabled, closed, appliedAngle, appliedType };
    })()`);
    assert.strictEqual(res.opened, true);
    assert.ok(res.badBadge.includes('HATALI KP SIRASI'));
    assert.strictEqual(res.badBtnDisabled, true);
    assert.strictEqual(res.goodBtnDisabled, false);
    assert.strictEqual(res.closed, true);
    assert.ok(Math.abs(res.appliedAngle - 11.99) < 0.05);
    assert.strictEqual(res.appliedType, 'overbend');
  });

  await runStep('6. 3D Bileşik Büküm modalı Sidebend uyguladığında dikiş saat pozisyonu Toast uyarısı tetikler', async () => {
    const res = await evalPage(`(() => {
      document.getElementById('btnOpenCompoundCalc').click();
      const opened = !document.getElementById('compoundModal').hidden;
      const h = document.getElementById('inpHoriAngle');
      const v = document.getElementById('inpVertAngle');
      const hd = document.getElementById('selHoriDir');
      h.value = '8';
      h.dispatchEvent(new Event('input', { bubbles: true }));
      v.value = '0';
      v.dispatchEvent(new Event('input', { bubbles: true }));
      hd.value = 'right';
      hd.dispatchEvent(new Event('change', { bubbles: true }));

      document.getElementById('btnApplyCompoundBend').click();
      const closed = document.getElementById('compoundModal').hidden;
      const bendType = document.getElementById('selBendType').value;
      const toastVisible = !document.getElementById('appToast').hidden;
      const toastText = document.getElementById('appToast').textContent || '';

      // Overbend ve 10° ye geri döndür
      const bt = document.getElementById('selBendType');
      bt.value = 'overbend';
      bt.dispatchEvent(new Event('change', { bubbles: true }));
      const ta = document.getElementById('inpTargetAngle');
      ta.value = '10';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return { opened, closed, bendType, toastVisible, toastText };
    })()`);
    assert.strictEqual(res.opened, true);
    assert.strictEqual(res.closed, true);
    assert.strictEqual(res.bendType, 'sidebend_right');
    assert.strictEqual(res.toastVisible, true);
    assert.ok(res.toastText.includes('Kaynak dikişi'));
  });

  await runStep('7. Otomatik Doğrulama (Self-Test) modalı tüm vakaları çalıştırıp geçirir', async () => {
    const res = await evalPage(`(() => {
      document.getElementById('btnOpenSelfTest').click();
      const opened = !document.getElementById('selfTestModal').hidden;
      const summary = document.getElementById('selfTestSummary')?.textContent || '';
      const rowCount = document.getElementById('tbodySelfTest')?.querySelectorAll('tr').length || 0;
      document.getElementById('btnCloseSelfTestModal').click();
      const closed = document.getElementById('selfTestModal').hidden;
      return { opened, summary, rowCount, closed };
    })()`);
    assert.strictEqual(res.opened, true);
    assert.ok(res.summary.includes('TÜM TESTLER GEÇTİ'));
    assert.ok(res.rowCount >= 10);
    assert.strictEqual(res.closed, true);
  });

  await runStep('8. Gerçek IndexedDB Proje Defteri: Kaydet, Çoklu Proje Filtresi, KPI, Yükle ve Sil', async () => {
    const res = await evalPage(`(async () => {
      window.confirm = () => true;
      const setInput = (id, val) => {
        const el = document.getElementById(id);
        el.value = String(val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };

      setInput('inpProjectName', 'Proje Alfa');
      setInput('inpPipeNo', 'P-101');
      document.getElementById('btnOpenBendLog').click();
      await new Promise(r => setTimeout(r, 120));

      const backend = window.ColdBendDB.getBackendType();
      document.getElementById('btnSaveCurrentBend').click();
      await new Promise(r => setTimeout(r, 120));
      const countAfterFirst = document.getElementById('bendLogCountBadge').textContent;

      // Modalı kapatmadan ikinci projeyi kaydet
      setInput('inpProjectName', 'Proje Beta');
      setInput('inpPipeNo', 'P-202');
      document.getElementById('btnSaveAsNewBend').click();
      await new Promise(r => setTimeout(r, 120));
      const countAfterSecond = document.getElementById('bendLogCountBadge').textContent;
      const projectOptions = [...document.getElementById('selBendLogProject').options].map(o => o.value);

      // Proje Beta filtrele
      const selProj = document.getElementById('selBendLogProject');
      selProj.value = 'Proje Beta';
      selProj.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 100));
      const betaRows = document.getElementById('tbodyBendLog').querySelectorAll('tr').length;
      const kpiTextBeta = document.getElementById('bendLogKpiBar').textContent || '';

      // Filtreyi sıfırla ve P-101 i geri yükle
      selProj.value = 'all';
      selProj.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 100));
      const rowsAll = [...document.getElementById('tbodyBendLog').querySelectorAll('tr')];
      const alfaRow = rowsAll.find(tr => tr.textContent.includes('P-101'));
      const loadBtn = alfaRow.querySelector('button');
      loadBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const loadedPipeNo = document.getElementById('inpPipeNo').value;
      const modalClosedAfterLoad = document.getElementById('bendLogModal').hidden;

      // Tekrar aç ve bir kaydı sil
      document.getElementById('btnOpenBendLog').click();
      await new Promise(r => setTimeout(r, 120));
      const delBtns = [...document.getElementById('tbodyBendLog').querySelectorAll('button')].filter(b => b.textContent === 'Sil');
      delBtns[0].click();
      await new Promise(r => setTimeout(r, 120));
      const countAfterDel = document.getElementById('bendLogCountBadge').textContent;
      document.getElementById('btnCloseBendLogModal').click();

      return {
        backend,
        countAfterFirst,
        countAfterSecond,
        projectOptions,
        betaRows,
        kpiTextBeta,
        loadedPipeNo,
        modalClosedAfterLoad,
        countAfterDel
      };
    })()`);
    assert.strictEqual(res.backend, 'indexeddb');
    assert.strictEqual(res.countAfterFirst, '1');
    assert.strictEqual(res.countAfterSecond, '2');
    assert.ok(res.projectOptions.includes('Proje Alfa') && res.projectOptions.includes('Proje Beta'));
    assert.strictEqual(res.betaRows, 1);
    assert.ok(res.kpiTextBeta.includes('Toplam: 1 Boru'));
    assert.strictEqual(res.loadedPipeNo, 'P-101');
    assert.strictEqual(res.modalClosedAfterLoad, true);
    assert.strictEqual(res.countAfterDel, '1');
  });

  await runStep('9. Zoomlu 2D SVG (tam viewBox + arka plan), CSV/JSON export ve hatalı JSON Toast koruması', async () => {
    const res = await evalPage(`(async () => {
      window.__capturedDownloads.length = 0;
      document.getElementById('btn2dZoomIn').click();
      document.getElementById('btn2dZoomIn').click();
      document.getElementById('btn2dZoomIn').click();
      document.getElementById('btnExportSVG').click();
      document.getElementById('btnExportCSV').click();
      document.getElementById('btnExportJSON').click();

      const svgText = await window.__capturedDownloads[0].blob.text();
      const csvText = await window.__capturedDownloads[1].blob.text();
      const jsonObj = JSON.parse(await window.__capturedDownloads[2].blob.text());

      // Hatalı JSON dosyası içe aktarma testi (alert yerine appToast çalışmalı)
      const alertsBefore = window.__e2eAlertCalls.length;
      const badFile = new File(['{invalid_json'], 'bad.json', { type: 'application/json' });
      importProjectFromJSON(badFile);
      await new Promise(r => setTimeout(r, 80));
      const alertsAfter = window.__e2eAlertCalls.length;
      const toastErrClass = document.getElementById('appToast').className;
      const toastErrText = document.getElementById('appToast').textContent;

      document.getElementById('btn2dReset').click();
      return { svgText, csvText, jsonObj, alertsBefore, alertsAfter, toastErrClass, toastErrText };
    })()`);
    assert.ok(res.svgText.includes('viewBox="0 0 1000 550"'), 'Zoomlu durumda SVG viewBox tam çerçeve olmalı');
    assert.ok(/<rect[^>]+fill="#(?:0b0f19|f8fafc)"/.test(res.svgText), 'SVG tema arka plan rect içermeli');
    assert.ok(res.csvText.includes('Yarıçap Öneri Analizi'));
    assert.ok(res.csvText.includes('Tek Boru Kapasite'));
    assert.ok(typeof res.jsonObj.bendDesign.maxAllowableAngle_deg === 'number');
    assert.ok(res.jsonObj.bendDesign.radiusAdvisor && typeof res.jsonObj.bendDesign.radiusAdvisor.kMin === 'number');
    assert.strictEqual(typeof res.jsonObj.pullSchedule.isPullPitchTight, 'boolean');
    assert.strictEqual(res.alertsBefore, res.alertsAfter);
    assert.ok(res.toastErrClass.includes('fail'));
    assert.ok(res.toastErrText.includes('Dosya okuma hatası'));
  });

  await runStep('10. 3D WebGL sahnesi, kamera önayarları, Binary STL normal bayrakları & Föye Ekle çalışır', async () => {
    const res = await evalPage(`(async () => {
      document.getElementById('tab3D').click();
      await new Promise(r => setTimeout(r, 250));

      document.getElementById('btnCamTop').click();
      document.getElementById('btnCamSide').click();
      document.getElementById('btnCamFront').click();
      document.getElementById('btnCamIso').click();

      window.__capturedDownloads.length = 0;
      document.getElementById('btn3dExportSTL').click();
      const stlBuf = await window.__capturedDownloads[0].blob.arrayBuffer();
      const stlView = new DataView(stlBuf);
      const triCount = stlView.getUint32(80, true);

      document.getElementById('btn3dPrintAttach').click();
      return {
        is3DInitialized,
        hasOuterPipe: Boolean(pipeMesh3D),
        innerFlip: Boolean(pipeInnerMesh3D && pipeInnerMesh3D.userData.stlFlipWinding),
        capCount: Array.isArray(pipeCaps3D) ? pipeCaps3D.filter(m => m && m.isMesh && !(m.userData && m.userData.excludeFromSTL)).length : 0,
        decorExcludedCount: Array.isArray(pipeCaps3D) ? pipeCaps3D.filter(m => m && m.userData && m.userData.excludeFromSTL).length : 0,
        capStartFlip: Boolean(pipeCaps3D && pipeCaps3D[0] && pipeCaps3D[0].userData.stlFlipWinding),
        stlByteLength: stlBuf.byteLength,
        triCount,
        attachPressed: document.getElementById('btn3dPrintAttach').getAttribute('aria-pressed'),
        attachedUrlPrefix: typeof attached3DPrintUrl === 'string' ? attached3DPrintUrl.slice(0, 22) : ''
      };
    })()`);
    assert.strictEqual(res.is3DInitialized, true);
    assert.strictEqual(res.hasOuterPipe, true);
    assert.strictEqual(res.innerFlip, true);
    assert.strictEqual(res.capCount, 2);
    assert.ok(res.decorExcludedCount >= 4, '3D kaynak ağzı/PC/PT dekoratif elemanlar STL dışında tutulmalı');
    assert.strictEqual(res.capStartFlip, true);
    assert.ok(res.triCount > 500, `STL üçgen sayısı çok düşük: ${res.triCount}`);
    assert.strictEqual(res.stlByteLength, 84 + 50 * res.triCount);
    assert.strictEqual(res.attachPressed, 'true');
    assert.strictEqual(res.attachedUrlPrefix, 'data:image/png;base64,');
  });

  await runStep('11. A4 QC Baskı Föyü 3D görseli gömer, @media print modalları gizler ve gerçek PDF üretir', async () => {
    const domCheck = await evalPage(`(() => {
      document.getElementById('btnOpenBendLog').click();
      updatePrintableCard(runCalculations());

      const printCssRules = [];
      for (const sheet of document.styleSheets) {
        try {
          for (const rule of sheet.cssRules) {
            if (rule.type === CSSRule.MEDIA_RULE && rule.conditionText === 'print') {
              for (const inner of rule.cssRules) {
                printCssRules.push(inner.selectorText + ' -> ' + inner.style.display);
              }
            }
          }
        } catch (_) {}
      }

      const cardHidden = document.getElementById('prt3DCard').hidden;
      const imgSrcLen = (document.getElementById('prt3DImage').src || '').length;
      const pullsCount = document.getElementById('prtPullsBody').querySelectorAll('tr').length;
      document.getElementById('btnCloseBendLogModal').click();
      return { cardHidden, imgSrcLen, pullsCount, printCssRules };
    })()`);

    assert.strictEqual(domCheck.cardHidden, false);
    assert.ok(domCheck.imgSrcLen > 100);
    assert.ok(domCheck.pullsCount >= 2);
    assert.ok(
      domCheck.printCssRules.some((r) => r.includes('.modal-backdrop') && r.includes('none')),
      '@media print .modal-backdrop gizleme kuralı bulunamadı'
    );
    assert.ok(
      domCheck.printCssRules.some((r) => r.includes('.app-toast') && r.includes('none')),
      '@media print .app-toast gizleme kuralı bulunamadı'
    );

    const pdfBuf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
    assert.strictEqual(pdfBuf.subarray(0, 4).toString('utf8'), '%PDF');
    assert.ok(pdfBuf.length > 10000, `PDF boyutu beklenenden küçük: ${pdfBuf.length}`);
  });

  await runStep('12. Makine & Takım Danışmanı kaplama astarı ve mevcut makine kıyaslamasını canlı günceller', async () => {
    const res = await evalPage(`(() => {
      const selCoat = document.getElementById('selCoatingType');
      const selSite = document.getElementById('selSiteMachine');

      selCoat.value = 'bare';
      selCoat.dispatchEvent(new Event('change', { bubbles: true }));
      const bareDie = document.getElementById('txtEquipDieLiner')?.textContent || '';

      selCoat.value = '3lpe';
      selCoat.dispatchEvent(new Event('change', { bubbles: true }));
      const peDie = document.getElementById('txtEquipDieLiner')?.textContent || '';

      selSite.value = 'pb_6_20';
      selSite.dispatchEvent(new Event('change', { bubbles: true }));
      const mismatchBadge = document.getElementById('badgeEquipAdvisor')?.textContent || '';

      selSite.value = 'auto';
      selSite.dispatchEvent(new Event('change', { bubbles: true }));
      const autoBadge = document.getElementById('badgeEquipAdvisor')?.textContent || '';
      const prtEquip = document.getElementById('prtEquipmentSummary')?.textContent || '';

      return { bareDie, peDie, mismatchBadge, autoBadge, prtEquip };
    })()`);
    assert.ok(res.bareDie.includes('Standart çelik'));
    assert.ok(res.peDie.includes('Poliüretan'));
    assert.strictEqual(res.mismatchBadge, 'ÇAP UYUMSUZ');
    assert.strictEqual(res.autoBadge, 'UYGUN');
    assert.ok(res.prtEquip.includes('Mandrel:') && res.prtEquip.includes('Sideboom'));
  });

  await runStep('13. Gizli Ağaçta Büküm Easter Egg sahnesi (lastik takoz, tabela, konuşma balonu, egzoz) yüklenir ve temiz çıkar', async () => {
    const res = await evalPage(`(() => {
      document.getElementById('tab3D').click();
      enterTreeBendMode();
      const entered = Boolean(state.isTreeBendMode && treeBendGroup3D && treeBendGroup3D.userData);
      const ud = treeBendGroup3D.userData;
      const hasTire = Boolean(ud.tireBumper);
      const hasSign = Boolean(ud.siteSignGroup);
      const hasBubbles = Boolean(ud.workerSpeech && ud.inspSpeech);
      const puffCount = Array.isArray(ud.exhaustPuffs) ? ud.exhaustPuffs.length : 0;

      renderAnimStep(1);
      const bubbleMid = ud.workerSpeech?.userData?.lastKey || '';

      renderAnimStep(runCalculations().numPulls);
      const bubbleDone = ud.workerSpeech?.userData?.lastKey || '';
      tick3DAmbientEffects(1.25);

      exitTreeBendMode();
      const exitedClean = !state.isTreeBendMode && treeBendGroup3D === null;
      return { entered, hasTire, hasSign, hasBubbles, puffCount, bubbleMid, bubbleDone, exitedClean };
    })()`);
    assert.strictEqual(res.entered, true);
    assert.strictEqual(res.hasTire, true);
    assert.strictEqual(res.hasSign, true);
    assert.strictEqual(res.hasBubbles, true);
    assert.strictEqual(res.puffCount, 6);
    assert.notStrictEqual(res.bubbleMid, res.bubbleDone);
    assert.ok(res.bubbleDone.includes('Tamamdır usta'));
    assert.strictEqual(res.exitedClean, true);
  });

  await runStep('14. Çoklu Boru Büküm Bölücü tek boruya sığmayan açıyı planlar ve tek tıkla tek boru payını uygular', async () => {
    const res = await evalPage(`(() => {
      const inp = document.getElementById('inpTargetAngle');
      const prevAngle = state.targetAngle;
      inp.value = '24';
      inp.dispatchEvent(new Event('input', { bubbles: true }));

      const summaryEl = document.getElementById('multiJointPlanSummary');
      const btnSplit = document.getElementById('btnApplyMultiJointSplit');
      const visibleBefore = summaryEl.style.display !== 'none' && btnSplit.style.display !== 'none';
      const summaryText = summaryEl.textContent || '';

      btnSplit.click();
      const appliedAngle = state.targetAngle;
      const calcAfter = runCalculations();
      const hiddenAfter = btnSplit.style.display === 'none';

      // Sonraki adımlar için varsayılan preset açısına geri dön
      inp.value = String(prevAngle);
      inp.dispatchEvent(new Event('input', { bubbles: true }));

      return { visibleBefore, summaryText, appliedAngle, withinCap: calcAfter.isAngleWithinPipeCapacity, hiddenAfter };
    })()`);
    assert.strictEqual(res.visibleBefore, true);
    assert.ok(res.summaryText.includes('Boru ×') && res.summaryText.includes('Ara Kaynak:'));
    assert.ok(res.appliedAngle > 0 && res.appliedAngle <= 13);
    assert.strictEqual(res.withinCap, true);
    assert.strictEqual(res.hiddenAfter, true);
  });

  await runStep('15. 2D ve 3D paso istasyonu hover tooltip ve tıklama (Raycaster) seçimi çalışır', async () => {
    const res = await evalPage(`(() => {
      document.getElementById('tab2D').click();
      selectPull(null);

      const st3 = document.querySelector('.pull-station-2d');
      const rect2d = st3.getBoundingClientRect();
      st3.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false, clientX: rect2d.left + 4, clientY: rect2d.top + 4 }));
      const tip = document.getElementById('stationTooltip');
      const tipVisible2d = tip.style.display === 'block';
      const tipText2d = tip.textContent || '';

      st3.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const stepAfter2dClick = selectedPullIndex;
      const badgeAfter2d = document.getElementById('badgeActivePull')?.textContent || '';

      // 3D'ye geç ve gerçek Raycaster koordinatı ile başka bir paso seç
      document.getElementById('tab3D').click();
      set3DCameraPreset('side');
      camera3D.updateMatrixWorld();
      const targetMarker = pullMarkers3D[Math.min(4, pullMarkers3D.length - 1)];
      const targetStep = targetMarker.userData.pullStep;
      const projected = targetMarker.position.clone().project(camera3D);
      const rect3d = renderer3D.domElement.getBoundingClientRect();
      const cx = rect3d.left + ((projected.x + 1) / 2) * rect3d.width;
      const cy = rect3d.top + ((-projected.y + 1) / 2) * rect3d.height;

      renderer3D.domElement.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: cx, clientY: cy, buttons: 0 }));
      const tipVisible3d = tip.style.display === 'block';
      const pickedStep = pickPullStep3DAtClientPos(cx, cy);

      renderer3D.domElement.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: cx, clientY: cy, button: 0 }));
      renderer3D.domElement.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: cx, clientY: cy, button: 0 }));
      const stepAfter3dClick = selectedPullIndex;

      // Sürükleme (>= 6px) seçimi bozmamalı
      renderer3D.domElement.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: cx, clientY: cy, button: 0 }));
      renderer3D.domElement.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: cx + 20, clientY: cy + 20, button: 0 }));
      const stepAfterDrag = selectedPullIndex;

      selectPull(null);
      document.getElementById('tab2D').click();
      return { tipVisible2d, tipText2d, stepAfter2dClick, badgeAfter2d, tipVisible3d, targetStep, pickedStep, stepAfter3dClick, stepAfterDrag };
    })()`);
    assert.strictEqual(res.tipVisible2d, true);
    assert.ok(res.tipText2d.includes('Paso #1'));
    assert.strictEqual(res.stepAfter2dClick, 1);
    assert.ok(res.badgeAfter2d.includes('Paso #1/'));
    assert.strictEqual(res.tipVisible3d, true);
    assert.strictEqual(res.pickedStep, res.targetStep);
    assert.strictEqual(res.stepAfter3dClick, res.targetStep);
    assert.strictEqual(res.stepAfterDrag, res.targetStep);
  });

  await runStep('16. İnternetsiz (air-gapped) açılış, PWA dosyaları ve koyu/açık CSS vurgu tokenları doğrulanır', async () => {
    const manifestRaw = fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestRaw);
    assert.strictEqual(manifest.short_name, 'ColdBend Pro');
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'sw.js')));

    const res = await evalPage(`(() => {
      const blockingFonts = document.querySelectorAll('link[href*="fonts.googleapis.com"]').length;
      const prevTheme = state.theme;
      applyTheme('dark');
      const darkAccent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
      const darkBlue = getComputedStyle(document.body).getPropertyValue('--accent-blue').trim();
      applyTheme('light');
      const lightAccent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
      const lightBlue = getComputedStyle(document.body).getPropertyValue('--accent-blue').trim();
      applyTheme(prevTheme);
      return { blockingFonts, darkAccent, darkBlue, lightAccent, lightBlue };
    })()`);
    assert.strictEqual(res.blockingFonts, 0);
    assert.ok(res.darkAccent.length > 0 && res.darkBlue.length > 0);
    assert.ok(res.lightAccent.length > 0 && res.lightBlue.length > 0);
    assert.notStrictEqual(res.darkAccent, res.lightAccent);
  });

  await runStep('17. Tüm E2E akışı boyunca sıfır JS/konsol çalışma zamanı hatası oluştu', async () => {
    const pageErrors = await evalPage('window.__e2ePageErrors');
    assert.deepStrictEqual(pageErrors, []);
    assert.deepStrictEqual(appConsoleErrors, []);
  });

  console.log(`\nE2E Sonucu: ${passed}/${passed + failed} senaryo geçti.`);
  cleanupTemp();
  app.exit(failed === 0 ? 0 : 1);
}).catch((err) => {
  console.error('E2E Başlatma Hatası:', err);
  cleanupTemp();
  app.exit(1);
});
