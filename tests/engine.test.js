const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const engine = require('../engine.js');
const db = require('../db.js');

const {
  PRESETS,
  parseLocaleFloat,
  clampNum,
  csvCell,
  getNominalNpsInches,
  getPipeMillWallTolerance,
  calculateMinimumBendRadiusMultiplier,
  getStandardCriteria,
  validateClockSafety,
  getTemperatureDeratingFactor,
  getBendingMachineClass,
  recommendBendingEquipment,
  runCalculations,
  calculateAsBuiltEvaluation,
  parseColdBendJSON,
  sanitizeDxfText,
  generateDXFContent,
  runSelfTestSuite,
  buildBinarySTLFromTriangles,
  planMultiJointBend,
  recommendBendRadius,
  calcSlopeDeflection,
  calcCompoundBend
} = engine;

function makeBaseState(overrides = {}) {
  return {
    ...PRESETS.botas_36,
    gradeName: 'API 5L X70',
    designTemp: 20.0,
    manualPulls: null,
    girthWeldInBend: false,
    girthWeldDist: 6.0,
    projectName: 'Doğal Gaz İletim Hattı - Faz 2',
    lineSection: 'Lot 3',
    chainageKP: 'KP 154+280',
    pipeNo: 'P-1284',
    heatNo: 'H-9832A',
    reportNo: 'CFB-2026-0042',
    npsLabel: 'NPS 36"',
    customCriteria: {
      minMult: 30,
      maxAllowOvality: 2.5,
      maxAllowRipplePct: 1.0,
      enforceMillTolThinning: false
    },
    asBuilt: {
      spoolNo: 'SP-01',
      measuredAngle: null,
      measuredWT: null,
      measuredOvality: null,
      measuredRipple: 0.0,
      inspector: '',
      date: '2026-12-02'
    },
    ...overrides
  };
}

describe('1. Standartlar ve Min. Yarıçap Matrisi', () => {
  it('ASME B31.8, B31.4 ve CSA Z662 çap basamaklarını doğru döndürür', () => {
    const cases = [
      [273.1, 18], // NPS 10 <= 12
      [323.9, 18], // NPS 12
      [355.6, 21], // NPS 14
      [406.4, 24], // NPS 16
      [457.2, 27], // NPS 18
      [508.0, 30], // NPS 20
      [914.4, 30]  // NPS 36
    ];
    for (const std of ['ASME_B31_8', 'ASME_B31_4', 'CSA_Z662']) {
      for (const [od, expected] of cases) {
        assert.equal(calculateMinimumBendRadiusMultiplier(std, od), expected, `${std} OD=${od}`);
      }
      const crit = getStandardCriteria(std, 914.4, 14.3, 'SAWH');
      assert.equal(crit.maxAllowOvality, 2.5);
      assert.equal(crit.maxAllowRipplePct, 1.0);
      assert.equal(crit.enforceMillTolThinning, false);
    }
  });

  it('EN 1594 Avrupa standardı limitlerini doğru uygular', () => {
    assert.equal(calculateMinimumBendRadiusMultiplier('EN_1594', 323.9), 20);
    assert.equal(calculateMinimumBendRadiusMultiplier('EN_1594', 610.0), 30);
    assert.equal(calculateMinimumBendRadiusMultiplier('EN_1594', 914.4), 40);
    const crit = getStandardCriteria('EN_1594', 914.4, 14.3, 'SAWH');
    assert.equal(crit.maxAllowOvality, 2.0);
    assert.equal(crit.maxAllowRipplePct, 0.5);
    assert.equal(crit.enforceMillTolThinning, false);
  });

  it('BOTAS_SPEC sıkı şartname limitlerini uygular', () => {
    assert.equal(calculateMinimumBendRadiusMultiplier('BOTAS_SPEC', 323.9), 18);
    assert.equal(calculateMinimumBendRadiusMultiplier('BOTAS_SPEC', 406.4), 24);
    assert.equal(calculateMinimumBendRadiusMultiplier('BOTAS_SPEC', 610.0), 30);
    assert.equal(calculateMinimumBendRadiusMultiplier('BOTAS_SPEC', 914.4), 40);
    const crit = getStandardCriteria('BOTAS_SPEC', 914.4, 14.3, 'SAWH');
    assert.equal(crit.maxAllowOvality, 2.0);
    assert.equal(crit.maxAllowRipplePct, 0.5);
    assert.equal(crit.enforceMillTolThinning, true);
  });

  it('CUSTOM_SPEC kullanıcı kriterlerini uygular ve sınırları kırpar', () => {
    const custom = { minMult: 55, maxAllowOvality: 1.75, maxAllowRipplePct: 0.6, enforceMillTolThinning: true };
    const crit = getStandardCriteria('CUSTOM_SPEC', 914.4, 14.3, 'SAWH', custom);
    assert.equal(crit.minMult, 55);
    assert.equal(crit.maxAllowOvality, 1.75);
    assert.equal(crit.maxAllowRipplePct, 0.6);
    assert.equal(crit.enforceMillTolThinning, true);

    const clamped = getStandardCriteria('CUSTOM_SPEC', 914.4, 14.3, 'SAWH', {
      minMult: 200,
      maxAllowOvality: 0.1,
      maxAllowRipplePct: 20
    });
    assert.equal(clamped.minMult, 100);
    assert.equal(clamped.maxAllowOvality, 0.5);
    assert.equal(clamped.maxAllowRipplePct, 5);
  });

  it('getNominalNpsInches NPS 12 ve altını 12 döndürür, üstünü inçe çevirir', () => {
    assert.equal(getNominalNpsInches(273.1), 12);
    assert.equal(getNominalNpsInches(323.9), 12);
    assert.equal(getNominalNpsInches(610.0), 24);
    assert.equal(getNominalNpsInches(914.4), 36);
  });
});

