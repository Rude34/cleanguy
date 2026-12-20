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

Dosya okuma, analiz ve Excel üretimi tarayıcıdaki Web Worker içinde yapılır. Dosyalar tarayıcıda saklanır. Yeni bir ZLX yüklendiğinde ZLX sonuçları PostgreSQL üzerinde saklanır. Önceki sürümün yerel adres/ayar kayıtları bu panelde kullanılmaz. Dosya limiti 100 MB, çalışma sayfası limiti 500.000 satır / 256 sütundur. SheetJS uygulamaya paketlenir. Gerçek raporlar ve test çıktıları Git'e eklenmez.

Gerekli başlıklar: `Mechant, DepoKod, DepoAd, Kat, BolgeGrubu, BolgeTipi, Bolge, AdresTipi, Adres, SiparisNo, MalzemeSKU, MalzemeAd, MalzemeKategori, MalzemeAltKategori, Miktar, RezerveMiktar`. Merchant yazımı da kabul edilir. Başlıklar ilk 30 satırda aranır. Eksik kimlik, negatif/geçersiz miktar ve stoktan büyük rezervasyon reddedilir. Excel sayısal hücrelerinin gerçek değeri kullanılır; belirsiz CSV binlik/ondalık ayracı tahmin edilmez. SKU sıfırları korunur; kaynakta önceden kaybolmuş sıfırlar geri getirilemez.

## Doğrulama

`npm run test:warehouse`, `npm run typecheck`, `npm run lint`, `npm run build`.

Testler kat/raf sınıflandırması, azdan çoğa yön, eşit stoklar, rezervasyon, kapasite, çok SKU, depo/satıcı ayrımı, dosya okuma/yazma, oturum güvenliği ve 100.000 satırı kapsar.

Adres grubu filtresi kaynak veya hedef adresle eşleşir; kat filtresi de her iki ucu kapsar. DZC-05 ve DZC-5 aynı gruptur, gerçek adres metni değiştirilmez. Grup seçenekleri yalnızca önerilerden değil, pozitif stok bulunan rapor adreslerinden gelir. Seçilen grubun rapordaki dolu adres ve stok toplamı gösterilir; uygun nakil bulunmaması stok bulunmadığı anlamına gelmez.

## Boş adresler sekmesi

Sağdaki Boş adresler sekmesi iki liste içerir. Düşük stok, adresin toplam pozitif stok adedine göre hesaplanır; başlangıç üst sınırı 5 adettir ve değiştirilebilir. Rezerve miktar ve SKU sayısı ayrıca gösterilir. Depo, kat, adres grubu ve adres araması iki listeyi de filtreler; Excel aynı filtreleri kullanır.

Boş adresler için DepoKod ve Adres sütunlarını içeren tam adres listesi gerekir. Aktif sütunu isteğe bağlıdır. Kullanıcı stok raporunun tüm alan ve satıcıları kapsadığını doğruladıktan sonra aktif adres listesinden pozitif stok bulunan adresler çıkarılır. Raporda hiç stok adresi olmayan depolar için boşluk sonucu üretilmez. Sonuç fiziksel boşluk garantisi değildir. Adres listesi sayfa belleğinde tutulur, yeni stok raporuyla sıfırlanır.

Raporda açıkça sıfır miktarla bulunan adresler, aynı depoda başka SKU/satıcıya ait pozitif stok yoksa tam adres listesi gerektirmeden gösterilir. Yinelenen sıfır satırlar tek adrese indirilir. Boş adres Excel çıktısı sayısal 0 stok adedini ve tespit yöntemini içerir. Raporda bulunmayan adresler için tam liste ve kapsam doğrulaması gereklidir.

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


## Gerçek adres planı

Numara aralığından tahmini adres üretimi kaldırıldı. Boş adresler sekmesinde Düzce Depo - Kat Bazlı Stok Kontrol.xlsx doğrudan yüklenebilir. Adres_Plani otomatik seçilir; diğer sekmelerdeki geçmiş Bos_Adresler, doluluk ve satış sonuçları güncel veri olarak alınmaz. Plan DepoKod içermediğinden tek depolu ZLX'e bağlanır; çok depolu raporda depo seçilmelidir. Adres, Kat, RotaSira ve IkmalKaynagi zorunludur. Zone, AdresSinifi ve Kaynak korunur. Nokta/tire farkı normalize edilir; numaralardan yeni adres üretilmez. Çelişen plan tekrarları reddedilir.

