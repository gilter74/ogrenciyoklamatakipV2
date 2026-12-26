# RockJazz Online Kayıt Merkezi — Firebase Kurulum Planı

Firebase projesi: rockjazz-onlinekayit  
Realtime Database URL: https://rockjazz-onlinekayit-default-rtdb.europe-west1.firebasedatabase.app  
Bölge: europe-west1  
Authentication: Email/Password etkin (önceki kurulum bilgisinden)  
Realtime Database kuralları: .read=false, .write=false (önceki kurulum bilgisinden)

## Güvenlik yaklaşımı

- Mevcut öğrenci takip projesi bu uygulamaya bağlanmaz.
- Realtime Database kuralları herkese kapalı kalır.
- Veli başvurusu yalnızca App Check korumalı Cloud Function üzerinden gönderilir.
- Yönetici fonksiyonları Firebase Authentication kimliği ve admin=true custom claim gerektirir.
- Admin SDK yalnızca Cloud Functions çalışma ortamında kullanılır; tarayıcıya özel anahtar konmaz.
- Orijinal veli metni korunur; Türkçe çeviri ayrı alanda saklanır.
- Çeviri sağlayıcısı henüz entegre değildir.

## Depodaki dosyalar

- firebase.json: Database Rules ve Functions dağıtım yapılandırması.
- database.rules.json: Varsayılan olarak tüm istemci okuma/yazmalarını kapatır.
- functions/index.js: Başvuru gönderme, yönetici listeleme, detay okuma, çeviri kaydetme ve durum güncelleme için sunucu fonksiyonları.
- functions/package.json: Node.js 20 Functions bağımlılıkları.

## Dağıtımdan önce zorunlu adımlar

1. Firebase Console'da doğru projenin rockjazz-onlinekayit olduğu teyit edilir.
2. Firebase CLI, yetkili işletme hesabıyla kurulur ve giriş yapılır.
3. firebase use rockjazz-onlinekayit ile hedef proje açıkça seçilir.
4. Cloud Functions dağıtımı için proje planı/faturalandırma gereksinimi Firebase Console'da kontrol edilir. Gerekirse Blaze planı ve bütçe uyarıları işletme sahibinin onayıyla etkinleştirilir.
5. Authentication'da yalnızca yetkili yönetici hesapları oluşturulur. Herkese açık yönetici kaydı açılmaz.
6. Yönetici hesabına admin custom claim, yalnızca güvenilir yönetici ortamından Admin SDK ile atanır. Private key GitHub'a veya tarayıcıya konmaz.
7. App Check sağlayıcısı web uygulaması için yapılandırılır ve production enforcement açılmadan önce test edilir.
8. Dağıtım öncesinde doğru proje ve kurallar kontrol edilir; sonra database rules ve online-registration Functions ayrı ayrı dağıtılır.
9. Fonksiyonlar dağıtıldıktan sonra gerçek kişisel veri kullanmadan test başvurusu yapılır.
10. Yetkisiz yönetici çağrıları, başvuru doğrulama, kayıt koruma ve audit log testleri geçmeden veli sayfası canlıya alınmaz.

## Eksik web yapılandırma bilgisi

Önceki kurulum notlarında authDomain, storageBucket, messagingSenderId ve appId bilgileri mevcut; ancak Firebase Web API Key henüz paylaşılmamıştı. Bu nedenle tarayıcı Firebase SDK başlatma ayarı bilerek eklenmedi. API key, Firebase Web App config içindeki genel istemci yapılandırma alanıdır; Admin SDK private key ile aynı şey değildir. Web istemci yapılandırması eklenmeden yönetici giriş arayüzü Firebase'e bağlanamaz.

## Dikkat

Bu dosyalar depoya eklenmiş kaynak kod ve yapılandırma taslağıdır. Firebase projesine dağıtım yapılmış değildir. Güvenlik kuralları ve fonksiyonlar canlı projede etkinleşmiş sayılmaz. Dağıtım öncesinde kod incelemesi, test ve proje sahibinin açık onayı gerekir.
