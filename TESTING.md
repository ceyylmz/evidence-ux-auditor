# Geliştirme doğrulaması

Bu dosya ürün doğrulama raporu değildir; teslim öncesi teknik smoke test sonuçlarını kaydeder. Sağlık, e-ticaret ve kamu sitelerindeki gerçek doğrulama çalışması ayrıca yapılmalıdır.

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

## Henüz yapılmayanlar

- Üç gerçek sitede rapor üretimi
- Aynı sayfada üç LLM tekrarının sapma ölçümü
- Klavye ve ekran okuyucu ile manuel görev
- Büyükanne ve Gece 3 Acil Durum senaryoları

Bu maddeler gerçek kullanıcı, seçilen test siteleri ve geçerli Gemini API anahtarı gerektirir.