Kapsam doğrulandıktan sonra pozitif stoklu adresler aktif plandan çıkarılır. Liste rota sırasındadır; Excel'de rota, adres sınıfı ve ikmal/toplama ayrımı bulunur. Planlı adres ve plan dışında kalan stoklu adres sayıları gösterilir. Tam plan yüklüyken plan dışındaki sıfır stok satırları da boş adres listesine girmez. Plan ve ZLX raporları kullanıcı tarafından güncel tutulmalıdır. Yeni stok raporu önceki adres yüklemesini sıfırlar.


## Günlük kullanım: yalnızca ZLX

Kullanıcının sağladığı Adres_Plani sekmesinden 8.047 gerçek Düzce adresi uygulamaya kaydedildi. Plan yalnızca DepoKod 8107 için otomatik kullanılır. Giriş doğrulanınca sunucu sayfasından istemciye aktarılır; public klasöründe sunulmaz. Günlük işlemde tam kapsamlı ZLX yüklemek yeterlidir; numara tahmini yapılmaz. Başka depolara bu plan uygulanmaz. Adres planını değiştir bölümü isteğe bağlıdır. Mevcut planın fiziksel düzenle eşleşmesi ve ZLX'in bütün depo alanlarını/satıcıları kapsaması gerekir. Plan güncelliği stok raporundan öğrenilemez. Gönderilen Excel'in diğer sekmeleri, SKU/satış/çalışan verileri uygulamaya gömülmemiştir.

## Raf / palet birleştirme

Birleştirme türü Tümü, Raf → Raf, Palet → Palet, Raf ↔ Palet, yalnız Raf → Palet veya yalnız Palet → Raf olarak seçilebilir. 0F, 0G, 0H, UR ile başlayan adresler raf; diğerleri palet kabul edilir. Operasyon alanları için mevcut dışlama kuralları korunur. Seçim, tamamlanmış önerileri gizlemek yerine analiz motorunda kaynak-hedef uyumunu belirler; örneğin en büyük stok palet olsa da raf modunda raf hedefi yeniden seçilir. Kaynak miktarı hedefin başlangıç stokundan küçük olmalıdır; rezervasyon ve kapasite kuralları değişmez. Excel'e filtrelenmiş öneriler ve kaynak/hedef türleri yazılır. Yeniden analiz sürerken indirme kapalıdır.

## Kat kapsamı

Birleştirme önerileri Tümü, Aynı kat içinde, Katlar arası (KAT0 ↔ Zemin), yalnız KAT0 → Zemin ve yalnız Zemin → KAT0 olarak yeniden hesaplanabilir. Sadece her iki katta ortak SKU ve aynı stok sahibi bulunan uygun kaynak/hedef çiftleri önerilir. Kat kapsamı raf/palet moduyla birlikte uygulanır; azdan çoğa, rezervasyon ve kapasite kuralları korunur. Kaynak/hedef katları Excel çıktısına da eklenir, dosya adı kat kapsamını içerir. Her kapsam alternatif bir nakil planıdır; farklı kapsamların çıktıları üst üste uygulanmamalı, yapılan nakiller sonrası yeni ZLX kullanılmalıdır.

## Başlangıç ekranı ve kalıcı raporlar

Giriş sonrası rapor seçim ekranı açılır. Dosya içeriğinden ZLX/DT/transfer türü ve çalışma sayfası tanınır, ilgili parser ile doğrulanır ve IndexedDB'ye kaydedilir. Sonra ilgili sekme açılır. Her tür için yalnız son rapor tutulur; yeni rapor aynı türün öncekinin yerini tek işlemde alır. Tanınmayan, bozuk, birden fazla rapor içeren veya kaydedilemeyen dosya önceki kaydı değiştirmez. Sekme içinde rapor yükleme alanı yoktur; Raporlar / Yeni dosya yükle düğmesi başlangıca döner.

Tarayıcı yeniden açıldığında kayıtlı raporlar başlangıçta listelenir ve kullanıcı seçimiyle işlenir. DT sekmesi için varsa kayıtlı ZLX de yüklenir. Rapor türleri birbirinin üzerine yazılmaz. Kayıtlar cihaz/tarayıcı profiline özeldir, sunucuya gönderilmez; site verilerini temizlemek veya tarayıcı depolamasının silinmesi kayıtları kaldırır. Gösterilen kayıt zamanı dosyanın rapor tarihi değildir. Önceki bellekte tutma açıklamaları yalnız analiz sonuçları için geçerlidir; artık giriş dosyaları kalıcıdır. Depo ekranından çıkmak veya oturumu kapatmak kayıtlı dosyaları silmez.

