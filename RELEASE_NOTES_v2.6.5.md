# ColdBend Pro v2.6.5 — Release Notları

**Release:** v2.6.5 (kararlı)  
**Tarih:** 2026-12-19  
**Standartlar:** ASME B31.8 Md. 841.2.3 & Md. 833 · ASME B31.4 Md. 406.2.1 & Md. 402.3 · EN 1594 Md. 8.4 · CSA Z662 Md. 6.2.3 · API 5L / ISO 3183 · BOTAŞ 5120 Rev 7 / Özel Şartname  
**Sürüm birliği:** Arayüz rozeti = kod = paket = dosya adları → **v2.6.5**

---

## Bu Sürümde Neler Var (v2.6.4'ten Farkı)

### 1. Ayrık 3D Görüntüleme Modülü (`viewer3d.js`) & A4 Baskı Föyüne 3D Ekleme
- 3D WebGL sahnesi, adım adım büküm animasyonu ve PNG/STL dışa aktarma motoru `viewer3d.js` modülüne ayrıştırılarak kod bakımı sadeleştirildi.
- 3D araç çubuğuna **`🖨️ Föye Ekle`** (`#btn3dPrintAttach`) eklendi; güncel 3D perspektif görüntüsü tek tıkla A4 QC imalat föyüne (**4B. 3D Boru Büküm Görünümü**) gömülebilir.

### 2. 3D Binary STL CAD & 2D SVG / PNG Kalite Düzeltmeleri
- **3D Binary STL:** İç boru cidarı ve ön uç kapak üçgen sargıları STL standartına uygun dışa dönük normale çevrildi; animasyon aktifken STL alınsa bile tam çözünürlüklü statik boru geometrisi dışa aktarılır.
- **2D SVG İndirme:** Teknik çizim yakınlaştırılmış (`zoom/pan`) olsa dahi her zaman tam çerçeve (`0 0 1000 550`) ve aktif temaya uygun arka plan ile iner.
- **3D PNG Antet:** Uzun proje ve boru isimleri sağdaki `KABUL`/`RET` rozetine taşmayacak şekilde `maxWidth` korumasına alındı.
- **Baskı Güvenliği:** `@media print` altında açık modallar ve bildirim kutuları gizlenir.

### 3. Hesap Motoru Dayanıklılığı & Eğim / Bileşik Büküm İyileştirmeleri
- `engine.js` sınır korumalarıyla sıfır/negatif/geçersiz çap, et kalınlığı veya yarıçap çarpanlarında `NaN`/`Infinity` üretilmesi engellendi.
- Eğim (`calcSlopeDeflection`) ve 3D Bileşik Büküm (`calcCompoundBend`) saf motor fonksiyonları `engine.js`'e taşındı; kot modunda artan istasyon sırası (`KP1 < KP2 < KP3`) zorunlu kılındı ve `90°` üst sınırı eklendi.
- Düşey ↔ yatay büküm dönüşümlerinde kaynak dikişi saat pozisyonu (`clockPos`) güvensizse anlık toast uyarısı verilir.

### 4. Proje Defteri (`db.js`) Atomiklik & Çoklu Proje Yönetimi
- IndexedDB kayıt güncelleme (`saveBendRecord`) ve toplu yedek geri yükleme (`importRecordsBulk`) tek `readwrite` transaction içinde atomik hale getirildi.
- Proje Defteri modalına **Proje Seçici** (`#selBendLogProject`), **KPI özet bandı** (Toplam / KABUL / RET / As-Built %) ve mükerrer `pipeNo` uyarı/onay akışı eklendi.

### 5. Web Erişim Kapısı (`auth-gate.js`), Erişilebilirlik & Kapsamlı Testler
- `auth-gate.js` içine **8 saniye zamanaşımı**, ağ/sunucu hatası ayrımı (**"Tekrar Dene"**) eklendi; dosya Electron ve Web paketlerine tam dahil edildi.
- Modallarda `alert()` yerine uygulama içi `#appToast` bildirimleri, odak geri yükleme ve tüm butonlarda `type="button"` / `aria-live="polite"` desteği eklendi; CSV/JSON raporlarına `theta_max_deg`, dar paso (`< 150 mm`) uyarısı ve yarıçap öneri özeti eklendi.
- **Doğrulama:** **29/29** birim testi (`npm test`) + **12/12** gerçek Electron Chromium/WebGL/IndexedDB/PDF E2E senaryosu (`npm run test:e2e`) + `337/337` DOM ID ve `5/5` ASME formül kilidi (`npm run check`) yeşil.

---

## İndirilenler (5 Dosya)

| # | Kullanım | Dosya | Açıklama |
|---|---|---|---|
| 1 | **Browser** (macOS + Windows) | `ColdBend-Pro-Web-v2.6.5.zip` | Zip'i açıp `index.html` dosyasını çift tıklayın — tarayıcıda çalışır, sunucu/internet gerekmez |
| 2 | **macOS Desktop** (Intel) | `ColdBend-Pro-2.6.5-x64.dmg` | Sürükle-bırak kurulum (Applications) |
| 3 | **macOS Desktop** (Apple Silicon) | `ColdBend-Pro-2.6.5-arm64.dmg` | Sürükle-bırak kurulum (Applications) |
| 4 | **Windows Taşınabilir** (10/11 x64) | `ColdBend-Pro-Portable-2.6.5.exe` | Kurulumsuz — çift tıklayın, doğrudan çalışır |
| 5 | **Windows Kurulumlu** (10/11 x64) | `ColdBend-Pro-Setup-2.6.5.exe` | NSIS sihirbazı; Masaüstü + Başlat kısayolu oluşturur |
