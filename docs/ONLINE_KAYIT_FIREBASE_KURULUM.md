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


## App Check web istemcisi — tamamlanması gereken yapılandırma

Web SDK tarafında App Check başlatma kodu `online-kayit/firebase-config.js` içine eklendi. Site anahtarı bilerek yer tutucu bırakıldı; gerçek anahtar olmadan App Check hazır kabul edilmez. Yönetici ekranı, canlı veri anahtarı açılsa bile `appCheckReady` false ise listeleme yapmaz.

Canlıya geçmeden önce:
1. Firebase Console > App Check bölümünde RockJazz Online Kayıt Merkezi web uygulamasını kaydedin.
2. Kullanılacak gerçek alan adını (GitHub Pages veya seçilecek özel alan adı) reCAPTCHA v3 sağlayıcısında tanımlayın.
3. Üretilen site anahtarını yalnızca `APP_CHECK_SITE_KEY` alanına yazın. Secret key kesinlikle istemci koduna eklenmez.
4. Firebase Console'da App Check metriklerini izleyerek gerçek tarayıcıdan test edin.
5. Functions App Check enforcement açık kalırken test başvurusu ve yönetici çağrılarını doğrulayın.
6. Testler başarılı olmadan `ADMIN_LIVE_DATA_ENABLED` veya `LIVE_SUBMISSION_ENABLED` değerlerini true yapmayın.

## Bu aşamadaki canlıya geçiş engelleri

- Nihai KVKK aydınlatma metni ve veri sorumlusu bilgileri tamamlanmadı.
- Terms/privacy sürümleri hâlâ DRAFT etiketinde.
- reCAPTCHA v3 site anahtarı henüz tanımlanmadı; App Check hazır değil.
- Yönetici hesabına `admin=true` custom claim henüz güvenilir Admin SDK ortamından atanmadı.
- Firebase Functions ve database rules dağıtımı yapılmadı.
- Tarife JSON dosyası canlı Fiyat Güncelleyici verisinden otomatik alınmış bir export değil; kaynak tarifeyle son karşılaştırma gerekiyor.
- Uçtan uca tarayıcı testi ve gerçek kişisel veri içermeyen deneme başvurusu yapılmadı.

Bu engeller kapatılmadan veli başvurusu veya yönetici canlı veri ekranı açılmaz. Mevcut öğrenci takip Firebase projesi ve `main` dalı bu kurulumun kapsamı dışındadır.


## Yeni kayıt gönderim entegrasyonu (kaynak kod hazır, canlı kapalı)

- Veli formu artık yalnızca `submitApplication` callable fonksiyonunu çağıracak şekilde bağlandı.
- İstemci tarafında doğrudan Realtime Database yazımı yoktur.
- `LIVE_SUBMISSION_ENABLED=false` olduğu için form şu anda kişisel veriyi göndermiyor.
- Gönderim açılmadan önce nihai KVKK metni ve sürüm numaraları, App Check alan adı/site anahtarı, Functions dağıtımı ve test başvurusu tamamlanmalıdır.
- Firebase callable fonksiyonunun istemci SDK'sından çağrılması için App Check token'ı gerekir; anahtar hazır olmadan canlı bağlantı kullanılamaz.

## Kayıt yenileme için ayrı bekleyen başvuru modeli

- `submitRenewalRequest` callable, tek kullanımlık kişisel yenileme token'ı bekler.
- Token'ın kendisi veritabanında tutulmaz; SHA-256 özeti `renewalTokens` altında aranır.
- Kullanılmış, iptal edilmiş veya süresi dolmuş token reddedilir.
- Yenileme verisi `renewalApplications` altında `awaiting_admin_approval` durumuyla ayrı saklanır.
- Bu fonksiyon mevcut öğrenci kartına, ödeme geçmişine, yoklama kayıtlarına veya ders programına yazmaz.
- Yönetici panelinde 24 saatlik tek kullanımlık yenileme bağlantısı oluşturma alanı eklendi. Yönetici mevcut öğrenci ID'si ve ön doldurma alanlarını JSON olarak sağlar; sistem token'ın yalnızca SHA-256 özetini saklar.
- Veli bağlantıyı açtığında token doğrulanır ve izin verilen ön doldurma alanları gösterilir. Yenileme talebi ayrı kuyrukta bekler.
- Yönetici panelinde yenileme başvurusu listesi, ayrıntısı ve durum güncellemesi eklendi. SMS/e-posta gönderimi henüz bağlı değildir; bağlantı güvenli kanaldan elle iletilmelidir.
- Yenileme onayı yalnızca başvuru durumunu değiştirir; mevcut öğrenci kartına otomatik aktarım yapmaz. Bu nedenle canlı kullanımdan önce mevcut öğrenci verisiyle güvenli token üretimi, alan eşlemesi ve uçtan uca test ayrıca tamamlanmalıdır.
- Yönetici onayı sonrası mevcut öğrenci kartına kontrollü alan eşlemesi ayrı bir geliştirme ve test paketi olacaktır. Hiçbir otomatik kart güncellemesi bu aşamada yoktur.

