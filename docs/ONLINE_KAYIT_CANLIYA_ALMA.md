# RockJazz Online Kayıt Merkezi — canlıya alma rehberi

Bu paket ayrı Firebase projesi `rockjazz-onlinekayit` için hazırlanmıştır. Mevcut `ogrencitakipveyoklama` projesine dağıtım yapılmaz.

## Ekran adresleri

- Veli ekranı: `https://rockjazz-onlinekayit.web.app/`
- Yönetici ekranı: `https://rockjazz-onlinekayit.web.app/admin.html`

Bu adresler ancak aşağıdaki dağıtım tamamlandıktan sonra çalışır.

## Bir defalık Firebase Console ayarları

1. Firebase Console'da `rockjazz-onlinekayit` projesini açın.
2. Authentication > Sign-in method bölümünde Email/Password yöntemini etkinleştirin.
3. Authentication > Users bölümünden yalnızca yönetici için hesap oluşturun.
4. Realtime Database'in `europe-west1` bölgesinde kurulduğunu doğrulayın.
5. App Check bölümünde Web uygulaması için reCAPTCHA v3 sağlayıcısı oluşturun; Hosting alan adını yetkilendirin.
6. Üretilen site key'i `online-kayit/firebase-config.js` içindeki `APP_CHECK_SITE_KEY` yerine yazın.
7. Cloud Functions dağıtımı için projenin Blaze planı/ödeme ayarı gerekiyorsa onaylayın.
8. KVKK aydınlatma metni, kullanım koşulları, 11 kural ve sözleşme metinlerini son hâline getirip hukuk kontrolünden geçirin. Kaynakta DRAFT sürümleri bulunduğu sürece canlı başvuru açmayın.

## Yönetici yetkisi

Callable fonksiyonlar `admin=true` custom claim arar. Yönetici hesabı oluşturmak tek başına yeterli değildir. Yetkili bir güvenli sunucu/yerel Admin SDK oturumundan aşağıdaki işlem yapılmalıdır; service account anahtarını HTML'e, GitHub'a veya veli cihazına koymayın:

```js
await getAuth().setCustomUserClaims("YONETICI_FIREBASE_UID", { admin: true });
```

Ardından yönetici yeniden giriş yapmalıdır.

## Dağıtım

Node.js 20 ve Firebase CLI kurulu bilgisayarda repo kökünde:

```powershell
npm install -g firebase-tools
firebase login
npm --prefix functions install
node --check functions/index.js
npm --prefix functions run lint
powershell -ExecutionPolicy Bypass -File .\scripts\deploy-online-kayit.ps1
```

Betik proje adını tekrar yazmanızı ister ve yalnızca `rockjazz-onlinekayit` projesini hedefler.

## Canlı kapıları

İlk dağıtımda başvuru gönderimi ve yönetici canlı veri erişimi kapalı tutulur:

- `online-kayit/index.html`: `LIVE_SUBMISSION_ENABLED=false`
- `online-kayit/admin.html`: `ADMIN_LIVE_DATA_ENABLED=false`

App Check, yönetici custom claim, KVKK/koşul sürümleri ve uçtan uca testler tamamlanmadan bu bayrakları açmayın. Açma işlemi yapılacaksa yalnızca bu ayrı feature dalında, testlerden sonra yapılmalıdır.

## Zorunlu kabul testleri

- Test veli başvurusu ayrı Firebase veritabanına kaydoluyor.
- Yönetici girişi admin claim olmadan hiçbir kayıt listesini açmıyor.
- Aynı ders saatine eşzamanlı iki rezervasyon denemesinde yalnızca biri başarılı oluyor.
- Başvuru beklerken rezervasyon korunuyor; ret durumunda serbest kalıyor.
- Yenileme başvurusu mevcut öğrenci kartını, ödeme geçmişini ve yoklamayı değiştirmiyor.
- 1 Şubat 2027 öncesi/sonrası tarife ve indirim kuralları doğru.
- İmza ve kabul edilen metin sürümleri kayıtta korunuyor.
- Bildirim kuyruğu mesajı oluşturuyor; gerçek WhatsApp/e-posta gönderimi ayrıca bağlanana kadar manuel.
- Yönetici arşiv PDF çıktısını alabiliyor.
- Yetkisiz kullanıcı başka başvuruyu okuyamıyor.

## Önemli sınırlar

- Bu depo güncellemesi Firebase'e dağıtım yapmaz.
- WhatsApp Business API/e-posta sağlayıcısı henüz bağlanmamıştır.
- PDF çıktısı tarayıcı yazdırmasıdır; Firebase Storage'a otomatik PDF dosyası yükleme henüz yoktur.
- Tarife aktarımı mevcut öğrenci uygulamasından otomatik değildir; yönetici tarafından ayrı projeye aktarılır.
- Mevcut öğrenci takip projesi, üretim `main` dalı, öğrenci kayıtları, ödeme geçmişi ve yoklama verileri değiştirilmez.