## Yeni yükleme ekranı

Açık lavanta zemin ve beyaz kart düzeni; klavyeyle kullanılabilir sürükle-bırak / dosya seçme alanı, seçilen dosya adı-boyutu, kaldırma ve ayrı yükleme düğmesi bulunur. Dosya seçmek tek başına yükleme başlatmaz. İşlem aşamaları gerçek durum metinleriyle gösterilir; sahte yüzde kullanılmaz. Kayıtlı üç rapor türü ayrı kartlarda sunulur. Mobil ekranda kartlar tek sütuna iner ve azaltılmış hareket tercihi desteklenir.

Boş/yanlış formatlı/100 MB üstü dosya ve üçten fazla dosya seçimi reddedilir, geçersiz seçim önceki bekleyen dosyayı temizler. Çift yükleme engellenir, worker başlatma hatası yakalanır, sayfa kapanınca worker sonlandırılır. Alan dışına bırakılan dosya tarayıcıyı dosyaya yönlendirmez. Görsel tasarımın tarayıcı doğrulaması, yerel sunucu başlatma onay incelemesindeki kullanım limiti nedeniyle bu tur tamamlanamadı.


## Çoklu rapor ve analiz görünümü

ZLX, DT stok detay ve transfer raporları aynı seçimde veya sürükle-bırak işlemiyle yüklenebilir (en fazla üç dosya, dosya başına 100 MB). Her dosya sırayla worker üzerinde tanınır. Aynı türden iki dosya reddedilir; bütün dosyalar doğrulanınca tek IndexedDB transaction ile kaydedilir. Herhangi bir dosya veya kayıt hatasında eski raporlar korunur. ZLX seçildiyse birleştirme, aksi durumda ilk seçilen raporun ekranı açılır; diğer raporlara sekmelerden erişilir.

Analiz ekranı tek üst menü, kompakt rapor göstergeleri, ikonlu sekmeler, lavanta/beyaz tema ve metrik kartları kullanır. Uzun açıklamalar açılır bilgi alanlarına taşındı. Birleştirme ekranında depo/satıcı filtreleri ve tablo sütunları kaldırıldı; analiz motorundaki stok sahibi ayrımı korunur. Farklı stok sahipleri içeren Excel çıktısına karışıklığı önlemek için depo/satıcı sütunları eklenir.


## Sadeleştirilmiş analiz panelleri

Transfer ekranında depo/satıcı seçimleri ve döküm/Excel sütunları kaldırıldı; rapordaki hareketler çalışan, tarih, ürün ve adres filtreleriyle incelenir. Boş adreslerde kullanıcıya adres planı değiştirme alanı sunulmaz, kayıtlı gerçek plan kullanılır. Boş adresler ve düşük stok ayrı sekmelerdedir; filtreler korunur, düşük stok sınırı yalnız ilgili sekmede görünür ve her sekme kendi Excel çıktısını indirir.

DT takibindeki dört özet kartı toplam nakillenecek ürün adedi ile DT00, DTARZ ve DTOPS ürün adetlerini gösterir. Her kartta benzersiz DT sayısı ayrıca verilir. Kartlar tablodaki filtrelenmiş fiziksel stok satırlarından hesaplanır; aynı DT'nin farklı SKU satırları DT sayısını artırmaz.


## DT sadeleştirme, eklemeli yükleme ve çalışan detayı

DT takibindeki firma/depo seçimleri kaldırıldı; son süre ertesi gün Türkiye saatiyle 15:00 olarak sabittir. Depo logosu /warehouse-management adresine gider. Dosya seçimleri mevcut kuyruğa eklenir, aynı dosyanın tekrar bırakılması çoğaltmaz; üç dosya sınırı aşılırsa önceki kuyruk korunur.

Transfer çalışan özetindeki İncele düğmesi filtreleri değiştirmeden çalışan detayını açar. Detayda adet/satır/SKU/aktif gün kartları, günlük adet grafiği, nakil rotaları, hareket dökümü ve çalışana özel Excel çıktısı yer alır. Mevcut tarih/adres/ürün filtreleri detaya da uygulanır. Gösterilen miktarlar iş hacmidir, mesafe/çalışma süresi olmadan verimlilik puanı hesaplanmaz.


## Nakil ekibi raporu

