# Forklift Vardiya Yönetimi

## Entegrasyon ve kurulum

Yeni sayfa `/warehouse-management/forklift`, API `/warehouse-management/api/forklift`. Rapor merkezi ve analiz başlığından erişilir. Mevcut BPC modülü bu repoda bulunmuyor; eski modüller geri getirilmedi. Stok, DT, transfer ekranlarının veri akışı korunur. Forklift kayıtları tarayıcı depolamasına değil PostgreSQL’e yazılır.

Environment değişkenleri:
- `DATABASE_URL`: Neon PostgreSQL bağlantısı. Yalnız sunucuda kullanılır; `NEXT_PUBLIC_` yapılmamalı. Neon için sertifika doğrulaması zorunlu.
- `WAREHOUSE_ACCESS_PASSWORD`: mevcut depo giriş şifresi, en az 12 karakter.
- `WAREHOUSE_SESSION_SECRET`: mevcut imza anahtarı, en az 32 karakter.

Production migration kullanıcı onayı olmadan uygulanmaz. Onay sonrası repository kökünde `npm run db:forklift` çalıştırılır; komut `.env.local` üzerinden bağlantıyı okur. Ardından build/deploy yapılır. Vercel Production ortamında aynı üç değişken tanımlanmalıdır. `/warehouse-management` üzerinden giriş yapıp Forklift vardiyaları bağlantısı açılır. Migration öncesinde modül bağlantı/migration mesajı gösterir, rapor ekranları çalışır.

`db/migrations/001_forklift.sql` yalnız 10 yeni `forklift_*` tablosunu ve indekslerini oluşturur. Mevcut tablo/rapor verisini silmez. Başlangıç verisi ayrı seed transaction içinde, personel tablosu boşsa oluşturulur. Tekrar çalıştırmak düzenlenmiş personel/haftaları değiştirmez. Seed: beş operatör, üç vardiya tipi, 23 Kasım ve 30 Kasım için yalnız bilinen gece atamaları, 7 Aralık için tam onaylı hafta. Eksik sabah/akşam geçmişi uydurulmaz. Takvim haftaları Pazartesi–Pazar.

## İş akışı

Genel Bakış, Haftalık Vardiya Listesi, İzin Yönetimi, Hafta Sonu Çalışma, Mesai Yönetimi, Personel Yönetimi, Vardiya Geçmişi, İstatistikler ve Ayarlar ekranları vardır. Her değişiklik gerekçesiyle sunucuda önizlenir, kullanıcı kaydetmeden veritabanına yazılmaz. Otomatik plan taslaktır; onay ayrı işlemdir. Onaylı hafta otomatik rotasyonla değişmez. Açık manuel düzeltme eski/yeni değerlerle loglanır; ilerideki taslaklar yeniden hesaplama gerekli olarak işaretlenir. Onaylı geçmişin hafta sonu ve izinleri otomatik işlemlerle değiştirilmez.

Rotasyon geçişi: gece → akşam; akşam ikilisi → sabah; sabah ikilisinden bir kişi gece, diğeri akşam. Gece adayları son bilinen gece haftası, toplam kayıtlı gece sayısı ve kararlı personel kimliğiyle sıralanır. Bilinmeyen geçmiş adaylara öncelik verir fakat 'hiç çalışmadı' sonucu çıkarmaz; kullanıcıya uyarı gösterir. Geleceğe yönelik birden çok taslak hesaplanırken önceki taslaklar geçici plan geçmişidir; gerçekleşmiş çalışma istatistiğine dahil edilmez. Beş haftalık döngü/52 haftalık adalet testlerle doğrulanır. Otomatik rotasyon beş kişilik çekirdek kadro içindir; pasifleşen veya değişen kadro önce manuel düzenlenir, eksik kişi uydurulmaz.

## İzin, hafta sonu ve mesai

İzin tarihi tüm gün sayılır. Hafta içi izin normal hafta içi çalışma gününü düşürür ve personel eksiği gösterilir. Açık hafta sonu/mesai atamasıyla çakışan izin reddedilir. Cumartesi/pazar önerileri mevcut manuel izinleri değiştirmez; önceki haftanın ters günü, o günün geçmiş toplamı ve kararlı sıralama kullanılır. Günlük izin hedefleri ayarlanabilir.

Hafta sonu önerisi mevcut atamaları korur. İzinler, hafta içi vardiyası, geçmiş hafta sonları, planlanan çalışma süresi, onaylı mesai ve minimum dinlenme dikkate alınır. Sınırlı geri izlemeli arama 12.000 denemede durur; eksik ihtiyaçlar ve arama sınırı açıkça gösterilir. Bulunan kısmi plan güvenlik kontrollerini geçmeden kaydedilmez. Gün başına vardiya minimumları ayarlanabilir.