describe('2. API 5L Tablo 11 Üretim Et Kalınlığı Toleransı', () => {
  it('SMLS dikişsiz borularda tüm et kalınlığı aralıklarını doğru hesaplar', () => {
    assert.equal(getPipeMillWallTolerance(4.0, 'SMLS').minusTolMm, 0.5);
    assert.equal(getPipeMillWallTolerance(16.0, 'SMLS').minusTolMm, 2.0);
    assert.equal(getPipeMillWallTolerance(25.0, 'SMLS').minusTolMm, 3.0);
    assert.equal(getPipeMillWallTolerance(40.0, 'SMLS').minusTolMm, 4.0);
  });

  it('SAWH/SAWL kaynaklı borularda tüm et kalınlığı aralıklarını doğru hesaplar', () => {
    assert.equal(getPipeMillWallTolerance(5.0, 'SAWH').minusTolMm, 0.5);
    assert.ok(Math.abs(getPipeMillWallTolerance(14.3, 'SAWH').minusTolMm - 1.43) < 1e-9);
    assert.equal(getPipeMillWallTolerance(15.0, 'SAWL').minusTolMm, 1.5);
    assert.equal(getPipeMillWallTolerance(22.0, 'SAWL').minusTolMm, 1.5);
  });
});

describe('3. Kaynak Dikiş Saat Yönü Güvenliği', () => {
  it('SMLS boruda her zaman güvenli döner', () => {
    const res = validateClockSafety('overbend', '12', 90, 'SMLS');
    assert.equal(res.isSafe, true);
    assert.equal(res.badgeClass, 'pass');
  });

  it('Overbend/Sagbend için saat 3 ve 9 güvenli, 12 ve 6 ret, ±10° toleranslıdır', () => {
    assert.equal(validateClockSafety('overbend', '3', 0, 'SAWH').isSafe, true);
    assert.equal(validateClockSafety('sagbend', '9', 180, 'SAWH').isSafe, true);
    assert.equal(validateClockSafety('overbend', '12', 90, 'SAWH').isSafe, false);
    assert.equal(validateClockSafety('sagbend', '6', -90, 'SAWH').isSafe, false);
    assert.equal(validateClockSafety('overbend', 'custom', 10, 'SAWH').isSafe, true);
    assert.equal(validateClockSafety('overbend', 'custom', 11, 'SAWH').isSafe, false);
  });

  it('Sidebend için saat 12 ve 6 güvenli, 3 ve 9 ret, ±10° toleranslıdır', () => {
    assert.equal(validateClockSafety('sidebend_right', '12', 90, 'SAWL').isSafe, true);
    assert.equal(validateClockSafety('sidebend_left', '6', -90, 'SAWL').isSafe, true);
    assert.equal(validateClockSafety('sidebend_right', '3', 0, 'SAWL').isSafe, false);
    assert.equal(validateClockSafety('sidebend_left', '9', 180, 'SAWL').isSafe, false);
    assert.equal(validateClockSafety('sidebend_right', 'custom', 80, 'SAWL').isSafe, true);
    assert.equal(validateClockSafety('sidebend_right', 'custom', 79, 'SAWL').isSafe, false);
  });

  it('Compound 3D bükümde roll açısını raporlar', () => {
    const res = validateClockSafety('compound', '3', 0, 'SAWH', 36.87);
    assert.equal(res.isSafe, true);
    assert.match(res.desc, /36\.9°/);
  });
});

