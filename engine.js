/**
 * ColdBend Pro - Pure Engineering Calculation & Standards Engine
 * Zero DOM dependencies: runs identically in browser (<script src="engine.js">)
 * and Node.js (require('./engine.js')) for automated verification & tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColdBendEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  // Preset Configurations
  const PRESETS = {
    botas_36: {
      standard: 'BOTAS_SPEC',
      od: 914.4,
      npsSelect: '914.4',
      t_nom: 14.3,
      ca: 1.0,
      length: 12.0,
      tangent1: 1.8,
      tangent2: 1.8,
      smys: 485,
      seamType: 'SAWH',
      seamAngle: 0,
      targetAngle: 10.0,
      radiusMultiplier: 40,
      designPressure: 75.0,
      designFactor: 0.72,
      useMandrel: true,
      bendType: 'overbend',
      clockPos: '3'
    },
    asme_24: {
      standard: 'ASME_B31_8',
      od: 610.0,
      npsSelect: '610.0',
      t_nom: 11.9,
      ca: 0.5,
      length: 12.2,
      tangent1: 1.6,
      tangent2: 1.6,
      smys: 450,
      seamType: 'SAWL',
      seamAngle: 0,
      targetAngle: 12.5,
      radiusMultiplier: 30,
      designPressure: 80.0,
      designFactor: 0.72,
      useMandrel: true,
      bendType: 'sidebend_right',
      clockPos: '12'
    },
    asme_16: {
      standard: 'ASME_B31_4',
      od: 406.4,
      npsSelect: '406.4',
      t_nom: 9.5,
      ca: 1.5,
      length: 12.0,
      tangent1: 1.5,
      tangent2: 1.5,
      smys: 360,
      seamType: 'SAWL',
      seamAngle: 0,
      targetAngle: 14.0,
      radiusMultiplier: 24,
      designPressure: 64.0,
      designFactor: 0.72,
      useMandrel: true,
      bendType: 'sagbend',
      clockPos: '9'
    },
    tanap_48: {
      standard: 'BOTAS_SPEC',
      od: 1219.2,
      npsSelect: '1219.2',
      t_nom: 19.1,
      ca: 1.0,
      length: 12.2,
      tangent1: 2.0,
      tangent2: 2.0,
      smys: 485,
      seamType: 'SAWH',
      seamAngle: 0,
      targetAngle: 8.5,
      radiusMultiplier: 40,
      designPressure: 90.0,
      designFactor: 0.60,
      useMandrel: true,
      bendType: 'overbend',
      clockPos: '3'
    },
    dist_10: {
      standard: 'ASME_B31_8',
      od: 273.1,
      npsSelect: '273.1',
      t_nom: 6.4,
      ca: 0.5,
      length: 11.8,
      tangent1: 1.2,
      tangent2: 1.2,
      smys: 245,
      seamType: 'SMLS',
      seamAngle: 0,
      targetAngle: 16.0,
      radiusMultiplier: 18,
      designPressure: 40.0,
      designFactor: 0.50,
      useMandrel: false,
      bendType: 'overbend',
      clockPos: '3'
    }
  };

  // Central locale-aware float parser: handles both dot ("14.3") and Turkish decimal comma ("14,3")
  function parseLocaleFloat(v, fallback = null) {
    if (v === null || v === undefined) return fallback;
    const s = String(v).trim().replace(',', '.');
    if (s === '') return fallback;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : fallback;
  }

  // Central numeric guard: non-finite input falls back, out-of-range input is clamped
  function clampNum(v, min, max, fallback) {
    const n = parseLocaleFloat(v, NaN);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  // Semicolon-delimited CSV cell escaper with Excel formula injection protection
  function csvCell(v) {
    let s = v === null || v === undefined ? '' : String(v).replace(/\r?\n/g, ' ');
    if (/^[=@]/.test(s) || (/^[+-]/.test(s) && /[a-zA-Z(|!]/.test(s))) {
      s = "'" + s;
    }
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  /**
   * Helper to determine nominal pipe size category in inches (ASME B36.10M / API 5L)
   * Pipe sizes NPS 12 and smaller have outer diameter up to 12.75" (323.85 mm).
   * Pipe sizes NPS 14 and larger have outer diameter equal to nominal size.
   */
  function getNominalNpsInches(odMm) {
    if (odMm <= 325.0) return 12.0; // NPS 12 (DN 300 / OD 323.9 mm) and smaller
    return Math.round((odMm / 25.4) * 10) / 10;
  }

  /**
   * API 5L Table 11 / BOTAŞ Hat Boruları Teknik Şartnamesi
   * Boru Üretimi Et Kalınlığı Negatif İmalat Toleransı (Δt_mill)
   */
  function getPipeMillWallTolerance(tNomMm, seamType) {
    const t = Math.max(0, Number(tNomMm) || 0);
    let minusTolMm = 0;
    let ruleLabel = '';

    if (seamType === 'SMLS') {
      // Dikişsiz (Seamless) hat boruları (API 5L Tablo 11)
      if (t <= 4.0) {
        minusTolMm = 0.50;
        ruleLabel = '-0.50 mm (SMLS t ≤ 4 mm)';
      } else if (t < 25.0) {
        minusTolMm = 0.125 * t;
        ruleLabel = '-%12.5 t_nom (SMLS 4 < t < 25 mm)';
      } else {
        const pct10 = 0.10 * t;
        if (3.0 >= pct10) {
          minusTolMm = 3.0;
          ruleLabel = '-3.00 mm (SMLS t ≥ 25 mm)';
        } else {
          minusTolMm = pct10;
          ruleLabel = '-%10.0 t_nom (SMLS t ≥ 25 mm)';
        }
      }
    } else {
      // Kaynaklı (SAWH, SAWL, ERW) hat boruları (API 5L Tablo 11 / BOTAŞ)
      if (t <= 5.0) {
        minusTolMm = 0.50;
        ruleLabel = '-0.50 mm (Kaynaklı t ≤ 5 mm)';
      } else if (t < 15.0) {
        minusTolMm = 0.10 * t;
        ruleLabel = '-%10.0 t_nom (Kaynaklı 5 < t < 15 mm)';
      } else {
        minusTolMm = 1.50;
        ruleLabel = '-1.50 mm (Kaynaklı t ≥ 15 mm)';
      }
    }

    const minusTolPct = t > 0 ? (minusTolMm / t) * 100 : 0;
    const tMinMillMm = Math.max(0, t - minusTolMm);

    return {
      minusTolMm,
      minusTolPct,
      tMinMillMm,
      ruleLabel
    };
  }

  function calculateMinimumBendRadiusMultiplier(standard, odMm, customCriteria = null) {
    const npsInches = getNominalNpsInches(odMm);

    if (standard === 'ASME_B31_8') {
      // ASME B31.8 Table 841.2.3-1 (NPS 12 and smaller: 18D)
      if (npsInches <= 12) return 18;
      if (npsInches <= 14) return 21;
      if (npsInches <= 16) return 24;
      if (npsInches <= 18) return 27;
      return 30; // NPS 20 and larger
    } else if (standard === 'ASME_B31_4') {
      // ASME B31.4 Section 406.2.1 (NPS 12 and smaller: 18D)
      if (npsInches <= 12) return 18;
      if (npsInches <= 14) return 21;
      if (npsInches <= 16) return 24;
      if (npsInches <= 18) return 27;
      return 30;
    } else if (standard === 'EN_1594') {
      // EN 1594 Md. 8.4 / EN 14161 (Avrupa Gaz İletim Hatları: DN <= 300: 20D, DN <= 600: 30D, DN > 600: 40D)
      if (npsInches <= 12) return 20;
      if (npsInches <= 24) return 30;
      return 40;
    } else if (standard === 'CSA_Z662') {
      // CSA Z662 Clause 6.2.3 Table 6.1 (Kanada Boru Hattı Standardı)
      if (npsInches <= 12) return 18;
      if (npsInches <= 14) return 21;
      if (npsInches <= 16) return 24;
      if (npsInches <= 18) return 27;
      return 30;
    } else if (standard === 'BOTAS_SPEC') {
      // Employer strict specification (NPS <= 12: 18D, NPS <= 16: 24D, NPS <= 24: 30D, > 24: 40D)
      if (npsInches <= 12) return 18;
      if (npsInches <= 16) return 24;
      if (npsInches <= 24) return 30;
      return 40; // NPS > 24" (e.g., 28", 30", 36", 48", 56")
    } else if (standard === 'CUSTOM_SPEC') {
      const customMult = customCriteria && Number(customCriteria.minMult);
      return Number.isFinite(customMult) ? Math.min(100, Math.max(10, customMult)) : 30;
    }
    return 30;
  }

  /**
   * Seçilen Referans Mühendislik Standardına Göre Kabul Kriterleri Matrisi
   */
  function getStandardCriteria(standard, odMm, tNomMm, seamType, customCriteria = null) {
    const npsInches = getNominalNpsInches(odMm);
    const minMult = calculateMinimumBendRadiusMultiplier(standard, odMm, customCriteria);
    const millTol = getPipeMillWallTolerance(tNomMm, seamType);

    // Default ASME Method 2 deflection limit (deg / D)
    let asmeM2 = 1.9;
    if (npsInches <= 12) asmeM2 = 3.2;
    else if (npsInches <= 14) asmeM2 = 2.7;
    else if (npsInches <= 16) asmeM2 = 2.4;
    else if (npsInches <= 18) asmeM2 = 2.1;

    if (standard === 'BOTAS_SPEC') {
      const botasM2 = Number(((180 / Math.PI) / minMult).toFixed(2));
      return {
        code: 'BOTAS_SPEC',
        badgeName: 'BOTAŞ Şartnamesi (Sıkı)',
        shortRef: 'BOTAŞ / API 5L Tablo 11',
        minMult,
        maxAllowOvality: 2.00,
        ovalityRefText: '%2.00 (BOTAŞ Sıkı Kriter)',
        maxAllowRipplePct: 0.5,
        rippleRefText: '%0.5 D (BOTAŞ Sıkı Kriter)',
        method2Limit: Math.min(asmeM2, botasM2),
        method2RefText: 'BOTAŞ Sıkı R_min Sınırı',
        enforceMillTolThinning: true,
        millTol
      };
    } else if (standard === 'EN_1594') {
      const enM2 = Number(((180 / Math.PI) / minMult).toFixed(2));
      return {
        code: 'EN_1594',
        badgeName: 'EN 1594 (Md. 8.4 Avrupa)',
        shortRef: 'EN 1594 Md. 8.4',
        minMult,
        maxAllowOvality: 2.00,
        ovalityRefText: '%2.00 (EN 1594 Md. 8.4)',
        maxAllowRipplePct: 0.5,
        rippleRefText: '%0.5 D (EN 1594 Md. 8.4)',
        method2Limit: enM2,
        method2RefText: 'EN 1594 Md. 8.4',
        enforceMillTolThinning: false,
        millTol
      };
    } else if (standard === 'CSA_Z662') {
      return {
        code: 'CSA_Z662',
        badgeName: 'CSA Z662 (Md. 6.2.3 Kanada)',
        shortRef: 'CSA Z662 Tablo 6.1',
        minMult,
        maxAllowOvality: 2.50,
        ovalityRefText: '%2.50 (CSA Z662 Md. 6.2.3)',
        maxAllowRipplePct: 1.0,
        rippleRefText: '%1.0 D (CSA Z662 Md. 6.2.3)',
        method2Limit: asmeM2,
        method2RefText: 'CSA Z662 Tablo 6.1',
        enforceMillTolThinning: false,
        millTol
      };
    } else if (standard === 'ASME_B31_4') {
      return {
        code: 'ASME_B31_4',
        badgeName: 'ASME B31.4 (Md. 406.2.1)',
        shortRef: 'ASME B31.4 Md. 406.2.1',
        minMult,
        maxAllowOvality: 2.50,
        ovalityRefText: '%2.50 (ASME B31.4)',
        maxAllowRipplePct: 1.0,
        rippleRefText: '%1.0 D (ASME B31.4)',
        method2Limit: asmeM2,
        method2RefText: 'Md. 406.2.1',
        enforceMillTolThinning: false,
        millTol
      };
    } else if (standard === 'CUSTOM_SPEC') {
      const cc = customCriteria || {};
      const maxAllowOvality = Number.isFinite(Number(cc.maxAllowOvality)) ? Math.min(10, Math.max(0.5, Number(cc.maxAllowOvality))) : 2.50;
      const maxAllowRipplePct = Number.isFinite(Number(cc.maxAllowRipplePct)) ? Math.min(5, Math.max(0.1, Number(cc.maxAllowRipplePct))) : 1.0;
      const enforceMillTolThinning = Boolean(cc.enforceMillTolThinning);
      const customM2 = Number(((180 / Math.PI) / Math.max(1, minMult)).toFixed(2));
      return {
        code: 'CUSTOM_SPEC',
        badgeName: `Özel Şartname (${minMult}D)`,
        shortRef: 'Özel / Kullanıcı Kriteri',
        minMult,
        maxAllowOvality,
        ovalityRefText: `%${maxAllowOvality.toFixed(2)} (Özel Kriter)`,
        maxAllowRipplePct,
        rippleRefText: `%${maxAllowRipplePct.toFixed(1)} D (Özel Kriter)`,
        method2Limit: customM2,
        method2RefText: `Özel ${minMult}D Sınırı`,
        enforceMillTolThinning,
        millTol
      };
    }
    // Default: ASME_B31_8
    return {
      code: 'ASME_B31_8',
      badgeName: 'ASME B31.8 (Md. 841.2.3)',
      shortRef: 'ASME B31.8 Md. 841.2.3',
      minMult,
      maxAllowOvality: 2.50,
      ovalityRefText: '%2.50 (ASME B31.8)',
      maxAllowRipplePct: 1.0,
      rippleRefText: '%1.0 D (Tablo 841.2.3-1)',
      method2Limit: asmeM2,
      method2RefText: 'Tablo 841.2.3-1',
      enforceMillTolThinning: false,
      millTol
    };
  }

  /**
   * ASME B31.8 / Employer Seam Clock Position & Neutral Axis Safety Validator
   * Overbend & Sagbend (Vertical Bending): Neutral axis is at 3:00 and 9:00 (+/- 10 deg)
   * Sidebend Right & Left (Horizontal Bending): Neutral axis is at 12:00 and 6:00 (+/- 10 deg)
   */
  function validateClockSafety(bendType, clockPos, customAngle, seamType = 'SAWH', compoundRollAngle = 0) {
    if (seamType === 'SMLS') {
      return {
        isSafe: true,
        badgeText: 'DİKİŞSİZ (SMLS)',
        badgeClass: 'pass',
        boxClass: '',
        lblClock: 'Dikişsiz Boru',
        desc: 'Dikişsiz borularda boyuna veya helezoni kaynak dikişi bulunmadığından dikiş yönü kısıtlaması yoktur.',
        angleDeg: 0
      };
    }

    let angleDeg = 0;
    if (clockPos === '3') angleDeg = 0;
    else if (clockPos === '9') angleDeg = 180;
    else if (clockPos === '12') angleDeg = 90;
    else if (clockPos === '6') angleDeg = -90;
    else angleDeg = customAngle;

    let isSafe = true;
    let badgeText = 'NÖTR EKSEN UYGUN';
    let badgeClass = 'pass';
    let boxClass = '';
    let lblClock = clockPos === 'custom' ? `Özel (${angleDeg}°)` : `Saat ${clockPos}:00 (${angleDeg}°)`;
    let desc = '';

    if (bendType === 'overbend' || bendType === 'sagbend') {
      const bendName = bendType === 'overbend' ? 'Tepe Bükümü (Overbend)' : 'Taban Bükümü (Sagbend)';
      if (clockPos === '3' || clockPos === '9') {
        isSafe = true;
        badgeText = 'NÖTR EKSEN UYGUN';
        badgeClass = 'pass';
        desc = `${bendName}: Kaynak dikişi Saat ${clockPos}:00 nötr eksenindedir. Çekme ve basma gerilmelerinden muaftır (ASME KABUL).`;
      } else if (clockPos === '12' || clockPos === '6') {
        isSafe = false;
        badgeText = 'KRİTİK UYARI / RET';
        badgeClass = 'fail';
        boxClass = 'warning';
        const zone = (bendType === 'overbend')
          ? (clockPos === '12' ? 'Ekstrados (Maksimum Çekme & Cidar İncelmesi)' : 'İntrados (Maksimum Basma & Kalınlaşma)')
          : (clockPos === '12' ? 'İntrados (Maksimum Basma)' : 'Ekstrados (Maksimum Çekme)');
        desc = `DİKKAT: Dikiş Saat ${clockPos}:00 (${zone}) üzerindedir! ASME B31.8 gereği kaynak dikişi Saat 3:00 veya 9:00 nötr eksenine alınmalıdır.`;
      } else {
        const diff3 = Math.abs(angleDeg);
        const diff9 = Math.abs(Math.abs(angleDeg) - 180);
        const minDiff = Math.min(diff3, diff9);
        isSafe = minDiff <= 10;
        badgeText = isSafe ? 'NÖTR EKSEN DAHİLİ' : 'TOLERANS AŞIMI';
        badgeClass = isSafe ? 'pass' : 'fail';
        boxClass = isSafe ? '' : 'warning';
        desc = isSafe
          ? `Özel dikiş açısı nötr eksenden ${minDiff.toFixed(0)}° sapmaktadır (±10° izin verilen tolerans dahilindedir).`
          : `KRİTİK: Dikiş nötr eksenden ${minDiff.toFixed(0)}° sapmaktadır! İzin verilen azami sapma ±10°'dir.`;
      }
    } else if (bendType === 'sidebend_right' || bendType === 'sidebend_left') {
      const sideName = bendType === 'sidebend_right' ? 'Yatay Sağ Büküm (Sidebend)' : 'Yatay Sol Büküm (Sidebend)';
      if (clockPos === '12' || clockPos === '6') {
        isSafe = true;
        badgeText = 'NÖTR EKSEN UYGUN';
        badgeClass = 'pass';
        desc = `${sideName}: Yatay düzlemde büküldüğünden nötr eksen Saat ${clockPos}:00 (üst/alt tepe) hattındadır. Gerilme sıfırdır (KABUL).`;
      } else if (clockPos === '3' || clockPos === '9') {
        isSafe = false;
        badgeText = 'KRİTİK UYARI / RET';
        badgeClass = 'fail';
        boxClass = 'warning';
        desc = `DİKKAT: Yatay bükümde Saat ${clockPos}:00 iç veya dış viraj cidarındadır! Dikiş Saat 12:00 veya 6:00 nötr eksenine getirilmelidir.`;
      } else {
        const diff12 = Math.abs(Math.abs(angleDeg) - 90);
        isSafe = diff12 <= 10;
        badgeText = isSafe ? 'NÖTR EKSEN DAHİLİ' : 'TOLERANS AŞIMI';
        badgeClass = isSafe ? 'pass' : 'fail';
        boxClass = isSafe ? '' : 'warning';
        desc = isSafe
          ? `Yatay bükümde dikiş nötr eksenden ${diff12.toFixed(0)}° sapmaktadır (±10° toleransı dahilinde).`
          : `KRİTİK: Yatay bükümde dikiş Saat 12/6 nötr ekseninden ${diff12.toFixed(0)}° sapmaktadır (Limit: ±10°)!`;
      }
    } else {
      isSafe = true;
      badgeText = '3D KOMBİNE';
      badgeClass = 'warn';
      const roll = compoundRollAngle ? Number(compoundRollAngle).toFixed(1) : '45.0';
      desc = `3D Bileşik Büküm (Kalıp Roll: ${roll}°): Dikişin nötr eksende kalması için boru büküm presinde ${roll}° döndürülerek bükülmelidir.`;
    }

    return { isSafe, badgeText, badgeClass, boxClass, lblClock, desc, angleDeg };
  }

  /* ==========================================================================
     Temperature Derating Factor Engine (ASME B31.8 Table 841.1.8-1 & B31.4)
     ========================================================================== */
  function getTemperatureDeratingFactor(tempC) {
    if (tempC <= 121.1) return 1.000;
    if (tempC >= 232.2) return 0.867;
    const points = [
      { t: 121.1, f: 1.000 },
      { t: 148.9, f: 0.967 },
      { t: 176.7, f: 0.933 },
      { t: 204.4, f: 0.900 },
      { t: 232.2, f: 0.867 }
    ];
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      if (tempC >= p1.t && tempC <= p2.t) {
        const ratio = (tempC - p1.t) / (p2.t - p1.t);
        return p1.f + ratio * (p2.f - p1.f);
      }
    }
    return 1.000;
  }

  /* ==========================================================================
     Bending Machine Classification Engine (CRC-Evans / Superior / DMI PB Series)
     ========================================================================== */
  const BENDING_MACHINE_CATALOG = [
    { id: 'pb_6_20',  modelName: 'PB 6"-20" (Küçük Çap)',    minOdMm: 100,  maxOdMm: 508,  minAdapterOdMm: 88,  maxMomentKnm: 1600,  capacityTon: 320,  ratedPressureBar: 210, machineWeightTon: 9  },
    { id: 'pb_16_30', modelName: 'PB 16"-30" (Orta Çap)',    minOdMm: 406,  maxOdMm: 762,  minAdapterOdMm: 323, maxMomentKnm: 3800,  capacityTon: 620,  ratedPressureBar: 210, machineWeightTon: 18 },
    { id: 'pb_22_36', modelName: 'PB 22"-36" (İletim Hattı)', minOdMm: 558,  maxOdMm: 915,  minAdapterOdMm: 457, maxMomentKnm: 6800,  capacityTon: 950,  ratedPressureBar: 240, machineWeightTon: 26 },
    { id: 'pb_32_42', modelName: 'PB 32"-42" (Büyük Çap)',   minOdMm: 812,  maxOdMm: 1067, minAdapterOdMm: 609, maxMomentKnm: 9200,  capacityTon: 1150, ratedPressureBar: 250, machineWeightTon: 34 },
    { id: 'pb_36_48', modelName: 'PB 36"-48" (Ağır Hizmet)', minOdMm: 914,  maxOdMm: 1220, minAdapterOdMm: 711, maxMomentKnm: 12800, capacityTon: 1450, ratedPressureBar: 250, machineWeightTon: 44 },
    { id: 'pb_48_60', modelName: 'PB 48"-60" (Süper Ağır)',  minOdMm: 1219, maxOdMm: 1525, minAdapterOdMm: 914, maxMomentKnm: 20500, capacityTon: 2000, ratedPressureBar: 280, machineWeightTon: 62 }
  ];

  function getBendingMachineClass(odMm, ramTon) {
    let modelName = 'PB 16"-30"';
    let capTon = 450;
    if (odMm <= 508) {
      modelName = 'PB 16"-30" (veya 6"-20")';
      capTon = 450;
    } else if (odMm <= 762) {
      modelName = 'PB 22"-36" (veya 16"-30" HD)';
      capTon = 750;
    } else if (odMm <= 1067) {
      modelName = 'PB 36"-48" (Ağır Hizmet)';
      capTon = 1100;
    } else {
      modelName = 'PB 48"-60" (Süper Ağır Hizmet)';
      capTon = 1600;
    }
    const isSufficient = ramTon <= capTon;
    const utilPercent = Math.round((ramTon / capTon) * 100);
    return {
      modelName,
      capacityTon: capTon,
      isSufficient,
      utilPercent,
      statusText: isSufficient
        ? `KAPASİTE DAHİLİ (%${utilPercent} Kullanım)`
        : `YETERSİZ: %${utilPercent} Aşım (Daha Yüksek Sınıf Makine Gerekli!)`
    };
  }

  function sanitizeCalcInputs(st) {
    const src = (st && typeof st === 'object') ? st : {};
    const posFinite = (v, fb, min = 1e-6) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.max(min, n) : fb;
    };
    const nonNegFinite = (v, fb) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : fb;
    };
    return {
      ...src,
      od: posFinite(src.od, 914.4, 1),
      t_nom: posFinite(src.t_nom, 14.3, 0.5),
      ca: nonNegFinite(src.ca, 0),
      length: posFinite(src.length, 12.0, 0.5),
      tangent1: nonNegFinite(src.tangent1, 0),
      tangent2: nonNegFinite(src.tangent2, 0),
      smys: posFinite(src.smys, 485, 50),
      designPressure: nonNegFinite(src.designPressure, 0),
      designFactor: clampNum(src.designFactor, 0.1, 1.0, 0.72),
      designTemp: clampNum(src.designTemp !== undefined ? src.designTemp : 20.0, -60, 260, 20.0),
      radiusMultiplier: posFinite(src.radiusMultiplier, 30, 0.55),
      targetAngle: clampNum(src.targetAngle, 0, 90, 10.0),
      girthWeldDist: nonNegFinite(src.girthWeldDist, 0),
      manualPulls: Number.isInteger(src.manualPulls) ? clampNum(src.manualPulls, 2, 60, null) : null
    };
  }

  function runCalculations(st) {
    const state = sanitizeCalcInputs(st);
    const odM = state.od / 1000; // in meters
    const minMult = calculateMinimumBendRadiusMultiplier(state.standard, state.od, state.customCriteria);
    const selectedMult = state.radiusMultiplier;

    // Radius calculation
    const r_min_m = minMult * odM;
    const r_bend_m = selectedMult * odM;
    const isRadiusCompliant = selectedMult >= minMult;

    // Tangents & Arc calculation
    const totalTangents = state.tangent1 + state.tangent2;
    const l_arc_m = Math.max(0, state.length - totalTangents);
    const isTangentFeasible = totalTangents < state.length;

    // Max allowable angle for this pipe joint (net arc length L_arc / R)
    const theta_max_rad = l_arc_m / r_bend_m;
    const theta_max_deg = (theta_max_rad * 180) / Math.PI;

    // Wall thinning & thickening
    // Formula requested: delta_t_thin = t_nom * D / (2 * R + D)
    const D = state.od;
    const R_mm = r_bend_m * 1000;
    const delta_t_thin = state.t_nom * (D / (2 * R_mm + D));
    const t_extrados = state.t_nom - delta_t_thin;
    const thinningPercent = (delta_t_thin / state.t_nom) * 100;

    // Intrados thickening
    const delta_t_thick = state.t_nom * (D / (2 * R_mm - D));
    const t_intrados = state.t_nom + delta_t_thick;

    // Design Minimum Wall Thickness (Barlow's formula per ASME B31.8 / B31.4)
    // P in MPa: P_bar * 0.1
    const P_mpa = state.designPressure * 0.1;
    const S_mpa = state.smys;
    const F = state.designFactor;
    const E_weld = 1.0; // SAW / HFW high quality
    const T_temp = getTemperatureDeratingFactor(state.designTemp !== undefined ? state.designTemp : 20.0);
    const t_min_design = (P_mpa * D) / (2 * S_mpa * F * E_weld * T_temp) + state.ca;

    // Standard-specific acceptance criteria & API 5L Table 11 pipe mill wall tolerance
    const stdCriteria = getStandardCriteria(state.standard, state.od, state.t_nom, state.seamType, state.customCriteria);
    const millTol = stdCriteria.millTol;
    const isMillTolSafe = (delta_t_thin <= millTol.minusTolMm) && (t_extrados >= (t_min_design + millTol.minusTolMm));
    const t_min_required = stdCriteria.enforceMillTolThinning
      ? (t_min_design + millTol.minusTolMm)
      : t_min_design;
    const isWallThinningSafe = stdCriteria.enforceMillTolThinning
      ? isMillTolSafe
      : (t_extrados >= t_min_design);
    const wallMarginMm = t_extrados - t_min_required;
    const wallMarginPercent = (wallMarginMm / Math.max(1e-9, t_min_required)) * 100;

    // Combined Stress & Von Mises Analysis (ASME B31.8 Section 833 & ASME B31.4 Section 402.3)
    const hoopStressMpa = (P_mpa * D) / (2 * Math.max(1, t_extrados));
    const effectiveSMYS = S_mpa * T_temp;
    const hoopStressPercentSmys = (hoopStressMpa / effectiveSMYS) * 100;

    // Longitudinal Stress S_L: Poisson + Thermal + Elastic bending residual
    const nu = 0.30;
    const longStressPressure = nu * hoopStressMpa;
    const alphaSteel = 1.17e-5;
    const deltaT = (state.designTemp !== undefined ? state.designTemp : 20.0) - 15.0;
    const longStressThermal = -207000 * alphaSteel * deltaT;
    const eps_bend_fiber = (odM / 2) / Math.max(1e-9, r_bend_m);
    const longStressBending = Math.min(207000 * eps_bend_fiber * 0.12, effectiveSMYS * 0.35);
    const longStressMpa = longStressPressure + longStressThermal + longStressBending;

    // Von Mises Equivalent Stress: S_eq = sqrt(S_h^2 - S_h*S_L + S_L^2)
    const vonMisesStressMpa = Math.sqrt(
      Math.max(0, hoopStressMpa * hoopStressMpa - hoopStressMpa * longStressMpa + longStressMpa * longStressMpa)
    );

    // Allowable Combined Stress Limit: 0.90 * SMYS * T (ASME B31.8 Section 833.4 / B31.4 Sec 402.3.2)
    const allowableCombinedStressMpa = 0.90 * effectiveSMYS;
    const combinedStressRatioPercent = (vonMisesStressMpa / allowableCombinedStressMpa) * 100;
    const isCombinedStressCompliant = vonMisesStressMpa <= allowableCombinedStressMpa;

    // Ovality Calculation
    // Empirical natural ovality without mandrel: (1/16) * (D / t) * (D / R) * 100%
    const D_to_t = D / state.t_nom;
    const D_to_R = D / R_mm;
    let estimatedOvality = (1 / 16) * D_to_t * D_to_R * 100;

    // If internal hydraulic mandrel is used, ovality is drastically restrained
    if (state.useMandrel) {
      estimatedOvality = Math.min(estimatedOvality * 0.32, 1.15);
    }
    const maxAllowOvality = stdCriteria.maxAllowOvality;
    const isOvalityCompliant = estimatedOvality <= maxAllowOvality;
    const deltaID_mm = (estimatedOvality / 100) * Math.max(0, D - 2 * state.t_nom);

    // Springback (Elastik Geri Yaylanma) Calculation
    // Plastic bending of thin-walled circular pipe (shape factor K = Zp/Ze = 4/pi):
    // delta_theta / theta = (8 / pi) * (SMYS / E) * (R / D)
    const E_modulus = 207000; // MPa for steel
    const springbackRatio = (8 / Math.PI) * (S_mpa / E_modulus) * (r_bend_m / odM);
    const springbackDeg = state.targetAngle * springbackRatio;
    const machineAngleDeg = state.targetAngle + springbackDeg;
    const theta_max_net_deg = theta_max_deg;
    const isAngleWithinPipeCapacity = state.targetAngle <= theta_max_deg + 1e-6;

    // Seam orientation check using clock position safety engine
    const clockCheck = validateClockSafety(state.bendType, state.clockPos, state.seamAngle, state.seamType, state.compoundRollAngle);
    const isSeamSafe = clockCheck.isSafe;

    // --- Standard Hydraulic Step/Pull Calculations (ASME B31.8 / B31.4 / CRC-Evans) ---
    // Physical bent arc length on pipe neutral axis (elastic springback does not alter arc length):
    const l_bent_m = r_bend_m * (state.targetAngle * Math.PI / 180);

    // Max allowable pull angle per step per standard (to prevent localized wrinkling/kink):
    // X65-X80 high grade steels: <= 1.0 deg/pull, Lower grades: <= 1.25 deg/pull
    const maxAllowPullAngle = (S_mpa >= 450) ? 1.00 : 1.25;

    // Standard step pitch: 350-450mm for >=24", 250-350mm for <24"
    const targetStepPitch = (D >= 600) ? 0.40 : 0.30; // meters
    const n_from_pitch = Math.round(l_bent_m / targetStepPitch);
    const n_from_angle = Math.ceil(machineAngleDeg / maxAllowPullAngle);
    const n_auto = Math.max(2, Math.max(n_from_pitch, n_from_angle));
    // Manual override (2-60); empty input falls back to automatic
    const manualPullsUsed = Number.isInteger(state.manualPulls);
    const numPulls = manualPullsUsed ? state.manualPulls : n_auto;

    // Pull start: front-anchored at Lt1, but centered in the available arc
    // when both tangents are equal (leftover split evenly both ends).
    const isCentered = Math.abs(state.tangent1 - state.tangent2) < 1e-6;
    const pullShiftM = isCentered ? Math.max(0, (l_arc_m - l_bent_m) / 2) : 0;
    const pullStartM = state.tangent1 + pullShiftM;
    const l_t2_actual = Math.max(0, state.length - pullStartM - l_bent_m);

    // --- Büküm Makinesi Kalıp & Sıkma Pimi Minimum Tutma Payı Kontrolü (CRC-Evans / DMI / BOTAŞ) ---
    const minClampingLenM = Math.max(1.2 * odM, 1.50);
    const isFrontClampingSafe = pullStartM >= (minClampingLenM - 0.02);
    const isRearClampingSafe = l_t2_actual >= (minClampingLenM - 0.02);
    const isClampingSafe = isFrontClampingSafe && isRearClampingSafe;

    let clampingStatusText = 'UYGUN (Kalıp ve Sıkma Pimi Emniyetli)';
    let clampingWarningText = '';
    if (!isFrontClampingSafe && !isRearClampingSafe) {
      clampingStatusText = `YETERSİZ: Hem Ön (${pullStartM.toFixed(2)}m) hem Arka (${l_t2_actual.toFixed(2)}m) teğet, makine asgari sıkma boyunun (${minClampingLenM.toFixed(2)}m) altındadır! Kaynak ağzı (bevel) ezilme riski!`;
      clampingWarningText = `Ön (${pullStartM.toFixed(2)}m) ve Arka (${l_t2_actual.toFixed(2)}m) < Min. ${minClampingLenM.toFixed(2)} m!`;
    } else if (!isFrontClampingSafe) {
      clampingStatusText = `YETERSİZ: Ön teğet (${pullStartM.toFixed(2)}m) makine asgari sıkma boyunun (${minClampingLenM.toFixed(2)}m) altındadır! Bevel ezilme riski!`;
      clampingWarningText = `Ön teğet (${pullStartM.toFixed(2)}m) < Min. ${minClampingLenM.toFixed(2)} m!`;
    } else if (!isRearClampingSafe) {
      clampingStatusText = `YETERSİZ: Arka teğet (${l_t2_actual.toFixed(2)}m) makine asgari sıkma boyunun (${minClampingLenM.toFixed(2)}m) altındadır!`;
      clampingWarningText = `Arka teğet (${l_t2_actual.toFixed(2)}m) < Min. ${minClampingLenM.toFixed(2)} m!`;
    } else {
      clampingWarningText = `Min. ${minClampingLenM.toFixed(2)} m düzlük sağlandı (Ön: ${pullStartM.toFixed(2)} m, Arka: ${l_t2_actual.toFixed(2)} m)`;
    }

    const pullStepPitch = l_bent_m / numPulls;
    const minRecommendedPitchM = 0.15;
    const isPullPitchTight = pullStepPitch < minRecommendedPitchM;
    const pullAnglePerStep = machineAngleDeg / numPulls;
    const netAnglePerStep = state.targetAngle / numPulls;
    const isPullAngleCompliant = pullAnglePerStep <= (maxAllowPullAngle + 0.05);

    // --- Birim Çap Başına Sapma Açısı (Yöntem 2 / Deflection Rate per OD) ---
    const asmeMethod2Limit = stdCriteria.method2Limit;
    const actualDeflectionRatePerOD = (odM / r_bend_m) * (180 / Math.PI);
    const actualDeflectionRatePerMeter = (1.0 / r_bend_m) * (180 / Math.PI);
    const isMethod2Compliant = actualDeflectionRatePerOD <= (asmeMethod2Limit + 0.05);

    // --- Ondülasyon (Ripple) Hesabı (ASME B31.8 / EN 1594 / CSA Z662 / BOTAŞ) ---
    const maxAllowRippleMm = (stdCriteria.maxAllowRipplePct / 100) * state.od;
    // Estimated ripple: with mandrel ~0.2% D, without mandrel on thin pipe ~1.4% D
    const estimatedRippleMm = state.useMandrel ? (0.002 * state.od) : (D_to_t > 45 ? 0.014 * state.od : 0.0055 * state.od);
    const isRippleCompliant = estimatedRippleMm <= maxAllowRippleMm;

    // --- Global feasibility: machine-angle arc must fit into available arc ---
    const isGeometryFeasible = l_bent_m <= l_arc_m + 1e-6;

    // --- ASME B31.8 Md. 841.2.3(a)(5) Çevresel Alın Kaynağı (Girth Weld) Analizi ---
    const pullEndM = pullStartM + l_bent_m;
    let isGwOnPipe = true;
    let isGwInArc = false;
    let isGwInFrontTangent = false;
    let isGwInRearTangent = false;
    let girthWeldStatusText = 'Alın Kaynağı Yok (RT Gerekmez)';
    let girthWeldBadge = 'YOK';
    let girthWeldClass = 'pass';

    if (state.girthWeldInBend) {
      const gwDist = state.girthWeldDist;
      isGwOnPipe = gwDist > 0 && gwDist < state.length;
      if (!isGwOnPipe) {
        girthWeldStatusText = `Hatalı Konum: Alın kaynağı (X=${gwDist.toFixed(2)}m) boru boyu [0 - ${state.length.toFixed(2)}m] dışındadır!`;
        girthWeldBadge = 'HATALI KONUM';
        girthWeldClass = 'fail';
      } else if (gwDist >= (pullStartM - 0.02) && gwDist <= (pullEndM + 0.02)) {
        isGwInArc = true;
        girthWeldStatusText = `DİKKAT: Alın kaynağı (X=${gwDist.toFixed(2)}m) BÜKÜM YAYI [${pullStartM.toFixed(2)}m - ${pullEndM.toFixed(2)}m] İÇİNDEDİR. ASME B31.8 Md. 841.2.3(a)(5) gereği büküm sonrası %100 Radyografik Muayene (RT) ZORUNLUDUR!`;
        girthWeldBadge = '%100 RT ZORUNLU';
        girthWeldClass = 'warn';
      } else {
        const zoneName = gwDist < pullStartM ? `Ön Teğet [0 - ${pullStartM.toFixed(2)}m]` : `Arka Teğet [${pullEndM.toFixed(2)}m - ${state.length.toFixed(2)}m]`;
        if (gwDist < pullStartM) isGwInFrontTangent = true;
        else isGwInRearTangent = true;
        girthWeldStatusText = `UYGUN: Alın kaynağı (X=${gwDist.toFixed(2)}m) ${zoneName} üzerindedir. Büküm kavisinden muaftır, standart saha RT prosedürü geçerlidir.`;
        girthWeldBadge = 'TEĞET BÖLGEDE';
        girthWeldClass = 'pass';
      }
    }

    // --- Boru Ağırlığı ve Sahada Kaldırma / Rigging Yükü Hesabı (API 5L / ASME B30.20) ---
    // API 5L / ASME B36.10M standardı çelik boru ağırlık formülü:
    // w = 0.0246615 * (OD - WT) * WT (kg/m)
    const weightPerMeterKg = 0.0246615 * Math.max(0, state.od - state.t_nom) * state.t_nom;
    const totalPipeWeightKg = weightPerMeterKg * state.length;
    const totalPipeWeightTon = totalPipeWeightKg / 1000;
    // Büküm makinesine boru sürme esnasında konsol ve vinç sapanı statik taşıma yükü (yaklaşık W/2):
    const riggingSlingLoadKg = totalPipeWeightKg / 2;
    const riggingSlingLoadTon = riggingSlingLoadKg / 1000;
    // ASME B30.20 / ASME P30.1 saha dinamik kaldırma faktörü DAF = 1.25 ile önerilen minimum sapan SWL:
    const minRecommendedSlingSwlTon = riggingSlingLoadTon * 1.25;

    // --- Büküm Makinesi Plastik Momenti & Ram Tonajı Hesabı (CRC-Evans / DMI / ASME) ---
    const D_in_mm = Math.max(0, D - 2 * state.t_nom);
    const Z_p_mm3 = Math.max(0, (Math.pow(D, 3) - Math.pow(Math.max(1, D_in_mm), 3)) / 6);
    const plasticMomentKnm = (Z_p_mm3 * S_mpa) / 1e6;
    const dieSupportSpanM = Math.max(1.0, 2.5 * odM);
    const ramForceKn = (4 * plasticMomentKnm) / dieSupportSpanM;
    const ramForceTon = ramForceKn / 9.80665;
    const machineClass = getBendingMachineClass(D, ramForceTon);

    const complianceChecks = [
      { key: 'tangent', label: 'Teğetler', pass: isTangentFeasible },
      { key: 'radius', label: 'Yarıçap', pass: isRadiusCompliant },
      { key: 'angle', label: 'Açı Kapasitesi', pass: isAngleWithinPipeCapacity },
      { key: 'geometry', label: 'Yay Boyu', pass: isGeometryFeasible },
      { key: 'wall', label: 'Cidar', pass: isWallThinningSafe },
      { key: 'ovality', label: 'Ovalite', pass: isOvalityCompliant },
      { key: 'seam', label: 'Dikiş', pass: isSeamSafe },
      { key: 'pull', label: 'Paso', pass: isPullAngleCompliant },
      { key: 'method2', label: 'Yöntem 2', pass: isMethod2Compliant },
      { key: 'ripple', label: 'Ripple', pass: isRippleCompliant },
      { key: 'girthWeld', label: 'Alın Kaynağı', pass: !state.girthWeldInBend || isGwOnPipe },
      { key: 'combinedStress', label: 'Bileşik Gerilme', pass: isCombinedStressCompliant },
      { key: 'clamping', label: 'Kalıp Sıkma Payı', pass: isClampingSafe },
      { key: 'machineForce', label: 'Makine Tonajı', pass: machineClass.isSufficient }
    ];
    const failedChecks = complianceChecks.filter(c => !c.pass);
    const overallPass = failedChecks.length === 0;

    return {
      stdCriteria,
      millTol,
      isMillTolSafe,
      t_min_required,
      maxAllowOvality,
      minMult,
      r_min_m,
      r_bend_m,
      isRadiusCompliant,
      l_arc_m,
      l_bent_m,
      l_t2_actual,
      theta_max_deg,
      theta_max_net_deg,
      isAngleWithinPipeCapacity,
      delta_t_thin,
      t_extrados,
      thinningPercent,
      delta_t_thick,
      t_intrados,
      t_min_design,
      isWallThinningSafe,
      wallMarginMm,
      wallMarginPercent,
      hoopStressMpa,
      hoopStressPercentSmys,
      longStressMpa,
      vonMisesStressMpa,
      allowableCombinedStressMpa,
      combinedStressRatioPercent,
      isCombinedStressCompliant,
      estimatedOvality,
      isOvalityCompliant,
      deltaID_mm,
      D_to_t,
      springbackDeg,
      springbackRatio,
      machineAngleDeg,
      isSeamSafe,
      maxAllowPullAngle,
      numPulls,
      manualPullsUsed,
      pullStartM,
      pullShiftM,
      isCentered,
      pullStepPitch,
      minRecommendedPitchM,
      isPullPitchTight,
      pullAnglePerStep,
      netAnglePerStep,
      isPullAngleCompliant,
      asmeMethod2Limit,
      actualDeflectionRatePerOD,
      actualDeflectionRatePerMeter,
      isMethod2Compliant,
      maxAllowRippleMm,
      estimatedRippleMm,
      isRippleCompliant,
      isGeometryFeasible,
      totalTangents,
      isTangentFeasible,
      minClampingLenM,
      isFrontClampingSafe,
      isRearClampingSafe,
      isClampingSafe,
      clampingStatusText,
      clampingWarningText,
      pullEndM,
      isGwOnPipe,
      isGwInArc,
      isGwInFrontTangent,
      isGwInRearTangent,
      girthWeldStatusText,
      girthWeldBadge,
      girthWeldClass,
      weightPerMeterKg,
      totalPipeWeightKg,
      totalPipeWeightTon,
      riggingSlingLoadKg,
      riggingSlingLoadTon,
      minRecommendedSlingSwlTon,
      T_temp,
      Z_p_mm3,
      plasticMomentKnm,
      dieSupportSpanM,
      ramForceKn,
      ramForceTon,
      machineClass,
      complianceChecks,
      failedChecks,
      overallPass,
      isOverallCompliant: overallPass
    };
  }

  function calculateAsBuiltEvaluation(calc, st) {
    const state = st || {};
    const asBuilt = state.asBuilt || {};
    const stdCriteria = (calc && calc.stdCriteria) || getStandardCriteria(state.standard, state.od, state.t_nom, state.seamType, state.customCriteria);
    const millTol = (calc && calc.millTol) || stdCriteria.millTol;
    const targetAngle = state.targetAngle || 0;
    const t_min_design = (calc && calc.t_min_design) || 0;
    const t_min = stdCriteria.enforceMillTolThinning
      ? Math.max(t_min_design, millTol.tMinMillMm)
      : t_min_design;
    const maxAllowOvality = (calc && calc.maxAllowOvality) || stdCriteria.maxAllowOvality || 2.50;
    const maxAllowRipple = (calc && calc.maxAllowRippleMm) || ((stdCriteria.maxAllowRipplePct / 100) * state.od);

    const measAngle = asBuilt.measuredAngle !== undefined ? asBuilt.measuredAngle : null;
    const measWT = asBuilt.measuredWT !== undefined ? asBuilt.measuredWT : null;
    const measOvality = asBuilt.measuredOvality !== undefined ? asBuilt.measuredOvality : null;
    const measRipple = asBuilt.measuredRipple !== undefined ? asBuilt.measuredRipple : null;

    const hasAnyInput = (measAngle !== null && !isNaN(measAngle)) ||
                        (measWT !== null && !isNaN(measWT)) ||
                        (measOvality !== null && !isNaN(measOvality)) ||
                        (measRipple !== null && !isNaN(measRipple) && measRipple > 0);

    let angleDev = null;
    let angleStatus = 'neutral';
    if (measAngle !== null && !isNaN(measAngle)) {
      angleDev = Number(measAngle) - targetAngle;
      const absDev = Math.abs(angleDev);
      if (absDev <= 0.20) {
        angleStatus = 'pass';
      } else if (absDev <= 0.50) {
        angleStatus = 'warn';
      } else {
        angleStatus = 'fail';
      }
    }

    let wtDev = null;
    let wtStatus = 'neutral';
    if (measWT !== null && !isNaN(measWT)) {
      wtDev = Number(measWT) - t_min;
      wtStatus = Number(measWT) >= t_min ? 'pass' : 'fail';
    }

    let ovalityDev = null;
    let ovalityStatus = 'neutral';
    if (measOvality !== null && !isNaN(measOvality)) {
      ovalityDev = Number(measOvality) - maxAllowOvality;
      ovalityStatus = Number(measOvality) <= maxAllowOvality ? 'pass' : 'fail';
    }

    let rippleDev = null;
    let rippleStatus = 'neutral';
    if (hasAnyInput && measRipple !== null && !isNaN(measRipple)) {
      rippleDev = Number(measRipple) - maxAllowRipple;
      rippleStatus = Number(measRipple) <= maxAllowRipple ? 'pass' : 'fail';
    }

    let overallStatus = 'neutral';
    let verdictLabel = 'ÖLÇÜM GİRİŞİ BEKLENİYOR';
    let summaryText = `Saha büküm ölçümleri girildiğinde ${stdCriteria.badgeName} tolerans tahkiki otomatik gerçekleşecektir.`;

    if (hasAnyInput) {
      if (angleStatus === 'fail' || wtStatus === 'fail' || ovalityStatus === 'fail' || rippleStatus === 'fail') {
        overallStatus = 'fail';
        verdictLabel = 'AS-BUILT RET (TOLERANS AŞIMI)';
        const fails = [];
        if (angleStatus === 'fail') fails.push(`Açı sapması (${angleDev >= 0 ? '+' : ''}${angleDev.toFixed(2)}° > ±0.50°)`);
        if (wtStatus === 'fail') fails.push(`Cidar yetersiz (${Number(measWT).toFixed(2)} mm < ${t_min.toFixed(2)} mm)`);
        if (ovalityStatus === 'fail') fails.push(`Ovallik aşımı (%${Number(measOvality).toFixed(2)} > %${maxAllowOvality.toFixed(2)})`);
        if (rippleStatus === 'fail') fails.push(`Dalgalanma aşımı (${Number(measRipple).toFixed(1)} mm > ${maxAllowRipple.toFixed(1)} mm)`);
        summaryText = `RET SEBEBİ: ${fails.join(', ')}. Boru montaja sevk edilemez.`;
      } else if (angleStatus === 'warn') {
        overallStatus = 'warn';
        verdictLabel = 'ŞARTLI KABUL (İKAZ)';
        summaryText = `Açı sapması (${angleDev >= 0 ? '+' : ''}${angleDev.toFixed(2)}°) ±0.20° montaj sınırını aşıyor fakat ±0.50° emniyet aralığında. Saha QC şefi ve hat mühendisi onayı gereklidir.`;
      } else {
        overallStatus = 'pass';
        verdictLabel = 'AS-BUILT KABUL (ONAYLANDI)';
        summaryText = `Tüm saha fiziksel ölçümleri ${stdCriteria.badgeName} ve teknik şartname tolerans kriterlerini tam olarak sağlamaktadır.`;
      }
    }

    return {
      hasData: hasAnyInput,
      stdCriteria,
      millTol,
      targetAngle,
      t_min,
      t_min_design,
      maxAllowOvality,
      maxAllowRipple,
      measAngle,
      measWT,
      measOvality,
      measRipple,
      angleDev,
      angleStatus,
      wtDev,
      wtStatus,
      ovalityDev,
      ovalityStatus,
      rippleDev,
      rippleStatus,
      overallStatus,
      verdictLabel,
      summaryText
    };
  }

  function parseColdBendJSON(json) {
    if (!json || typeof json !== 'object') return null;
    if (json.application === 'ColdBend Pro' || json.pipeSpecifications || json.bendDesign) {
      const proj = json.project || {};
      const pipe = json.pipeSpecifications || {};
      const bend = json.bendDesign || {};
      const comp = bend.compoundDetails || {};
      const asb = json.asBuilt || (json.siteAsBuiltVerification ? {
        spoolNo: json.siteAsBuiltVerification.spoolNo,
        date: json.siteAsBuiltVerification.date,
        measuredAngle: json.siteAsBuiltVerification.measuredAngle,
        measuredWT: json.siteAsBuiltVerification.measuredWT,
        measuredOvality: json.siteAsBuiltVerification.measuredOvality,
        measuredRipple: json.siteAsBuiltVerification.measuredRipple,
        inspector: json.siteAsBuiltVerification.inspector
      } : null);

      return {
        projectName: proj.name,
        lineSection: proj.lineSection,
        chainageKP: proj.chainageKP,
        pipeNo: proj.pipeNo,
        heatNo: proj.heatNo,
        reportNo: proj.reportNo,
        standard: pipe.standard,
        customCriteria: pipe.customCriteria || json.customCriteria || null,
        od: pipe.outerDiameter_mm,
        t_nom: pipe.nominalWallThickness_mm,
        ca: pipe.corrosionAllowance_mm,
        smys: pipe.smys_mpa,
        gradeName: pipe.steelGrade,
        length: pipe.pipeLength_m,
        seamType: pipe.seamType,
        clockPos: pipe.seamClockPosition,
        seamAngle: pipe.seamAngle_deg,
        designPressure: pipe.designPressure_bar,
        designFactor: pipe.designFactor,
        designTemp: pipe.designTemperature_C,
        coatingType: pipe.coatingType,
        bendType: bend.bendType,
        siteMachineId: bend.siteMachineId,
        targetAngle: bend.targetAngle_deg,
        compoundHoriAngle: comp.horizontalAngle_deg,
        compoundHoriDir: comp.horizontalDirection,
        compoundVertAngle: comp.verticalAngle_deg,
        compoundVertDir: comp.verticalDirection,
        compoundRollAngle: comp.machineRollAngle_deg,
        radiusMultiplier: bend.radiusMultiplier,
        tangent1: bend.frontTangent_m,
        tangent2: bend.rearTangentDesign_m,
        useMandrel: bend.useMandrel,
        girthWeldInBend: bend.girthWeldInBend,
        girthWeldDist: bend.girthWeldDistance_m,
        manualPulls: bend.manualPulls,
        asBuilt: asb
      };
    }
    return json;
  }

  /* ==========================================================================
     2D Vector CAD Drawing Exporter (AutoCAD DXF R12/2000 ASCII)
     ========================================================================== */
  function sanitizeDxfText(val) {
    if (val === null || val === undefined) return '';
    const trMap = {
      'ğ': 'g', 'Ğ': 'G', 'ş': 's', 'Ş': 'S', 'ı': 'i', 'İ': 'I',
      'ö': 'o', 'Ö': 'O', 'ü': 'u', 'Ü': 'U', 'ç': 'c', 'Ç': 'C'
    };
    return String(val)
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[ğĞşŞıİöÖüÜçÇ]/g, (ch) => trMap[ch] || ch)
      .replace(/°/g, '%%d')
      .replace(/±/g, '%%p')
      .replace(/[Øø]/g, '%%c')
      .replace(/≤/g, '<=')
      .replace(/≥/g, '>=')
      .replace(/×/g, 'x')
      .replace(/[•–—]/g, '-')
      .replace(/[^\x20-\x7E]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function generateDXFContent(calc, st, appVersion = '2.6.7') {
    const state = st;
    const lines = [];
    const add = (code, val) => { lines.push(String(code), String(val)); };

    // Header section (AutoCAD R12/2000 ASCII compatibility)
    add(0, 'SECTION'); add(2, 'HEADER');
    add(9, '$ACADVER'); add(1, 'AC1009');
    add(9, '$INSUNITS'); add(70, 4); // Millimeters (1:1 real world metric)
    add(0, 'ENDSEC');

    // Tables section: linetypes & layers
    add(0, 'SECTION'); add(2, 'TABLES');
    add(0, 'TABLE'); add(2, 'LTYPE'); add(70, 1);
    add(0, 'LTYPE'); add(2, 'CENTER'); add(70, 0); add(3, 'Centerline ____ _ ____'); add(72, 65); add(73, 4); add(40, 25.0);
    add(49, 15.0); add(49, -4.0); add(49, 2.0); add(49, -4.0);
    add(0, 'ENDTAB');

    add(0, 'TABLE'); add(2, 'LAYER'); add(70, 7);
    add(0, 'LAYER'); add(2, 'CENTERLINE'); add(70, 0); add(62, 3); add(6, 'CENTER'); // Green
    add(0, 'LAYER'); add(2, 'PIPE_WALL'); add(70, 0); add(62, 7); add(6, 'CONTINUOUS'); // White
    add(0, 'LAYER'); add(2, 'DIMENSIONS'); add(70, 0); add(62, 6); add(6, 'CONTINUOUS'); // Magenta
    add(0, 'LAYER'); add(2, 'PULL_STATIONS'); add(70, 0); add(62, 4); add(6, 'CONTINUOUS'); // Cyan
    add(0, 'LAYER'); add(2, 'MARKERS'); add(70, 0); add(62, 2); add(6, 'CONTINUOUS'); // Yellow
    add(0, 'LAYER'); add(2, 'TITLE_BLOCK'); add(70, 0); add(62, 4); add(6, 'CONTINUOUS'); // Cyan
    add(0, 'LAYER'); add(2, 'ANNOTATIONS'); add(70, 0); add(62, 1); add(6, 'CONTINUOUS'); // Red
    add(0, 'ENDTAB');
    add(0, 'ENDSEC');

    // Entities section
    add(0, 'SECTION'); add(2, 'ENTITIES');

    const f = (n, d = 3) => Number(n).toFixed(d);

    const lineEntity = (layer, x1, y1, x2, y2) => {
      add(0, 'LINE'); add(8, layer);
      add(10, f(x1)); add(20, f(y1)); add(30, '0.0');
      add(11, f(x2)); add(21, f(y2)); add(31, '0.0');
    };

    const arcEntity = (layer, cx, cy, r, aStart, aEnd) => {
      add(0, 'ARC'); add(8, layer);
      add(10, f(cx)); add(20, f(cy)); add(30, '0.0');
      add(40, f(r));
      add(50, f(aStart)); add(51, f(aEnd));
    };

    const circleEntity = (layer, cx, cy, r) => {
      add(0, 'CIRCLE'); add(8, layer);
      add(10, f(cx)); add(20, f(cy)); add(30, '0.0');
      add(40, f(r));
    };

    const textEntity = (layer, x, y, height, text, angleDeg = 0) => {
      add(0, 'TEXT'); add(8, layer);
      add(10, f(x)); add(20, f(y)); add(30, '0.0');
      add(40, f(height));
      if (angleDeg !== 0) {
        add(50, f(angleDeg));
      }
      add(1, sanitizeDxfText(text));
    };

    const od_mm = state.od;
    const r_pipe = od_mm / 2;
    const t1_mm = calc.pullStartM * 1000;
    const R_mm = calc.r_bend_m * 1000;
    const theta_deg = state.targetAngle;
    const theta_rad = (theta_deg * Math.PI) / 180;
    const t2draw_mm = Math.max(state.tangent2, state.length - calc.pullStartM - calc.r_bend_m * theta_rad) * 1000;
    const txtH = Math.max(80, r_pipe * 0.35);

    const dimLinear = (layer, x1, y1, x2, y2, offset, label, angleDeg = 0) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 1e-4) return;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;

      const p1x = x1 + nx * offset;
      const p1y = y1 + ny * offset;
      const p2x = x2 + nx * offset;
      const p2y = y2 + ny * offset;

      // Extension witness lines
      const extOver = Math.sign(offset || 1) * 80;
      lineEntity(layer, x1, y1, p1x + nx * extOver, p1y + ny * extOver);
      lineEntity(layer, x2, y2, p2x + nx * extOver, p2y + ny * extOver);

      // Dimension line
      lineEntity(layer, p1x, p1y, p2x, p2y);

      // 45-degree ticks
      const tickLen = Math.max(30, Math.min(70, r_pipe * 0.14));
      const tx = (ux + nx) * (tickLen * 0.707);
      const ty = (uy + ny) * (tickLen * 0.707);
      lineEntity(layer, p1x - tx, p1y - ty, p1x + tx, p1y + ty);
      lineEntity(layer, p2x - tx, p2y - ty, p2x + tx, p2y + ty);

      // Centered label slightly offset from dimension line
      const mx = (p1x + p2x) / 2 + nx * (txtH * 0.35);
      const my = (p1y + p2y) / 2 + ny * (txtH * 0.35);
      textEntity(layer, mx, my, txtH * 0.75, label, angleDeg);
    };

    const cx = t1_mm;
    const cy = R_mm;
    const aStart = 270.0;
    const aEnd = 270.0 + theta_deg;

    const dirX = Math.cos(theta_rad);
    const dirY = Math.sin(theta_rad);

    // 1. CENTERLINE (Neutral Axis)
    lineEntity('CENTERLINE', 0, 0, t1_mm, 0);
    arcEntity('CENTERLINE', cx, cy, R_mm, aStart, aEnd);
    const pt_x = cx + R_mm * Math.sin(theta_rad);
    const pt_y = cy - R_mm * Math.cos(theta_rad);
    const end_x = pt_x + t2draw_mm * dirX;
    const end_y = pt_y + t2draw_mm * dirY;
    lineEntity('CENTERLINE', pt_x, pt_y, end_x, end_y);

    // 2. PIPE WALLS (Extrados & Intrados)
    // Intrados: radius R_mm - r_pipe
    const R_int = Math.max(100, R_mm - r_pipe);
    lineEntity('PIPE_WALL', 0, r_pipe, t1_mm, r_pipe);
    arcEntity('PIPE_WALL', cx, cy, R_int, aStart, aEnd);
    const pt_int_x = cx + R_int * Math.sin(theta_rad);
    const pt_int_y = cy - R_int * Math.cos(theta_rad);
    const end_int_x = pt_int_x + t2draw_mm * dirX;
    const end_int_y = pt_int_y + t2draw_mm * dirY;
    lineEntity('PIPE_WALL', pt_int_x, pt_int_y, end_int_x, end_int_y);

    // Extrados: radius R_mm + r_pipe
    const R_ext = R_mm + r_pipe;
    lineEntity('PIPE_WALL', 0, -r_pipe, t1_mm, -r_pipe);
    arcEntity('PIPE_WALL', cx, cy, R_ext, aStart, aEnd);
    const pt_ext_x = cx + R_ext * Math.sin(theta_rad);
    const pt_ext_y = cy - R_ext * Math.cos(theta_rad);
    const end_ext_x = pt_ext_x + t2draw_mm * dirX;
    const end_ext_y = pt_ext_y + t2draw_mm * dirY;
    lineEntity('PIPE_WALL', pt_ext_x, pt_ext_y, end_ext_x, end_ext_y);

    // End caps
    lineEntity('PIPE_WALL', 0, -r_pipe, 0, r_pipe);
    lineEntity('PIPE_WALL', end_ext_x, end_ext_y, end_int_x, end_int_y);

    // 3. MARKERS (PC, PT, Girth Weld)
    circleEntity('MARKERS', t1_mm, 0, r_pipe * 0.15);
    textEntity('MARKERS', t1_mm, r_pipe * 1.5, r_pipe * 0.35, `PC (X=${(calc.pullStartM).toFixed(2)}m)`);

    circleEntity('MARKERS', pt_x, pt_y, r_pipe * 0.15);
    textEntity('MARKERS', pt_x, pt_y + r_pipe * 1.5, r_pipe * 0.35, `PT (X=${(calc.pullEndM).toFixed(2)}m)`);

    // Girth weld marker if present
    if (state.girthWeldInBend && calc.isGwOnPipe) {
      const gw_dist_mm = state.girthWeldDist * 1000;
      let gw_x = 0, gw_y = 0;
      if (gw_dist_mm <= t1_mm) {
        gw_x = gw_dist_mm;
        gw_y = 0;
        lineEntity('MARKERS', gw_x, -r_pipe * 1.2, gw_x, r_pipe * 1.2);
      } else if (gw_dist_mm <= (t1_mm + calc.l_bent_m * 1000)) {
        const arcDist = gw_dist_mm - t1_mm;
        const arcAngle = (arcDist / R_mm);
        gw_x = cx + R_mm * Math.sin(arcAngle);
        gw_y = cy - R_mm * Math.cos(arcAngle);
        const radX = Math.sin(arcAngle);
        const radY = -Math.cos(arcAngle);
        lineEntity('MARKERS', gw_x - radX * r_pipe * 1.2, gw_y - radY * r_pipe * 1.2, gw_x + radX * r_pipe * 1.2, gw_y + radY * r_pipe * 1.2);
      } else {
        const t2Dist = gw_dist_mm - t1_mm - calc.l_bent_m * 1000;
        gw_x = pt_x + t2Dist * dirX;
        gw_y = pt_y + t2Dist * dirY;
        const perpX = -dirY;
        const perpY = dirX;
        lineEntity('MARKERS', gw_x - perpX * r_pipe * 1.2, gw_y - perpY * r_pipe * 1.2, gw_x + perpX * r_pipe * 1.2, gw_y + perpY * r_pipe * 1.2);
      }
      textEntity('MARKERS', gw_x, gw_y + r_pipe * 1.8, r_pipe * 0.35, `GW (X=${state.girthWeldDist.toFixed(2)}m - %100 RT)`);
    }

    // 4. PULL STATIONS
    const numPulls = calc.numPulls || 1;
    for (let i = 1; i <= numPulls; i++) {
      const fraction = i / numPulls;
      const aStep = theta_rad * fraction;
      const px = cx + R_mm * Math.sin(aStep);
      const py = cy - R_mm * Math.cos(aStep);
      const radX = Math.sin(aStep);
      const radY = -Math.cos(aStep);
      lineEntity('PULL_STATIONS', px - radX * r_pipe * 0.9, py - radY * r_pipe * 0.9, px + radX * r_pipe * 0.9, py + radY * r_pipe * 0.9);
      textEntity('PULL_STATIONS', px, py - r_pipe * 1.4, r_pipe * 0.22, `P#${i}`);
    }

    // 5. DIMENSION ENTITIES (Lt1, Lt2, OD, Radius & Arc)
    // Front tangent dimension
    dimLinear('DIMENSIONS', 0, r_pipe, t1_mm, r_pipe, r_pipe * 0.85, `Lt1 = ${(calc.pullStartM).toFixed(3)} m (${Math.round(t1_mm)} mm)`);

    // Rear tangent dimension
    dimLinear('DIMENSIONS', pt_ext_x, pt_ext_y, end_ext_x, end_ext_y, -r_pipe * 0.85, `Lt2 = ${(calc.l_t2_actual).toFixed(3)} m (${Math.round(Math.max(0, calc.l_t2_actual) * 1000)} mm)`, theta_deg);

    // Pipe OD dimension at infeed
    dimLinear('DIMENSIONS', 0, -r_pipe, 0, r_pipe, -r_pipe * 1.4, `OD ${state.od} mm (DN ${state.npsLabel})`);

    // Radius leader line & Arc callout
    const midAngleDeg = 270.0 + theta_deg / 2;
    const midAngleRad = (midAngleDeg * Math.PI) / 180;
    const radDirX = Math.cos(midAngleRad);
    const radDirY = Math.sin(midAngleRad);
    const radStartDist = R_mm - r_pipe;
    const radEndDist = R_mm + r_pipe + r_pipe * 1.3;
    const radP1X = cx + radStartDist * radDirX;
    const radP1Y = cy + radStartDist * radDirY;
    const radP2X = cx + radEndDist * radDirX;
    const radP2Y = cy + radEndDist * radDirY;
    lineEntity('DIMENSIONS', radP1X, radP1Y, radP2X, radP2Y);
    const tickL = Math.max(30, r_pipe * 0.12);
    lineEntity('DIMENSIONS', radP1X - tickL * 0.7, radP1Y - tickL * 0.7, radP1X + tickL * 0.7, radP1Y + tickL * 0.7);
    textEntity('DIMENSIONS', radP2X + 60, radP2Y + 60, txtH * 0.82, `R = ${(calc.r_bend_m).toFixed(2)} m (${state.radiusMultiplier}D) | Aci: ${state.targetAngle.toFixed(2)} deg (Yay: ${(calc.l_bent_m).toFixed(2)} m)`);

    // 6. ASME B31.8 / B31.4 TITLE BLOCK & COMPLIANCE STAMP TABLE
    const tblX = 0;
    const tblY = -r_pipe * 2.8 - 250;
    const tblW = Math.max(5000, Math.min(12000, t1_mm + t2draw_mm * 0.85));
    const rowH = Math.max(85, txtH * 1.45);
    const numRows = 8;
    const tblH = rowH * numRows;

    // Outer border
    lineEntity('TITLE_BLOCK', tblX, tblY, tblX + tblW, tblY);
    lineEntity('TITLE_BLOCK', tblX + tblW, tblY, tblX + tblW, tblY - tblH);
    lineEntity('TITLE_BLOCK', tblX + tblW, tblY - tblH, tblX, tblY - tblH);
    lineEntity('TITLE_BLOCK', tblX, tblY - tblH, tblX, tblY);

    // Horizontal divider lines
    for (let r = 1; r < numRows; r++) {
      lineEntity('TITLE_BLOCK', tblX, tblY - r * rowH, tblX + tblW, tblY - r * rowH);
    }

    // Row texts
    const padX = tblX + 80;
    const textY = (r) => tblY - r * rowH - rowH * 0.68;

    // Header Banner
    textEntity('TITLE_BLOCK', padX, textY(0), rowH * 0.44, 'COLDBEND PRO - SAHA BORU SOGUK BUKUM IMALAT VE MUHENDISLIK PLANI');

    // Row 1: Proje & Boru Kimligi
    textEntity('TITLE_BLOCK', padX, textY(1), rowH * 0.34, `Proje: ${state.projectName || '-'} | Hat: ${state.lineSection || '-'} | Boru No: ${state.pipeNo || '-'} | Heat No: ${state.heatNo || '-'} | Standart: ${state.standard}`);

    // Row 2: Malzeme ve Boyutlar
    textEntity('TITLE_BLOCK', padX, textY(2), rowH * 0.34, `Cap: DN ${state.npsLabel} (OD ${state.od} mm x WT ${state.t_nom} mm) | Celik SMYS: ${state.smys} MPa | Toplam Boru Boyu: ${state.length.toFixed(2)} m`);

    // Row 3: Bukum Geometrisi
    textEntity('TITLE_BLOCK', padX, textY(3), rowH * 0.34, `Hedef Bukum Acisi: ${state.targetAngle.toFixed(2)} deg | Makine Acisi: ${calc.machineAngleDeg.toFixed(2)} deg (Geri Yaylanma: +${calc.springbackDeg.toFixed(2)} deg) | R: ${calc.r_bend_m.toFixed(2)} m (${state.radiusMultiplier}D)`);

    // Row 4: Tegetler ve Pasolar
    textEntity('TITLE_BLOCK', padX, textY(4), rowH * 0.34, `On Teget Lt1: ${calc.pullStartM.toFixed(3)} m${calc.isCentered ? ' [Ortali]' : ''} | Arka Teget Lt2: ${calc.l_t2_actual.toFixed(3)} m | Bukum Yay Boyu: ${calc.l_bent_m.toFixed(3)} m | Toplam ${calc.numPulls} Paso (${(calc.pullStepPitch * 1000).toFixed(0)} mm/Paso)`);

    // Row 5: Standart Kontrol Sonuclari
    const thinningVerdict = calc.isWallThinningSafe ? 'UYGUN [PASS]' : 'UYGUN DEGIL [FAIL]';
    const ovalityVerdict = calc.isOvalityCompliant ? 'UYGUN [PASS]' : 'ASIM [FAIL]';
    const stressVerdict = calc.isCombinedStressCompliant ? 'UYGUN [PASS]' : 'ASIM [FAIL]';
    const dxfTminStr = calc.stdCriteria && calc.stdCriteria.enforceMillTolThinning
      ? `t_min+tol: ${calc.t_min_required.toFixed(2)}mm`
      : `t_min: ${calc.t_min_design.toFixed(2)}mm`;
    const dxfOvLim = (calc.maxAllowOvality || 2.50).toFixed(2);
    textEntity('TITLE_BLOCK', padX, textY(5), rowH * 0.33, `Incelme: %${calc.thinningPercent.toFixed(2)} (t_ext: ${calc.t_extrados.toFixed(2)}mm >= ${dxfTminStr}) [${thinningVerdict}] | Ovallik: %${calc.estimatedOvality.toFixed(2)} (Limit: <=%${dxfOvLim}) [${ovalityVerdict}] | Gerilme: %${calc.combinedStressRatioPercent.toFixed(1)} SMYS [${stressVerdict}]`);

    // Row 6: Ekipman, Kalip & Coklu Boru Plani
    const dxfEquip = recommendBendingEquipment(state, calc);
    const dxfRadAdv = recommendBendRadius(state, calc);
    const dxfDieShort = dxfEquip.coatingType === 'bare' ? 'Celik Kalip' : `Uretan (${dxfEquip.coatingType.toUpperCase()})`;
    const dxfMultiNote = dxfRadAdv.multiJointPlan
      ? ` | Coklu Boru: ${dxfRadAdv.multiJointPlan.jointCount} x ${dxfRadAdv.multiJointPlan.anglePerJointDeg.toFixed(2)} deg @ ${dxfRadAdv.multiJointPlan.radiusMultiplier}D`
      : '';
    textEntity('TITLE_BLOCK', padX, textY(6), rowH * 0.32, `Makine: ${dxfEquip.recommended.modelName} (%${dxfEquip.recommended.fieldUtilPct}) | Kalip: ${dxfDieShort} | Mandrel: ${dxfEquip.tooling.mandrelLevel} | Sideboom: ${dxfEquip.tooling.sideboomClass}${dxfMultiNote}`);

    // Row 7: Genel Onay Durumu & Imza
    const isApproved = Boolean(calc.overallPass ?? calc.isOverallCompliant);
    const overallText = isApproved
      ? 'GENEL DURUM: REFERANS STANDART VE ISVEREN SARTNAME KOSULLARINA UYGUNDUR (ONAYLANDI)'
      : 'GENEL DURUM: STANDART / SARTNAME LIMIT ASIMI MEVCUTTUR (REVIZYON GEREKLIDIR)';
    const dateStr = new Date().toLocaleDateString('tr-TR');
    textEntity('TITLE_BLOCK', padX, textY(7), rowH * 0.34, `${overallText} | Tarih: ${dateStr} | Versiyon: ColdBend Pro v${appVersion}`);

    add(0, 'ENDSEC');
    add(0, 'EOF');

    return lines.join('\r\n');
  }

  /* ==========================================================================
     In-App & CLI Self-Verification Suite (ASME / API 5L / BOTAŞ / EN 1594)
     ========================================================================== */
  function runSelfTestSuite() {
    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const baseState = (overrides = {}) => ({
      ...PRESETS.botas_36,
      gradeName: 'API 5L X70',
      designTemp: 20.0,
      manualPulls: null,
      girthWeldInBend: false,
      girthWeldDist: 6.0,
      projectName: 'QC Self-Test',
      lineSection: 'Lot 1',
      chainageKP: 'KP 0+000',
      pipeNo: 'T-01',
      heatNo: 'H-01',
      reportNo: 'QC-TEST-01',
      npsLabel: 'NPS 36"',
      customCriteria: { minMult: 30, maxAllowOvality: 2.5, maxAllowRipplePct: 1.0, enforceMillTolThinning: false },
      asBuilt: { spoolNo: 'SP-01', measuredAngle: null, measuredWT: null, measuredOvality: null, measuredRipple: 0.0, inspector: '', date: '2026-01-01' },
      ...overrides
    });

    const results = [];
    const check = (id, category, name, expected, actual, pass) => {
      results.push({ id, category, name, expected, actual, pass: Boolean(pass) });
    };

    // 1. ASME B31.8 Tablo 841.2.3-1
    const m12 = calculateMinimumBendRadiusMultiplier('ASME_B31_8', 323.9);
    const m16 = calculateMinimumBendRadiusMultiplier('ASME_B31_8', 406.4);
    const m24 = calculateMinimumBendRadiusMultiplier('ASME_B31_8', 610.0);
    check(1, 'Standart', 'ASME B31.8 Tablo 841.2.3-1 (12"/16"/24")', '18D / 24D / 30D', `${m12}D / ${m16}D / ${m24}D`, m12 === 18 && m16 === 24 && m24 === 30);

    // 2. BOTAŞ Sıkı Şartnamesi
    const botas = getStandardCriteria('BOTAS_SPEC', 914.4, 14.3, 'SAWH');
    check(2, 'Standart', 'BOTAŞ 36" (R_min, Ovalite, Mill Tol.)', '40D / %2.00 / Zorunlu', `${botas.minMult}D / %${botas.maxAllowOvality.toFixed(2)} / ${botas.enforceMillTolThinning ? 'Zorunlu' : 'Yok'}`, botas.minMult === 40 && botas.maxAllowOvality === 2.0 && botas.enforceMillTolThinning === true);

    // 3. EN 1594 Avrupa Standardı
    const en12 = calculateMinimumBendRadiusMultiplier('EN_1594', 323.9);
    const en24 = calculateMinimumBendRadiusMultiplier('EN_1594', 610.0);
    const en36 = calculateMinimumBendRadiusMultiplier('EN_1594', 914.4);
    check(3, 'Standart', 'EN 1594 Md. 8.4 (12"/24"/36")', '20D / 30D / 40D', `${en12}D / ${en24}D / ${en36}D`, en12 === 20 && en24 === 30 && en36 === 40);

    // 4. API 5L Tablo 11 Üretim Toleransı
    const tolSaw = getPipeMillWallTolerance(14.3, 'SAWH').minusTolMm;
    const tolSmls = getPipeMillWallTolerance(25.0, 'SMLS').minusTolMm;
    check(4, 'Malzeme', 'API 5L Tablo 11 (SAWH 14.3 / SMLS 25)', '-1.43 mm / -3.00 mm', `-${tolSaw.toFixed(2)} mm / -${tolSmls.toFixed(2)} mm`, Math.abs(tolSaw - 1.43) < 1e-6 && tolSmls === 3.0);

    // 5. Cidar İncelmesi & Kalınlaşması
    const cRef = runCalculations(baseState());
    const R_mm = cRef.r_bend_m * 1000;
    const expThin = 14.3 * (914.4 / (2 * R_mm + 914.4));
    const expThick = 14.3 * (914.4 / (2 * R_mm - 914.4));
    check(5, 'Hesap', 'Cidar İncelmesi & Kalınlaşması (36" 40D)', `${expThin.toFixed(3)} / ${expThick.toFixed(3)} mm`, `${cRef.delta_t_thin.toFixed(3)} / ${cRef.delta_t_thick.toFixed(3)} mm`, Math.abs(cRef.delta_t_thin - expThin) < 1e-9 && Math.abs(cRef.delta_t_thick - expThick) < 1e-9);

    // 6. Geri Yaylanma & Büküm Yayı Senkronu
    const expSbRatio = (8 / Math.PI) * (485 / 207000) * 40;
    const expBentArc = cRef.r_bend_m * (10 * Math.PI / 180);
    const cOver = runCalculations(baseState({ targetAngle: 13.25 }));
    check(6, 'Hesap', 'Plastik Yaylanma & Yay Boyu Senkronu', `SB=%${(expSbRatio * 100).toFixed(1)}, L_yay=${expBentArc.toFixed(3)}m`, `SB=%${(cRef.springbackRatio * 100).toFixed(1)}, L_yay=${cRef.l_bent_m.toFixed(3)}m`, Math.abs(cRef.springbackRatio - expSbRatio) < 1e-9 && Math.abs(cRef.l_bent_m - expBentArc) < 1e-9 && cOver.isAngleWithinPipeCapacity === false);

    // 7. Hidrolik Mandrel Ovalite Kısıtlaması
    const cNoMandrel = runCalculations(baseState({ useMandrel: false }));
    check(7, 'Geometri', 'Mandrel Ovalite Kısıtlaması (36" 40D)', 'Mandrel ≤ %1.15 < Mandrelsiz', `%${cRef.estimatedOvality.toFixed(2)} < %${cNoMandrel.estimatedOvality.toFixed(2)}`, cRef.estimatedOvality <= 1.15 && cRef.estimatedOvality < cNoMandrel.estimatedOvality);

    // 8. Kaynak Dikiş Saat Yönü Güvenliği
    const clkOk = validateClockSafety('overbend', '3', 0, 'SAWH');
    const clkBad = validateClockSafety('overbend', '12', 90, 'SAWH');
    check(8, 'Güvenlik', 'Overbend Dikiş Nötr Eksen (3:00 / 12:00)', '3:00 KABUL / 12:00 RET', `3:00=${clkOk.isSafe ? 'KABUL' : 'RET'} / 12:00=${clkBad.isSafe ? 'KABUL' : 'RET'}`, clkOk.isSafe === true && clkBad.isSafe === false);

    // 9. As-Built Saha QC Motoru
    const abPass = calculateAsBuiltEvaluation(cRef, baseState({ asBuilt: { measuredAngle: 10.05, measuredWT: 13.8, measuredOvality: 1.1, measuredRipple: 2.0 } }));
    const abWarn = calculateAsBuiltEvaluation(cRef, baseState({ asBuilt: { measuredAngle: 10.35, measuredWT: 13.8, measuredOvality: 1.1, measuredRipple: 2.0 } }));
    const abFail = calculateAsBuiltEvaluation(cRef, baseState({ asBuilt: { measuredAngle: 10.0, measuredWT: 10.5, measuredOvality: 2.8, measuredRipple: 8.0 } }));
    check(9, 'Saha QC', 'As-Built Değerlendirme (KABUL/ŞARTLI/RET)', 'pass / warn / fail', `${abPass.overallStatus} / ${abWarn.overallStatus} / ${abFail.overallStatus}`, abPass.overallStatus === 'pass' && abWarn.overallStatus === 'warn' && abFail.overallStatus === 'fail');

    // 10. CSV Formül Koruması & AutoCAD DXF Üretimi
    const escFormula = csvCell('=SUM(A1)');
    const escSemi = csvCell('Hat;1');
    const dxf = generateDXFContent(cRef, baseState(), '2.6.7');
    check(10, 'Çıktı', 'CSV Formül Koruması & DXF R12 Üretimi', "'=SUM(A1), \"Hat;1\", EOF", `${escFormula}, ${escSemi}, ${dxf.includes('EOF') ? 'EOF' : 'YOK'}`, escFormula === "'=SUM(A1)" && escSemi === '"Hat;1"' && dxf.includes('CENTERLINE') && dxf.includes('EOF'));

    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const passed = results.filter(r => r.pass).length;
    return {
      total: results.length,
      passed,
      failed: results.length - passed,
      durationMs: Math.max(0.1, Number((t1 - t0).toFixed(2))),
      timestamp: new Date().toISOString(),
      results
    };
  }

  /* ==========================================================================
     Binary STL CAD Exporter (1:1 mm, zero dependencies)
     ========================================================================== */
  function buildBinarySTLFromTriangles(triangles, headerText = 'ColdBend Pro Binary STL (mm)') {
    const list = Array.isArray(triangles) ? triangles : [];
    const triCount = list.length;
    const buffer = new ArrayBuffer(84 + triCount * 50);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);

    // Binary STL must not start with ASCII "solid "
    let hdr = String(headerText || 'ColdBend Pro Binary STL (mm)');
    if (hdr.toLowerCase().startsWith('solid ')) hdr = 'ColdBend_' + hdr.slice(6);
    for (let i = 0; i < 80; i++) {
      bytes[i] = i < hdr.length ? hdr.charCodeAt(i) & 0x7f : 0x20;
    }
    view.setUint32(80, triCount, true);

    let offset = 84;
    for (let i = 0; i < triCount; i++) {
      const t = list[i];
      const ax = t[0], ay = t[1], az = t[2];
      const bx = t[3], by = t[4], bz = t[5];
      const cx = t[6], cy = t[7], cz = t[8];

      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-12) {
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
      } else {
        nx = 0;
        ny = 0;
        nz = 0;
      }

      view.setFloat32(offset, nx, true);
      view.setFloat32(offset + 4, ny, true);
      view.setFloat32(offset + 8, nz, true);

      view.setFloat32(offset + 12, ax, true);
      view.setFloat32(offset + 16, ay, true);
      view.setFloat32(offset + 20, az, true);

      view.setFloat32(offset + 24, bx, true);
      view.setFloat32(offset + 28, by, true);
      view.setFloat32(offset + 32, bz, true);

      view.setFloat32(offset + 36, cx, true);
      view.setFloat32(offset + 40, cy, true);
      view.setFloat32(offset + 44, cz, true);

      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }

    return bytes;
  }

  /* ==========================================================================
     Bend Radius Advisor & Recommendation Engine (R = k * D)
     ========================================================================== */
  function computeMinRadiusRequirements(state, c) {
    const stdCrit = c.stdCriteria || getStandardCriteria(state.standard, state.od, state.t_nom, state.seamType, state.customCriteria);
    const millTol = c.millTol || stdCrit.millTol;
    const tNom = state.t_nom;
    const kStd = Number(c.minMult) || 30;
    const maxThinAllowed = stdCrit.enforceMillTolThinning
      ? Math.min(tNom - c.t_min_required, millTol.minusTolMm)
      : (tNom - c.t_min_required);
    const wallInfeasible = !Number.isFinite(maxThinAllowed) || maxThinAllowed <= 0;
    const kWall = wallInfeasible ? null : Math.max(0, (tNom / maxThinAllowed - 1) / 2);

    const maxOval = Number(c.maxAllowOvality || stdCrit.maxAllowOvality || 2.5);
    const kOval = (state.useMandrel && maxOval >= 1.15)
      ? 0
      : (6.25 * (state.useMandrel ? 0.32 : 1) * c.D_to_t) / Math.max(0.1, maxOval);

    const limitingFactor = (!wallInfeasible && kWall > kStd && kWall >= kOval)
      ? 'wall'
      : (kOval > kStd ? 'ovality' : 'standard');
    const kMin = wallInfeasible ? kStd : Math.max(1, Math.ceil(Math.max(kStd, kWall, kOval) - 1e-9));
    return { stdCrit, kStd, kWall, kOval, wallInfeasible, kMin, limitingFactor };
  }

  function planMultiJointBend(st, calc = null, minMultOverride = null) {
    const state = sanitizeCalcInputs(st);
    const c = calc || runCalculations(state);
    if (!c.isTangentFeasible || c.l_arc_m <= 1e-6 || state.od <= 0 || state.targetAngle <= 0) {
      return null;
    }

    const kMin = (Number.isFinite(minMultOverride) && minMultOverride > 0)
      ? Math.max(1, Math.ceil(minMultOverride - 1e-9))
      : computeMinRadiusRequirements(state, c).kMin;

    const evaluateForMult = (k) => {
      const odM = state.od / 1000;
      const rM = k * odM;
      const thetaMaxPerJointDeg = rM > 0 ? ((c.l_arc_m / rM) * 180) / Math.PI : 0;
      if (!Number.isFinite(thetaMaxPerJointDeg) || thetaMaxPerJointDeg <= 1e-4) return null;

      let jointCount = Math.max(2, Math.ceil(state.targetAngle / Math.max(1e-4, thetaMaxPerJointDeg - 1e-4)));
      let anglePerJointDeg = Number((state.targetAngle / jointCount).toFixed(2));
      while (anglePerJointDeg > thetaMaxPerJointDeg - 1e-6 && jointCount < 50) {
        jointCount += 1;
        anglePerJointDeg = Number((state.targetAngle / jointCount).toFixed(2));
      }

      const arcPerJointM = Number((rM * (anglePerJointDeg * Math.PI / 180)).toFixed(2));
      const remainingRearTangentM = Number(Math.max(0, state.length - state.tangent1 - arcPerJointM).toFixed(2));
      const totalArcM = Number((arcPerJointM * jointCount).toFixed(2));
      const totalPipeLengthM = Number((state.length * jointCount).toFixed(2));
      const intermediateWelds = jointCount - 1;
      const weldToBendClearanceM = Number((state.tangent1 + state.tangent2).toFixed(2));
      const minWeldToBendM = Number((2 * c.minClampingLenM).toFixed(2));
      const isWeldClearanceSafe = c.isClampingSafe && remainingRearTangentM >= state.tangent2 - 0.02;

      return {
        radiusMultiplier: k,
        bendRadiusM: Number(rM.toFixed(2)),
        thetaMaxPerJointDeg: Number(thetaMaxPerJointDeg.toFixed(2)),
        jointCount,
        anglePerJointDeg,
        arcPerJointM,
        remainingRearTangentM,
        totalArcM,
        totalPipeLengthM,
        intermediateWelds,
        weldToBendClearanceM,
        minWeldToBendM,
        isWeldClearanceSafe,
        totalTargetAngleDeg: Number(state.targetAngle.toFixed(2))
      };
    };

    const planAtMin = evaluateForMult(kMin);
    if (!planAtMin) return null;

    const sel = Number(state.radiusMultiplier) || kMin;
    if (sel >= kMin && Math.abs(sel - kMin) > 1e-6) {
      const planAtSel = evaluateForMult(sel);
      if (planAtSel && planAtMin.jointCount < planAtSel.jointCount) {
        return {
          ...planAtMin,
          savedJointsVsSelected: planAtSel.jointCount - planAtMin.jointCount,
          selectedRadiusJointCount: planAtSel.jointCount
        };
      }
      if (planAtSel) {
        return {
          ...planAtSel,
          savedJointsVsSelected: 0,
          selectedRadiusJointCount: planAtSel.jointCount
        };
      }
    }

    return {
      ...planAtMin,
      savedJointsVsSelected: 0,
      selectedRadiusJointCount: planAtMin.jointCount
    };
  }

  function recommendBendRadius(st, calc = null) {
    const state = sanitizeCalcInputs(st);
    const c = calc || runCalculations(state);
    const { stdCrit, kStd, kWall, kOval, wallInfeasible, kMin, limitingFactor } = computeMinRadiusRequirements(state, c);
    const odM = state.od / 1000;
    const tNom = state.t_nom;

    const thetaRad = (state.targetAngle * Math.PI) / 180;
    const kMaxRaw = (c.l_arc_m > 0 && odM > 0 && thetaRad > 0) ? (c.l_arc_m / (odM * thetaRad)) : 0;
    const kMax = Number(kMaxRaw.toFixed(1));

    if (wallInfeasible) {
      return {
        status: 'infeasible_wall',
        badge: 'ET KALINLIĞI YETERSİZ',
        kMin: kStd,
        kMax,
        kStd,
        kWall: null,
        kOval: Number(kOval.toFixed(1)),
        recommendedMult: null,
        limitingFactor: 'wall',
        multiJointPlan: null,
        message: `Nominal et kalınlığı (${tNom.toFixed(2)} mm) gerekli tasarım/tolerans sınırının (${c.t_min_required.toFixed(2)} mm) altında; yarıçap büyütmek yeterli değil (daha kalın boru veya yüksek çelik sınıfı gerekir).`
      };
    }

    if (!c.isTangentFeasible || kMax < kMin) {
      const reason = !c.isTangentFeasible
        ? 'Ön + arka teğet boyu toplam boru boyuna eşit veya büyük.'
        : `Minimum ${kMin}D yarıçapı için gereken yay, mevcut ${c.l_arc_m.toFixed(2)} m serbest boya sığmıyor (maks. kapasite: ${kMax.toFixed(1)}D).`;
      const multiJointPlan = c.isTangentFeasible ? planMultiJointBend(state, c, kMin) : null;
      const splitNote = multiJointPlan
        ? `En az ${multiJointPlan.jointCount} boruya bölün (${multiJointPlan.jointCount} × ${multiJointPlan.anglePerJointDeg.toFixed(2)}° @ ${multiJointPlan.radiusMultiplier}D${multiJointPlan.savedJointsVsSelected > 0 ? `, seçili ${state.radiusMultiplier}D yerine ${multiJointPlan.savedJointsVsSelected} boru tasarrufu` : ''}) veya teğetleri kısaltın.`
        : 'Ön/arka teğet boylarını kısaltın.';
      return {
        status: 'infeasible_arc',
        badge: 'TEK BORUYA SIĞMAZ',
        kMin,
        kMax,
        kStd,
        kWall: Number(kWall.toFixed(1)),
        kOval: Number(kOval.toFixed(1)),
        recommendedMult: null,
        limitingFactor: 'arc',
        multiJointPlan,
        message: `${reason} ${splitNote}`
      };
    }

    const catalog = [18, 20, 21, 24, 27, 30, 40, 50];
    const candidates = catalog.filter(k => k >= kMin && k <= kMax);
    const recommendedMult = candidates.length > 0 ? candidates[0] : kMin;

    const sel = Number(state.radiusMultiplier) || 0;
    const isSelectedValid = sel >= kMin && sel <= kMax &&
      c.isRadiusCompliant && c.isWallThinningSafe && c.isOvalityCompliant && c.isGeometryFeasible && c.isMethod2Compliant;

    const limitLabel = limitingFactor === 'wall'
      ? 'cidar incelmesi'
      : (limitingFactor === 'ovality' ? 'ovalleşme limiti' : `${stdCrit.shortRef} standardı`);

    if (isSelectedValid) {
      const rangeNote = sel === recommendedMult
        ? `Seçilen ${sel}D hem ${limitLabel} alt sınırını hem tek boru yay kapasitesini en verimli aralıkta karşılıyor.`
        : `Seçilen ${sel}D güvenli [${kMin}D – ${kMax.toFixed(1)}D] aralığında. Daha kompakt kavis için ${recommendedMult}D kullanılabilir.`;
      return {
        status: 'optimal',
        badge: 'OPTİMAL SEÇİM',
        kMin,
        kMax,
        kStd,
        kWall: Number(kWall.toFixed(1)),
        kOval: Number(kOval.toFixed(1)),
        recommendedMult,
        limitingFactor,
        multiJointPlan: null,
        message: rangeNote
      };
    }

    const problemHint = sel < kMin
      ? `Seçilen ${sel}D, ${limitLabel} alt sınırı (${kMin}D) altında kalıyor.`
      : `Seçilen ${sel}D, tek boru yay kapasitesini (${kMax.toFixed(1)}D) aşıyor.`;

    return {
      status: 'adjust',
      badge: 'YARIÇAP ÖNERİSİ',
      kMin,
      kMax,
      kStd,
      kWall: Number(kWall.toFixed(1)),
      kOval: Number(kOval.toFixed(1)),
      recommendedMult,
      limitingFactor,
      multiJointPlan: null,
      message: `${problemHint} Güvenli bölge için ${recommendedMult}D önerilir.`
    };
  }

  /* ==========================================================================
     Topographic Slope & 3D Compound Bend Pure Calculators
     ========================================================================== */
  function calcSlopeDeflection(opts = {}) {
    const mode = opts.mode === 'elevation' ? 'elevation' : 'percent';
    if (mode === 'percent') {
      const isDegree = opts.unit === 'degree';
      const s1 = parseLocaleFloat(opts.slope1, 0);
      const s2 = parseLocaleFloat(opts.slope2, 0);
      const a1 = isDegree ? s1 : Math.atan(s1 / 100) * (180 / Math.PI);
      const a2 = isDegree ? s2 : Math.atan(s2 / 100) * (180 / Math.PI);
      const rawAngleDeg = Math.abs(a2 - a1);
      const angleDeg = Math.min(90, rawAngleDeg);
      const wasClamped = rawAngleDeg > 90;

      let bendType = 'overbend';
      let desc = 'Eğim farkı yoktur (düz doğrusal hat).';
      if (a1 > a2) {
        bendType = 'overbend';
        desc = `Giriş eğimi: ${a1 >= 0 ? '+' : ''}${a1.toFixed(2)}° • Çıkış eğimi: ${a2 >= 0 ? '+' : ''}${a2.toFixed(2)}° • Eğim farkı tepe (konveks) oluşturmaktadır.`;
      } else if (a1 < a2) {
        bendType = 'sagbend';
        desc = `Giriş eğimi: ${a1 >= 0 ? '+' : ''}${a1.toFixed(2)}° • Çıkış eğimi: ${a2 >= 0 ? '+' : ''}${a2.toFixed(2)}° • Eğim farkı vadi/çukur (konkav) oluşturmaktadır.`;
      }
      if (wasClamped) {
        desc += ` (Ham sapma ${rawAngleDeg.toFixed(1)}° soğuk büküm üst sınırı olan 90°'ye sınırlandı.)`;
      }
      return { valid: true, error: null, angleDeg, rawAngleDeg, wasClamped, bendType, desc };
    }

    const kp1 = parseLocaleFloat(opts.kp1, 0);
    const z1 = parseLocaleFloat(opts.z1, 0);
    const kp2 = parseLocaleFloat(opts.kp2, 0);
    const z2 = parseLocaleFloat(opts.z2, 0);
    const kp3 = parseLocaleFloat(opts.kp3, 0);
    const z3 = parseLocaleFloat(opts.z3, 0);

    const dx1 = kp2 - kp1;
    const dz1 = z2 - z1;
    const dx2 = kp3 - kp2;
    const dz2 = z3 - z2;

    if (dx1 <= 1e-4 || dx2 <= 1e-4) {
      return {
        valid: false,
        error: 'İstasyon (KP) değerleri artan sırada olmalıdır (KP1 < KP2 < KP3).',
        angleDeg: 0,
        rawAngleDeg: 0,
        wasClamped: false,
        bendType: 'overbend',
        desc: 'Hatalı istasyon sırası: İstasyonlar ileri yönde kesin artan olmalıdır (KP1 < KP2 < KP3).'
      };
    }

    const a1 = Math.atan(dz1 / dx1) * (180 / Math.PI);
    const a2 = Math.atan(dz2 / dx2) * (180 / Math.PI);
    const rawAngleDeg = Math.abs(a2 - a1);
    const angleDeg = Math.min(90, rawAngleDeg);
    const wasClamped = rawAngleDeg > 90;

    let bendType = 'overbend';
    let desc = 'İki kol aynı doğrultudadır (açı: 0°).';
    if (a1 > a2) {
      bendType = 'overbend';
      desc = `1. Kol eğimi: ${a1 >= 0 ? '+' : ''}${a1.toFixed(2)}° (%${((dz1 / dx1) * 100).toFixed(1)}) • 2. Kol eğimi: ${a2 >= 0 ? '+' : ''}${a2.toFixed(2)}° (%${((dz2 / dx2) * 100).toFixed(1)}) • Tepe bükümü.`;
    } else if (a1 < a2) {
      bendType = 'sagbend';
      desc = `1. Kol eğimi: ${a1 >= 0 ? '+' : ''}${a1.toFixed(2)}° (%${((dz1 / dx1) * 100).toFixed(1)}) • 2. Kol eğimi: ${a2 >= 0 ? '+' : ''}${a2.toFixed(2)}° (%${((dz2 / dx2) * 100).toFixed(1)}) • Taban/vadi bükümü.`;
    }
    if (wasClamped) {
      desc += ` (Ham sapma ${rawAngleDeg.toFixed(1)}° soğuk büküm üst sınırı olan 90°'ye sınırlandı.)`;
    }
    return { valid: true, error: null, angleDeg, rawAngleDeg, wasClamped, bendType, desc };
  }

  function calcCompoundBend(opts = {}) {
    const hDeg = clampNum(opts.horiAngle, 0, 85, 0);
    const vDeg = clampNum(opts.vertAngle, 0, 85, 0);
    const hDir = opts.horiDir === 'left' ? 'left' : 'right';
    const vDir = opts.vertDir === 'sagbend' ? 'sagbend' : 'overbend';

    const hRad = (hDeg * Math.PI) / 180;
    const vRad = (vDeg * Math.PI) / 180;
    const cos3D = Math.max(-1, Math.min(1, Math.cos(hRad) * Math.cos(vRad)));
    const rawAngleDeg = (Math.acos(cos3D) * 180) / Math.PI;
    const angleDeg = Math.min(90, rawAngleDeg);

    let rollDeg = 0;
    if (hDeg < 1e-6 && vDeg < 1e-6) {
      rollDeg = 0;
    } else if (hDeg < 1e-6) {
      rollDeg = 90.0;
    } else if (vDeg < 1e-6) {
      rollDeg = 0.0;
    } else {
      rollDeg = (Math.atan2(Math.tan(vRad), Math.sin(hRad)) * 180) / Math.PI;
    }

    let bendType = 'compound';
    if (hDeg < 0.2 && vDeg > 0.2) {
      bendType = vDir;
    } else if (vDeg < 0.2 && hDeg > 0.2) {
      bendType = hDir === 'right' ? 'sidebend_right' : 'sidebend_left';
    }

    const hTxt = hDir === 'right' ? 'Sağ' : 'Sol';
    const vTxt = vDir === 'overbend' ? 'Tepe (Overbend)' : 'Vadi (Sagbend)';
    const badgeText = (hDeg > 0.1 && vDeg > 0.1)
      ? `3D KOMBİNE (${hTxt} + ${vTxt})`
      : (hDeg > 0.1 ? `YATAY BÜKÜM (${hTxt})` : `DÜŞEY BÜKÜM (${vTxt})`);
    const desc = `Yatay: ${hDeg.toFixed(2)}° (${hDir === 'right' ? 'Sağa' : 'Sola'}), Düşey: ${vDeg.toFixed(2)}° (${vDir === 'overbend' ? 'Tepeye' : 'Vadiye'}). Boru ekseni büküm presinde yataydan ${rollDeg.toFixed(1)}° döndürülerek ${angleDeg.toFixed(2)}° bileşke açıda tek seferde bükülmelidir.`;

    return {
      horiAngle: hDeg,
      vertAngle: vDeg,
      horiDir: hDir,
      vertDir: vDir,
      angleDeg,
      rawAngleDeg,
      rollDeg,
      bendType,
      badgeText,
      desc
    };
  }

  /* ==========================================================================
     Seviye B: Saha Makine, Kalıp/Kaplama, Mandrel & Sideboom Danışmanı
     ========================================================================== */
  function recommendBendingEquipment(st, calc = null) {
    const state = sanitizeCalcInputs(st);
    const c = calc || runCalculations(state);
    const coatingType = ['3lpe', 'fbe', 'bare'].includes(state.coatingType) ? state.coatingType : '3lpe';
    const siteMachineId = typeof state.siteMachineId === 'string' && state.siteMachineId ? state.siteMachineId : 'auto';

    // Saha Tasarım Yükü: API 5L pozitif et kalınlığı (+10% kaynaklı / +12.5% dikişsiz) × gerçek akma (+12%) × kalıp sürtünmesi (+5%)
    const kYield = 1.12;
    const kWtPlus = state.seamType === 'SMLS' ? 1.125 : 1.10;
    const kFriction = 1.05;
    const fieldFactor = kYield * kWtPlus * kFriction;

    const nominalMomentKnm = Math.max(0, Number(c.plasticMomentKnm) || 0);
    const fieldDesignMomentKnm = nominalMomentKnm * fieldFactor;
    const nominalRamTon = Math.max(0, Number(c.ramForceTon) || 0);
    const fieldDesignRamTon = nominalRamTon * fieldFactor;
    const fieldDesignRamKn = (Number(c.ramForceKn) || 0) * fieldFactor;

    const evaluateMachine = (m) => {
      const odTooLarge = state.od > m.maxOdMm + 1;
      const odTooSmall = state.od < m.minAdapterOdMm - 1;
      const odFitsNative = state.od >= m.minOdMm - 1 && state.od <= m.maxOdMm + 1;
      const requiresAdapterDie = !odFitsNative && !odTooLarge && !odTooSmall;

      const nominalUtilPct = Math.round(
        Math.max(nominalMomentKnm / m.maxMomentKnm, nominalRamTon / m.capacityTon) * 100
      );
      const fieldUtilPct = Math.round(
        Math.max(fieldDesignMomentKnm / m.maxMomentKnm, fieldDesignRamTon / m.capacityTon) * 100
      );
      const estimatedHydraulicBar = Math.min(
        Math.round(m.ratedPressureBar * 1.25),
        Math.round((fieldUtilPct / 100) * m.ratedPressureBar)
      );
      const canHandleField = !odTooLarge && !odTooSmall && fieldUtilPct <= 100;
      const comfortableField = !odTooLarge && !odTooSmall && fieldUtilPct <= 95;

      return {
        ...m,
        odTooLarge,
        odTooSmall,
        odFitsNative,
        requiresAdapterDie,
        nominalUtilPct,
        fieldUtilPct,
        estimatedHydraulicBar,
        canHandleField,
        comfortableField
      };
    };

    const evaluatedList = BENDING_MACHINE_CATALOG.map(evaluateMachine);
    let recEval =
      evaluatedList.find((m) => m.odFitsNative && m.comfortableField) ||
      evaluatedList.find((m) => m.odFitsNative && m.canHandleField) ||
      null;
    let steppedUpForHeavyWall = false;
    if (!recEval) {
      recEval =
        evaluatedList.find((m) => !m.odTooLarge && !m.odTooSmall && m.comfortableField) ||
        evaluatedList.find((m) => !m.odTooLarge && !m.odTooSmall && m.canHandleField) ||
        null;
      if (recEval) steppedUpForHeavyWall = true;
    }

    const exceedsCatalog = !recEval;
    if (!recEval) {
      const largestCapableOd = evaluatedList.filter((m) => !m.odTooLarge);
      recEval = largestCapableOd.length > 0
        ? largestCapableOd[largestCapableOd.length - 1]
        : evaluatedList[evaluatedList.length - 1];
    }

    const selectedSiteEval = siteMachineId !== 'auto'
      ? evaluatedList.find((m) => m.id === siteMachineId) || null
      : null;
    const activeEval = selectedSiteEval || recEval;
    const isCompareMode = Boolean(selectedSiteEval);

    let status = 'pass';
    let badge = 'UYGUN';
    let explanation = '';

    if (activeEval.odTooLarge || activeEval.odTooSmall) {
      status = 'fail';
      badge = 'ÇAP UYUMSUZ';
      const dirTxt = activeEval.odTooLarge
        ? `boru çapı (${state.od.toFixed(0)} mm) makine üst sınırını (${activeEval.maxOdMm} mm)`
        : `boru çapı (${state.od.toFixed(0)} mm) redüksiyon alt sınırını (${activeEval.minAdapterOdMm} mm)`;
      explanation = `${activeEval.modelName}: ${dirTxt} aşıyor. ${exceedsCatalog ? 'Özel ağır hizmet / sıcak indüksiyon büküm gerekir.' : `Önerilen sınıf: ${recEval.modelName}.`}`;
    } else if (activeEval.fieldUtilPct > 100 && activeEval.nominalUtilPct > 100) {
      status = 'fail';
      badge = 'YETERSİZ';
      explanation = `${activeEval.modelName} hem nominal (%${activeEval.nominalUtilPct}) hem saha üst sınırında (%${activeEval.fieldUtilPct}) aşılıyor. ${exceedsCatalog ? 'Katalog üstü yük: Sıcak İndüksiyon Büküm veya çift makine/özel ağır pres değerlendirin.' : `Üst sınıf önerilir: ${recEval.modelName} (saha kullanımı %${recEval.fieldUtilPct}).`}`;
    } else if (activeEval.fieldUtilPct > 100) {
      status = 'warn';
      badge = 'SAHA YÜKÜ SINIRDA';
      explanation = `${activeEval.modelName} nominalde (%${activeEval.nominalUtilPct}) yeterli ancak gerçek akma/+tolerans üst sınırında %${activeEval.fieldUtilPct} yüke çıkıyor. ${exceedsCatalog ? 'Katalog sınırı: maksimum sertlik/et kontrolü yapın.' : `Emniyetli saha payı için ${recEval.modelName} önerilir.`}`;
    } else if (activeEval.requiresAdapterDie) {
      status = 'warn';
      badge = 'REDÜKSİYON KALIP';
      explanation = steppedUpForHeavyWall && !isCompareMode
        ? `Ağır cidar/yüksek akma nedeniyle alt sınıf aşıldı; ${activeEval.modelName} makine + ${state.npsLabel} redüksiyon kalıp setine terfi edildi (%${activeEval.fieldUtilPct} saha yükü).`
        : `${activeEval.modelName} seçili çapı (${state.npsLabel}) ${state.npsLabel} redüksiyon kalıp/stiffback adaptör setiyle güvenle büker (%${activeEval.fieldUtilPct} saha yükü).`;
    } else if (activeEval.fieldUtilPct > 90) {
      status = 'warn';
      badge = 'YÜKSEK KULLANIM';
      explanation = `${activeEval.modelName} kapasite dahilinde ancak saha üst sınırında %${activeEval.fieldUtilPct} kullanım (~${activeEval.estimatedHydraulicBar} bar). Hidrolik basınç ve kalıp yağlamasını kontrol edin.`;
    } else {
      status = 'pass';
      badge = 'UYGUN';
      explanation = `${activeEval.modelName} boruyu saha üst sınırı dahil %${activeEval.fieldUtilPct} yükle rahatlıkla büker (~${activeEval.estimatedHydraulicBar} bar / ${activeEval.maxMomentKnm.toLocaleString('tr-TR')} kNm kapasite).`;
    }

    // Takım, Kaplama, Mandrel & Sideboom Önerileri
    const coatingMap = {
      '3lpe': '3LPE/3LPP',
      'fbe': 'FBE Epoksi',
      'bare': 'Çıplak Boru'
    };
    const dieBase = coatingType === 'bare'
      ? 'Standart çelik büküm kalıbı + çelik stiffback'
      : `Poliüretan (Üretan) astarlı kalıp + üretan stiffback (${coatingMap[coatingType]} koruma${coatingType === '3lpe' ? '; <5°C ortamda kaplama çatlama riski kontrol edilmeli' : '; epoksi kırılma korumalı'})`;
    const dieLiner = activeEval.requiresAdapterDie
      ? `${dieBase} + ${state.npsLabel} redüksiyon adaptörü`
      : dieBase;

    const dtRatio = c.D_to_t || (state.od / Math.max(0.5, state.t_nom));
    const minReachRodM = Math.ceil(state.length + 2);
    let mandrelLevel = 'OPSİYONEL';
    let mandrelText = `D/t = ${dtRatio.toFixed(1)} (< 30, kalın cidar) → Mandrel opsiyonel; dar yarıçapta (<30D) önerilir.`;
    if (dtRatio >= 40) {
      mandrelLevel = 'ZORUNLU';
      mandrelText = `D/t = ${dtRatio.toFixed(1)} (≥ 40) → Hidrolik İç Mandrel ZORUNLU · Min. ${minReachRodM} m reach rod.`;
    } else if (dtRatio >= 30) {
      mandrelLevel = 'ÖNERİLİR';
      mandrelText = `D/t = ${dtRatio.toFixed(1)} (30–40) → Hidrolik İç Mandrel ŞİDDETLE ÖNERİLİR · Min. ${minReachRodM} m reach rod.`;
    }
    const mandrelWarning = dtRatio >= 40 && !state.useMandrel;
    if (mandrelWarning) {
      mandrelText += ' ⚠ Şu an mandrelsiz seçili — buruşma/ovalite riski yüksek!';
    }

    const swl = Number(c.minRecommendedSlingSwlTon) || 0;
    const pipeTon = Number(c.totalPipeWeightTon) || 0;
    let sideboomClass = '40T Sınıfı Sideboom / 25T Mobil Vinç';
    if (swl > 16) {
      sideboomClass = '100T+ Ağır Sideboom (veya Çift Sideboom Tandem)';
    } else if (swl > 9) {
      sideboomClass = '80–90T Sınıfı Ağır Sideboom';
    } else if (swl > 4) {
      sideboomClass = '60–70T Sınıfı Sideboom';
    }
    const sideboomText = `${sideboomClass} · Boru: ${pipeTon.toFixed(1)}t (SWL ≥ ${swl.toFixed(1)}t) · Makine: ~${activeEval.machineWeightTon}t lowbed`;

    return {
      coatingType,
      siteMachineId,
      isCompareMode,
      exceedsCatalog,
      steppedUpForHeavyWall,
      fieldFactor: Number(fieldFactor.toFixed(3)),
      nominalMomentKnm,
      fieldDesignMomentKnm,
      nominalRamTon,
      fieldDesignRamTon,
      fieldDesignRamKn,
      recommended: {
        id: recEval.id,
        modelName: recEval.modelName,
        maxMomentKnm: recEval.maxMomentKnm,
        capacityTon: recEval.capacityTon,
        ratedPressureBar: recEval.ratedPressureBar,
        machineWeightTon: recEval.machineWeightTon,
        nominalUtilPct: recEval.nominalUtilPct,
        fieldUtilPct: recEval.fieldUtilPct,
        estimatedHydraulicBar: recEval.estimatedHydraulicBar,
        requiresAdapterDie: recEval.requiresAdapterDie
      },
      siteCheck: {
        id: activeEval.id,
        modelName: activeEval.modelName,
        status,
        badge,
        nominalUtilPct: activeEval.nominalUtilPct,
        fieldUtilPct: activeEval.fieldUtilPct,
        estimatedHydraulicBar: activeEval.estimatedHydraulicBar,
        requiresAdapterDie: activeEval.requiresAdapterDie,
        odTooLarge: activeEval.odTooLarge,
        odTooSmall: activeEval.odTooSmall,
        explanation
      },
      tooling: {
        dieLiner,
        mandrelLevel,
        mandrelWarning,
        minReachRodM,
        mandrelText,
        sideboomClass,
        sideboomText
      },
      disclaimer: 'Ön seçim ve mobilizasyon tahmini — kesin limit için üretici Max Wall Thickness Chart tablosu doğrulanmalıdır.'
    };
  }

  return {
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
    BENDING_MACHINE_CATALOG,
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
  };
});
