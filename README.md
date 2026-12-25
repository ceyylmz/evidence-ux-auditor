# Evidence UX Auditor

Evidence UX Auditor, açık olan web sayfasını iki bağımsız katmanda denetleyen bir Chrome Manifest V3 uzantısıdır:

1. **Deterministik katman:** `axe-core` ve doğrudan DOM ölçümleri.
2. **Yorumsal katman:** Maskelenmiş, numaralandırılmış kanıt paketini Don Norman'ın altı ilkesine göre değerlendiren Gemini API.

Temel kural: **Kanıtı olmayan bulgu kullanıcıya gösterilmez.**

![Hastane sitesinde vurgulanan bulgu ve eklenti paneli](docs/vurgulama.png)

## Kurulum

1. Chrome'da `chrome://extensions` adresini açın.
2. Sağ üstteki **Geliştirici modu** seçeneğini açın.
3. **Paketlenmemiş öğe yükle** düğmesine basın.
4. İçinde `manifest.json` bulunan bu proje klasörünü seçin.
5. Denetlemek istediğiniz herkese açık sayfayı açın.
6. Araç çubuğundaki uzantı simgesine tıklayın. Rapor Chrome yan panelinde açılır.
7. İlk analizde Chrome'un gösterdiği **site verilerini okuma/değiştirme** izin penceresini onaylayın. Bu izin, denetim kodunu açık web sayfasına yükleyebilmek için gereklidir.

Chrome sistem sayfaları, Chrome Web Mağazası ve `file://` sayfaları güvenlik nedeniyle denetlenemez.

## Kullanım

### Yalnızca deterministik analiz

**Deterministik analizi çalıştır** düğmesine basın. Bu işlem LLM'e veya başka bir sunucuya veri göndermez.

Site erişimi kurulum sırasında otomatik olarak verilmez; ilk analiz tıklamasında Chrome tarafından açıkça istenir. İzin yalnızca uzantının sayfadaki DOM'u yerel olarak ölçebilmesini sağlar. Deterministik analizde sayfa verisi ağ üzerinden gönderilmez.

### Norman / Gemini analizi