describe('4. Sıcaklık Düşümü ve Makine Sınıfı', () => {
  it('ASME Tablo 841.1.8-1 sıcaklık faktörünü ve lineer enterpolasyonu doğrular', () => {
    assert.equal(getTemperatureDeratingFactor(20), 1.0);
    assert.equal(getTemperatureDeratingFactor(121.1), 1.0);
    assert.equal(getTemperatureDeratingFactor(148.9), 0.967);
    assert.equal(getTemperatureDeratingFactor(232.2), 0.867);
    assert.equal(getTemperatureDeratingFactor(250), 0.867);
    const mid = getTemperatureDeratingFactor((121.1 + 148.9) / 2);
    assert.ok(Math.abs(mid - (1.0 + 0.967) / 2) < 1e-6);
  });

  it('Büküm makinesi sınıfı ve kapasite aşımını tespit eder', () => {
    const ok = getBendingMachineClass(914.4, 800);
    assert.equal(ok.capacityTon, 1100);
    assert.equal(ok.isSufficient, true);

    const over = getBendingMachineClass(914.4, 1250);
    assert.equal(over.isSufficient, false);
    assert.ok(over.utilPercent > 100);
  });

  it('recommendBendingEquipment otomatik terfi, mevcut makine kıyaslama ve kalıp/mandrel/sideboom önerir', () => {
    // 1. BOTAŞ 36" (914.4 x 14.3 mm X70, 12m, 3LPE): saha tasarım yükü > nominal, D/t > 40 => Mandrel ZORUNLU, min 14m reach rod
    const baseEq = recommendBendingEquipment(makeBaseState({ coatingType: '3lpe' }));
    assert.ok(baseEq.fieldDesignMomentKnm > baseEq.nominalMomentKnm);
    assert.equal(baseEq.siteCheck.status, 'pass');
    assert.equal(baseEq.siteCheck.badge, 'UYGUN');
    assert.equal(baseEq.tooling.mandrelLevel, 'ZORUNLU');
    assert.equal(baseEq.tooling.minReachRodM, 14);
    assert.ok(baseEq.tooling.dieLiner.includes('Poliüretan'));
    assert.ok(baseEq.tooling.sideboomClass.includes('Sideboom'));

    // 2. Ağır cidar 30" (762 x 32 mm X70): PB 16"-30" (3800 kNm) aşılır -> PB 22"-36" veya üstüne terfi + redüksiyon
    const heavyWall = recommendBendingEquipment(makeBaseState({ od: 762, npsLabel: 'NPS 30"', t_nom: 32, smys: 485 }));
    assert.notEqual(heavyWall.recommended.id, 'pb_16_30');
    assert.ok(heavyWall.recommended.maxMomentKnm >= heavyWall.fieldDesignMomentKnm);

    // 3. Mevcut makine kıyaslama: 36" boruda PB 6"-20" -> ÇAP UYUMSUZ
    const tooSmall = recommendBendingEquipment(makeBaseState({ siteMachineId: 'pb_6_20' }));
    assert.equal(tooSmall.siteCheck.status, 'fail');
    assert.equal(tooSmall.siteCheck.badge, 'ÇAP UYUMSUZ');

    // 4. Kaplama tipleri (bare vs fbe)
    const bareEq = recommendBendingEquipment(makeBaseState({ coatingType: 'bare' }));
    assert.ok(bareEq.tooling.dieLiner.includes('Standart çelik'));
    const fbeEq = recommendBendingEquipment(makeBaseState({ coatingType: 'fbe' }));
    assert.ok(fbeEq.tooling.dieLiner.includes('FBE Epoksi'));
  });
});

describe('5. Çekirdek Hesap Motoru (runCalculations)', () => {
  it('botas_36 referans durumunda tüm temel formülleri ve genel kabulü doğrular', () => {
    const st = makeBaseState();
    const calc = runCalculations(st);

    const D = st.od;
    const R_mm = calc.r_bend_m * 1000;
    const expectedThin = st.t_nom * (D / (2 * R_mm + D));
    const expectedThick = st.t_nom * (D / (2 * R_mm - D));
    const expectedSbRatio = (8 / Math.PI) * (st.smys / 207000) * (calc.r_bend_m / (D / 1000));
    const expectedBentArc = calc.r_bend_m * (st.targetAngle * Math.PI / 180);

    assert.ok(Math.abs(calc.delta_t_thin - expectedThin) < 1e-9);
    assert.ok(Math.abs(calc.delta_t_thick - expectedThick) < 1e-9);
    assert.ok(Math.abs(calc.springbackRatio - expectedSbRatio) < 1e-9);
    assert.ok(Math.abs(calc.l_bent_m - expectedBentArc) < 1e-9);
    assert.equal(calc.isPullPitchTight, false);
    assert.equal(calc.isMandrelActive !== undefined ? calc.isMandrelActive : st.useMandrel, true);
    assert.ok(calc.estimatedOvality <= 1.15);
    assert.equal(calc.overallPass, true);
    assert.equal(calc.failedChecks.length, 0);
  });

  it('Teğet çakışması, net açı aşımı, dar paso uyarısı, manuel paso ve alın kaynağı durumlarını yakalar', () => {
    const badTangents = runCalculations(makeBaseState({ length: 4.0, tangent1: 2.0, tangent2: 2.0 }));
    assert.equal(badTangents.isTangentFeasible, false);
    assert.equal(badTangents.overallPass, false);

    // 36" 40D 12m boruda theta_max_deg ≈ 13.16°; 13.25° net kapasiteyi aşmalı
    const stBorder = makeBaseState({ targetAngle: 13.25 });
    const borderCalc = runCalculations(stBorder);
    assert.ok(borderCalc.theta_max_deg < 13.25);
    assert.equal(borderCalc.isAngleWithinPipeCapacity, false);
    assert.equal(borderCalc.isGeometryFeasible, false);

    // Küçük çap + yüksek açıda dar paso (< 150 mm) uyarısı tetiklenmeli
    const tightCalc = runCalculations(makeBaseState({ ...PRESETS.dist_10 }));
    assert.ok(tightCalc.pullStepPitch < 0.15);
    assert.equal(tightCalc.isPullPitchTight, true);

    const manual = runCalculations(makeBaseState({ manualPulls: 20 }));
    assert.equal(manual.manualPullsUsed, true);
    assert.equal(manual.numPulls, 20);

    const gwArc = runCalculations(makeBaseState({ girthWeldInBend: true, girthWeldDist: 6.0 }));
    assert.equal(gwArc.isGwInArc, true);
    assert.equal(gwArc.girthWeldBadge, '%100 RT ZORUNLU');

    const gwOut = runCalculations(makeBaseState({ girthWeldInBend: true, girthWeldDist: 15.0 }));
    assert.equal(gwOut.isGwOnPipe, false);
    assert.equal(gwOut.overallPass, false);
  });
});

