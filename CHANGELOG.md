# Changelog

Tüm önemli değişiklikler bu dosyada izlenir. Sürüm biçimi `MAJOR.MINOR.PATCH`.

## [2.6.7] — 2026-12-19

Çoklu Boru Büküm Bölücü, 2D/3D Paso İstasyonu Seçimi & Hover Tooltip, İnternetsiz Saha Açılışı/PWA, AutoCAD DXF R12 Tutarlılığı ve Electron Pano/Güvenlik Sürümü.

### Eklenen
- **Çoklu Boru Büküm Bölücü (`planMultiJointBend`, `#multiJointPlanSummary`, `#btnApplyMultiJointSplit`):** Tek boru serbest yay kapasitesini aşan açılarda (`infeasible_arc`) dinamik olarak gereken minimum boru sayısını (`N`), boru başı açıyı, ara kaynak sayısını, kaynak–büküm arası düzlüğü ve yarıçap sıkılaştırma tasarrufunu hesaplar; tek tıkla tek boru payını uygular ve A4 baskı föyü + CSV/JSON/DXF raporlarına yansıtır.
- **2D & 3D Paso İstasyonu Etkileşimi (`THREE.Raycaster`, `#stationTooltip`):** 2D paso noktalarına `r=11` görünmez tıklama halkaları (`.pull-hit-2d`), 3D boru kesitine sürükleme korumalı (`< 6px`) `CylinderGeometry` raycast seçicisi ve her iki görünümde (+ 3D tam ekranda) ortak yüzen istasyon hover tooltip'i eklendi.
- **PWA & Çevrimdışı Saha Önbelleği (`manifest.json`, `sw.js`):** Web sürümü için kurulabilir PWA manifesti ve API çağrılarını dışarıda bırakan network-first uygulama kabuğu Service Worker'ı eklendi (`ColdBend-Pro-Web-v2.6.7.zip` paketine dahil).
- **Masaüstü `Düzen` ve Sağ-Tık Pano Menüleri + `will-navigate` Kilidi (`electron/main.js`):** macOS/Windows uygulamasında `Cmd/Ctrl+C/V/X/A/Z` rolleri, düzenlenebilir alanlarda Türkçe sağ-tık menüsü (3D sağ-tık OrbitControls'ü engellemez) ve yerel `index.html` dışına pencere içi gezinmeyi engelleyen `will-navigate` koruması eklendi.

### Değiştirilen / Düzeltilen
- **İnternetsiz (Air-Gapped) Şantiye Açılışı & CSS Vurgu Tokenları (`index.html`, `app.js`, `style.css`):** Render-engelleyici Google Fonts `<link>` kaldırılıp yalnızca `http:`/`https:` ve çevrimiçi ortamda asenkron yüklemeye alındı; koyu/açık tema değişkenlerinde eksik olan `--accent` ve `--accent-blue` tanımları tamamlandı.
- **AutoCAD DXF R12 (`AC1009`) Metin Güvenliği & İmalat Anteti (`sanitizeDxfText`, `generateDXFContent`):** Kontrol karakterleri ve Türkçe UTF-8/özel semboller R12 güvenli ASCII / AutoCAD kodlarına (`%%d`, `%%p`, `%%c`) dönüştürüldü; ortalı bükümde `Lt1` ölçü çizgisiyle antet satırı (`calc.pullStartM`) ve `Lt2` mm değeri birebir hizalandı; antet tablosuna ekipman/çoklu boru satırı eklendi.

### Korunan (regresyon yok)
- Çekirdek ASME formülleri (`5/5` kilit), `350/350` DOM ID bağlantısı, Binary STL manifold geometrisi, TR arayüz, dark/light tema ve A4 baskı düzeni (**33/33** birim + **17/17** Electron E2E).

## [2.6.6] — 2026-12-19

Saha Büküm Makinesi & Takım Danışmanı, 2D/3D Görsel & Easter Egg İyileştirmeleri, CSP Sertleştirme ve Otomatik GitHub CI Sürümü.

### Eklenen
- **Seviye B Büküm Makinesi, Takım & Sideboom Danışmanı (`recommendBendingEquipment`, `#equipmentAdvisorBox`):** 6 genel endüstri makine sınıfı üzerinden nominal ve saha tasarım yükü (`+12%` akma, `+10/+12.5%` et kalınlığı, `+5%` sürtünme) ile tahmini hidrolik çalışma basıncı (`~bar`), ağır ette otomatik üst sınıfa terfi + redüksiyon kalıp önerisi, **Şantiyedeki Mevcut Makineyi Kıyasla (`#selSiteMachine`)**, kaplama tipine (`3LPE/FBE/Çıplak`) göre kalıp astarı, $D/t$ oranına göre mandrel + reach rod boyu ve sideboom sınıfı önerisi eklendi (A4 baskı kartına ve CSV/JSON raporlarına entegre).
- **Otomatik GitHub CI (`.github/workflows/ci.yml`):** `main` push ve PR'larında `npm run check && npm test` (Ubuntu) ve `npm run test:e2e` (macOS) koşuları eklendi.
- **Sıkı CSP `script-src` (`lib/three-fallback.js`):** Three.js CDN yedek betiği harici dosyaya taşınarak `script-src` üzerindeki `'unsafe-inline'` kaldırıldı.

### Değiştirilen / Düzeltilen
- **2D Teknik Çizim İyileştirmeleri:** Dolgulu boru gövdesi, büküm yayı gerilme bantları, ön/arka kalıp sıkma bölgesi göstergeleri, `PC`/`PT` istasyon tikleri, 30° kaynak ağzı pahları, okunur arka planlı pill etiketler ve ekran/SVG sağ üst kompakt teknik özet anteti eklendi (`btnToggleLabels` 3D etiketlerle de senkron çalışır).
- **3D WebGL & Hidrolik Makine İyileştirmeleri:** Kaplama tipine duyarlı boru yüzeyi, uçlarda 30° parlak çelik bevel halkaları (`excludeFromSTL: true`), `PC`/`PT` 3D halkaları, açık/koyu tema uyumlu 3D etiketler ve portal pres üzerinde güvenlik şeritleri, manometre, hidrolik hortumlar + canlı amber ikaz lambası eklendi.
- **"Ağaçta Büküm" Easter Egg İyileştirmeleri:** Çimen/toprak yaması, dallar, rüzgârda salınan yaprak tacı, yük altında esneyen gövde, kamyon koruma lastiği takozu, *"ALAYLI BÜKÜM SAHASI"* ahşap tabelası, çay/termos köşesi, ekskavatör ikaz lambaları + egzoz dumanı ve dinamik 3D ekip konuşma balonları eklendi.
- **E2E CI Tema Düzeltmesi (`tests/e2e.electron.js`):** Tema geçiş testi işletim sistemi başlangıç temasından bağımsız hale getirildi; Makine Danışmanı ve Easter Egg E2E senaryoları eklendi (**14/14** E2E).

### Korunan (regresyon yok)
- Çekirdek ASME formülleri, `347/347` DOM ID bağlantısı, Binary STL manifold bütünlüğü, TR arayüz, dark/light tema ve A4 baskı düzeni.

## [2.6.5] — 2026-12-19

3D Modülerleştirme, STL/Motor/DB Sağlamlığı, A4 Baskı & Erişilebilirlik + Gerçek Electron E2E Sürümü.

### Eklenen
- **Ayrık 3D Görüntüleme Modülü (`viewer3d.js`) & A4 Baskı Kartına 3D Görsel Gömme (`#btn3dPrintAttach`):** WebGL sahne, adım adım animasyon ve PNG/STL dışa aktarma motoru `app.js`'den ayrılarak `viewer3d.js`'e taşındı; istenirse güncel 3D perspektif görüntüsü A4 QC föyüne (**4B. 3D Boru Büküm Görünümü**) eklenebilir.
- **Gerçek Tarayıcı / Electron E2E Test Paketi (`tests/e2e.electron.js`, `npm run test:e2e`):** İzole geçici profil ile gerçek Chromium DOM, IndexedDB, Three.js WebGL, preload IPC ve A4 `printToPDF` üzerinde 12 uçtan uca senaryoyu doğrular (`tests/engine.test.js` içinde 29 birim testiyle birlikte).
- **Eğim & Bileşik Büküm Saf Motoru (`calcSlopeDeflection`, `calcCompoundBend`):** `engine.js` içine taşındı; kot modunda kesin artan KP sırası (`KP1 < KP2 < KP3`) zorunlu kılındı, açılar `90°` üst sınırına kırpıldı ve düşey↔yatay dönüşümlerde güvensiz kaynak dikişi saat pozisyonu için toast uyarısı eklendi.
- **Çoklu Proje Filtresi, KPI Bandı & Mükerrer Boru Uyarısı (`#selBendLogProject`, `#bendLogKpiBar`):** Proje defterinde proje bazlı süzme, canlı KABUL/RET/As-Built % KPI özeti ve aynı proje altında mükerrer `pipeNo` kaydı kontrolü eklendi.
- **Erişilebilirlik & Toast Bildirimleri (`#appToast`, `aria-live`, odak yönetimi):** Tüm `alert()` çağrıları uygulama içi toast bildirimleriyle değiştirildi; 67 düğmede `type="button"`, 6 canlı bölgede `aria-live="polite"` ve tüm modallarda `tabindex="-1"` + odak geri yükleme sağlandı.

### Değiştirilen / Düzeltilen
- **3D Binary STL Cidar/Kapak Normalleri:** İç cidar (`pipeInnerMesh3D`) ve ön kapak (`capStart`) üçgen sargıları STL standartına uygun dışa dönük normale çevrildi; animasyon aktifken STL ihracatında tam çözünürlüklü statik geometri yeniden oluşturulur.
- **`engine.js` Sınır & Sıfır/Negatif Giriş Korumaları:** `sanitizeCalcInputs()` ile geçersiz (`od <= 0`, `t_nom <= 0`, `R <= 0.5D`, `NaN`) değerlerde `NaN`/`Infinity` üretimi engellendi; `recommendBendRadius()` yetersiz cidar durumunda JSON-uyumlu `kWall: null` döndürür.
- **IndexedDB Atomik Transaction (`db.js`):** `saveBendRecord()` ve `importRecordsBulk()` tek `readwrite` transaction içinde atomik çalışacak şekilde birleştirildi.
- **Yetkilendirme & Paketleme Dayanıklılığı (`auth-gate.js`):** 8 sn `AbortController` zamanaşımı ve `403` vs ağ/5xx hata ayrımı ("Tekrar Dene" düğmesi) eklendi; `auth-gate.js` ve `viewer3d.js` hem Electron hem Web `.zip` paket listelerine alındı.
- **Baskı & SVG/PNG Export Düzeltmeleri:** `@media print` açık modalları (`.modal-backdrop`) ve `.app-toast`'ı gizler; `export2DToSVG()` zoomlu ekranda bile tam `viewBox` (`0 0 1000 550`) + tema arka planıyla iner; `export3DSnapshot()` uzun proje adlarına `maxWidth` taşma koruması uygular; CSV/JSON raporlarına `theta_max_deg`, `isPullPitchTight` ve `recommendBendRadius` özeti eklendi.

### Korunan (regresyon yok)
- Çekirdek ASME formülleri (`t_nom*(D/(2*R_mm+D))`, `t_nom*(D/(2*R_mm-D))`, geri-yaylanma, mandrel ovalite `*0.32`, fiber gerilme `E_MOD*epsMax`), `337/337` DOM ID, TR arayüz, dark/light tema ve A4 baskı düzeni.

## [2.6.4] — 2026-12-02

Mühendislik Doğruluk, Otomatik Test, Yerel Veritabanı, 3D Sağlamlık/CAD ve Yarıçap Öneri Sürümü.

### Eklenen
- **Büküm Yarıçapı Bilgilendirme & Öneri Sistemi (`recommendBendRadius`, `#radiusAdvisorBox`):** Standart ($k_{\text{std}}$), cidar incelmesi/API 5L toleransı ($k_{\text{wall}}$), ovalleşme ($k_{\text{oval}}$) ve tek boru yay kapasitesi ($k_{\max}$) üzerinden güvenli yarıçap aralığını canlı hesaplar ve tek tıkla en uygun çarpanı uygular.
- **Gerçek `CUSTOM_SPEC` Kullanıcı Tanımlı Kriterler (`#groupCustomSpec`):** Özel şartname seçildiğinde Min. R Çarpanı, Maks. Ovalite (%), Maks. Ripple (%D) ve API 5L Üretim Toleransı anahtarı açılır ve JSON'da saklanır.
- **Modüler Saf Hesap Motoru (`engine.js`) & Otomatik Test Süiti (`tests/engine.test.js`):** DOM bağımlılığından arındırılmış çift-modlu hesap motoru ve sıfır bağımlılıklı 24 birim/regresyon testi (`npm test`).
- **Arayüz İçi Otomatik Doğrulama Paneli (`#btnOpenSelfTest`, `#selfTestModal`):** 10 ASME / API 5L / BOTAŞ / EN 1594 doğrulama vakasını canlı koşturma ve JSON sertifika indirme.
- **Yerel Proje & Büküm Kayıt Defteri (`db.js`, `#bendLogModal`):** IndexedDB tabanlı çoklu boru kaydı, KP / Boru No / Heat No arama, KABUL/RET filtresi, toplu Excel CSV ve JSON veritabanı yedekleme/geri yükleme.
- **3D Binary STL CAD İhracatı & Antetli 3D PNG (`#btn3dExportSTL`, `export3DSnapshot`):** 1:1 mm binary `.stl` CAD dışa aktarımı ve proje/KP/hüküm antetli PNG kaydı.
- **Dar Paso İlerlemesi Uyarısı (`isPullPitchTight`):** Kalıp ilerlemesi `< 150 mm` altına düştüğünde paso tablosunda ve A4 kartta `⚠ Dar paso (< 150 mm)` uyarısı.

### Değiştirilen / Düzeltilen
- **Plastik Büküm Geri Yaylanma & Yay Boyu Senkronu:** Elastik geri yaylanma ince cidarlı boru plastik büküm mekaniğine ($\frac{\Delta\theta}{\theta} = \frac{8}{\pi}\frac{\text{SMYS}}{E}\frac{R}{D}$) güncellendi; `l_bent_m = R · θ_target` ile 2D/3D/DXF yay boyları ve `PT` istasyonu birebir hizalandı.
- **Dayanıklılık & Güvenlik:** Korumalı `safeStorageGet`/`Set` ile kısıtlı ortamlarda açılış çökmesi giderildi; JSON `manualPulls` + yarıçap senkronu düzeltildi; CSV noktalı virgül/tırnak kaçışı ve Excel formül enjeksiyon koruması eklendi.
- **Electron `Cmd/Ctrl+P` Güvenlik Senkronu:** Masaüstü yazdırma kısayolu `btnPrintCard` üzerindeki `GENEL HÜKÜM: RET` onay uyarısını tetikleyecek şekilde bağlandı.
- **3D WebGL Sağlamlık:** `webglcontextlost`/`webglcontextrestored` kurtarma akışı, `ResizeObserver`, kullanılmayan `shadowMap` kapatma ve tekil `disposeObject3D` GPU temizliği eklendi.

### Korunan (regresyon yok)
- Cidar incelmesi (`t_nom*(D/(2*R_mm+D))`), kalınlaşma, mandrel ovalite (`*0.32`), fiber gerilme, `prt*` / `matVal*` / `kpi*` bağlantıları, TR arayüz, dark/light tema ve A4 baskı düzeni.

## [2.6.3] — 2026-10-15

Yeni Özellikler & 3D Stüdyo Araçları: JSON Proje Yükleme, 3D Snapshot, Tam Ekran & Kısayollar, DXF ASME Başlık Bloğu.

### Eklenen
- **JSON Proje Dosyası İçe Aktarma (`#btnImportJSON`):** Önceden kaydedilmiş büküm projelerini tek tıkla geri yükleme; tam ASME şeması ve doğrudan durum yedeklerini normalleştirip anında yeniden hesaplama.
- **3D Yüksek Çözünürlüklü PNG Snapshot (`#btn3dSnapshot`, `P` kısayolu):** Şeffaf arka plan ve yüksek kaliteli WebGL sahne görüntüsü indirme.
- **3D Tam Ekran CAD Modu (`#btn3dFullscreen`, `F` kısayolu / Çift Tıklama):** 3D modelleme alanında tam ekran çalışma.
- **3D Stüdyo Klavye Kısayolları:** `Space` (oynat/duraklat), `Sağ Ok`/`Sol Ok` (adım adım büküm), `Home`/`End` (başlangıç/son adım), `1-4` (kamera önayarları).
- **3D Hızlı Kamera Açı Önayarları:** İzometrik, Üst (Plan), Yan (Profil), Ön (Boru Ağzı) butonları.
- **AutoCAD DXF İmalat Ölçülendirmesi & ASME Başlık Bloğu:** `DIMENSIONS` katmanında ölçü entity'leri ve `TITLE_BLOCK` katmanında 7 satırlı resmi ASME B31.8 / B31.4 uygunluk tablosu.
- **3D Zaman Çizelgesi (Scrubber) & İki Yönlü Kontroller:** Paso tablosu ve 3D büküm kinematiği arasında canlı senkronizasyon.

### Düzeltilen
- **Pürüzsüz SAWH Spiral Kaynak Dikişi:** Paralel transport çatısı ve uyarlanabilir yoğunluk ile boru gövdesinde kesintisiz dikiş.
- **İntrados / Ekstrados Oryantasyonu:** 3D model ve lejantta çekme/basma gerilme yönleri 180° düzeltildi.

### Korunan (regresyon yok)
- Çekirdek formüller (incelme, kalınlaşma, geri-yaylanma, ovallik-mandrel, fiber-gerilme), ID bağlantıları, TR arayüz, dark/light tema, A4 baskı.

## [2.6.1] — 2026-10-14

Hotfix & Etkileşim İyileştirmeleri: Mouse Roller Kaydırma Kilidi Çözümü ve 3D Sabit Büküm Kinematiği.

### Eklenen
- **Çizim Alanı Tekerlek Serbestisi:** Fare imleci 2D/3D alanlardayken doğal sayfa kaydırma, `Ctrl`/`Cmd` ile yakınlaştırma.
- **Sabit Büküm Makinesi Kinematiği:** $C^1$ boru ilerlemesi ve hidrolik ram döngüsü.
- **İnteraktif Hesaplama Popover'ları (ⓘ):** ASME formül türevleri ve tolerans limitleri.
- **Şantiye As-Built Ölçüm & QC Tolerans Paneli:** Saha ölçümleri ve kabul kaşesi.

### Korunan (regresyon yok)
- Çekirdek formüller ve `updateUI()` zinciri, ID bağlantıları, A4 baskı.

## [2.6.0] — 2026-10-13

Kapsamlı 10-Aşamalı Mühendislik ve Saha QC Güncellemesi, Açık/Koyu Tema Okunurluk İyileştirmesi ve Sürüm Birliği v2.6.0.

### Eklenen
- **Açık / Koyu Tema (Light & Dark Mode):** Yüksek kontrastlı açık tema (`body.light-theme`), `localStorage` kalıcılığı ve tema-duyarlı 2D/3D/Method-2 renk paleti.
- **1. Adım — Çevresel Alın Kaynağı (Girth Weld) Doğrulaması:** ASME B31.8 Md. 841.2.3(a)(5) uyarınca kaynağın aktif büküm yayı (`PC`–`PT`) içinde olup olmadığının kontrolü, `%100 RT` uyarısı, 2D ve 3D halka gösterimi.
- **2. Adım — A4 QC İmalat Föyünde 2D Vektörel CAD Çizimi:** Yazdırılabilir imalat kartına (`#svgPrintBend2D`) ölçekli, yüksek kontrastlı 2D teknik büküm şeması gömülmesi.
- **3. Adım — Excel CSV & JSON Dışa Aktarımı:** Büküm paso tablosu ve mühendislik özetinin UTF-8 BOM destekli Türkçe Excel `.csv` ve `.json` olarak dışa aktarımı.
- **4. Adım — Boru Ağırlığı & Sahada Kaldırma (Rigging) Hesabı:** API 5L / ISO 3183 birim ağırlık (`kg/m`), toplam boru kütlesi (`Ton`), çift sideboom sapan yükü ve önerilen minimum SWL (`DAF = 1.25`).
- **5. Adım — Topografik Eğim & Kot Farkından Büküm Hesaplayıcı (`#slopeModal`):** Yüzde eğim (`%`), derece (`°`) veya 3 noktalı (`KP` + `Kot Z`) harita verisinden net büküm açısı ve büküm tipi (`Overbend`/`Sagbend`) hesabı.
- **6. Adım — Tasarım Sıcaklığı Katsayısı $T$ (Temperature Derating):** ASME B31.8 Tablo 841.1.8-1 doğrusal enterpolasyonu ile yüksek sıcaklıklarda efektif akma dayanımı ve Barlow minimum et kalınlığı ($t_{\min}$) revizyonu.
- **7. Adım — 2D CAD İnteraktif Zoom, Pan & Yaya Odaklanma:** Fare tekerleği ile imleç merkezli yakınlaştırma (`%60`–`%500`), sürükle-kaydır (Pan) ve `🎯 Yaya Odaklan` (`PC`–`PT` otomatik kadrajlama).
- **8. Adım — Bileşik Gerilme & Von Mises Eşdeğer Gerilme Tahkiki:** ASME B31.8 Md. 833 & B31.4 Md. 402.3 uyarınca Çevresel ($S_h$), Boyuna ($S_L$) ve Von Mises ($S_{eq} \le 0.90 \cdot \text{SMYS} \cdot T$) gerilme analizi.
- **9. Adım — Büküm Makinesi Kalıp & Sıkma Pimi Tutma Payı Kontrolü:** Ön ve arka düz uçların minimum makine kavrama boyuna ($L_{\text{clamp,min}} = \max(1.2 \cdot D, 1.50\text{ m})$) uygunluk denetimi.
- **10. Adım — İnteraktif Operatör Paso Denetim Modu:** Paso tablosu satır seçimi, `◀ Önceki` / `Sonraki ▶` ve klavye ok tuşları (`ArrowLeft`/`ArrowRight`) ile adım adım 2D istasyon etiketi ve 3D halka/kalıp senkronizasyonu.

### Düzeltilen
- **NPS 12" (OD 323.9 mm) ve Küçük Çap Sınıflandırması:** ASME B31.8 Tablo 841.2.3-1 uyarınca OD $\le 325\text{ mm}$ boruların doğru şekilde NPS 12 sınıfına ($R_{\min} = 18D$, Yöntem 2 limiti $3.20^\circ/D$) atanması sağlandı.

### Korunan (regresyon yok)
- Çekirdek formüller ve `updateUI()` → pulls → print → 2D → 3D zinciri, `prt*` / `matVal*` / `kpi*` bağlantıları, TR arayüz, A4 baskı.

## [2.5.0] — 2026-10-12

Yeni özellik: Update Manager. Sürüm birliği v2.5.0.

### Eklenen
- Update Manager (`APP_VERSION`, `checkForUpdates`, `renderUpdateModal`): açılışta sessiz
  günlük GitHub Releases denetimi + başlıkta durum rozeti + manuel denetim butonu +
  platforma göre indirme öneren modal. Çevrimdışında sessiz geçiş.
- Başlık rozeti artık `APP_VERSION` sabitinden üretilir (`syncVersionBadge`).

### Korunan (regresyon yok)
- Çekirdek formüller ve `updateUI()` zinciri, `prt*` / `matVal*` / `kpi*` bağlantıları,
  TR arayüz, tema, A4 baskı.

## [2.4.0] — 2026-10-12

Arayüz rozeti, paket ve dosya adları v2.4.0'da birleştirildi. Dağıtım 4 gruba ayrıldı.

### Eklenen
- 3D fiber gerilme gradyanı (`update3DPipe`): intrados/extrados uç değerlerinden
  (σ = E·y/R, ε = y/R) hesaplanan sürekli renk geçişi, tanjantlarda nötr, kenarlarda
  yumuşak geçiş. Eski ikili kırmızı/mavi eşik mantığı ve sidebend asimetrisi giderildi.
- 3D lejant overlay (`legend3D`, `legend3DValueExt/Int`): uç fiber değerleri canlı.
- Tema-duyarlı 3D ışık rig'i (`tune3DLights`): karanlık/aydınlık temada ayrı
  ambient/ana/rim/yarımküre dengesi + ACES ton eşleme; tema değişiminde 3D yeniden kurulur.
- Browser paketi: `ColdBend-Pro-Web-vX.Y.Z.zip` (CI `build-web` işi).
- Workflow versiyon-dinamik: etiket adından sürüm alır (`v*.*.*`), sonraki
  release'lerde dosya adı/başlık/not yolu otomatik uyar.

### Değişen
- Sürüm rozeti, `package.json`, DMG başlığı, NSIS/Portable dosya adları → v2.4.0.
- `electron/main.js` sürümü `package.json` dosyasından okur (tek kaynak).
- Boru malzemesi `metalness 0.75 → 0.45`, `roughness 0.35 → 0.42` (gradyan okunurluğu).

### Korunan (regresyon yok)
- Çekirdek formüller ve `updateUI()` → pulls → print → 2D → 3D zinciri,
  `prt*` / `matVal*` / `kpi*` bağlantıları, TR arayüz, tema, A4 baskı.

## [1.0.0] — 2026-10-12

İlk kararlı release. Tarayıcı uygulaması değişmeden korunur; masaüstü dağıtım eklenir.

### Eklenen
- Electron kabuğu (`electron/main.js`, `electron/preload.js`): `index.html` dosyasını
  `file://` ile açan, harici bağlantıları sistem tarayıcısına yönlendiren,
  `CmdOrCtrl+P` ile imalat kartı baskısını destekleyen masaüstü sarmalayıcı.
- `package.json` v1.0.0: `electron` + `electron-builder`, `dist:mac` / `dist:win` /
  `dist:all` betikleri, mac (dmg+zip, x64+arm64) ve win (nsis+portable, x64) hedefleri.
- `.github/workflows/release.yml`: `v*.*.*` etiketi veya manuel tetikleme ile
  macOS + Windows derlemesi, artifact yükleme ve GitHub Release yayınlama.
- `RELEASE_NOTES_v1.0.md`: v1.0 sürüm notları (TR).
- `build/` yer tutucu ikon/entitlement notları.

### Değişen
- `index.html` sürüm rozeti: `v2.4 - ASME Compliant` → `v1.0.0 - ASME Compliant`
  (release versiyonu tekilleştirildi).
- `.gitignore`: `node_modules/`, `dist/`, Electron önbellekleri eklendi.

### Korunan (regresyon yok)
- `app.js` hesap çekirdeği: thinning, ovality, springback, pulls, Method-2,
  ripple, seam-clock formülleri ve `updateUI()` → pulls → print → 2D → 3D zinciri.
- `prt*` / `matVal*` / `kpi*` ID bağlantıları, TR arayüz, dark/light tema, A4 baskı.
