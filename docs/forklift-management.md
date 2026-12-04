# Forklift vardiyaları

`/warehouse-management/forklift` tek haftalık düzenleme ekranıdır. Hafta seçilir, her personelin vardiyası belirlenir ve izin günleri işaretlenir. Tek Kaydet işlemi vardiyaları, izinleri ve izin dışındaki hafta sonu çalışmalarını atomik olarak PostgreSQL'e yazar. Değişiklik nedeni, önizleme, onay adımı ve log ekranı yoktur. Hızlı kaydet yeni audit kaydı üretmez; mevcut geçmiş kayıtları silinmez ve ekran açılırken yüklenmez.

Hafta Pazartesi–Pazar; vardiyalar 08:00–16:00, 16:00–00:00 ve 00:00–08:00'dır. Gece vardiyası yazılı tarihin 00:00'ında başlar. İşaretli günler izindir. Sabah/akşam en fazla iki, gece en fazla bir kişi atanır. Çakışma ve mevcut dinlenme kuralları sunucuda doğrulanır. Kaydedilmemiş değişiklik varken hafta geçişi kapalıdır; Kaydet veya Vazgeç kullanılabilir.

Personel tablosu boşsa bilinen beş operatör ekranda gösterilir; yalnız kullanıcı Kaydet'e bastığında personeller ve seçilen hafta oluşturulur. Geçmiş haftalar kendiliğinden eklenmez. Diğer haftalar ve pasif personelin izinleri korunur.

## Veritabanı ve güvenlik

Sunucuda DATABASE_URL, WAREHOUSE_ACCESS_PASSWORD ve WAREHOUSE_SESSION_SECRET gerekir. Mevcut oturum, Origin, JSON boyutu, parametreli SQL, transaction ve revision kontrolleri korunur. Eşzamanlı değişiklikte eski sürümün kaydı reddedilir.

Production'da `db/migrations/001_forklift.sql` kullanıcı onayıyla uygulandı. BPC tabloları ve verileri korundu. Bu sadeleştirme yeni migration gerektirmez; production verisine yazılmadı. `npm run db:forklift` migration yanında başlangıç verisi de ekleyebildiğinden yalnız şema kurulumu için kullanılmamalıdır.

Eski gelişmiş planlama ve rapor yardımcıları geriye uyumluluk için kodda bulunur; sade ekranda gösterilmez.

## Kontroller

`npm run test:forklift`, `npm run typecheck`, ilgili dosyalarda ESLint ve `npm run build -- --webpack`. Veritabanı testleri geçici PGlite üzerinde çalışır, production'a yazmaz.