describe('6. As-Built Saha QC Değerlendirmesi', () => {
  it('Boş girişte neutral, uygun ölçümde pass, 0.3° sapmada warn, limit aşımında fail döndürür', () => {
    const st = makeBaseState();
    const calc = runCalculations(st);

    const emptyRes = calculateAsBuiltEvaluation(calc, st);
    assert.equal(emptyRes.overallStatus, 'neutral');

    const passSt = makeBaseState({
      asBuilt: { measuredAngle: 10.1, measuredWT: 13.8, measuredOvality: 1.1, measuredRipple: 2.0 }
    });
    assert.equal(calculateAsBuiltEvaluation(calc, passSt).overallStatus, 'pass');

    const warnSt = makeBaseState({
      asBuilt: { measuredAngle: 10.35, measuredWT: 13.8, measuredOvality: 1.1, measuredRipple: 2.0 }
    });
    assert.equal(calculateAsBuiltEvaluation(calc, warnSt).overallStatus, 'warn');

    const failSt = makeBaseState({
      asBuilt: { measuredAngle: 10.0, measuredWT: 10.5, measuredOvality: 2.8, measuredRipple: 8.0 }
    });
    const failRes = calculateAsBuiltEvaluation(calc, failSt);
    assert.equal(failRes.overallStatus, 'fail');
    assert.equal(failRes.wtStatus, 'fail');
    assert.equal(failRes.ovalityStatus, 'fail');
    assert.equal(failRes.rippleStatus, 'fail');
  });
});

