# HTML + Firebase REST geçiş planı

## Hedef mimari
- Statik HTML, CSS ve tarayıcı JavaScript.
- Firebase Authentication REST API ile yönetici oturumu ve e-posta doğrulaması.
- Firebase Realtime Database REST API ile veri okuma/yazma.
- Node.js, npm, Cloud Functions ve Admin SDK istemci akışında kullanılmayacak.
- Yalnızca `rockjazz-onlinekayit` ayrı Firebase projesi hedeflenir.

## Eklenen temel
`online-kayit/firebase-rest.js`:
- E-posta/şifre ile oturum açma.
- E-posta doğrulama bağlantısı gönderme ve kullanıcı doğrulamasını yenileme.
- Kimlik belirtecini bellekte tutma ve süresi dolduğunda yenileme.
- Realtime Database GET, PUT, POST, PATCH ve DELETE.
- ETag / If-Match ile eşzamanlı değişikliklerde compare-and-set temeli.

Parola ve yenileme belirteci localStorage'a yazılmaz. Sayfa yenilendiğinde oturumun yeniden açılması gerekir.

## Güvenlik durumu — canlıya kapalı
`database.rules.json` bilerek tüm okuma/yazmaları reddetmeye devam eder. Bu nedenle REST modülü şu anda güvenli bir altyapı bileşenidir; başvuru formu veya yönetici paneli henüz REST üzerinden veri kaydetmez.

Yalnızca tarayıcıda yapılan doğrulama güvenlik sınırı değildir. Ücret, program süresi, onay durumu, slot uygunluğu ve rezervasyon süresi gibi kurallar veritabanı kurallarında da doğrulanmalıdır. Özellikle herkese açık başvuru gönderimi için anonim erişim açmak, genel yazma izni vermek anlamına gelmemelidir.

## REST'e geçirilmeden önce tamamlanması gerekenler
1. Veri şemasını başvuru, yenileme, tarife, uygun saat, rezervasyon, arşiv ve denetim kayıtları için ayrı yollarla sabitlemek.
2. Firebase Realtime Database Security Rules içinde doğrulanmış yönetici e-postasına dayalı yönetim izinlerini ve sınırlı başvuru oluşturma izinlerini tanımlamak.
3. Rezervasyonların çakışmasını ETag koşullu yazma ve yeniden kontrol ile test etmek; çakışma halinde ikinci kaydı reddetmek.
4. Tek kullanımlık yenileme bağlantısı ve 24 saatlik rezervasyon süresini istemci saatine güvenmeden tasarlamak. Yalnızca istemci saatiyle güvenli süre/tek kullanımlılık garantisi verilemez.
5. Veli formu ve yönetici panelindeki tüm Cloud Functions çağrılarını REST işlemlerine geçirmek; hiçbir çağrıyı sessizce devre dışı bırakmamak.
6. Ayrı Firebase projesinde otomatik testler ve elle uçtan uca testler tamamlanmadan gönderim/yönetim kapılarını açmamak.

## Mevcut sistemin korunması
- Üretim dalı `main` ve `ogrencitakipveyoklama` Firebase projesi değiştirilmez.
- Mevcut öğrenci kartı, ödeme geçmişi ve yoklama kayıtları taşınmaz, silinmez veya güncellenmez.
- Yeni başvurular onaylanana kadar mevcut öğrenci sistemine aktarılmaz.
- Bu geçiş dokümanı canlıya alma veya mevcut kayıtları test etme iddiası taşımaz.
