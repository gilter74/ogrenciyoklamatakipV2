# RockJazz Online Kayıt Merkezi — Teknik Hazırlık

## Amaç
Mevcut öğrenci takip uygulamasının günlük çalışmasını değiştirmeden, veliler için ayrı bir online ön kayıt ve kayıt yenileme alanı geliştirmek.

## Mevcut uygulamadan doğrulananlar
- Uygulama GitHub Pages üzerinde yayımlanıyor; ana uygulama `index.html` içinde.
- Firebase JavaScript SDK 8.10.1 ve Firebase Realtime Database kullanılıyor.
- Mevcut Firebase projesi: `ogrencitakipveyoklama`.
- Kaynakta Authentication istemci entegrasyonu görünmüyor.
- Kaynakta kullanılan veri kökleri arasında `students`, `payments`, `attendance`, `settings`, `studentCardArchive`, `prospects`, `surprises`, `resources` ve diğer işletme kayıtları bulunuyor.
- Mevcut Realtime Database kuralları ekran görüntüsünde herkese okuma ve yazma izni veriyor. Bu durum ciddi güvenlik riski oluşturuyor.

## Koruma sınırları
1. `main` dalı ve mevcut GitHub Pages adresi bu geliştirme kapsamında değiştirilmez.
2. Mevcut Firebase projesindeki veri, kurallar veya kayıtlar bu geliştirme sırasında değiştirilmez.
3. Online kayıt modülü ayrı Firebase projesinde geliştirilir ve test edilir.
4. Mevcut uygulamaya otomatik veri aktarımı ilk sürümde yapılmaz.
5. Yeni başvurular yönetici tarafından kontrol edilir; onaylanan kayıtlar mevcut sisteme manuel aktarılır.
6. Yenileme başvuruları mevcut öğrenci kartını doğrudan değiştirmez. Yönetici onayından sonra aktarım yapılır.
7. Canlı entegrasyon ancak ayrıca yedek, test ve açık kullanıcı onayı sonrasında değerlendirilir.

## Önerilen ilk sürüm
- Ayrı bir veli portalı: Yeni Öğrenci Kaydı ve Kayıt Yenileme.
- Yeni kayıtlar için bekleyen başvuru kaydı; öğrenci kartı otomatik oluşturulmaz.
- Yenileme için tek kullanımlık, tahmin edilemez ve süreli davet bağlantısı.
- Veli yalnızca kendi başvuru/davet kaydına erişebilir.
- Yönetici incelemesi ve durum takibi.
- Gün/saat rezervasyonları için atomik işlem ve 24 saatlik süre; yönetici onayı bekleyen başvurular korunur.
- İmza, kabul edilen koşul sürümü ve zaman damgası.
- PDF/WhatsApp/e-posta gönderimi ilk sürümde manuel paylaşım veya güvenilir entegrasyonla; gönderim sonucu kaydedilir.

## Güvenlik tasarımı
- Yeni Firebase projesinde Authentication ve kapalı varsayılan Realtime Database Security Rules.
- Yönetici işlemleri güvenilir sunucu tarafı ortamda veya doğrulanmış yönetici kimliğiyle yapılır.
- İstemciye yönetici ayrıcalığı veya Admin SDK anahtarı verilmez.
- Veli erişimi yalnızca kendi kaydına özel, süreli ve iptal edilebilir yetkiyle sınırlandırılır.
- Başvuru, onay, değişiklik ve belge gönderim işlemleri denetim kaydına yazılır.
- Kişisel veriler ve imza görüntüleri herkese açık depolama alanına konulmaz.

## Canlıya geçiş ön koşulları
- Ayrı Firebase projesi oluşturulması.
- Yönetici hesabı ve kimlik doğrulama yönteminin belirlenmesi.
- Realtime Database kurallarının kapalı varsayılan olarak test edilmesi.
- Yetkisiz erişim, eşzamanlı rezervasyon, 24 saat zaman aşımı, başvuru taslağı, yenileme, PDF ve mobil cihaz testleri.
- Mevcut sistemle hiçbir canlı bağlantı kurulmadan uçtan uca kabul testi.
- Kullanıcının ayrıca verdiği canlıya alma onayı.

## Açık kalan teknik işler
- Firebase projesi kullanıcı hesabında oluşturulmalı; bu oturumda Firebase Console yönetim yetkisi bulunmuyor.
- Kullanıcının mevcut veritabanı için Firebase Console üzerinden dışa aktarma/yedek alması gerekiyor. Mevcut veritabanının yedeği henüz alınmış değildir.
- Yeni projenin URL ve web yapılandırması, proje oluşturulduktan sonra güvenli biçimde eklenmeli.