describe('7. Yardımcılar, CSV, JSON Round-Trip ve DXF Üretimi', () => {
  it('parseLocaleFloat ve clampNum Türkçe virgül ve sınırları işler', () => {
    assert.equal(parseLocaleFloat('14,3'), 14.3);
    assert.equal(parseLocaleFloat('  ', 5), 5);
    assert.equal(clampNum('999', 10, 100, 30), 100);
    assert.equal(clampNum('abc', 10, 100, 30), 30);
  });

  it('csvCell noktalı virgül, tırnak ve formül enjeksiyonunu temizler', () => {
    assert.equal(csvCell('Proje; Faz 2'), '"Proje; Faz 2"');
    assert.equal(csvCell('Boru "A"'), '"Boru ""A"""');
    assert.equal(csvCell('Satir1\nSatir2'), 'Satir1 Satir2');
    assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
    assert.equal(csvCell('+cmd|calc'), "'+cmd|calc");
    assert.equal(csvCell('-2+3+cmd|calc'), "'-2+3+cmd|calc");
    assert.equal(csvCell('-'), '-');
    assert.equal(csvCell('+0.85°'), '+0.85°');
  });

  it('parseColdBendJSON manualPulls ve customCriteria alanlarını korur', () => {
    const parsed = parseColdBendJSON({
      application: 'ColdBend Pro',
      project: { name: 'Test Hat', pipeNo: 'P-99' },
      pipeSpecifications: {
        standard: 'CUSTOM_SPEC',
        customCriteria: { minMult: 45, maxAllowOvality: 1.8, maxAllowRipplePct: 0.7, enforceMillTolThinning: true },
        outerDiameter_mm: 914.4,
        nominalWallThickness_mm: 14.3
      },
      bendDesign: {
        bendType: 'overbend',
        targetAngle_deg: 11.5,
        radiusMultiplier: 45,
        manualPulls: 16
      }
    });
    assert.equal(parsed.standard, 'CUSTOM_SPEC');
    assert.equal(parsed.customCriteria.minMult, 45);
    assert.equal(parsed.manualPulls, 16);
    assert.equal(parsed.targetAngle, 11.5);
  });

  it('generateDXFContent geçerli AutoCAD DXF bölümleri ve antet üretir', () => {
    const st = makeBaseState();
    const calc = runCalculations(st);
    const dxf = generateDXFContent(calc, st, '2.6.7');
    for (const token of ['SECTION', 'ENTITIES', 'CENTERLINE', 'PIPE_WALL', 'TITLE_BLOCK', 'ColdBend Pro v2.6.7', 'EOF']) {
      assert.ok(dxf.includes(token), `DXF içinde eksik: ${token}`);
    }
  });

  it('sanitizeDxfText ve generateDXFContent R12 ASCII güvenliği, Lt1 antet tutarlılığı ve ekipman/çoklu boru satırını korur', () => {
    assert.equal(sanitizeDxfText('Doğal Gaz\nİletim 10° ±0.5 Ø914'), 'Dogal Gaz Iletim 10%%d %%p0.5 %%c914');

    const st = makeBaseState({
      projectName: 'Doğal Gaz\r\nHattı — Şantiye',
      npsLabel: 'Özel Çap',
      pipeNo: 'P-ğüşöç',
      targetAngle: 20
    });
    const calc = runCalculations(st);
    const dxf = generateDXFContent(calc, st, '2.6.7');

    assert.match(dxf, /^[\x20-\x7E\r\n]+$/, 'DXF çıktısı yalnızca R12 güvenli ASCII karakterler içermeli');
    const lines = dxf.split('\r\n');
    assert.equal(lines.length % 2, 0, 'DXF grup kodu/değer çiftleri bozulmamalı');
    assert.ok(dxf.includes('Proje: Dogal Gaz Hatti - Santiye'));
    assert.ok(dxf.includes(`Lt1 = ${calc.pullStartM.toFixed(3)} m`));
    assert.ok(dxf.includes(`On Teget Lt1: ${calc.pullStartM.toFixed(3)} m [Ortali]`));
    assert.ok(dxf.includes('Makine:') && dxf.includes('Mandrel:') && dxf.includes('Sideboom:'));
    assert.ok(dxf.includes('Coklu Boru:'));
  });

  it('runSelfTestSuite tüm arayüz doğrulama vakalarını hatasız geçirir', () => {
    const report = runSelfTestSuite();
    assert.ok(report.total >= 10);
    assert.equal(report.failed, 0);
    assert.equal(report.passed, report.total);
  });

  it('buildBinarySTLFromTriangles geçerli binary STL bayt düzeni ve birim normal üretir', () => {
    const tris = [
      [0, 0, 0, 10, 0, 0, 0, 10, 0],
      [0, 0, 0, 0, 10, 0, 0, 0, 10]
    ];
    const stl = buildBinarySTLFromTriangles(tris, 'solid test');
    assert.equal(stl.byteLength, 84 + 50 * 2);
    const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
    assert.equal(view.getUint32(80, true), 2);
    assert.ok(Math.abs(view.getFloat32(84, true) - 0) < 1e-6);
    assert.ok(Math.abs(view.getFloat32(88, true) - 0) < 1e-6);
    assert.ok(Math.abs(view.getFloat32(92, true) - 1) < 1e-6);
  });

  it('STL üçgen sargı terslemesi (a,c,b) iç cidar ve başlık normallerini tam zıt yöne çevirir', () => {
    const outerTri = [0, 0, 0, 10, 0, 0, 0, 10, 0];
    const flippedTri = [0, 0, 0, 0, 10, 0, 10, 0, 0];
    const stl = buildBinarySTLFromTriangles([outerTri, flippedTri], 'winding check');
    const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
    const n1 = [view.getFloat32(84, true), view.getFloat32(88, true), view.getFloat32(92, true)];
    const n2 = [view.getFloat32(134, true), view.getFloat32(138, true), view.getFloat32(142, true)];
    const len1 = Math.hypot(...n1);
    const len2 = Math.hypot(...n2);
    assert.ok(Math.abs(len1 - 1) < 1e-5);
    assert.ok(Math.abs(len2 - 1) < 1e-5);
    assert.ok(Math.abs(n1[0] + n2[0]) < 1e-5);
    assert.ok(Math.abs(n1[1] + n2[1]) < 1e-5);
    assert.ok(Math.abs(n1[2] + n2[2]) < 1e-5);
  });
});

