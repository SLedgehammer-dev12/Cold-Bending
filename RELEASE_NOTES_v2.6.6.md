# ColdBend Pro v2.6.6 — Release Notları

**Release:** v2.6.6 (kararlı)  
**Tarih:** 2026-12-19  
**Standartlar:** ASME B31.8 Md. 841.2.3 & Md. 833 · ASME B31.4 Md. 406.2.1 & Md. 402.3 · EN 1594 Md. 8.4 · CSA Z662 Md. 6.2.3 · API 5L / ISO 3183 · BOTAŞ 5120 Rev 7 / Özel Şartname  
**Sürüm birliği:** Arayüz rozeti = kod = paket = dosya adları → **v2.6.6**

---

## Bu Sürümde Neler Var (v2.6.5'ten Farkı)

### 1. Büküm Makinesi, Takım & Sideboom Danışmanı (`recommendBendingEquipment`)
- **Nominal + Saha Tasarım Yükü:** API 5L pozitif et kalınlığı toleransı, gerçek akma pekleşmesi ve kalıp sürtünmesi hesabıyla hem nominal hem saha üst sınır momenti (`kNm`), ram tonajı ve tahmini hidrolik basıncı (`~bar`) hesaplar.
- **Akıllı Terfi & Mevcut Makine Kıyaslama:** Ağır etli borularda alt makine yetmiyorsa otomatik üst sınıfa terfi + redüksiyon kalıp önerir; **`Şantiyedeki Mevcut Makineyi Kıyasla`** (`#selSiteMachine`) ile elinizdeki makinenin yeterliliğini anlık sınar.
- **Takım & Mobilizasyon:** **Dış Kaplama Tipine** (`3LPE/3LPP`, `FBE`, `Çıplak`) göre üretan/çelik kalıp astarı, $D/t$ oranına göre mandrel gerekliliği + min. reach rod boyu, sapan SWL'e göre sideboom sınıfı ve nakliye tonajı verir; A4 baskı föyüne ve CSV/JSON raporlarına işlenir.

### 2. 2D Teknik Çizim, 3D WebGL & "Ağaçta Büküm" Easter Egg İyileştirmeleri
- **2D Teknik Çizim:** Dolgulu boru gövdesi, büküm yayı gerilme bantları, ön/arka kalıp sıkma bölgesi göstergeleri, `PC`/`PT` istasyon tikleri, 30° kaynak ağzı pahları, okunur arka planlı etiketler ve kompakt 2D teknik özet anteti eklendi.
- **3D WebGL Görünüm:** Kaplama tipine duyarlı boru yüzeyi, 30° parlak işlenmiş çelik kaynak ağzı halkaları (STL manifold geometrisinden hariç), `PC`/`PT` halkaları, tema uyumlu 3D etiketler (`Ölçüleri Göster/Gizle` ile senkron) ve güvenlik şeritli / manometreli / yanıp sönen ikaz lambalı hidrolik büküm makinesi eklendi.
- **Ağaçta Büküm Easter Egg:** Çimen/toprak yaması, rüzgârda salınan yaprak tacı, yük esnemesi, kamyon koruma lastiği takozu, uyarı tabelası, şantiye çay köşesi, canlı ekskavatör ikaz ışıkları + egzoz dumanı ve dinamik 3D ekip konuşma balonları eklendi.

### 3. Güvenlik (Sıkı CSP) & Otomatik GitHub CI
- **Sıkı CSP `script-src`:** Three.js CDN yedek betiği `lib/three-fallback.js` içine taşınarak `index.html` üzerindeki `'unsafe-inline'` kaldırıldı.
- **Otomatik CI (`.github/workflows/ci.yml`):** Her `main` push/PR'da `npm run check && npm test` ve macOS `npm run test:e2e` otomatik çalışır; E2E tema testi işletim sistemi başlangıç temasından bağımsız hale getirildi (**30/30** birim + **14/14** E2E).

---

## İndirilenler (5 Dosya)

| # | Kullanım | Dosya | Açıklama |
|---|---|---|---|
| 1 | **Browser** (macOS + Windows) | `ColdBend-Pro-Web-v2.6.6.zip` | Zip'i açıp `index.html` dosyasını çift tıklayın — tarayıcıda çalışır, sunucu/internet gerekmez |
| 2 | **macOS Desktop** (Intel) | `ColdBend-Pro-2.6.6-x64.dmg` | Sürükle-bırak kurulum (Applications) |
| 3 | **macOS Desktop** (Apple Silicon) | `ColdBend-Pro-2.6.6-arm64.dmg` | Sürükle-bırak kurulum (Applications) |
| 4 | **Windows Taşınabilir** (10/11 x64) | `ColdBend-Pro-Portable-2.6.6.exe` | Kurulumsuz — çift tıklayın, doğrudan çalışır |
| 5 | **Windows Kurulumlu** (10/11 x64) | `ColdBend-Pro-Setup-2.6.6.exe` | NSIS sihirbazı; Masaüstü + Başlat kısayolu oluşturur |