Transfer hareketleriyle aynı ayrıştırılmış raporu kullanan ayrı bir üst sekmedir; ikinci kez dosya yüklemek veya ayrıştırmak gerekmez. Günlük, Pazartesi–Pazar haftalık ve özel tarih aralığı seçilebilir. İlk görünüm rapordaki son günün haftasıdır. Çoklu çalışan seçimi, SKU/ürün araması ve nakil türü filtresi bütün detaylara ve Excel'e uygulanır.

DTARZ → kayıtlı depolama adresi iade, DTOPS → kayıtlı depolama adresi Alt-Kat-Sum, diğer DT → kayıtlı depolama adresi mal kabul olarak sınıflandırılır. Plandaki iki farklı depolama adresi arasındaki hareket depo içi taşımadır. Nokta/tire ve büyük/küçük harf farklılıkları normalize edilir. Operasyon hedefleri, aynı adres ve bilinmeyen adresler Diğer / kontrol gerekli sınıfında kalır. Varsayılan toplam yalnız dört nakil türünü kapsar; diğer hareketler ayrıca seçilebilir. Nakil türü kartları dönem/ekip/ürün kapsamının dağılımını gösterir; üst özet ve detay tabloları seçili türe göre güncellenir.

Yönetici Excel'i altı sayfadan oluşur: Yönetici Özeti (kaynak, dönem, filtreler ve kapsam notları), Nakil Türleri, Günlük Özet, Çalışanlar, Ürünler, Hareketler. Sayısal değerler sayısal hücrelerdir. Tarih ve saat hareket dökümünde korunur. Raporda bulunmayan günler için sıfır işlem veya tam hafta kapsamı varsayılmaz. Dosyalar arası tarihsel birleştirme yapılmaz; tüm haftayı içeren rapor yüklenmelidir. Çalışan detayındaki nakil rotaları artık her hareketi kendi tarih/saat/SKU bilgisiyle gösterir; farklı zamanlardaki hareketler birleştirilmez.

Gerçek 9–15 Kasım transfer örneği kontrolü: 55.847 satır ve 399.438 hareket adedi korunur. Kayıtlı planla sınıflandırmada mal kabul 220.311, iade 2.335, Alt-Kat-Sum 3.065, depo içi 15.146, diğer 158.581 adet bulunur. Dört nakil türünün toplamı 240.857 adettir. Bunlar raporun tüm çalışanlarına aittir; ekibin gerçek kapsamı çalışan filtresiyle belirlenir.


## Nakil / forklift ve vardiya karşılaştırması

Nakil ekibi raporundaki çalışan seçimi artık her kişiyi Nakil ekibi, Forklift veya Atanmamış olarak ayırır. Bir kişi tek role atanır; atamalar aynı tarayıcıda localStorage ile saklanır ve yeni raporlarda aynı çalışan adıyla eşleşir. Atanmamış kayıtlar kaybolmaz, ayrı grupta gösterilir. Bu atamalar raporun tamamına uygulanır; kişinin günlere göre rol değişimi otomatik çıkarılmaz.

Vardiyalar rapordaki yerel saate göre [00:00,08:00), [08:00,16:00), [16:00,24:00) şeklindedir. Gece 00:00–08:00 kaydın takvim günündedir; önceki güne kaydırılmaz. Nakil ekibinin gece hareketi varsa silinmez, kontrol notuyla gösterilir. Ekip karşılaştırması seçili dönem/ürün/tür/vardiya için tüm ekipleri yan yana verir. Detay ekip filtresi ürün, çalışan ve hareket dökümlerine uygulanır; karşılaştırma tablolarında iki ekip korunur.

DT sayısı yalnız adrese içeri nakil olarak sınıflandırılmış hareketlerin kaynak DT kimliklerinin (depo ve stok sahibiyle birlikte) benzersiz sayısıdır. Aynı DT bir ekibin dönem toplamında bir kez sayılır, fakat farklı ekip/vardiya/günlerde işlem gördüyse her grubun kendi sayımında bulunabilir; DT sayıları toplanamaz. Bu rapor DT'nin tamamen boşaltıldığını kanıtlamaz. Ürün adetleri hareket hacmi olarak toplanır. Yönetici Excel'ine Ekip Günlük ve Ekip Vardiya sayfaları, ekip atamaları ve sayım notları eklenmiştir; hareket sayfasında ekip ve vardiya da yer alır.

## Nakil ekibi