describe('8. Yerel Proje Veritabanı (db.js)', () => {
  it('Kayıt oluşturma, güncelleme, filtreleme, silme ve yedek/CSV döngüsünü doğrular', async () => {
    await db.clearAllRecords();
    assert.equal(db.getBackendType(), 'memory');

    const st1 = makeBaseState({ pipeNo: 'P-101', chainageKP: 'KP 10+200', projectName: 'Hat; Faz A' });
    const calc1 = runCalculations(st1);
    const ab1 = calculateAsBuiltEvaluation(calc1, st1);
    const rec1 = db.buildRecordFromState(st1, calc1, ab1);
    const saved1 = await db.saveBendRecord(rec1);
    assert.ok(saved1.id);
    assert.equal(saved1.overallPass, true);

    const st2 = makeBaseState({ pipeNo: 'P-202', chainageKP: 'KP 22+500', length: 4.0, tangent1: 2.0, tangent2: 2.0 });
    const calc2 = runCalculations(st2);
    const ab2 = calculateAsBuiltEvaluation(calc2, st2);
    const saved2 = await db.saveBendRecord(db.buildRecordFromState(st2, calc2, ab2));
    assert.equal(saved2.overallPass, false);

    // Güncellemede createdAt korunmalı
    const updated1 = await db.saveBendRecord({ ...saved1, pipeNo: 'P-101-REV' });
    assert.equal(updated1.createdAt, saved1.createdAt);
    assert.equal((await db.getBendRecord(saved1.id)).pipeNo, 'P-101-REV');

    // Arama ve hüküm filtresi
    const all = await db.listBendRecords();
    assert.equal(all.length, 2);
    assert.equal((await db.listBendRecords({ query: 'kp 22' })).length, 1);
    assert.equal((await db.listBendRecords({ verdict: 'pass' })).length, 1);
    assert.equal((await db.listBendRecords({ verdict: 'fail' })).length, 1);

    // JSON yedekleme / geri yükleme round-trip
    const payload = db.exportDatabasePayload(all, '2.6.7');
    const parsedRecs = db.parseDatabasePayload(payload);
    assert.equal(parsedRecs.length, 2);

    await db.deleteBendRecord(saved2.id);
    assert.equal((await db.listBendRecords()).length, 1);

    const bulk = await db.importRecordsBulk(parsedRecs);
    assert.equal(bulk.imported, 2);
    assert.equal((await db.listBendRecords()).length, 2);

    // Toplu CSV çıktısı noktalı virgül kaçışı ve BOM içermeli
    const csv = db.buildBendLogCSV(await db.listBendRecords(), csvCell);
    assert.ok(csv.startsWith('\uFEFFsep=;'));
    assert.ok(csv.includes('"Hat; Faz A"'));
    assert.ok(csv.includes('P-101-REV'));

    // Proje listesi, proje filtresi, KPI özeti ve mükerrer pipeNo tespiti
    const projects = db.getProjectNames(await db.listBendRecords());
    assert.equal(projects.length, 2);
    assert.ok(projects.includes('Hat; Faz A'));
    assert.equal((await db.listBendRecords({ projectName: 'Hat; Faz A' })).length, 1);
    assert.equal((await db.listBendRecords({ projectName: 'Olmayan Proje' })).length, 0);

    const kpi = db.summarizeBendRecords(await db.listBendRecords());
    assert.equal(kpi.total, 2);
    assert.equal(kpi.passCount, 1);
    assert.equal(kpi.failCount, 1);
    assert.equal(kpi.asBuiltDone, 0);

    const dup = db.findDuplicatePipeRecord(await db.listBendRecords(), ' p-101-rev ', 'Hat; Faz A', null);
    assert.ok(dup && dup.id === saved1.id);
    assert.equal(db.findDuplicatePipeRecord(await db.listBendRecords(), 'p-101-rev', 'Hat; Faz A', saved1.id), null);
  });

  it('IndexedDB mock altında saveBendRecord ve importRecordsBulk tek transaction kullanır', async () => {
    const vm = require('node:vm');
    const fs = require('node:fs');
    const path = require('node:path');
    const dbSource = fs.readFileSync(path.join(__dirname, '..', 'db.js'), 'utf8');

    const storeData = new Map();
    const txCalls = [];
    const fakeDB = {
      objectStoreNames: { contains: () => true },
      transaction(names, mode) {
        const tx = {
          mode,
          names,
          oncomplete: null,
          onerror: null,
          onabort: null,
          error: null,
          _pending: 0,
          _maybeComplete() {
            if (this._pending === 0) {
              queueMicrotask(() => { if (typeof tx.oncomplete === 'function') tx.oncomplete(); });
            }
          },
          objectStore() {
            return {
              get(id) {
                tx._pending += 1;
                const req = { result: undefined, onsuccess: null, onerror: null };
                queueMicrotask(() => {
                  req.result = storeData.get(id);
                  if (typeof req.onsuccess === 'function') req.onsuccess();
                  tx._pending -= 1;
                  tx._maybeComplete();
                });
                return req;
              },
              put(rec) {
                storeData.set(rec.id, rec);
                return {};
              },
              getAll() {
                tx._pending += 1;
                const req = { result: Array.from(storeData.values()), onsuccess: null, onerror: null };
                queueMicrotask(() => {
                  if (typeof req.onsuccess === 'function') req.onsuccess();
                  tx._pending -= 1;
                  tx._maybeComplete();
                });
                return req;
              }
            };
          }
        };
        txCalls.push(tx);
        return tx;
      }
    };

    const fakeIndexedDB = {
      open() {
        const req = { result: fakeDB, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
        queueMicrotask(() => {
          if (typeof req.onsuccess === 'function') req.onsuccess({ target: { result: fakeDB } });
        });
        return req;
      }
    };

    const sandbox = {
      indexedDB: fakeIndexedDB,
      globalThis: null,
      crypto: { randomUUID: () => 'id_' + Math.random().toString(36).slice(2, 10) }
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(dbSource, sandbox);
    const idb = sandbox.ColdBendDB;

    const r1 = await idb.saveBendRecord({ id: 'b1', projectName: 'P1', pipeNo: '101', state: { od: 914.4 } });
    assert.equal(txCalls.length, 1);
    assert.equal(idb.getBackendType(), 'indexeddb');
    assert.equal(r1.id, 'b1');

    const bulkRes = await idb.importRecordsBulk([
      { id: 'b1', projectName: 'P1', pipeNo: '101-UPD', state: { od: 914.4 } },
      { id: 'b2', projectName: 'P1', pipeNo: '102', state: { od: 914.4 } },
      { invalid: true }
    ]);
    assert.equal(bulkRes.imported, 2);
    assert.equal(bulkRes.skipped, 1);
    assert.equal(txCalls.length, 2, 'importRecordsBulk tüm kayıtları tek readwrite transaction ile yazmalı');
    assert.equal(storeData.get('b1').createdAt, r1.createdAt);
  });
});

describe('9. Büküm Yarıçapı Öneri Sistemi (recommendBendRadius)', () => {
  it('optimal, adjust, infeasible_arc ve infeasible_wall senaryolarını doğru sınıflandırır', () => {
    // 1. Optimal (botas_36 @ 40D)
    const opt = recommendBendRadius(makeBaseState());
    assert.equal(opt.status, 'optimal');
    assert.equal(opt.kMin, 40);
    assert.ok(opt.kMax > 50);
    assert.equal(opt.recommendedMult, 40);

    // 2. Adjust (özel yarıçap kapasiteyi aştığında veya standart altında kaldığında)
    const adjHigh = recommendBendRadius(makeBaseState({ radiusMultiplier: 65 }));
    assert.equal(adjHigh.status, 'adjust');
    assert.equal(adjHigh.recommendedMult, 40);

    const adjLow = recommendBendRadius(makeBaseState({ radiusMultiplier: 24 }));
    assert.equal(adjLow.status, 'adjust');
    assert.equal(adjLow.recommendedMult, 40);

    // 3. Infeasible arc (hedef açı çok yüksek: 36" 40D 12m boruda 18°)
    const infArc = recommendBendRadius(makeBaseState({ targetAngle: 18 }));
    assert.equal(infArc.status, 'infeasible_arc');
    assert.equal(infArc.recommendedMult, null);

    // 4. Infeasible wall (tanap_48: t_nom < t_min_design)
    const infWall = recommendBendRadius(makeBaseState({ ...PRESETS.tanap_48 }));
    assert.equal(infWall.status, 'infeasible_wall');
    assert.equal(infWall.recommendedMult, null);
    assert.equal(infWall.kWall, null);
    assert.equal(infWall.multiJointPlan, null);
  });

  it('planMultiJointBend tek boruya sığmayan açıları dinamik N boruya böler ve uygulanabilir plan üretir', () => {
    // 2 borulu senaryo: 36" 40D 12m boruda 18° (tek boru maks ~12.55°)
    const st2 = makeBaseState({ targetAngle: 18 });
    const rec2 = recommendBendRadius(st2);
    assert.equal(rec2.status, 'infeasible_arc');
    assert.ok(rec2.multiJointPlan, '2 borulu plan üretilmeli');
    assert.equal(rec2.multiJointPlan.jointCount, 2);
    assert.equal(rec2.multiJointPlan.anglePerJointDeg, 9);
    assert.equal(rec2.multiJointPlan.intermediateWelds, 1);
    assert.ok(rec2.message.includes('2 boruya bölün'));

    const applied2 = runCalculations(makeBaseState({
      targetAngle: rec2.multiJointPlan.anglePerJointDeg,
      radiusMultiplier: rec2.multiJointPlan.radiusMultiplier
    }));
    assert.equal(applied2.isAngleWithinPipeCapacity, true);
    assert.equal(applied2.isGeometryFeasible, true);

    // 3+ borulu senaryo: 48" 40D 12m kalın cidarda 22° (tek boru maks ~10.0°) -> en az 3 boru
    const st3 = makeBaseState({
      ...PRESETS.tanap_48,
      t_nom: 22.0,
      targetAngle: 22
    });
    const rec3 = recommendBendRadius(st3);
    assert.equal(rec3.status, 'infeasible_arc');
    assert.ok(rec3.multiJointPlan && rec3.multiJointPlan.jointCount >= 3);
    assert.ok(rec3.message.includes(`${rec3.multiJointPlan.jointCount} boruya bölün`));

    // Yarıçapı kMin'e düşürmenin boru sayısını azalttığı senaryo (ASME B31.8 36", seçili 50D vs kMin)
    const stOpt = makeBaseState({
      standard: 'ASME B31.8',
      radiusMultiplier: 50,
      t_nom: 18.0,
      targetAngle: 26
    });
    const pOpt = planMultiJointBend(stOpt);
    assert.ok(pOpt, 'Optimizasyon planı üretilmeli');
    assert.ok(pOpt.savedJointsVsSelected > 0, 'Daha sıkı güvenli yarıçap boru adedini azaltmalı');

    // Teğet toplamı boru boyuna eşitken plan null dönmeli
    const badTan = recommendBendRadius(makeBaseState({ tangent1: 6, tangent2: 6, length: 12, targetAngle: 18 }));
    assert.equal(badTan.status, 'infeasible_arc');
    assert.equal(badTan.multiJointPlan, null);
  });

  it('Sınır ve geçersiz girişlerde (0, negatif, NaN, R<=0.5D) NaN veya Infinity üretmez', () => {
    const assertAllFiniteNumbers = (obj, path = 'root') => {
      if (typeof obj === 'number') {
        assert.ok(Number.isFinite(obj), `Sonlu olmayan sayı: ${path} = ${obj}`);
      } else if (Array.isArray(obj)) {
        obj.forEach((v, i) => assertAllFiniteNumbers(v, `${path}[${i}]`));
      } else if (obj && typeof obj === 'object') {
        for (const [k, v] of Object.entries(obj)) {
          assertAllFiniteNumbers(v, `${path}.${k}`);
        }
      }
    };

    const fuzzCases = [
      { od: 0 },
      { od: -100 },
      { t_nom: 0 },
      { radiusMultiplier: 0.5 },
      { radiusMultiplier: 0 },
      { smys: 0 },
      { designFactor: 0 },
      { targetAngle: NaN },
      { length: -5 },
      { od: 0, t_nom: -2, radiusMultiplier: 0.1, smys: -50, designFactor: -1, length: 0 }
    ];

    for (const patch of fuzzCases) {
      const st = makeBaseState(patch);
      const c = runCalculations(st);
      assertAllFiniteNumbers(c, `calc(${JSON.stringify(patch)})`);
      const rec = recommendBendRadius(st, c);
      assertAllFiniteNumbers(rec, `rec(${JSON.stringify(patch)})`);
    }
  });
});

describe('10. Eğim (Slope) ve 3D Bileşik Büküm Motoru', () => {
  it('calcSlopeDeflection artan KP noktalarında Overbend/Sagbend açısını doğru hesaplar ve ters KP yi reddeder', () => {
    const over = calcSlopeDeflection({
      mode: 'elevation',
      kp1: 100, z1: 121.5,
      kp2: 130, z2: 124.5,
      kp3: 160, z3: 121.2
    });
    assert.equal(over.valid, true);
    assert.equal(over.bendType, 'overbend');
    assert.ok(Math.abs(over.angleDeg - 11.99) < 0.05);

    const sag = calcSlopeDeflection({ mode: 'percent', unit: 'percent', slope1: -5, slope2: 5 });
    assert.equal(sag.valid, true);
    assert.equal(sag.bendType, 'sagbend');
    assert.ok(Math.abs(sag.angleDeg - 5.72) < 0.05);

    const clamped = calcSlopeDeflection({ mode: 'percent', unit: 'degree', slope1: 60, slope2: -50 });
    assert.equal(clamped.valid, true);
    assert.equal(clamped.wasClamped, true);
    assert.equal(clamped.angleDeg, 90);

    const badOrder1 = calcSlopeDeflection({
      mode: 'elevation',
      kp1: 130, z1: 120,
      kp2: 100, z2: 125,
      kp3: 160, z3: 122
    });
    assert.equal(badOrder1.valid, false);

    const badOrder2 = calcSlopeDeflection({
      mode: 'elevation',
      kp1: 100, z1: 120,
      kp2: 160, z2: 125,
      kp3: 130, z3: 122
    });
    assert.equal(badOrder2.valid, false);
  });

  it('calcCompoundBend 3D bileşke açıyı ve makine roll açısını doğru hesaplar', () => {
    const comp = calcCompoundBend({ horiAngle: 8, vertAngle: 6, horiDir: 'right', vertDir: 'overbend' });
    assert.equal(comp.bendType, 'compound');
    assert.ok(Math.abs(comp.angleDeg - 9.99) < 0.05);
    assert.ok(Math.abs(comp.rollDeg - 37.0) < 0.2);

    const vertOnly = calcCompoundBend({ horiAngle: 0, vertAngle: 12, horiDir: 'right', vertDir: 'sagbend' });
    assert.equal(vertOnly.bendType, 'sagbend');
    assert.equal(vertOnly.rollDeg, 90);

    const horiOnly = calcCompoundBend({ horiAngle: 10, vertAngle: 0, horiDir: 'left', vertDir: 'overbend' });
    assert.equal(horiOnly.bendType, 'sidebend_left');
    assert.equal(horiOnly.rollDeg, 0);
  });

  it('electron/main.js Düzen menüsü, bağlamsal pano menüsü ve will-navigate güvenlik kilidini içerir', () => {
    const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
    assert.ok(mainSrc.includes("label: 'Düzen'"), 'Düzen üst menüsü olmalı');
    for (const role of ["'undo'", "'redo'", "'cut'", "'copy'", "'paste'", "'selectAll'"]) {
      assert.ok(mainSrc.includes(`role: ${role}`), `Eksik Edit rolü: ${role}`);
    }
    assert.ok(mainSrc.includes("on('will-navigate'") && mainSrc.includes('event.preventDefault()') && mainSrc.includes('pathToFileURL'));
    assert.ok(mainSrc.includes("on('context-menu'") && mainSrc.includes('params.isEditable'));
  });
});
