# RockJazz Online Kayıt Merkezi — Çok Dilli Başvuru ve Yönetici İnceleme Tasarımı

Durum: Teknik tasarım / geliştirme dalı  
Hedef dal: feature/online-kayit-merkezi  
Kapsam: Rusça ve İngilizce başvurularda orijinal serbest metnin korunması, Türkçe çevirinin ayrı saklanması ve yönetici inceleme ekranında yan yana gösterilmesi.

## 1. Değişmez ilkeler

1. Velinin gönderdiği orijinal metin hiçbir koşulda çeviriyle değiştirilmez veya üzerine yazılmaz.
2. Türkçe çeviri ayrı bir alan olarak saklanır; otomatik çeviri sonucu olduğu açıkça işaretlenir.
3. Yönetici orijinal metni ve Türkçe çeviriyi birlikte görür.
4. Yönetici çeviriyi düzeltebilir; düzeltme orijinal metni değiştirmez. Otomatik ve yönetici tarafından düzeltilmiş çeviri ayrı durumlarla izlenir.
5. Türkçe başvurularda orijinal metin Türkçedir; gereksiz ikinci çeviri üretilmez.
6. Çeviri başarısız olursa başvuru kaybolmaz veya gönderim engellenmez. Durum “Çeviri bekliyor / başarısız” olarak işaretlenir.
7. Çeviri servisine kişisel veri gönderimi, veri işleme amacı ve hizmet sağlayıcı koşulları doğrulanmadan canlıya alınmaz.
8. API anahtarı, Firebase Admin SDK anahtarı veya yönetici sırrı tarayıcı koduna yazılmaz.
9. Bu tasarım mevcut öğrenci takip uygulamasının veritabanına yazmaz ve mevcut öğrencilerin kurallarını değiştirmez.
10. Kullanıcı kayıt merkezini inceleyip açıkça onaylamadan ana dalda veya mevcut öğrenci kurallarında değişiklik yapılmaz.

## 2. Veli formunda tutulacak dil bilgisi

Her başvuruda aşağıdaki alanlar tutulur:

- submittedLanguage: Başvurunun gönderildiği dil (tr, ru, en).
- originalText: Velinin yazdığı serbest metnin birebir içeriği.
- originalLanguage: Orijinal metnin dili.
- turkishTranslation: Türkçe çeviri; henüz yoksa boş.
- translationStatus: not_required, pending, auto_translated, admin_reviewed, failed.
- translationProvider: Kullanılan çeviri hizmetinin adı/sürümü; yalnızca gerçekten kullanıldıysa.
- translatedAt: Çeviri zamanı.
- reviewedBy: Çeviriyi kontrol eden yönetici kimliği.
- reviewedAt: Yönetici kontrol zamanı.
- translationNote: Çeviriyle ilgili yönetici notu.

Bu alanlar öğrenci kartına doğrudan yazılmaz; önce başvuru kaydında bekler. Yönetici onayından sonra uygun bilgiler mevcut kayıt akışına aktarılır.

## 3. Serbest metin alanları

İlk aşamada aşağıdaki alanlar çok dilli veri yapısına bağlanır:

- Ek not / özel talep
- Veli tarafından iletilen açıklama veya düzeltme metinleri
- Yönetici tarafından veliye gönderilen düzeltme talebine verilen yanıtlar

Her alan için orijinal metin ve Türkçe çeviri ayrı tutulur. Form etiketlerinin arayüz dili ile velinin serbest metin yazma dili birbirinden bağımsız olabilir; submittedLanguage tek başına her serbest metnin dilini kesin olarak belirlemiş sayılmaz.

## 4. Yönetici inceleme ekranı

Başvuru detayında çok dilli metinler iki sütun veya mobilde art arda iki panel olarak gösterilir:

### Orijinal metin
- Metin değiştirilmeden gösterilir.
- Orijinal dil etiketi görünür.
- Kopyalama yapılabilir.

### Türkçe çeviri
- Çeviri metni gösterilir.
- Durum etiketi gösterilir: Çeviri bekliyor / Otomatik çevrildi / Yönetici kontrolünden geçti / Çeviri başarısız.
- Yönetici çeviriyi düzenleyebilir.
- “Yönetici çevirisini kaydet” işlemi yalnızca Türkçe çeviri alanını günceller.
- Önceki çeviri sürümü ve işlem geçmişi audit kaydında korunur.

Mobil görünümde paneller alt alta gelir. Orijinal metin her zaman ilk sıradadır.

## 5. Çeviri iş akışı

