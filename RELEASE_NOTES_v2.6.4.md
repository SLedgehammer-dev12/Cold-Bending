# ColdBend Pro v2.6.4 — Release Notları

**Release:** v2.6.4 (kararlı)  
**Tarih:** 2026-12-02  
**Standartlar:** ASME B31.8 Md. 841.2.3 & Md. 833 · ASME B31.4 Md. 406.2.1 & Md. 402.3 · EN 1594 Md. 8.4 · CSA Z662 Md. 6.2.3 · API 5L / ISO 3183 · BOTAŞ 5120 Rev 7 / Özel Şartname  
**Sürüm birliği:** Arayüz rozeti = kod = paket = dosya adları → **v2.6.4**

---

## Bu Sürümde Neler Var (v2.6.3'ten Farkı)

### 1. Büküm Yarıçapı Bilgilendirme ve Öneri Sistemi (`#radiusAdvisorBox`)
- Aktif standart ($k_{\text{std}}$), cidar incelmesi/API 5L toleransı ($k_{\text{wall}}$), ovalleşme limiti ($k_{\text{oval}}$) ve tek boru yay kapasitesi ($k_{\max}$) üzerinden **güvenli yarıçap aralığını** (`kMinD – kMaxD`) canlı olarak hesaplar.
- Sınırlayıcı faktörü açıklar ve güvenli aralıkta en uygun standart çarpanı tek tıkla uygulayan **`✓ Öneriyi Uygula (..D)`** butonunu sunar.
- Tek boruya sığmayan açı (`TEK BORUYA SIĞMAZ`) veya yarıçap büyütmenin kurtaramadığı yetersiz et kalınlığı (`ET KALINLIĞI YETERSİZ`) durumlarını net biçimde ayırır.

### 2. Plastik Büküm Geri Yaylanma, Yay Boyu Senkronu & Dar Paso Uyarısı
- **Geri Yaylanma Formülü:** İnce cidarlı boru plastik büküm mekaniğine ($\frac{\Delta\theta}{\theta} = \frac{8}{\pi} \cdot \frac{\text{SMYS}}{E} \cdot \frac{R}{D}$) güncellendi.
- **Yay Boyu & Çizim Uyumu:** `l_bent_m` nötr eksen yay boyunu koruyacak şekilde net hedef açıdan hesaplanarak `PT` istasyonu 2D SVG, 3D WebGL ve AutoCAD DXF ile birebir hizalandı.
- **Dar Paso Uyarısı:** Kalıp ilerlemesi `150 mm` altına düştüğünde paso tablosu ve A4 baskı föyünde `⚠ Dar paso (< 150 mm)` uyarısı gösterilir.

### 3. Yerel Proje & Büküm Kayıt Defteri (IndexedDB — `db.js`)
- Üst araç çubuğuna canlı kayıt sayaçlı **`📂 Proje Defteri`** eklendi.
- Boru kayıtlarını KP, Boru No, Heat No, Rapor No ve As-Built QC ölçümleriyle kalıcı olarak saklama, arama, `KABUL`/`RET` filtreleme, tek tıkla geri yükleme, toplu Excel CSV alma ve tam `.json` veritabanı yedekleme/geri yükleme.

### 4. Modüler Hesap Motoru, Otomatik Test & Arayüz Doğrulama Paneli
- Saf hesap ve standart motoru DOM bağımlılığından ayrılarak `engine.js` modülüne taşındı; sıfır bağımlılıklı **24 otomatik birim/regresyon testi** (`npm test`) eklendi.
- Üst çubuğa eklenen **`🧪 Doğrulama`** penceresiyle 10 çekirdek ASME / API 5L / BOTAŞ / EN 1594 doğrulama vakasını canlı çalıştırıp JSON doğrulama sertifikası indirebilirsiniz.

### 5. Gelişmiş 3D Kaydetme (Antetli PNG + 1:1 mm Binary STL) & WebGL Sağlamlığı
- **`📐 3D STL Kaydet`:** 3D bükülmüş boru modelini AutoCAD/SolidWorks/Navisworks uyumlu 1:1 mm Binary `.stl` olarak indirir.
- **`📷 Resim Kaydet`:** 3D sahne görüntüsünü proje, KP, boru no, açı, yarıçap ve `KABUL`/`RET` mühendislik antetiyle PNG olarak kaydeder.
- `webglcontextlost`/`restored` otomatik kurtarma, `ResizeObserver`, kullanılmayan `shadowMap` kapatma ve tekil GPU bellek temizliği (`disposeObject3D`).

### 6. Dayanıklılık, Güvenlik & `CUSTOM_SPEC` İyileştirmeleri
- `CUSTOM_SPEC` seçildiğinde kullanıcı tanımlı **Min. R Çarpanı**, **Maks. Ovalite (%)**, **Maks. Ripple (%D)** ve **API 5L Üretim Toleransı** kontrolleri açılır ve JSON'da korunur.
- Kısıtlı tarayıcı/gizli mod için `localStorage` koruması, JSON export/import `manualPulls` + yarıçap senkronu, CSV noktalı virgül/formül enjeksiyon koruması ve Electron `Cmd/Ctrl+P` yazdırmada `GENEL HÜKÜM: RET` onay penceresi eklendi.

---

## İndirilenler (5 Dosya)

| # | Kullanım | Dosya | Açıklama |
|---|---|---|---|
| 1 | **Browser** (macOS + Windows) | `ColdBend-Pro-Web-v2.6.4.zip` | Zip'i açıp `index.html` dosyasını çift tıklayın — tarayıcıda çalışır, sunucu/internet gerekmez |
| 2 | **macOS Desktop** (Intel) | `ColdBend-Pro-2.6.4-x64.dmg` | Sürükle-bırak kurulum (Applications) |
| 3 | **macOS Desktop** (Apple Silicon) | `ColdBend-Pro-2.6.4-arm64.dmg` | Sürükle-bırak kurulum (Applications) |
| 4 | **Windows Taşınabilir** (10/11 x64) | `ColdBend-Pro-Portable-2.6.4.exe` | Kurulumsuz — çift tıklayın, doğrudan çalışır |
| 5 | **Windows Kurulumlu** (10/11 x64) | `ColdBend-Pro-Setup-2.6.4.exe` | NSIS sihirbazı; Masaüstü + Başlat kısayolu oluşturur |
