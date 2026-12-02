# Güvenlik incelemesi — 2 Aralık 2026

Kapsam: yerel kaynak kodu, giriş API’si, oturum doğrulama, rehber dosyası okuma, tarayıcıda rapor işleme ve npm bağımlılık taraması. Canlı sisteme penetrasyon testi yapılmadı; Vercel hesabının/WAF kurallarının yapılandırması doğrulanmadı.

## Giderilen bulgular

- İlk npm audit: 23 bulgu (2 kritik, 10 yüksek, 10 orta, 1 düşük). Next.js ve eslint-config-next 16.5.0’a güncellendi; sürüm aralıkları içindeki diğer düzeltmeler npm audit fix ile uygulandı. İşlem sonunda npm 0 bilinen güvenlik açığı bildirdi. Npm veritabanı tüm paketleri ve bilinmeyen açıkları kapsamaz; SheetJS özel dağıtım URL’si de bu kapsamda değerlendirilmelidir.
- Giriş isteği önceden yalnız Content-Length başlığıyla sınırlandırılıyordu. Okunan gerçek veri artık 4096 bayt ile sınırlı; limit aşılınca okuma durduruluyor. Hatalı JSON istekleri de deneme sayacına dahil ediliyor. JSON dışı içerik reddediliyor.
- Rehber dosyası okuma yalnız bilinen yerel slug listesine izin veriyor; kullanıcı girdisinin dosya yoluna dönüşmesi sınırlandırıldı.
- X-Frame-Options DENY, CSP frame-ancestors none / object-src none / base-uri self, nosniff ve referrer policy eklendi; X-Powered-By kapatıldı. Bu CSP tam bir script-src/nonce politikası değildir.

## Kontrol edilen mevcut korumalar

Depo sayfası sunucuda imzalı ve süreli oturum kontrolünden geçiyor. Cookie HttpOnly, production ortamında Secure ve SameSite Strict. Giriş/çıkış işlemlerinde Origin kontrolü mevcut. Paylaşılan parola sabit süreli hash karşılaştırmasıyla kontrol ediliyor. Gerçek .env dosyaları git tarafından izlenmiyor. Raporlar sunucuya gönderilmiyor; tarayıcıda Worker üzerinde işleniyor. Kullanıcı hücreleri React metni olarak gösteriliyor, XLSX çıktısında formül olarak çalıştırılmıyor. MDX kaynağı yalnız repodaki güvenilir içerikten geliyor.

## Kalan sınırlar ve dağıtım notları

- Giriş deneme sayacı süreç belleğinde. Vercel’in farklı instance’ları arasında ortak değildir ve yeniden başlatmada sıfırlanır. Üretimde /api/warehouse/session için Vercel Firewall hız sınırı veya ortak depolu rate limiter gerekir. Bu hesap ayarı bu çalışmada değiştirilmedi.
- Paylaşılan depo şifresi kişi bazında yetkilendirme sağlamaz. Şifreyi bilen herkes bu oturumu kullanabilir.
- IndexedDB’deki raporlar bu cihazın tarayıcı profilinde kalır; çıkış işlemi raporları silmez. Aynı bilgisayar profilini paylaşan kişiler ve profil erişimi olan yazılımlar için ayrı gizlilik sınırı yoktur.
- XLSX dosya boyutu ve sayfa boyutu sınırları mevcut olsa da sıkıştırılmış kötü amaçlı bir dosya tarayıcıda yüksek bellek tüketebilir. Sunucu üzerinde yükleme/çalıştırma yapılmaz.
- Değişiklikler deploy edilene kadar canlı siteye uygulanmaz. Bu inceleme saldırıya karşı mutlak güvenlik garantisi değildir.

Kaynak: [Next.js bakımcılarının güvenlik duyuruları](https://github.com/vercel/next.js/security/advisories). Yerel başlangıç audit çıktısı .artifacts/security-before.json içinde (git dışında).