1. [Google AI Studio](https://aistudio.google.com/apikey) üzerinden ücretsiz katmana uygun bir Gemini API anahtarı oluşturun.
2. **Norman / Gemini ayarları** bölümünü açın.
3. Gemini API anahtarınızı girip **Oturumda tut** düğmesine basın.
4. Sayfanın herkese açık olduğunu belirten onay kutusunu işaretleyin.
5. **Tam analiz: Deterministik + Norman** düğmesine basın.

API anahtarı yalnızca `chrome.storage.session` içinde bellekte tutulur. Uzantı yeniden yüklendiğinde, devre dışı bırakıldığında veya tarayıcı yeniden başlatıldığında silinir. Anahtar kaynak koduna, JSON raporuna veya kalıcı depolamaya yazılmaz.

> Bu doğrudan tarayıcı API bağlantısı bir prototip tercihidir. Dağıtılan üretim sürümünde kısa ömürlü kimlik bilgisi veya güvenilir bir sunucu aracısı kullanılmalıdır.

Gemini ücretsiz katmanında gönderilen içerik Google ürünlerini geliştirmek için kullanılabilir. Bu nedenle uzantı yalnızca herkese açık, maskelenmiş kanıt paketini gönderir ve hassas sayfalarda LLM katmanını engeller.

Varsayılan model `gemini-3.8-flash`, düşük kaynak seçeneği ise `gemini-3.5-flash-lite` modelidir. Ücretsiz katman limitleri ve kullanılabilir modeller Google tarafından değiştirilebilir; güncel koşullar için [Gemini API fiyatlandırmasını](https://ai.google.dev/gemini-api/docs/pricing) kontrol edin.

## Deterministik kontroller

İlk sürüm şu alanları denetler:

- WCAG 2.2 AA renk kontrastı
- Eksik veya geçersiz görsel alternatif metni
- Etiketsiz form alanları
- Erişilebilir adı olmayan bağlantı, düğme ve seçim alanları
- Geçersiz veya eksik sayfa dili
- Belge başlığı (WCAG 2.4.2) ve başlık sırası (axe-core en iyi uygulama kuralı; tek başına WCAG ihlali değildir)
- 24×24 CSS pikselin altındaki etkileşim hedefleri

24×24 kontrolü axe-core'un `target-size` kuralıyla yapılır. Kural, WCAG 2.5.8'in satır içi metin ve yeterli boşluk istisnalarını hesaba katar; küçük ama çevresinde yeterli boşluk olan hedefler bulgu sayılmaz.

axe-core'un bulduğu ancak bu listenin dışında kalan ihlallerin kural adları raporda `stats.axeViolationsOutsideScope` alanında yazılır; skora girmez.

`axe-core` yalnızca otomatik tespit edilebilen erişilebilirlik sorunlarını yakalar. Temiz sonuç, sayfanın WCAG uyumlu olduğunu kanıtlamaz.

## Norman ilkeleri

Yorumsal katman şu altı ilkeyi ayrı ayrı 0–100 arasında puanlar:

- Görünürlük
- Geri Bildirim
- Kısıtlar
- Eşleme
- Tutarlılık
- Sağlarlık / Affordance

LLM'e sayfanın tamamı veya ekran görüntüsü gönderilmez. Gönderilen kanıt paketi en fazla 80 arayüz öğesinden oluşur. Öğeler form, düğme, durum mesajı, başlık, sayfa bölgesi ve bağlantı kotalarıyla, ana içerik öncelikli seçilir; böylece paketi üst menü doldurmaz. Her öğe için şunlar gönderilir:

- Kanıt kimliği (`E001` gibi)
- CSS seçici
- Etiket ve ARIA rolü
- Maskelenmiş erişilebilir ad ve kısa görünür metin
- Boyut ve viewport konumu
- Temel sunum sinyalleri
- Form değeri ve sorgu parametresi içermeyen, izin listesindeki özniteliklerden oluşan HTML taslağı
- Sayfa düzeyinde sayımlar (zorunlu alan, canlı bölge, ilerleme göstergesi vb.); bunlar yalnızca bağlamdır

Paket statik tek bir anlık görüntüdür. Model bir ilkeyi değerlendirecek kanıt bulamazsa puan yerine `null` döndürür ve ilke "—" olarak gösterilir. Bu durum özellikle Geri Bildirim ilkesinde beklenir.

### Tekrar ve kararlılık

Gemini 3.8 Flash `temperature` ayarını dikkate almaz; bu nedenle kararlılık tekrar ile sağlanır. Aynı kanıt paketi üç kez değerlendirilir:

- İlke skoru, puanların medyanıdır; tekrarların çoğunluğu puan vermemişse `null` olur.
- Bulgu, aynı öğe için tekrarların çoğunluğunda görülürse gösterilir. İlke farklı yazılmışsa en çok kullanılan seçilir; dağılım `principleVotes` alanındadır.
- Skor sapması (en yüksek − en düşük) ve en yüksek ilke sapması panelde ve `llm.consistency` alanında yazılır; 10 puan sınırı aşılırsa belirtilir.
- Her tekrarın sonucu raporda `llm.runs` altında saklanır.

Her tam analiz üç API isteği kullanır. Yoğunluk (503), kota (429) ve sunucu (500) hatalarında istek 4, 10 ve 25 saniye arayla en fazla üç kez yeniden denenir. Tekrarların bir kısmı yine başarısız olursa analiz tamamlananlarla sürer ve hatalar raporda yazılır.

LLM bulgusu geçerli bir kanıt kimliği taşımıyorsa veya seçici analiz sonunda DOM'da bulunamıyorsa reddedilir. Rapor, ham bulgu sayısı ile reddedilen bulgu oranını ayrıca içerir. Bu denetim yalnızca öğenin var olduğunu kanıtlar; yorumun doğruluğu elle kontrol edilmelidir.

## Skor formülü

### Şiddet katsayıları

| Şiddet | Katsayı |
|---|---:|
| Kritik | 30 |
| Yüksek | 20 |
| Orta | 10 |
| Düşük | 5 |

Aynı kuralın çok sayıda örneği, büyük sayfaları orantısız biçimde cezalandırmamak için logaritmik olarak doygunlaştırılır:

```text
Kural cezası = min(50, şiddet_katsayısı × (1 + min(2, log2(örnek_sayısı))))
Kategori skoru = max(0, 100 − kategorideki kural cezalarının toplamı)
```

Deterministik skor, beş kategorinin ortalaması ile en zayıf kategoriyi birleştirir. En zayıf kategorinin ayrıca ağırlıklandırılması, tek bir kritik erişilebilirlik alanının diğer temiz kategoriler içinde kaybolmasını önler:

```text
Kategori ortalaması = Ortalama(Görsel, İçerik, Formlar, Etkileşim, Semantik)
Deterministik = Kategori ortalaması × 0,60 + En zayıf kategori × 0,40
```

Norman skoru, puanlanabilen ilkelerin ortalamasıdır. Kanıtı olmayan ilke hesaba katılmaz:

```text
İlke skoru = Medyan(üç tekrarın puanları)
Norman = Ortalama(puanlanabilen ilkeler)
```

İki katman da çalıştırıldığında:

```text
Toplam = Deterministik × 0,60 + Norman × 0,40
```

Deterministik katmana daha yüksek ağırlık verilmesinin nedeni tekrarlanabilir, doğrudan ölçülebilir ve daha düşük yorum belirsizliğine sahip olmasıdır. Gemini çalıştırılmamışsa toplam alanında yalnızca deterministik skor gösterilir ve raporda bu açıkça belirtilir.

## Bulgu kanıt modeli

Her görünür bulgu şunları içerir:

- Kaynak: deterministik veya Norman
- CSS seçici
- İhlal edilen WCAG kuralı veya Norman ilkesi
- Kritik / Yüksek / Orta / Düşük şiddeti
- Ölçülen değer
- Beklenen değer veya davranış
- Somut düzeltme önerisi
- **Sayfada göster** düğmesi

Sayfada göster düğmesi ilgili öğeyi görünür alana getirip geçici bir çerçeveyle vurgular. Form doldurmaz, bağlantıya tıklamaz ve sayfaya veri göndermez.

## Mimari

```text
┌──────────────────────── Chrome Side Panel ────────────────────────┐
│  Kontrol → Skor → Kanıt listesi → JSON dışa aktarma              │
└───────────────┬──────────────────────────────┬────────────────────┘
                │ chrome.scripting             │ açık kullanıcı onayı
                ▼                              ▼
┌──────────────────────────┐       ┌───────────────────────────────┐
│ Aktif sayfa / isolated   │       │ Gemini GenerateContent API   │
│ world                    │       │ Yalnızca maskelenmiş kanıt   │
│                          │       └───────────────┬───────────────┘
│ • axe-core 4.14.0        │                       │ JSON bulguları
│ • DOM ölçümleri          │                       ▼
│ • Risk ön kontrolü       │       ┌───────────────────────────────┐
│ • CSS seçici üretimi     │◀──────│ Kanıt kimliği + DOM doğrulama│
│ • Highlight katmanı      │       │ Geçersiz bulgular reddedilir │
└──────────────────────────┘       └───────────────────────────────┘
```

## Gizlilik ve güvenlik

- Form alanlarının, `contenteditable` bölgelerin ve seçim listelerinin içeriği rapora veya LLM'e alınmaz. Yalnızca düğme türündeki `input` öğelerinin etiketi okunur.
- Tuş vuruşu dinleyicisi bulunmaz.
- Ekran görüntüsü Gemini API'ye gönderilmez.
- URL ve bağlantı sorgu parametreleri kanıt paketine veya JSON raporuna dahil edilmez.
- Rapor kalıcı depolamaya yazılmaz; yalnızca kullanıcı dışa aktarırsa kaydedilir.
- LLM onayı sayfaya özeldir; sekme değişince veya sayfa yeniden yüklenince kaldırılır.
- E-posta, telefon, 11 haneli kimlik benzeri sayı ve kart numarası benzeri diziler maskelenir.
- Şifre veya T.C. kimlik no alanı, çıkış düğmesi ya da adresinde giriş/hesap/ödeme/hasta/randevu/tahlil gibi bir kelime bulunan sayfalarda LLM katmanı otomatik engellenir.
- Engellenen sayfalarda deterministik analiz cihaz içinde çalışabilir; dışarı veri gönderilmez.
- Sayfalara otomatik tıklama, form doldurma veya form gönderimi yapılmaz.
- Sayfa içeriği güvenilmeyen veri kabul edilir; LLM istemindeki talimatları değiştiremez.

Risk algılama kasıtlı olarak muhafazakârdır. Oturum açılmış durumu yalnızca DOM ve URL'den yüzde yüz güvenilir biçimde anlamak mümkün değildir. Şüpheli sayfalarda LLM analizini kullanmayın.

## JSON raporu

Rapor aşağıdaki bölümleri içerir:

- Sayfa bilgileri
- Skor formülü ve katsayılar
- Deterministik kategori skorları
- Norman ilke skorları
- `axe-core` sürümü ve test istatistikleri
- Tüm kanıtlı bulgular
- Halüsinasyon kontrol istatistikleri
- Gizlilik beyanları

API anahtarı rapora hiçbir zaman dahil edilmez.

## Doğrulama sonuçları

Testler 25 Aralık 2026'da yapıldı. Kullanılan raporlar `reports/` klasöründedir.

### Analiz edilen siteler

| Kategori | Site | Model | Deterministik | Norman | Toplam | Rapor |
|---|---|---|---:|---:|---:|---|
| Sağlık | samsunsehir.saglik.gov.tr | Gemini 3.8 Flash | 40 | 73 | 53 | `reports/saglik.json` |
| E-ticaret | hepsiburada.com | Gemini 3.5 Flash-Lite | 40 | 86 | 58 | `reports/eticaret.json` |
| Kamu | samsun.bel.tr | Gemini 3.5 Flash-Lite | 39 | 82 | 56 | `reports/kamu.json` |

Gemini 3.8 Flash yoğunluk nedeniyle yanıt vermediği için e-ticaret ve kamu siteleri Flash-Lite ile analiz edildi. Farklı modellerin Norman skorları birbiriyle karşılaştırılmamalıdır; nedeni aşağıdaki model karşılaştırmasındadır.

### a) Tutarlılık testi

Hastane ana sayfası v1.2.0 ve Gemini 3.8 Flash ile üç kez analiz edildi (`reports/tutarlilik/`). Her analizde 3 LLM tekrarından 2'si tamamlandı, biri 503 yoğunluk hatasıyla kayboldu.

| | 1. analiz | 2. analiz | 3. analiz | Sapma |
|---|---:|---:|---:|---:|
| Deterministik | 40 | 40 | 40 | 0 |
| Norman | 73 | 72 | 69 | 4 |
| Toplam | 53 | 53 | 52 | 1 |

Genel skorların sapması 10 puanın altındadır. Son sürümle alınan raporlarda ise tek analizin üç tekrarı arasında bazı **ilke** puanları 10 puandan fazla saptı:

| Rapor | İlke | Tekrar puanları | Sapma | Kullanılan medyan |
|---|---|---|---:|---:|
| Sağlık (3.8 Flash) | Sağlarlık | 65, 70, 80 | 15 | 70 |
| Kamu (Flash-Lite) | Kısıtlar | 90, 75, 70 | 20 | 75 |
| Kamu (Flash-Lite) | Sağlarlık | 85, 80, 70 | 15 | 80 |

**Olası neden:** Model aynı kanıtın farklı yönlerine ağırlık veriyor. Sağlık raporunda iki tekrar buton gibi kullanılan bağlantıları sorun saydı, üçüncüsü imleç ve rollerin tanımlı olmasını olumlu buldu. Kamu raporunda ise model, kısıt kanıtı az olduğu hâlde `null` döndürmek yerine puan verdi.

**Çözüm:** Üç tekrarın medyanı kullanılır, sapma raporda ve panelde gösterilir, yalnızca çoğunluğun bulduğu sorunlar listelenir. Bu yöntem sapmanın sonuca etkisini azaltır, sapmayı yok etmez.

### Model karşılaştırması

Aynı hastane sayfası iki modelle analiz edildi (`reports/saglik.json`, `reports/ek/saglik-flash-lite.json`):

| | 3.8 Flash | 3.5 Flash-Lite |
|---|---:|---:|
| Norman skoru | 73 | 88 |
| Tekrarlar arası skor sapması | 7 | 2 |
| Gösterilen Norman bulgusu | 2 | 0 |

Flash-Lite daha tutarlıydı, ancak deterministik katmanın kritik saydığı adsız menü düğmesini bulgu olarak yazmadı. Düşük sapma tek başına doğruluk kanıtı değildir.

### b) Manuel karşılaştırma

Hastane ana sayfasında klavyeyle gezinme ve telefon numarasını bulma görevi denendi. Ekran okuyucu olarak Windows Ekran Okuyucusu kullanıldı.

**Kapsam sınırı:** Ekran okuyucu denemesi kısa tutuldu. Adı olan bağlantılar dinlendi; menü düğmesi, site ağacı ve arama simgesinde ne okunduğu kaydedilmedi. Telefon numarası görevi ekran okuyucuyla değil, gözle tamamlandı.

| Gözlem | Elle | Araç | Sonuç |
|---|---|---|---|
| Menü düğmesinin erişilebilir adı yok | Yanında "MENU" yazıyor, düğmeye bağlı değil | Kritik bulgu | Yakaladı |
| Site ağacı ve arama bağlantılarının adı yok | Yalnızca simge görünüyor | Yüksek bulgu | Yakaladı |
| Kontrast 4,47 ve 3,86 (eşik 4,5) | Ayrıca ölçülmedi | Yüksek bulgu | Yakaladı |
| Menü `Enter` ile açılmıyor | Sorun | Yok | **Kaçırdı** |
| "Yemek Listesi" görseli kırık | Sorun | Yok | **Kaçırdı** |
| Telefon numarası sayfanın en altında | Sorun | Yok | **Kaçırdı** |
| Yaşlı kullanıcı için görsel ve simge az | Sorun | Yok | **Kaçırdı** |
| Logo bağlantısının adı yok (v1.2.0, LLM) | Ekran okuyucu "Samsun Şehir Hastanesi" okuyor | 2 ham bulgu, panelde gösterilmedi | **Yanlış alarm**, v1.2.1'de düzeltildi |
| Kayan haber bağlantısı 24 pikselden küçük (3 analizin 1'inde) | Ölçülen boyut 366×132 px | Yüksek bulgu | **Yanlış alarm**, büyük olasılıkla ölçüm animasyon sırasında yapıldı |
| Klavye odağı çerçeveyle görünüyor | Sorun yok | Ölçmüyor | Kapsam dışı |

![Klavye odağının Türkçe düğmesinde görünmesi](docs/klavye-odagi.png)

### c) Halüsinasyon kontrolü

Yedi LLM analizindeki 37 ham bulgunun tamamı incelendi:

| | Sayı | Oran |
|---|---:|---:|
| Sayfada olmayan öğeye işaret eden bulgu | 0 | %0 |
| Öğe var, iddia yanlış | 3 | %8,1 |
| İddiası doğrulanamayan veya anlamsız | 2 | %5,4 |
| Kullanıcıya gösterilen bulgu | 8 | %21,6 |

- **Yanlış iddialar:** Logo bağlantısının adı olmadığı (2 kez) ve belediye sitesinde "Open menu" etiketi olan düğmenin adının eksik olduğu (1 kez).
- **Doğrulanamayan veya anlamsız:** e-Nabız bağlantısında ad tekrarı ve Hepsiburada'da görünmeyen 0×0 piksellik bir öğe.
- Öğenin varlığı eklenti tarafından canlı sayfada denetlendi. İddiaların doğruluğu, rapordaki HTML kanıtı ve axe-core sonuçlarıyla karşılaştırılarak kontrol edildi; her bulgu ayrıca sayfada tek tek elle denenmedi.
- Gösterilen 8 bulgunun hepsi axe-core tarafından da bulundu. Beş sorunlu bulgunun hiçbiri çoğunluk kuralını geçemediği için kullanıcıya gösterilmedi.

### d) Büyükanne ve Gece 3 testleri (sağlık sitesi)

| Senaryo | Elle gözlem | Aracın yakaladığı | Aracın kaçırdığı |
|---|---|---|---|
| **Büyükanne** | Yaşlı biri için yeterli görsel ve simge yok | Simge bağlantılarının ve menü düğmesinin adsız olması, düşük kontrast | Görsel yönlendirme eksikliği, kırık görsel |
| **Gece 3 acil durum** | Telefon ilk ekranda yok, en alta inmek gerekiyor. Numara açık yazılmış ve yaklaşık 4-5 saniyede bulundu | Menü düğmesinin adsız olması | Telefonun ilk ekranda olmaması, menünün klavyeyle açılmaması |

Araç öğeleri tek tek değerlendiriyor; "acil durumdaki biri neye ihtiyaç duyar" sorusunu soramıyor. Numaranın acil servise mi, genel santrale mi ait olduğu testte kaydedilmedi. Süre tek kişiyle ve kronometresiz ölçüldü.

### Güvenlik engelinin gerçek sitede denenmesi

Hastanenin "Randevu Alma İşlemleri" sayfasında LLM katmanı otomatik engellendi ve Gemini'ye veri gönderilmedi (`reports/ek/saglik-randevu-engellendi.json`). Sayfa herkese açık bir bilgi sayfasıydı, yani engel burada gereğinden temkinli davrandı. Kişisel sağlık verisi gönderme riskine karşı bu davranış bilerek korundu.

## Bilinen sınırlamalar

- Shadow DOM ve çapraz kökenli iframe içindeki öğeler her zaman vurgulanamayabilir.
- Otomatik erişilebilirlik testleri manuel klavye ve ekran okuyucu testinin yerini tutmaz.
- Medyan, LLM sapmasını azaltır ama ortadan kaldırmaz.
- Klavyeyle çalışmayan öğeler, kırık görseller ve önemli bilginin sayfadaki yeri denetlenmez.
- Kayan içerikte animasyon sırasında yapılan ölçüm yanlış alarm üretebilir.
- Gemini isteği için süre sınırı yoktur. Yanıt gelmezse paneli kapatıp analizi yeniden başlatmak gerekir.
- Yan panel sayfayı daralttığı için site mobil görünüme geçebilir; sonuçlar pencere genişliğine bağlıdır.
- axe-core bulgu başlıkları İngilizcedir.
- Hover, odak, yükleme ve form hata durumları gözlemlenmez; Geri Bildirim ilkesi çoğu sayfada puanlanamayabilir.
- Kişi adı gibi sayfada düz metin olarak görünen kişisel veriler otomatik tanınamaz; yalnızca herkese açık sayfalar analiz edilmelidir.
- Herkese açık randevu sayfalarında da LLM katmanı güvenlik nedeniyle engellenir; yalnızca deterministik analiz çalışır.
- Risk algılama, oturum açılmış durumu kesin olarak kanıtlayamaz.
- Dinamik sayfada analizden sonra DOM değişirse eski seçici artık bulunamayabilir.
- Norman analizi yalnızca toplanan görünür kanıtlarla sınırlıdır; gerçek kullanıcı araştırmasının yerine geçmez.

## Proje yapısı

```text
manifest.json        Eklenti tanımı ve izinler
background.js        Yan paneli açan servis
page-auditor.js      Sayfadaki ölçümler, risk kontrolü, kanıt paketi, vurgulama
sidepanel.*          Panel arayüzü, skorlama, Gemini isteği, JSON dışa aktarma
axe.min.js           axe-core kütüphanesi
reports/             Üç sitenin raporu, tutarlilik/ ve ek/ alt klasörleri
docs/                Ekran görüntüleri ve yansıtma notu
TESTING.md           Teknik test kayıtları
```

## Bağımlılık

- [`axe-core` 4.14.0](https://www.npmjs.com/package/axe-core), Mozilla Public License 2.0. Lisans metni `AXE-LICENSE.txt` dosyasındadır.