Gece vardiyası yazılı tarihin 00:00–08:00 aralığıdır. Akşam 16:00’dan ertesi gün 00:00’a sürer. Bütün saatler Türkiye UTC+03:00 kabul edilir. Mesai bitişi başlangıçtan erken ise ertesi güne uzar; aynı başlangıç/bitiş reddedilir. Çakışma/dinlenme kontrolleri gerçek zaman aralıklarını karşılaştırır. Haftalık saat hesabında gece yarısı ve hafta sınırları bölünür. Mesai toplamları aylık/yıllık sınırda da bölünür.

Minimum dinlenme varsayılanı 11 saattir; bu işletme planlama varsayımıdır, mevzuat uygunluğu iddiası değildir. Haftalık çalışma limiti varsayılan kapalıdır. Mesai dağıtım algoritması zorlanmaz. Bekleyen ve onaylı mesai çakışma kontrolüne girer; istatistik yalnız onaylı mesaiyi toplar. Eski çakışmalar kontrollü şekilde düzeltilirken yeni çakışma üretilemez; onay için mevcut çakışmalar da temizlenmelidir.

## Güvenlik ve audit

Mevcut HttpOnly/Secure/SameSite oturum kullanılır. Cookie `/warehouse-management` kapsamındadır; yeni API bu kapsam içinde tutulur. GET ve POST yetkisiz isteği 401 ile reddeder. POST Origin, JSON türü ve 100 KB gerçek body sınırı kontrol eder. Bütün komutlar sunucuda doğrulanır; SQL parametrelidir. Kayıt işlemi transaction + ayar satırında FOR UPDATE kilidi ve revision kontrolüyle eşzamanlı eski önizlemeleri 409 ile reddeder. Audit ve veri aynı transaction içinde kaydedilir.

Mevcut auth paylaşılan parola olduğundan bireysel kullanıcı adı doğrulanamaz. Audit actor alanı doğrulanmış oturumun geri çevrilemez kısa parmak izidir; kişi bazlı kimlik yerine oturum kimliğidir. Ayrı kullanıcı hesapları istenirse auth altyapısı genişletilmelidir. UI son 100 audit kaydını gösterir; veritabanı tüm logları korur. SQL/bağlantı gizli bilgileri istemci hatalarına basılmaz.

## PNG / Excel

`lib/forklift/report.ts` aynı kayıtları ortak belge modeline dönüştürür. `png.ts` bunu canvas ile 1800 px genişlikte, satır sayısına göre büyüyen PNG’ye çizer. Beyaz zemin, lacivert saatler, gri başlıklar, koyu kenarlık ve sarı not alanı kullanır; ikon/emoji/AI görseli yoktur. Metinler ve uzun notlar satırlara bölünür. Mesai varsa durumuyla gösterilir. Boş hafta sonu 'Planlanmadı', eksik tarihsel bilgi 'Geçmiş bilinmiyor' olarak gösterilir. Taslak/onay durumu ve gece takvim kuralı çıktıda bulunur. PNG önizleme/indirme ve tarayıcı destekliyorsa dosya paylaşımı vardır. Excel aynı belge modelinden sayısal/dizgesel hücrelerle üretilir. Çıktı yalnız kaydedilmiş durumu kullanır.

## Doğrulama

- `npm run test:forklift`: 14 Aralık beklenen sonuç, 52 haftalık simülasyon, kayan beş haftalık eşitlik, taslak projeksiyonu, eksik geçmiş, pasif/yetersiz kadro, manuel değişiklik, onaylı plan, izin/çalışma, dinlenme ve saat sınırları; PostgreSQL FK/unique, idempotent seed, revision ve audit; gerçek PNG ve Excel testleri.
- PostgreSQL entegrasyon testleri geçici bellek içi PGlite veritabanında çalışır; production verisini kullanmaz.
- `npm run test:warehouse`, `npm run lint`, `npm run typecheck`, `npm run build` ile mevcut modüller de kontrol edilir.

2026-12-04: production bağlantısı yalnız READ ONLY transaction ile doğrulandı (7 mevcut tablo, 0 forklift tablosu). Migration ve seed üretimde uygulanmadı; kullanıcı onayı bekleniyor. Migration sonrası gerçek Neon’da oturum açma → taslak önizleme → kaydetme → onay → PNG/Excel akışı ayrıca doğrulanmalıdır.


Son kontrol: 14 forklift testi ve 41 mevcut depo testi geçti. Type-check ve lint başarılı (yalnız önceki QR ve yerel artifact uyarıları var). Windows ortamındaki Turbopack junction/loopback kısıtı nedeniyle son production build `npm run build -- --webpack` ile doğrulandı. Eski arama sayfası Next.js 16 async searchParams tipine uyarlandı. Yerel gerçek HTTP kontrolü: oturumsuz API 401, sayfa yönlendirmesi 307, yabancı Origin 403, yanlış içerik türü 415, fazla büyük istek 413, geçerli oturumla sayfa 200. Bu kontroller veritabanına yazmadı.