1. Veli formu gönderir.
2. Başvuru, orijinal metin ve gönderim diliyle güvenli sunucuya kaydedilir.
3. Türkçe başvuruda çeviri durumu not_required olur.
4. Rusça/İngilizce başvuruda çeviri işi sunucu tarafında kuyruğa alınır.
5. Çeviri başarılıysa turkishTranslation yazılır ve durum auto_translated olur.
6. Çeviri başarısızsa orijinal başvuru korunur; durum failed olur ve yönetici panelinde kontrol görevi görünür.
7. Yönetici çeviriyi inceler, gerekirse düzeltir ve kaydeder.
8. Yönetici onayı ve öğrenci kartına aktarım ayrı işlemlerdir; çeviri tamamlandı diye başvuru otomatik onaylanmaz.

## 6. Önerilen veri modeli

Örnek şema; canlı veritabanına henüz uygulanmamıştır:

```json
{
  "applicationId": "server-generated-id",
  "submittedLanguage": "ru",
  "status": "new_application",
  "freeText": {
    "notes": {
      "originalText": "Текст, написанный родителем",
      "originalLanguage": "ru",
      "turkishTranslation": "Velinin yazdığı metnin Türkçe çevirisi",
      "translationStatus": "auto_translated",
      "translationProvider": "provider-and-model-version",
      "translatedAt": "server-timestamp",
      "reviewedBy": null,
      "reviewedAt": null,
      "translationNote": ""
    }
  },
  "audit": {
    "createdAt": "server-timestamp",
    "updatedAt": "server-timestamp"
  }
}
```

Bu örnekteki kimlik ve zaman değerleri sunucu tarafından üretilmelidir. İstemciden gelen yönetici kimliği veya zaman damgası tek başına güvenilir kabul edilmemelidir.

## 7. Güvenlik ve kişisel veri kontrolü

- Başvuru kayıtları yalnızca yetkili yönetici tarafından okunabilir.
- Veli yalnızca kendisine ait başvuruya, tahmin edilemez ve süreli erişim bağlantısıyla erişebilir.
- Yönetici yetkisi istemci tarafında gizli bir parola veya sabit JavaScript değişkeniyle korunmaz; doğrulanmış kimlik ve sunucu tarafı yetki kontrolü gerekir.
- Çeviri hizmetine gönderilecek veri en aza indirilir. Mümkünse ad, telefon, e-posta ve diğer doğrudan tanımlayıcılar çeviri isteğinden çıkarılır.
- Çeviri sağlayıcısının veri saklama, eğitimde kullanma, bölgesel işleme ve alt işleyen koşulları doğrulanır.
- KVKK aydınlatma metni, veri sorumlusu bilgileri ve gerekiyorsa yurt dışına aktarım mekanizması hukuki olarak kontrol edilmeden gerçek başvurular açılmaz.
- Çeviri metni hukuki onay veya veli beyanının yerine geçmez; bağlayıcı kayıt orijinal metindir.

## 8. Test kabul kriterleri

- Rusça yazılmış not, karakterleri ve satır sonları korunarak orijinal alanında kalır.
- İngilizce yazılmış not, orijinal alanında aynen korunur.
- Türkçe çeviri ayrı alanda görüntülenir.
- Yönetici çeviriyi değiştirince orijinal metin değişmez.
- Çeviri servisi hata verdiğinde başvuru kaybolmaz.
- Çeviri bekleyen başvuru yönetici listesinde ayırt edilir.
- Dil değiştirildiğinde velinin yazdığı metin otomatik olarak yeniden yazılmaz.
- Aynı başvuru tekrar açıldığında orijinal metin, çeviri ve inceleme durumu korunur.
- Yetkisiz kullanıcı başka başvurunun orijinal metnini veya çevirisini okuyamaz.
- Çeviri tamamlanması başvuruyu otomatik onaylamaz veya öğrenci kartı oluşturmaz.

## 9. Uygulama sırası

1. Veli formunun çok dilli alan adlarını ve veri sözleşmesini netleştir.
2. Güvenli başvuru API'si ve yeni Firebase projesinin Authentication / Database Rules yapısını kur.
3. Yönetici başvuru listesi ve orijinal + Türkçe çeviri inceleme ekranını geliştir.
4. Sunucu tarafı çeviri sağlayıcısını bağla; gizli anahtarları sunucuda tut.
5. Başvuru, çeviri, yönetici düzeltmesi ve audit log testlerini tamamla.
6. Kullanıcıya test bağlantısı sun; onay gelmeden ana sisteme geçiş yapma.
7. Kullanıcı kayıt merkezini onayladıktan sonra ayrıca planlanan tarih bazlı eski/yeni kural geçişini ele al.

## 10. Mevcut durum ve kapsam dışı işler

Bu dosya teknik tasarımdır. Henüz gerçek başvuru kaydı, Firebase bağlantısı, otomatik çeviri, yönetici paneli, PDF üretimi, WhatsApp/e-posta gönderimi veya canlı rezervasyon sistemi kurulduğu anlamına gelmez. Bunlar ayrı ayrı geliştirilip test edilmelidir.