## Yazdırılabilir belge şablonu

`online-kayit/belge-sablonu.html` A4 yazdırma düzeninde başvuru ve dijital sözleşme taslağıdır. Tarayıcıdan “Yazdır / PDF olarak kaydet” ile çıktı alınabilir. Yönetici ekranında seçilen yeni başvuru için imza görseli ve başvuru alanlarını içeren yazdırılabilir özet oluşturma eklendi. Bu çıktı henüz tam sözleşme değildir; geçerli 11 kuralın tam metni, ücret/indirim hesap özeti, onay zaman damgaları ve sözleşme arşivi entegrasyonu sonraki aşamadadır. Hukuki nihai sözleşme olarak kullanılmamalıdır.


## Ücret teklifi, kabul edilen kurallar ve belge arşivi

- Yeni kayıt formu, yüklenen tarife JSON dosyasından seçilen branş/süre/haftalık ders kombinasyonu için KDV ve indirim hesabını yapar.
- Başvuruya brüt aylık tutar, indirim oranı, tahmini net tutar, ödeme günü ve tarife sürümü eklenir. Bu alanlar istemciden geldiği için sunucu kaydında `provisional_client_quote` olarak işaretlenir; yönetici kesin teklif onayı vermeden bağlayıcı fiyat kabul edilmemelidir.
- Başvuru sırasında gösterilen Türkçe 11 çalışma kuralının tam metni ve sürüm numarası başvuru kaydına alınır. Eksik/çok kısa metinle başvuru sunucu tarafından reddedilir.
- Yönetici yazdırma çıktısı ücret/indirim özetini, veli imzasını ve kabul edilen tam kural metnini içerir.
- `archiveApplicationDocument` yalnızca yönetici yetkisiyle ve onaylanmış başvurular için çalışır. İmza, tam kural metni ve kabul kayıtları eksikse arşivleme reddedilir.
- Arşiv kaydı aynı başvuru numarası için bir kez oluşturulur; mevcut arşivin üzerine yazılmaz.
- Arşiv, Firebase Realtime Database içinde imzalı başvuru verilerinin metinsel/görsel anlık görüntüsüdür; henüz PDF ikili dosyası veya harici belge deposu değildir.


## Sunucu tarafı tarife doğrulaması

- `functions/tarife-2027.json`, veli sayfasındaki `online-kayit/tarife-2027.json` dosyasının sunucu tarafında kullanılan aynı sürüm kopyasıdır.
- `getApplicationQuote` callable fonksiyonu branş, süre, haftalık sıklık ve ödeme taahhüt gününe göre sunucu fiyatını hesaplar.
- `submitApplication`, istemciden gelen fiyatı güvenilir kabul etmez; başvuruyu kaydetmeden önce sunucu tarifesinden tutarı yeniden hesaplar ve `server_calculated` olarak kaydeder.
- 1 Şubat 2027 öncesinde indirim %0; bu tarihten itibaren taahhüt günü 1–5 için %7, 6–10 için %4, 11–20 için %0 uygulanır.
- Tarife dosyası başlangıçta mevcut Fiyat Güncelleyici durumundan elle aktarılmış bir anlık görüntüdür. Canlı fiyat kaynağına otomatik senkronizasyon henüz yoktur; her tarife güncellemesinde iki JSON dosyası birlikte ve karşılaştırılarak yenilenmelidir.

## Arşiv görüntüleme ve yenileme alan eşlemesi

- Yönetici arşiv ekranı son 100 belgeyi listeler; seçilen belge ayrıntısı güvenli callable üzerinden okunur ve JSON anlık görüntüsü indirilebilir.
- Arşivlenen içerik Firebase Realtime Database içindeki imzalı başvuru anlık görüntüsüdür. Bu özellik PDF dosyasını Firebase Storage'a yüklemez.
- Onaylanmış yenileme başvurusu için `prepareRenewalStudentUpdate` alan eşleştirme taslağı üretir. Taslak mevcut öğrenci sistemine yazılmaz; JSON olarak indirilip ayrıca kontrol edilir.
- Online kayıt Firebase projesi ile mevcut öğrenci takip Firebase projesi birbirinden ayrıdır. Öğrenci kartına otomatik aktarım bu pakette özellikle yapılmamıştır.


## Son paket: veli fiyat kontrolü ve arşiv çıktısı

