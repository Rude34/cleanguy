# Güvenlik incelemesi — 2 Aralık 2026

Kapsam olarak rehber dosyası okuma, HTTP başlıkları ve npm bağımlılıkları incelendi.

## Giderilen bulgular

- İlk npm audit: 23 bulgu (2 kritik, 10 yüksek, 10 orta, 1 düşük). Next.js ve eslint-config-next 16.5.0’a güncellendi; sürüm aralıkları içindeki diğer düzeltmeler npm audit fix ile uygulandı. İşlem sonunda npm 0 bilinen güvenlik açığı bildirdi. Npm veritabanı tüm paketleri ve bilinmeyen açıkları kapsamaz; SheetJS özel dağıtım URL’si de bu kapsamda değerlendirilmelidir.
- Rehber dosyası okuma yalnız bilinen yerel slug listesine izin veriyor; kullanıcı girdisinin dosya yoluna dönüşmesi sınırlandırıldı.
- X-Frame-Options DENY, CSP frame-ancestors none / object-src none / base-uri self, nosniff ve referrer policy eklendi; X-Powered-By kapatıldı. Bu CSP tam bir script-src/nonce politikası değildir.

## Kalan sınırlar ve dağıtım notları

- Değişiklikler deploy edilene kadar canlı siteye uygulanmaz. Bu inceleme saldırıya karşı mutlak güvenlik garantisi değildir.

Kaynak: [Next.js bakımcılarının güvenlik duyuruları](https://github.com/vercel/next.js/security/advisories). Yerel başlangıç audit çıktısı .artifacts/security-before.json içinde (git dışında).
