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