- Veli formu, App Check yapılandırması hazır olduğunda `getApplicationQuote` callable fonksiyonunu çağırarak sunucu tutarıyla kendi önizlemesini karşılaştırır. Tutarlar farklıysa uyarı gösterir.
- App Check anahtarı henüz tanımlı olmadığı için şu an sunucu karşılaştırması kullanıcı ekranında devreye girmez; form yalnızca önizleme tutarı gösterir.
- Başvuru gönderiminde sunucu fiyatı yeniden hesaplar. İstemcinin gönderdiği tutar esas alınmaz.
- Yönetici arşivinden seçilen belge; başvuru bilgileri, ücret özeti, imza ve tam kabul koşullarıyla tarayıcı yazdırma penceresinde PDF olarak kaydedilebilir.
- Bu çıktı tarayıcı üzerinden oluşturulur. PDF'nin Firebase Storage'a otomatik yüklenmesi veya sunucuda dosya olarak saklanması henüz yapılmamıştır.
- Yenileme alan eşleştirmesi yalnızca JSON taslağıdır; mevcut öğrenci takip projesine yazma işlemi yoktur.


## Son paket: yenileme imzası, güvenli alan farkı ve tarife aktarımı

### Kayıt yenileme imzası
- Veli yenileme talebinde imza sahibi ad-soyadını girer, dokunmatik/fare ile imza çizer ve onay kutusunu işaretler.
- Sunucu imza PNG verisini, imza sahibini, koşul sürümünü, KVKK sürümünü ve koşul metnini zorunlu doğrular.
- Yenileme başvurusu bu kanıtlarla ayrı `renewalApplications` alanında tutulur; öğrenci kartına yazılmaz.
- Bu dijital çizim, tek başına ıslak imza veya nitelikli elektronik imza yerine geçtiği iddiasıyla kullanılmamalıdır; hukuki metin ayrıca incelenmelidir.

### Yenileme alan eşleştirme
- Yenileme bağlantısı oluşturulurken yönetici tarafından girilen ön doldurma görüntüsü `baseSnapshot` olarak başvuruya eklenir.
- Onaylanan yenilemede sadece değişen izinli iletişim/program tercih alanları için önce/sonra farkı hazırlanır.
- Yönetici ekranı farkları gösterir ve JSON taslağı indirir.
- Bu karşılaştırma canlı öğrenci kartını okumaz; yalnızca bağlantı anındaki görüntüyle karşılaştırır. Aktif öğrenci kaydına otomatik aktarım kesinlikle yoktur.

### Fiyat tarifesi aktarımı
- Online Kayıt Merkezi yöneticisi, Fiyat Güncelleyici'den dışa aktarılan tarife JSON içeriğini yönetici ekranına yapıştırıp yayınlayabilir.
- Sunucu tarife yapısını, 10 branşın varlığını ve kategori fiyatlarını doğrular; sürüm hash'i ve yayın zamanı ayrı Online Kayıt Firebase projesinde saklanır.
- Veli ekranı App Check hazırsa yayınlanmış sunucu tarifesini alır. Başvuru sırasında fiyat yine sunucuda yeniden hesaplanır.
- Bu yöntem canlı öğrenci Firebase'ine bağlanmaz; tarife aktarımı şu aşamada yönetici tarafından manuel JSON dışa/içe aktarımdır, otomatik eşitleme değildir.
- Canlı yönetici işlemleri kapalı ve Firebase fonksiyonları dağıtılmamış olduğundan bu özellik kaynak kodunda hazırdır, henüz çalışır ortamda etkin değildir.


## Son paket: ders kontenjanı, yenileme arşivi ve veli bildirim kuyruğu

### Haftalık ders saatleri ve rezervasyon
- Yönetici panelinde hafta içi açık ders başlangıç saatleri JSON listesiyle tanımlanır. Her satır gün, başlangıç saati ve ders süresini içerir.
- Veli formu branş, ders süresi ve haftalık sıklık seçildikten sonra uygun saatleri sunucu fonksiyonundan alır.
- Veli haftalık ders sayısı kadar farklı saat seçer ve 24 saatlik geçici rezervasyon talep eder.
- Sunucu, tüm seçili saatleri tek bir Realtime Database transaction içinde kontrol edip birlikte rezerve eder; çakışmada tamamı reddedilir.
- Başvuru gönderilince rezervasyonlar `pending_admin_approval` olur ve yönetici kararına kadar süresiz korunur. Onayda `confirmed`, ret durumunda `released` olur. Süresi dolmuş geçici rezervasyonlar yeni rezervasyona açık kabul edilir.
- Bu ilk sürüm yeni öğrenci başvurusu için tasarlanmıştır. Kayıt yenilemede saat değişikliği için aynı canlı kontenjan/rezervasyon akışı ayrıca bağlanmalıdır.
- Yönetici haftalık saat listesini kaydettiğinde listeyi tamamen değiştirir; canlıya geçmeden önce mevcut programdan doğru kontenjanlar hazırlanmalıdır.

