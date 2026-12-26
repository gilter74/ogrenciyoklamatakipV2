# RockJazz Online Kayıt Merkezi — İlerleme ve Güvenlik Kontrolü

Son kontrol: 26 Aralık 2026

## Doğrulanan Firebase hazırlığı
- Ayrı Firebase projesi: `rockjazz-onlinekayit`
- Realtime Database bölgesi: `europe-west1`
- Realtime Database URL: `https://rockjazz-onlinekayit-default-rtdb.europe-west1.firebasedatabase.app`
- Authentication: Email/Password etkin.
- Yönetici hesabı Authentication Users ekranında oluşturulmuş görünüyor.
- Realtime Database Rules: `.read: false` ve `.write: false`.
- Plan: Spark (ücretsiz); Cloud Functions ekranı Blaze yükseltmesi istiyor. Blaze'e geçilmedi.

## Kesinlikle korunacak sınırlar
1. Mevcut üretim uygulaması ve mevcut Firebase projesi değiştirilmeyecek.
2. `main` dalına veya mevcut GitHub Pages yayınına bu geliştirme kapsamında gönderim yapılmayacak.
3. Veritabanı kuralları, güvenilir sunucu tarafı yazma/kimlik doğrulama tasarımı tamamlanmadan açılmayacak.
4. Yönetici yetkisi yalnızca e-posta adresini istemcide kontrol ederek verilmeyecek.
5. Firebase Admin SDK özel anahtarı/service-account JSON hiçbir zaman istemcide tutulmayacak veya kullanıcıdan sohbete yapıştırması istenmeyecek.
6. Ücretli plana geçiş, canlı yayın ve gerçek veli verisi kullanımı için ayrı açık onay alınacak.

## Mimari kararı — henüz uygulanmadı
Spark planında Cloud Functions kullanılamadığı için doğrudan tarayıcıdan herkese açık yazma izni açmak güvenli bir alternatif değildir. Bu nedenle aşağıdaki seçenekler değerlendirilmeden gerçek başvuru kaydı açılmayacak:
- Güvenilir bir sunucu/işlev katmanı (ör. uygun fiyat ve güvenlik koşulları doğrulandıktan sonra harici sunucusuz işlev sağlayıcısı), veya
- Firebase Blaze + Cloud Functions (faturalandırma ve bütçe uyarıları önceden yapılandırılarak).

Seçim; kimlik doğrulama, yetkilendirme, atomik rezervasyon, hız sınırlama, denetim kaydı ve maliyet açısından doğrulanacak.

## GitHub geliştirme dalındaki mevcut durum
- Dal: `feature/online-kayit-merkezi`
- Veli portalı HTML dosyası yalnızca statik taslak ekranıdır.
- Form gönderimi, Firebase yazma/okuma, yönetici paneli, rezervasyon ve PDF üretimi henüz uygulanmamıştır.
- Dosya canlı sitede yayımlanmamıştır.

## Bir sonraki güvenli geliştirme adımları
1. Statik arayüzü gerçek kayıt akışına uygun, ancak henüz veri göndermeyen form prototipine dönüştür.
2. Alan doğrulama, mobil kullanılabilirlik ve erişilebilirlik testleri yap.
3. Sunucu mimarisini ve maliyetini karşılaştır; kullanıcı onayı olmadan ücretli plana geçme.
4. Güvenlik kurallarını ancak seçilen sunucu mimarisi ve testleri hazır olduğunda tasarla.
5. Uçtan uca test ve kullanıcı kabulü olmadan canlıya alma.

## Test/backup notu
Bu belge, mevcut uygulamanın veya Firebase verilerinin yedeğinin alındığını kanıtlamaz. Yedek, kullanıcı tarafından ayrıca doğrulanmalı; canlı sisteme müdahale öncesinde geri yüklenebilir olduğu kontrol edilmelidir.
