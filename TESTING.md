# Geliştirme doğrulaması

Bu dosya ürün doğrulama raporu değildir; teslim öncesi teknik smoke test sonuçlarını kaydeder. Gerçek sitelerdeki doğrulama sonuçları `README.md` dosyasındadır.

> 1-4. bölümler v1.1.1 sürümünde kaydedilmiştir. v1.2.0 sonuçları 5. bölümdedir; kurallar değiştiği için iki sürümün skorları karşılaştırılmamalıdır.

## 1. Sentetik deterministik test

Bilinçli olarak aşağıdaki hataları içeren yerel bir HTML fixture Chromium üzerinde analiz edildi:

- Erişilebilir adı olmayan düğme
- Düşük kontrastlı metin
- Eksik `html[lang]`
- Alt metni olmayan görsel
- Etiketsiz form alanı
- 24×24 px altı düğme

Sonuç:

```json
{
  "axeVersion": "4.14.0",
  "findingCount": 8,
  "detectedRuleIds": [
    "button-name",
    "color-contrast",
    "html-has-lang",
    "image-alt",
    "label",
    "target-size-minimum"
  ],
  "invalidSelectorCount": 0
}
```

## 2. LLM kanıt doğrulama testi

Sahte LLM yanıtına iki bulgu yerleştirildi:

- `E001`: DOM'da var olan geçerli kanıt
- `E999`: Kanıt paketinde bulunmayan uydurma kanıt

Yalnızca `E001` kullanıcıya gösterildi; `E999` reddedildi. Testte bir adet doğrulanmış Norman bulgusu görüntülendi.

## 3. Skor duyarlılığı

Bir yüksek kontrast bulgusu ile bir kritik alt metin bulgusundan oluşan test raporu ilk formülde gereğinden yüksek puan verdi. Bunun üzerine:

- Şiddet katsayıları yükseltildi.
- Tekrarlanan kural cezası 50 puanda sınırlandı.
- En zayıf deterministik kategori skora %40 oranında eklendi.

Güncel sentetik sonuç 82/100'dür. Bu değişiklik README'deki formüle yansıtılmıştır.

## 4. Statik doğrulama

- `manifest.json` JSON ayrıştırma testi geçti.
- `background.js`, `page-auditor.js` ve `sidepanel.js` Node sözdizimi kontrolünden geçti.
- Yan panel 430 px genişliğinde Chromium ile görsel olarak render edildi.

## 5. v1.2.0 uçtan uca test

Eklenti Chromium'a yüklendi ve sentetik bir sayfada çalıştırıldı. Gemini yanıtı taklit edildi; gerçek API çağrısı yapılmadı.

| Kontrol | Sonuç |
|---|---|
| Form, `textarea`, `contenteditable`, `select`, `data-*`, sorgu parametresi ve telefon bağlantısı içeriği | LLM paketinde ve raporda yok |
| Onay kutusu işaretlenmeden tam analiz | LLM isteği gönderilmedi |
| `/randevu-al`, `/e-randevu/`, `/tahlil-sonuclari`, `/hesap`, `/uyelik/giris-yap` | LLM engellendi |
| `/`, `/hastane/bolumler`, `/hastaliklar/grip`, `/urun/123` | Engellenmedi |
| Ekran dışındaki öğeyi vurgulama, ardından kaydırma | Çerçeve öğenin üzerinde kaldı |
| Atlanan başlık seviyesi (`h1` → `h4`) | Yakalandı |
| 20×20 px, çevresi boş düğme / 12×12 px bitişik düğmeler | Bulgu yok / yakalandı |
| 120 menü bağlantılı sayfada kanıt paketi | Ana içerikteki form, düğme ve başlıklar pakete girdi |
| Üç farklı taklit yanıt | Medyan, sapma ve sınır aşımı doğru hesaplandı |
| İki tekrar kota hatası verdiğinde | Kalan tekrarla tamamlandı, sapma "ölçülemedi" yazıldı |

## 6. v1.2.1: gerçek raporlardan çıkan düzeltmeler

v1.2.0 ile bir hastane sitesinde (`samsunsehir.saglik.gov.tr`) üç tam analiz yapıldı. Raporlarda görülen sorunlar:

| Sorun | Düzeltme |
|---|---|
| 9 LLM tekrarından 3'ü 503 hatasıyla kayboldu | İstekler artan aralıklarla yeniden deneniyor |
| Aynı öğedeki aynı sorun farklı ilkelere yazıldığında bulgu eleniyordu (E005, E006) | Eşleştirme öğeye göre yapılıyor, ilke oy çokluğuyla seçiliyor |
| Bağlantı içindeki görselin alt metni kanıt paketine girmiyordu; LLM logo bağlantısını adsız sandı (E007) | Erişilebilir ad, içteki görsel ve `aria-label` metinlerini de içeriyor |

Düzeltmeler taklit Gemini yanıtıyla Chromium'da test edildi.

## Gerçek site testleri

Üç sitenin raporu, tutarlılık, halüsinasyon, manuel karşılaştırma ve senaryo sonuçları `README.md` dosyasının "Doğrulama sonuçları" bölümündedir.

## Yapılmayanlar

- Menü düğmesi, site ağacı ve arama simgesinin ekran okuyucuyla dinlenmesi
- Telefon numarası görevinin yalnızca ekran okuyucuyla tamamlanması
- v1.2.1 ile aynı sayfada aynı modelle üç ayrı analiz