### Arşiv
- Onaylı yenileme başvuruları da değiştirilemez arşiv anlık görüntüsü olarak kaydedilebilir.
- Yeni kayıt ve yenileme arşivleri yönetici ekranında yazdırma/PDF çıktısı olarak hazırlanabilir.
- PDF çıktısı tarayıcı yazdırma penceresinde oluşturulur; henüz Firebase Storage'a ikili PDF dosyası yüklenmez. Kalıcı sunucu PDF arşivi için Storage bucket, erişim kuralları, saklama politikası ve yükleme akışı ayrıca kurulmalıdır.

### Veli bildirimleri
- Yeni kayıt ve yenileme alındığında bildirim kuyruğuna hazır mesaj eklenir.
- Yönetici başvuruyu incelemeye aldığında, onayladığında, düzeltme istediğinde veya reddettiğinde yeni bildirim kaydı oluşturulur.
- Yönetici paneli mesajı kopyalama ve manuel gönderim sonrası işlendi işaretleme sağlar.
- WhatsApp Business API veya e-posta sağlayıcısı henüz bağlanmamıştır; sistem kendiliğinden mesaj gönderdiğini iddia etmez.

### Canlıya geçiş şartı
- `LIVE_SUBMISSION_ENABLED=false` ve `ADMIN_LIVE_DATA_ENABLED=false` kapıları kapalı kalır.
- App Check site anahtarı, Firebase Functions dağıtımı, yönetici custom claim, gerçek haftalık kontenjan, KVKK/koşul son metinleri ve uçtan uca testler tamamlanmadan açılmaz.
- Mevcut öğrenci takip projesine, öğrenci kayıtlarına, ödeme geçmişine ve yoklamalara bağlantı/yazma yoktur.


## Ayrı Firebase Hosting ve kontrollü dağıtım hazırlığı

- `.firebaserc` varsayılan projeyi yalnızca `rockjazz-onlinekayit` olarak sabitler.
- `firebase.json` Hosting kökünü yalnızca `online-kayit/` klasörüne yönlendirir ve temel güvenlik başlıklarını ekler.
- Yenileme bağlantıları, dağıtım sonrasında kullanılacak `https://rockjazz-onlinekayit.web.app/` adresini hedefler.
- `scripts/deploy-online-kayit.ps1` dağıtım öncesinde proje kimliğinin birebir yazılmasını ister ve yalnızca ayrı proje için database, functions ve hosting dağıtım komutlarını çalıştırır.
- Script henüz çalıştırılmamıştır. Firebase CLI kurulumu, yetkili hesapla giriş, Blaze/faturalandırma gereksinimleri ve App Check kurulumu tamamlanmadan çalıştırılmamalıdır.
- Bu dağıtım hazırlığı GitHub Pages/main dalını ve mevcut öğrenci takip Firebase projesini değiştirmez.

### Kontrollü dağıtım öncesi operatör adımları

1. Bilgisayarda Node.js 20 ve Firebase CLI kurulu olmalı.
2. İşletme sahibinin yetkili Google hesabıyla `firebase login` yapılmalı.
3. Firebase Console'da `rockjazz-onlinekayit` projesinin doğru olduğu ve Functions için gerekli faturalandırma planı onaylanmalı.
4. reCAPTCHA v3 site anahtarı Firebase App Check'te, kullanılacak `rockjazz-onlinekayit.web.app` alan adıyla tanımlanmalı; anahtar `firebase-config.js` içine girilmeli.
5. KVKK aydınlatma metni, 11 kuralın son sürümü, sözleşme ve veli onay metinleri hukuki kontrolden geçirilmeli; DRAFT sürüm etiketleri kaldırılmadan canlı başvuru açılmamalı.
6. Yönetici hesabına güvenli ortamdan `admin=true` custom claim atanmalı.
7. Dağıtım scripti açık proje onayıyla çalıştırılmalı. İlk testte gerçek öğrenci verisi kullanılmamalı.
8. Yeni kayıt, yenileme, eşzamanlı slot çakışması, 24 saat rezervasyon, onay/ret, bildirim kuyruğu ve arşiv PDF yazdırma uçtan uca denenmeli.
9. Tüm testler ve yedek kanıtı işletme sahibi tarafından onaylanmadan `LIVE_SUBMISSION_ENABLED` veya `ADMIN_LIVE_DATA_ENABLED` açılmamalı.
