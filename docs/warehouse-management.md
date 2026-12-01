# Warehouse Management — Stok birleştirme

## Kurulum

Modül `/warehouse-management` adresindedir. `npm ci` ardından `npm run dev` ile çalışır. `.env.local` içinde `WAREHOUSE_ACCESS_PASSWORD` (en az 12 karakter) ve `WAREHOUSE_SESSION_SECRET` (en az 32 karakter) gereklidir. Mevcut ortam dosyanızın üzerine yazmayın. Vercel'de aynı değişkenleri tanımlayın. Veritabanı gerekmez. Oturum 8 saat geçerli imzalı HttpOnly çerezdir. Ortak ekip şifresi kullanılır; giriş deneme sınırı sunucu örneği başınadır.

## Kullanım

Panel yalnızca birleştirme önerilerini gösterir. ZLX XLSX/XLS/CSV raporunu seçin; tek çalışma sayfası otomatik analiz edilir. Birden fazla sayfada seçim yapın. Yeni dosya seçildiğinde eski öneriler kaldırılır; hatalı raporla eski görevlerin karışması önlenir.

Depo, satıcı, kat, adres grubu ve adres/SKU/ürün araması hem tabloyu hem Excel çıktısını filtreler. Tablo 50 satırlık sayfalara ayrılır. Excel tüm filtrelenmiş önerileri içerir, yalnızca ekranda görünen sayfayı değil. Tablo sıralaması görüntü içindir; Excel analiz sırasını korur.

Personel Excel sütunları: **Kaynak adres, Ürün adedi, Hedef adres, Hedefteki ürün adedi, SKU, Ürün**. İlk üç sütun nakil işini tanımlar. Dördüncü sütun aynı SKU’nun rapordaki hedef miktarıdır; önerilerdeki diğer nakiller eklenmez. Son iki sütun karışık ürün bulunan adreslerde doğru ürünün seçilmesini sağlar. Çıktı için tek depo ve satıcı seçilmelidir.

## Adres kuralları

- Başında `0` olan adresler KAT0; diğerleri Zemin kabul edilir. UR rafları (0UR dahil) Zemin istisnasıdır. Rapordaki Kat sütunu bu sınıflandırmayı değiştirmez.
- `0DZC1`–`0DZC4` ve `0DZC-BLK` palet adresidir.
- `0F1`–`0F7`, `0G1`–`0G7`, `0H1`–`0H7` raf gruplarıdır; UR grupları ayrıca tanınır.
- DZC numaraları rapordaki gerçek adreslerden okunur. 20/21 gibi kesin olmayan üst sınır veya fiziksel kapasite uydurulmaz.

## Birleştirme kuralları

- Aynı depo, SKU ve satıcı stokları birleştirilir; kat ve bölge farkı engel değildir.
- Kaynak miktarı hedefin başlangıç miktarından küçük olmalıdır. Eşit stoklar taşınmaz. Önce en yüksek stoklu hedef, sonra en küçük kaynaklar değerlendirilir. Eski 1–5 adet sınırı kaldırılmıştır.
- Tekrarlı satırlar adres/SKU/satıcı bazında toplanır. Çelişen alan/bölge bilgileri olan kayıtlar önerilmez.
- Satılabilir Depo Alanı kapsamındaki stoklar kullanılır; BPC, DT, Shopper ve satılabilir olmayan alanlar dışlanır.
- Kaynak adreste herhangi bir rezerve stok varsa nakil önerilmez. Aynı adres hem kaynak hem hedef olamaz; kaynak tekrar kullanılmaz.
- Aynı hedefe birden fazla kaynak aktarılabilir. Hedef miktarları analiz sırasıyla kümülatif hesaplanır. Kaynağın tüm stokları taşınmadıysa boşalan adres sayılmaz.
- Bu panel fiziksel kapasite verisi almaz. Öneri, hedefin fiziksel olarak yeterli olduğu anlamına gelmez; personel nakil öncesi kontrol etmelidir. Rapordan sonra yapılan hareketler bilinmez, yeni iş öncesi güncel rapor yüklenmelidir.
- Planlar sezgisel önerilerdir, küresel optimum garantisi veya depo sistemine otomatik nakil emri yoktur.

## Veri ve performans

Dosya okuma, analiz ve Excel üretimi tarayıcıdaki Web Worker içinde yapılır. Stok verisi sunucuya gönderilmez, sayfa yenilenince silinir. Önceki sürümün yerel adres/ayar kayıtları bu panelde kullanılmaz. Dosya limiti 100 MB, çalışma sayfası limiti 500.000 satır / 256 sütundur. SheetJS uygulamaya paketlenir. Gerçek raporlar ve test çıktıları Git'e eklenmez.

