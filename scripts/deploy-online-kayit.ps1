$ErrorActionPreference = "Stop"
$ProjectId = "rockjazz-onlinekayit"
Write-Host "ROCKJAZZ ONLINE KAYIT MERKEZI - GUVENLI DAGITIM" -ForegroundColor Cyan
Write-Host "Hedef Firebase projesi: $ProjectId"
Write-Host "Bu komut yalnızca ayrı Online Kayıt projesine dağıtım yapar."
Write-Host "Mevcut ogrencitakipveyoklama projesi hedef değildir."
$confirmation = Read-Host "Devam etmek için rockjazz-onlinekayit yazın"
if ($confirmation -cne $ProjectId) { throw "Onay eşleşmedi. Dağıtım iptal edildi." }
if (-not (Get-Command firebase -ErrorAction SilentlyContinue)) { throw "Firebase CLI bulunamadı. Önce npm install -g firebase-tools çalıştırın." }
firebase use $ProjectId
if ($LASTEXITCODE -ne 0) { throw "Firebase proje seçimi başarısız." }
firebase deploy --only database,functions,hosting --project $ProjectId
if ($LASTEXITCODE -ne 0) { throw "Dağıtım başarısız. Firebase CLI çıktısını inceleyin." }
Write-Host "Dağıtım tamamlandı. Önce test ortamında App Check, Auth ve başvuru akışını doğrulayın." -ForegroundColor Green