1. Sunucuda Neon bağlantısını DATABASE_URL ile tanımlayın. Mevcut yönetici giriş ayarlarını koruyun. İlgili veritabanında migrations/nakil.sql dosyasını bir kez uygulayın. Uygulama açılışta tablo oluşturmaz.
2. Rapor merkezinde Nakil ekibi → Personel hesapları bölümünden ad, kullanıcı adı ve benzersiz şifre belirleyin. Kullanıcı adı 3–40 karakterden oluşur ve İngilizce harf, rakam, nokta, alt çizgi veya tire içerebilir. Şifre 12–128 karakterdir. Personel /nakil üzerinden giriş yapar. Yeni giriş, şifre yenileme veya hesabı kapatma önceki oturumu iptal eder. Oturum süresi 8 saattir.
3. Tam Düzce ZLX raporunu yükleyin. Başarılı yükleme sonrasında sonuçlar otomatik paylaşılır. Arama ve görünüm filtreleri paylaşımı sınırlamaz. Boş adresler, aktif adreslerin stok toplamları ve önerilerin kaynak, hedef, adet, SKU ve ürün adı paylaşılır. Excel dosyası cihazda kalır. Eksik bir ZLX yanlış boş adres gösterebilir. Adresler → Düşük stok ekranında üst sınır varsayılan olarak 5 adettir. Girilen sınır dahildir. Sıfır stok yalnızca Boş adresler sekmesinde gösterilir.
4. Kayıtlı raporları açmak veya diğer rapor türlerini yüklemek paylaşımı tetiklemez. Son paylaşım öncekini değiştirir. Telefonda listeyi tekrar açın veya yenileyin. Birleştirme filtresi kaynak kat ve lokasyonu esas alır. Listeler stok hareketi yapmaz.
5. Nakil iletişim ortak panodur. Sorumlular yönetim ekranından yazar. Notlar hesap bazında saklanır. Mesaj ve not tarihleri Türkiye saatine göre gösterilir.

Yerel testler için npm run test:warehouse komutunu çalıştırın. Nakil testleri geçici PGlite kullanır.

### Özel mesajlar ve birleştirme filtreleri

Mevcut nakil tablolarının bulunduğu veritabanında migrations/nakil-direct.sql dosyasını bir kez uygulayın. Yeni kurulumlarda önce migrations/nakil.sql çalıştırılır. Okunmamış mesaj sayacı için güncellenen migrations/nakil-direct.sql dosyasını mevcut kurulumlarda da bir kez çalıştırın. Önceki mesajlar okundu kabul edilir. Ana menüde sağ alttaki konuşma düğmesi özel sohbetleri açar. Mesajlar alıcının ekranında göründüğünde okundu sayılır. Ana menüde sayaç 30 saniyede, kişi listesi 15 saniyede ve açık sohbet 8 saniyede bir yenilenir. Arka planda yenileme durur. Nakil iletişim yalnızca ortak ekip panosudur. Personelin kendi arasındaki sohbetleri yalnızca iki taraf görür. Nakil sorumlusu ortak yönetici hesabıdır. Bu hesapla yapılan yazışmalara aynı hesabı kullanan tüm yöneticiler erişebilir. Gönderen mesajını sildiğinde tüm katılımcıların listesinden kaldırılır.

Tüm taşıma yönlerinin ayrı hesaplanması için güncellemeden sonra tam ZLX dosyasını yeniden yükleyin. Önceki paylaşımlarda yalnızca hazır öneriler süzülür. Yön seçenekleri alternatif planlardır. Bir plan uygulandıktan sonra güncel raporla devam edin. Kaynak adet aralığı ilgili SKU miktarını iki sınır dahil filtreler. En çok alanına 100 girip en az alanını boş bırakmak 100 ve altını gösterir. Yönetici panelinde Excel çıktısı da bu filtreleri izler.

### Nakil tamamlama

Mevcut nakil tablolarının bulunduğu veritabanında migrations/nakil-completions.sql dosyasını bir kez çalıştırın. Personel panelinde Yapıldı düğmesi yalnızca ekip durumunu kaydeder. Stok miktarlarını değiştirmez. Tamamlayan personel kendi işlemini geri alabilir. Aynı ZLX yüklemesinde aynı kaynak adres, SKU ve adet için tek kayıt tutulur. Farklı hedef seçeneklerinde de gerçekleşen hedef gösterilir. Kayıtlı raporu yeniden açmak durumu korur. Yeni yükleme ayrı bir liste başlatır.

Birleştirme listesi açıldığında veya kullanıcı Yenile düğmesine dokunduğunda öneriler ve tamamlanma durumları birlikte alınır. Arka planda liste sorgusu yapılmaz. Yapıldı ve Geri al işlemleri kendi sonucunu hemen gösterir.