Gerekli başlıklar: `Mechant, DepoKod, DepoAd, Kat, BolgeGrubu, BolgeTipi, Bolge, AdresTipi, Adres, SiparisNo, MalzemeSKU, MalzemeAd, MalzemeKategori, MalzemeAltKategori, Miktar, RezerveMiktar`. Merchant yazımı da kabul edilir. Başlıklar ilk 30 satırda aranır. Eksik kimlik, negatif/geçersiz miktar ve stoktan büyük rezervasyon reddedilir. Excel sayısal hücrelerinin gerçek değeri kullanılır; belirsiz CSV binlik/ondalık ayracı tahmin edilmez. SKU sıfırları korunur; kaynakta önceden kaybolmuş sıfırlar geri getirilemez.

## Doğrulama

`npm run test:warehouse`, `npm run typecheck`, `npm run lint`, `npm run build`.

Testler kat/raf sınıflandırması, azdan çoğa yön, eşit stoklar, rezervasyon, kapasite, çok SKU, depo/satıcı ayrımı, dosya okuma/yazma, oturum güvenliği ve 100.000 satırı kapsar.

Adres grubu filtresi kaynak veya hedef adresle eşleşir; kat filtresi de her iki ucu kapsar. DZC-05 ve DZC-5 aynı gruptur, gerçek adres metni değiştirilmez. Grup seçenekleri yalnızca önerilerden değil, pozitif stok bulunan rapor adreslerinden gelir. Seçilen grubun rapordaki dolu adres ve stok toplamı gösterilir; uygun nakil bulunmaması stok bulunmadığı anlamına gelmez.

## Boş adresler sekmesi

Sağdaki Boş adresler sekmesi iki liste içerir. Düşük stok, adresin toplam pozitif stok adedine göre hesaplanır; başlangıç üst sınırı 5 adettir ve değiştirilebilir. Rezerve miktar ve SKU sayısı ayrıca gösterilir. Depo, kat, adres grubu ve adres araması iki listeyi de filtreler; Excel aynı filtreleri kullanır.

Boş adresler için DepoKod ve Adres sütunlarını içeren tam adres listesi gerekir. Aktif sütunu isteğe bağlıdır. Kullanıcı stok raporunun tüm alan ve satıcıları kapsadığını doğruladıktan sonra aktif adres listesinden pozitif stok bulunan adresler çıkarılır. Raporda hiç stok adresi olmayan depolar için boşluk sonucu üretilmez. Sonuç fiziksel boşluk garantisi değildir. Adres listesi sayfa belleğinde tutulur, yeni stok raporuyla sıfırlanır.

Raporda açıkça sıfır miktarla bulunan adresler, aynı depoda başka SKU/satıcıya ait pozitif stok yoksa tam adres listesi gerektirmeden gösterilir. Yinelenen sıfır satırlar tek adrese indirilir. Boş adres Excel çıktısı sayısal 0 stok adedini ve tespit yöntemini içerir. Raporda bulunmayan adresler için tam liste ve kapsam doğrulaması gereklidir.

## Tahmini boş adresler

Tam adres listesi olmadan, raporda gözlenen aynı depo ve adres önekinin son sayısal parçasındaki iç boşluklar aday olarak üretilir. Örneğin DZC-1-01 ile DZC-1-03 arasında DZC-1-02 önerilir. Kat, koridor veya raf seviyesi gibi önceki parçalar türetilmez, gözlenen sınırların dışına çıkılmaz. Bilinen stoklu veya sıfır stoklu numaralar aday olmaz. En fazla 10.000 aday üretilir ve sınıra ulaşıldığında eksik kapsam uyarısı gösterilir. Bu liste fiziksel adres envanteri değildir; gerçek stok Bilinmiyor olarak gösterilir. Tahmini boş adresler Excel'i aynı filtreler ve açık tahmin etiketiyle indirilir.

## DT takip

DT stok detay raporu ayrı yüklenir: BPC, HB SKU, Stok, Tarih, Firma, Depo, Stok Tipi zorunludur. DT00, DTARZ ve DTOPS önekleri izlenir; yalnızca pozitif fiziksel stok kullanılır. Sanal stok sayılmaz. Satırların tarih/durum ayrımı korunur. Excel tarih seri sayıları (1904 dahil) ve gün.ay.yıl / ISO tarihler desteklenir.

