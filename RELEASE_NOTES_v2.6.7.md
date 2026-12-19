# ColdBend Pro v2.6.7 — Release Notları

**Release:** v2.6.7 (kararlı)  
**Tarih:** 2026-12-19  
**Standartlar:** ASME B31.8 Md. 841.2.3 & Md. 833 · ASME B31.4 Md. 406.2.1 & Md. 402.3 · EN 1594 Md. 8.4 · CSA Z662 Md. 6.2.3 · API 5L / ISO 3183 · BOTAŞ 5120 Rev 7 / Özel Şartname  
**Sürüm birliği:** Arayüz rozeti = kod = paket = dosya adları → **v2.6.7**

---

## Bu Sürümde Neler Var (v2.6.6'dan Farkı)

### 1. Çoklu Boru Büküm Bölücü (Multi-Joint Bend Splitter)
- **Dinamik Boru & Açı Planlama (`planMultiJointBend`):** Tek boru yay kapasitesi aşıldığında (`TEK BORUYA SIĞMAZ`), sabit iki boru önerisi yerine gerçek minimum boru sayısını (`N`), boru başı eşit net açıyı, ara çevre kaynak sayısını, kaynak–büküm arası düzlüğü (`Lt1 + Lt2`) ve güvenli yarıçap düşürmeyle kazanılan boru tasarrufunu hesaplar.
- **Tek Tıkla Uygula & Tam Raporlama:** **`✂️ Tek Boru Payını Uygula`** düğmesi hedef açıyı ve uyumlu yarıçapı anlık günceller; çoklu boru planı A4 baskı kartı, CSV, JSON ve AutoCAD DXF antetine aktarılır.

### 2. 2D ve 3D Paso İstasyonu Tıklama (Raycaster) & Hover Tooltip
- **3D Raycaster Seçimi & 2D Geniş Hedef:** 2D kesit üzerindeki paso noktalarına görünmez `r=11` tıklama halkaları, 3D sahneye ise `OrbitControls` sürüklemesinden (`< 6px`) etkilenmeyen boru kesiti disk seçicileri eklendi; istasyona tıklandığında büküm makinesi doğrudan o pasoya konumlanır.
- **Ortak Yüzen İstasyon Tooltip'i:** Hem 2D hem 3D (tam ekran dahil) görünümde fareyle paso istasyonunun üzerine gelindiğinde `Paso #i / N • Mesafe • Net • Makine` kümülatif özeti anlık gösterilir.

### 3. İnternetsiz (Air-Gapped) Şantiye Açılışı, PWA Önbellek & CSS Vurgu Tokenları
- **Sıfır Engelli Çevrimdışı Açılış:** `index.html` içindeki senkron harici font istekleri kaldırıldı; Electron (`file://`) uygulaması sıfır dış ağ isteğiyle anında açılır, Web sürümü ise Google Fonts'u yalnızca çevrimiçiyken arka planda yükler.
- **PWA (`manifest.json`, `sw.js`):** Web sürümü (`ColdBend-Pro-Web-v2.6.7.zip`) artık kurulabilir PWA manifesti ve API çağrılarını dışarıda bırakan network-first çevrimdışı Service Worker içerir.
- **Koyu/Açık Tema Renk Düzeltmesi:** Eksik `--accent` ve `--accent-blue` değişkenleri `:root` ve `body.light-theme` içine tanımlandı.

### 4. AutoCAD DXF R12 (`AC1009`) Metin Güvenliği & İmalat Anteti Tutarlılığı
- **ASCII / R12 Kod Dönüşümü (`sanitizeDxfText`):** Satır sonları temizlenir, Türkçe karakterler ASCII'ye ve mühendislik sembolleri (`°`, `±`, `Ø`) AutoCAD R12 kodlarına (`%%d`, `%%p`, `%%c`) çevrilir; DXF grup-kodu çiftlerinin kırılması önlenir.
- **Pafta & Antet Senkronu:** Ortalı bükümlerde `Lt1` ölçü çizgisi ve antet tablosu birebir `calc.pullStartM` ile eşleşir; `Lt2` metre/mm uyuşmazlığı giderildi ve 8. antet satırına ekipman/çoklu boru özeti eklendi.

### 5. Electron Masaüstü Pano Menüleri & `will-navigate` Koruması
- **Kopyala / Yapıştır Desteği:** Türkçe **`Düzen`** üst menüsü (`Cmd/Ctrl+C/V/X/A/Z`) ve metin alanlarında sağ-tık pano menüsü eklendi (3D WebGL sağ-tık sürüklemesini engellemez).
- **Navigasyon Koruması:** `will-navigate` kilidi beklenmedik pencere içi yönlendirmeleri engeller (**33/33** birim + **17/17** Electron E2E).

---

## İndirilenler (5 Dosya)

| # | Kullanım | Dosya | Açıklama |
|---|---|---|---|
| 1 | **Browser** (macOS + Windows) | `ColdBend-Pro-Web-v2.6.7.zip` | Zip'i açıp `index.html` dosyasını çift tıklayın — tarayıcıda çalışır, sunucu/internet gerekmez |
| 2 | **macOS Desktop** (Intel) | `ColdBend-Pro-2.6.7-x64.dmg` | Sürükle-bırak kurulum (Applications) |
| 3 | **macOS Desktop** (Apple Silicon) | `ColdBend-Pro-2.6.7-arm64.dmg` | Sürükle-bırak kurulum (Applications) |
| 4 | **Windows Taşınabilir** (10/11 x64) | `ColdBend-Pro-Portable-2.6.7.exe` | Kurulumsuz — çift tıklayın, doğrudan çalışır |
| 5 | **Windows Kurulumlu** (10/11 x64) | `ColdBend-Pro-Setup-2.6.7.exe` | NSIS sihirbazı; Masaüstü + Başlat kısayolu oluşturur |