Tarih sütunu oluşturulma günü varsayılır; bu alan rapor günü ise gerçek SLA hesaplanamaz. Son zaman ertesi gün Türkiye saatiyle 15:00'dır; kullanıcı 03:00 seçebilir. Bugünün tarihiyle sıfırlama yapılmaz. Sayaç cihaz saatini kullanarak 30 saniyede güncellenir; eksik tarih belirsiz gösterilir. Yüklenen stoklar otomatik yenilenmez.

Kardeş adresler DT HB SKU ile ZLX MalzemeSKU üzerinden otomatik bulunur. ZLX depo/satıcı filtreleri isteğe bağlıdır. Aynı SKU'nun pozitif, aktif, satılabilir ve operasyon dışı adresleri listelenir. Filtre yokken tüm depo/satıcı eşleşmeleri kendi depo ve satıcı etiketleriyle listelenir; bunlar otomatik nakil talimatı değildir. Nakil öncesi DT ile aynı depo ve stok sahibine ait olduğu kontrol edilmelidir. Fiziksel kapasite bilinmediğinden bu sonuç kesin yerleştirme talimatı değildir. Tek kardeş adreste kapasite kontrolü ayrıca belirtilir. Süre ve adreslerin bulunduğu filtreli liste Excel'e indirilebilir. Tüm işleme yereldir, dış servise rapor gönderilmez.

DT tablosu ve Excel sırası: DT, SKU, Ürün adı, DT adedi, Kardeş Adresi 1, Kardeş adresi adeti 1, Kardeş Adresi 2, Kardeş adresi adeti 2… ve Kalan süre. Filtreli sonuçlarda en fazla kaç kardeş adres varsa o kadar sütun çifti açılır; daha az adresli satırların kalan hücreleri boş kalır. Adetler Excel'de sayısaldır. Kaynak, oluşturma tarihi, durum ve açıklama sütunları sade görünümden çıkarılmıştır. Birden fazla ZLX depo/satıcısı varsa yanlış stok sahibine nakli önlemek için adres çiftlerinin yanına depo/satıcı bilgisi eklenir. Adresler mevcut stok adedine göre büyükten küçüğe sıralıdır.

## Transfer hareketleri

Transfer raporu bağımsız sekmeden yüklenir; ZLX gerekmez. Gerekli başlıklar: Merchant, Depo_Adi, IslemTarihi, Saat, name, ProductSku, kaynak_adres_sepet, hedef_adres_sepet, Miktar, Kullanici. Dosya ayrıştırması Web Worker içinde yapılır, veriler sunucuya gönderilmez.

Çalışan, depo, satıcı, başlangıç/bitiş günü (dahil), SKU/ürün ve kaynak/hedef adres filtreleri hem özetlere hem ayrıntılara uygulanır. Kaynak/hedef alanları kısmi aramadır; DT00/DTARZ/DTOPS önekleriyle süzülebilir. Çalışan özetindeki İncele, ilgili kişiyi seçer. Günlük özet açılır bölümde bulunur. Her üç tablo ayrı Excel'e aktarılır; çıktı filtrelenmiş tüm satırları içerir, yalnızca sayfadaki 50 satırı değil.

Özet: rapor satırı, toplam taşınan adet, farklı SKU, işlem görülen gün ve farklı depo/kaynak/hedef sayısı. Benzersiz işlem kimliği olmadığı için aynı görünen satırlar korunur. Adet toplamı tekrar hareketleri de içerir; tekil ürün sayısı değildir. Çalışma süresi, görev zorluğu, mesafe ve kalite bilgisi bulunmadığından çalışanlara performans puanı verilmez. Raporun Tarih/Saat değerleri olduğu gibi kullanılır. Eksik kullanıcılar ayrı belirtilir. Yeni dosya eski analizi temizler, veriler sayfa belleğinde tutulur.

## Arayüz ve kaynak kullanımı

Sekmeler ilk ziyaretlerinde başlatılır; yüklenen raporlar sekmeler arasında geçerken korunur. DT sayacı yalnızca DT sekmesi ve tarayıcı görünürken güncellenir. Transfer aramaları yazı girişini engellememek için ertelenmiş filtre değerleri kullanır. Tablolarda 25/50/100 satır seçimi, ilk/son sayfa kontrolleri, sıralama erişilebilirliği ve kaydırma sırasında sabit başlıklar bulunur. Excel çıktısı sayfa boyutundan bağımsızdır.
