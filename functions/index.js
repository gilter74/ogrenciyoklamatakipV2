const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase, ServerValue } = require("firebase-admin/database");
const { logger } = require("firebase-functions");
const { createHash, randomBytes } = require("crypto");
const TARIFF = require("./tarife-2027.json");

initializeApp({
  databaseURL: "https://rockjazz-onlinekayit-default-rtdb.europe-west1.firebasedatabase.app"
});
const db = getDatabase();
const REGION = "europe-west1";
const MAX_TEXT = 1500;
const ALLOWED_LANGUAGES = new Set(["tr", "ru", "en"]);
const ALLOWED_BRANCHES = new Set(["Gitar", "Bağlama", "Piyano", "Org", "Ukulele", "Şan Eğitimi", "MOH", "Satranç", "AI 1. Seviye", "AI 2. Seviye"]);
const ALLOWED_COMBINATIONS_BY_BRANCH = {
  "Piyano": {"10":[3],"20":[2],"30":[2],"40":[1,2]},
  "Gitar": {"30":[2],"40":[1,2]},
  "Bağlama": {"30":[2],"40":[1,2]},
  "Org": {"10":[3],"30":[2],"40":[1]},
  "Ukulele": {"30":[2],"40":[1,2]},
  "Şan Eğitimi": {"20":[3],"30":[2]},
  "MOH": {"30":[3]},
  "Satranç": {"20":[3],"30":[2],"40":[2]},
  "AI 1. Seviye": {"30":[2],"40":[2]},
  "AI 2. Seviye": {"30":[2],"40":[2]}
};

async function queueParentNotification({applicationId,applicationType="new",event,parentName="",parentPhone="",parentEmail="",message=""}) {
  const ref=db.ref("notificationQueue").push();
  await ref.set({applicationId,applicationType,event,parentName,parentPhone,parentEmail,message,
    channel:"manual_whatsapp_or_email",status:"pending",createdAt:ServerValue.TIMESTAMP});
  return ref.key;
}
function cleanText(value, max = MAX_TEXT) {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000/g, "").trim().slice(0, max);
}
function requireAdmin(request) {
  if (!request.auth || request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Bu işlem için yönetici yetkisi gerekir.");
  }
  return request.auth.uid;
}
async function getActiveTariff() {
  const snap = await db.ref("tariffSnapshots/active").get();
  return snap.exists() ? snap.val().tariff : TARIFF;
}
function validateTariffSnapshot(value) {
  if (!value || typeof value !== "object" || !value.meta || !Array.isArray(value.branches) ||
      value.branches.length !== 10 || typeof value.tariffLabel !== "string" ||
      !Number.isFinite(Number(value.meta.yuvarlama)) || Number(value.meta.yuvarlama) < 1) {
    throw new HttpsError("invalid-argument", "Tarife dosyası beklenen biçimde değil.");
  }
  for (const branchName of ALLOWED_BRANCHES) {
    const branch = value.branches.find(item => item.ad === branchName);
    if (!branch || !Array.isArray(branch.categories) || !branch.categories.length) {
      throw new HttpsError("invalid-argument", "Tarifede eksik branş veya kategori var: " + branchName);
    }
    for (const category of branch.categories) {
      if (!Number.isFinite(Number(category.sure)) || !Number.isFinite(Number(category.tekrar)) ||
          !Number.isFinite(Number(category.fiyat)) || Number(category.fiyat) <= 0 ||
          !Number.isFinite(Number(category.ders))) {
        throw new HttpsError("invalid-argument", "Tarifede geçersiz fiyat veya ders bilgisi var: " + branchName);
      }
    }
    for (const [duration, weeklyOptions] of Object.entries(ALLOWED_COMBINATIONS_BY_BRANCH[branchName] || {})) {
      for (const weekly of weeklyOptions) {
        if (!branch.categories.some(item => Number(item.sure) === Number(duration) && Number(item.tekrar) === Number(weekly))) {
          throw new HttpsError("invalid-argument", "Tarifede zorunlu ders paketi eksik: " + branchName + " / " + duration + " dk / haftada " + weekly);
        }
      }
    }
  }
  if (typeof value.meta.kdvDahil !== "boolean" || !Number.isFinite(Number(value.meta.kdvOrani))) {
    throw new HttpsError("invalid-argument", "Tarife KDV bilgisi geçersiz.");
  }
  return value;
}

function calculateTrustedQuote(branchName, duration, weeklyLessons, paymentDay, tariff = TARIFF) {
  const branch = tariff.branches.find(item => item.ad === branchName);
  const category = branch?.categories.find(item => Number(item.sure) === Number(duration) && Number(item.tekrar) === Number(weeklyLessons));
  if (!category) throw new HttpsError("failed-precondition", "Seçilen ders paketi sunucu tarifesinde bulunamadı.");
  const step = Number(tariff.meta.yuvarlama || 1);
  const gross = Math.round(Number(category.fiyat) / step) * step;
  const effective = Date.now() >= Date.UTC(2027, 1, 1);
  const day = Number(paymentDay);
  const discountRate = effective ? (day >= 1 && day <= 5 ? 7 : day >= 6 && day <= 10 ? 4 : 0) : 0;
  const net = Math.round(gross * (1 - discountRate / 100));
  return {
    branch: branchName, duration: Number(duration), weekly: Number(weeklyLessons),
    monthly: Number(category.ders), vatIncluded: tariff.meta.kdvDahil === true,
    vatRate: Number(tariff.meta.kdvOrani || 0), gross, discountRate, net,
    paymentDay: day, tariffVersion: tariff.tariffLabel + " / " + (tariff.sourceDate || "tarihsiz"),
    source: tariff.source || "admin-published-snapshot", calculatedAt: Date.now(), quoteStatus: "server_calculated"
  };
}

function validateApplication(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpsError("invalid-argument", "Başvuru verisi geçersiz.");
  const language = cleanText(data.submittedLanguage, 2);
  if (!ALLOWED_LANGUAGES.has(language)) throw new HttpsError("invalid-argument", "Başvuru dili desteklenmiyor.");

  const studentName = cleanText(data.studentName, 100);
  const birthDate = cleanText(data.birthDate, 10);
  const parentName = cleanText(data.parentName, 100);
  const parentPhone = cleanText(data.parentPhone, 25);
  const parentEmail = cleanText(data.parentEmail, 120);
  const signerName = cleanText(data.signerName, 100);
  const branch = cleanText(data.branch, 60);
  const lessonDuration = cleanText(data.lessonDuration, 3);
  const weeklyLessons = cleanText(data.weeklyLessons, 1);
  const preferredDay = cleanText(data.preferredDay, 30);
  const preferredTime = cleanText(data.preferredTime, 30);
  const paymentDay = cleanText(data.paymentDay, 2);
  const programLength = cleanText(data.programLength, 2) || "1";
  const notes = cleanText(data.notes, 700);
  const signatureData = cleanText(data.signatureData, 200000);
  const reservationId = cleanText(data.reservationId, 100);
  const selectedSlotIds = Array.isArray(data.selectedSlotIds) ? data.selectedSlotIds.map(x=>cleanText(x,40)) : [];

  const allowedDays = new Set(["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Esnek / fark etmez"]);
  const allowedTimes = new Set(["09:00–12:00", "12:00–15:00", "15:00–18:00", "18:00–21:20", "Esnek / fark etmez"]);
  if (!studentName || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !parentName || !parentPhone || !parentEmail || !signerName || !branch || !lessonDuration || !weeklyLessons || !preferredDay || !preferredTime || !paymentDay) {
    throw new HttpsError("invalid-argument", "Zorunlu alanlardan biri eksik veya geçersiz.");
  }
  const parsedBirthDate = new Date(birthDate + "T00:00:00Z");
  if (Number.isNaN(parsedBirthDate.getTime()) || parsedBirthDate.toISOString().slice(0, 10) !== birthDate) throw new HttpsError("invalid-argument", "Doğum tarihi geçersiz.");
  if (!ALLOWED_BRANCHES.has(branch)) throw new HttpsError("invalid-argument", "Branş seçimi geçersiz.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) throw new HttpsError("invalid-argument", "E-posta adresi geçersiz.");
  if (!ALLOWED_COMBINATIONS_BY_BRANCH[branch]?.[lessonDuration]?.includes(Number(weeklyLessons))) throw new HttpsError("invalid-argument", "Seçilen branş, ders süresi ve haftalık sıklık birleşimi tarifede bulunmuyor.");
  if (!new Set(["1", "2", "3"]).has(weeklyLessons)) throw new HttpsError("invalid-argument", "Haftalık ders sayısı geçersiz.");
  if (!allowedDays.has(preferredDay) || !allowedTimes.has(preferredTime)) throw new HttpsError("invalid-argument", "Gün veya saat tercihi geçersiz.");
  if (!new Set(["1", "5", "10", "15", "20"]).has(paymentDay)) throw new HttpsError("invalid-argument", "Ödeme taahhüt günü geçersiz.");
  if (!new Set(["1", "3", "6"]).has(programLength)) throw new HttpsError("invalid-argument", "Program süresi geçersiz.");
  // The new 3- and 6-month options become available only from 1 February 2027.
  // Server time is authoritative; a client-side date check is not a security boundary.
  const newProgramStart = Date.UTC(2027, 1, 1);
  if (Date.now() < newProgramStart && programLength !== "1") {
    throw new HttpsError("failed-precondition", "3 ve 6 aylık program seçenekleri 1 Şubat 2027 tarihinden itibaren kullanılabilir.");
  }
  if (data.termsAccepted !== true || data.privacyNoticeRead !== true) throw new HttpsError("failed-precondition", "Başvuruyu göndermek için çalışma kurallarını kabul etmeli ve KVKK aydınlatma metnini okuduğunuzu onaylamalısınız.");
  if (!signatureData.startsWith("data:image/png;base64,") || signatureData.length < 100) throw new HttpsError("invalid-argument", "İmza verisi geçersiz.");
  if (reservationId.length < 20 || selectedSlotIds.length !== Number(weeklyLessons) || new Set(selectedSlotIds).size !== selectedSlotIds.length) {
    throw new HttpsError("failed-precondition", "Başvuru için haftalık ders sayınıza uygun saatleri 24 saat rezerve etmelisiniz.");
  }

  return {
    submittedLanguage: language,
    studentName, birthDate, studentPhone: cleanText(data.studentPhone, 25),
    studentEmail: cleanText(data.studentEmail, 120), parentName, parentPhone, parentEmail, signerName,
    relation: cleanText(data.relation, 30), secondParentName: cleanText(data.secondParentName, 100),
    secondParentPhone: cleanText(data.secondParentPhone, 25), emergencyName: cleanText(data.emergencyName, 100),
    emergencyPhone: cleanText(data.emergencyPhone, 25), branch,
    lessonDuration, weeklyLessons, preferredDay, preferredTime, reservationId, selectedSlotIds,
    otherDay: cleanText(data.otherDay, 30), paymentDay, programLength,
    notes: {
      originalText: notes, originalLanguage: language, turkishTranslation: "",
      translationStatus: language === "tr" || !notes ? "not_required" : "pending",
      translationProvider: "", translatedAt: null, reviewedBy: null, reviewedAt: null, translationNote: ""
    },
    status: "new_application", applicationType: "new", signatureData,
    termsVersion: cleanText(data.termsVersion, 40), privacyNoticeVersion: cleanText(data.privacyNoticeVersion, 40),
    termsText: cleanText(data.termsText, 30000),
    priceQuote: (() => {
      const q = data.priceQuote && typeof data.priceQuote === "object" ? data.priceQuote : null;
      if (!q) return null;
      const gross = Number(q.gross), net = Number(q.net), discountRate = Number(q.discountRate);
      if (![gross,net,discountRate].every(Number.isFinite) || gross <= 0 || net <= 0 ||
          ![0,4,7].includes(discountRate) || net > gross || Number(q.paymentDay) !== Number(paymentDay)) return null;
      return { branch: cleanText(q.branch,60), duration: cleanText(q.duration,3),
        weekly: cleanText(q.weekly,1), monthly: cleanText(q.monthly,3),
        vatIncluded: q.vatIncluded === true, vatRate: Number(q.vatRate) || 0,
        gross, discountRate, net, paymentDay: Number(q.paymentDay),
        tariffVersion: cleanText(q.tariffVersion,80), quoteStatus: "provisional_client_quote" };
    })(),
    consent: { termsAccepted: data.termsAccepted === true, privacyNoticeRead: data.privacyNoticeRead === true }
  };
}

exports.getPublicTariff = onCall({ region: REGION, enforceAppCheck: true }, async () => {
  const tariff = await getActiveTariff();
  return { tariff };
});

exports.publishTariffSnapshot = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const tariff = validateTariffSnapshot(request.data?.tariff);
  const publishedAt = Date.now();
  const version = createHash("sha256").update(JSON.stringify(tariff)).digest("hex").slice(0,16);
  await db.ref("tariffSnapshots/active").set({ tariff, version, publishedAt, publishedBy: adminUid });
  await db.ref("audit/tariffSnapshots").push({ action:"tariff_snapshot_published", version, sourceDate:tariff.sourceDate||"", actor:adminUid, at:ServerValue.TIMESTAMP });
  return { published:true, version, publishedAt, sourceDate:tariff.sourceDate||"" };
});

exports.getApplicationQuote = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const activeTariff = await getActiveTariff();
  const branch = cleanText(request.data?.branch, 60);
  const duration = cleanText(String(request.data?.lessonDuration || ""), 3);
  const weekly = cleanText(String(request.data?.weeklyLessons || ""), 1);
  const paymentDay = cleanText(String(request.data?.paymentDay || ""), 2);
  if (!ALLOWED_BRANCHES.has(branch) || !ALLOWED_COMBINATIONS_BY_BRANCH[branch]?.[duration]?.includes(Number(weekly)) ||
      !new Set(["1","5","10","15","20"]).has(paymentDay)) {
    throw new HttpsError("invalid-argument", "Tarife sorgusu için branş, ders süresi, haftalık ders ve ödeme günü geçerli olmalı.");
  }
  return calculateTrustedQuote(branch, duration, weekly, paymentDay, activeTariff);
});

const ALLOWED_DAYS = new Set(["Pazartesi","Salı","Çarşamba","Perşembe","Cuma"]);
function validClock(value) { return typeof value === "string" && /^([01]\d|2[01]):[0-5]\d$/.test(value) && value <= "21:20"; }
function slotKey(slot) { return slot.day + "_" + slot.start.replace(":",""); }

exports.saveWeeklyAvailability = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const slots = request.data?.slots;
  if (!Array.isArray(slots) || slots.length > 250) throw new HttpsError("invalid-argument", "Ders saatleri listesi geçersiz.");
  const clean = [];
  const seen = new Set();
  const intervalsByDay = new Map();
  for (const raw of slots) {
    const day = cleanText(raw?.day, 20), start = cleanText(raw?.start, 5), duration = Number(raw?.duration);
    if (!ALLOWED_DAYS.has(day) || !validClock(start) || ![10,20,30,40].includes(duration)) throw new HttpsError("invalid-argument", "Gün, başlangıç saati veya ders süresi geçersiz.");
    const [hh,mm] = start.split(":").map(Number), startMinutes = hh*60+mm, endMinutes = startMinutes+duration;
    // 21:20 is the latest permitted lesson START, not the lesson end time.
    const key = slotKey({day,start});
    if (seen.has(key)) throw new HttpsError("already-exists", "Aynı gün ve başlangıç saati birden fazla eklenemez.");
    const dayIntervals = intervalsByDay.get(day) || [];
    if (dayIntervals.some(interval => startMinutes < interval.end && endMinutes > interval.start)) {
      throw new HttpsError("already-exists", "Aynı gün içinde birbiriyle çakışan ders saatleri tanımlanamaz.");
    }
    dayIntervals.push({start:startMinutes,end:endMinutes});
    intervalsByDay.set(day,dayIntervals);
    seen.add(key); clean.push({day,start,duration,active:true});
  }
  await db.ref("weeklyAvailability").set({ slots: clean, updatedAt: ServerValue.TIMESTAMP, updatedBy: adminUid });
  await db.ref("audit/availability").push({action:"weekly_availability_replaced",count:clean.length,actor:adminUid,at:ServerValue.TIMESTAMP});
  return { saved: true, count: clean.length };
});

exports.getAvailableLessonSlots = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const branch = cleanText(request.data?.branch,60), duration = Number(request.data?.duration);
  if (!ALLOWED_BRANCHES.has(branch) || ![10,20,30,40].includes(duration)) throw new HttpsError("invalid-argument","Branş veya ders süresi geçersiz.");
  const snap = await db.ref("weeklyAvailability/slots").get();
  const slots = snap.val() || [];
  const now = Date.now(), reservationsSnap = await db.ref("slotReservations").get();
  const reservations = reservationsSnap.val() || {};
  const available = slots.filter(s => s && s.active !== false && Number(s.duration) === duration && ALLOWED_DAYS.has(s.day))
    .map(s => {
      const id = slotKey(s), r = reservations[id];
      const status = !r ? "available" : (["pending_admin_approval","confirmed"].includes(r.status) || (r.status === "temporary" && Number(r.expiresAt||0) > now)) ? "reserved" : "available";
      return {id,day:s.day,start:s.start,duration:s.duration,status};
    });
  return { slots: available };
});

exports.reserveLessonSlots = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const slots = request.data?.slotIds, branch = cleanText(request.data?.branch,60), duration = Number(request.data?.duration);
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 3 || !ALLOWED_BRANCHES.has(branch) || ![10,20,30,40].includes(duration) || new Set(slots).size !== slots.length) {
    throw new HttpsError("invalid-argument","Ders saati seçimi geçersiz.");
  }
  const availabilitySnap = await db.ref("weeklyAvailability/slots").get(), configured = availabilitySnap.val() || [];
  const byId = new Map(configured.filter(s=>s&&s.active!==false).map(s=>[slotKey(s),s]));
  for (const id of slots) {
    const slot = byId.get(id);
    if (!slot || Number(slot.duration)!==duration) throw new HttpsError("failed-precondition","Seçilen ders saati artık uygun değil.");
  }
  const reservationId = randomBytes(24).toString("base64url"), expiresAt = Date.now()+24*60*60*1000;
  const root = db.ref("slotReservations");
  const result = await root.transaction(current => {
    const all = current || {}, now=Date.now();
    for (const id of slots) {
      const r=all[id];
      if (r && (["pending_admin_approval","confirmed"].includes(r.status) || (r.status==="temporary" && Number(r.expiresAt||0)>now))) return;
    }
    slots.forEach(id=>{all[id]={reservationId,branch,duration,status:"temporary",expiresAt,createdAt:now};});
    return all;
  });
  if (!result.committed) throw new HttpsError("aborted","Seçtiğiniz saatlerden en az biri bu sırada başka bir veli tarafından rezerve edildi. Lütfen yeniden seçim yapın.");
  return {reservationId,expiresAt,slots:slots.map(id=>({id,...byId.get(id)}))};
});

exports.submitApplication = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const application = validateApplication(request.data);
  const activeTariff = await getActiveTariff();
  application.priceQuote = calculateTrustedQuote(application.branch, application.lessonDuration, application.weeklyLessons, application.paymentDay, activeTariff);
  if (!application.consent.termsAccepted || !application.consent.privacyNoticeRead) throw new HttpsError("failed-precondition", "Gerekli bilgilendirme ve kabul alanları tamamlanmalı.");
  if (!application.termsVersion || !application.privacyNoticeVersion) throw new HttpsError("failed-precondition", "Koşul ve bilgilendirme metni sürümleri belirtilmeli.");
  if (!application.termsText || application.termsText.length < 500) throw new HttpsError("failed-precondition", "Başvuru tarihinde geçerli çalışma koşullarının tam metni eksik.");
  const ref = db.ref("applications").push();
  await ref.set({ ...application, status:"awaiting_admin_approval", createdAt: ServerValue.TIMESTAMP, updatedAt: ServerValue.TIMESTAMP,
    audit: [{ action: "application_submitted", actor: "applicant", at: ServerValue.TIMESTAMP }] });
  const reservationsRef = db.ref("slotReservations");
  const committed = await reservationsRef.transaction(current => {
    const all=current||{}, now=Date.now();
    for(const id of application.selectedSlotIds){
      const r=all[id];
      if(!r||r.reservationId!==application.reservationId||r.status!=="temporary"||Number(r.expiresAt||0)<now)return;
    }
    application.selectedSlotIds.forEach(id=>{all[id]={...all[id],status:"pending_admin_approval",applicationId:ref.key,expiresAt:null,submittedAt:now};});
    return all;
  });
  if(!committed.committed){await ref.remove();throw new HttpsError("failed-precondition","Ders saati rezervasyonunuzun süresi dolmuş veya geçersiz. Lütfen saatleri yeniden seçin.");}
  await queueParentNotification({applicationId:ref.key,event:"application_received",parentName:application.parentName,parentPhone:application.parentPhone,parentEmail:application.parentEmail,
    message:"RockJazz ön kayıt başvurunuzu aldık. Seçtiğiniz ders saatleri kurum yönetiminin incelemesi tamamlanana kadar korunacaktır. Başvurunuz incelendikten sonra sizinle iletişime geçeceğiz."});
  logger.info("Online application received", { applicationId: ref.key, language: application.submittedLanguage });
  return { applicationId: ref.key, status: "awaiting_admin_approval" };
});


/**
 * Renewal requests are deliberately stored separately from active student data.
 * A renewal token is a random, single-use secret; only its SHA-256 hash is stored.
 * Token issuance/verification delivery must be completed by an authenticated admin
 * workflow before this callable can be used in production.
 */

exports.createRenewalLink = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const studentId = cleanText(request.data?.studentId, 100);
  const prefill = request.data?.prefill;
  if (!studentId || studentId.includes("/") || studentId.includes(".") ||
      !prefill || typeof prefill !== "object" || Array.isArray(prefill)) {
    throw new HttpsError("invalid-argument", "Öğrenci numarası ve ön doldurma bilgileri gereklidir.");
  }
  const fields = ["studentName","birthDate","parentName","parentPhone","parentEmail","studentPhone","studentEmail","branch","lessonDuration","weeklyLessons","preferredDay","preferredTime","paymentDay"];
  const safePrefill = {};
  for (const field of fields) {
    if (prefill[field] !== undefined) safePrefill[field] = cleanText(String(prefill[field]), 150);
  }
  if (!safePrefill.studentName || !safePrefill.parentName || !safePrefill.parentPhone) {
    throw new HttpsError("invalid-argument", "Öğrenci ve veli temel bilgileri eksik.");
  }
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60 * 1000;
  await db.ref("renewalTokens/" + tokenHash).set({
    studentId, prefill: safePrefill, createdAt: now, expiresAt,
    createdBy: adminUid, usedAt: null, revokedAt: null
  });
  await db.ref("audit/renewalLinks").push({
    action: "renewal_link_created", studentId, actor: adminUid,
    createdAt: ServerValue.TIMESTAMP, expiresAt
  });
  const link = "https://rockjazz-onlinekayit.web.app/?renew=" + encodeURIComponent(rawToken);
  return { link, expiresAt, expiresInHours: 24 };
});

exports.getRenewalDetails = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const token = cleanText(request.data?.renewalToken, 256);
  if (token.length < 32) throw new HttpsError("invalid-argument", "Yenileme bağlantısı geçersiz.");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const snap = await db.ref("renewalTokens/" + tokenHash).get();
  const record = snap.val();
  if (!record || record.usedAt || record.revokedAt || !record.expiresAt || Number(record.expiresAt) < Date.now()) {
    throw new HttpsError("permission-denied", "Yenileme bağlantısı geçersiz veya süresi dolmuş.");
  }
  return { prefill: record.prefill || {}, expiresAt: record.expiresAt };
});

exports.submitRenewalRequest = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const data = request.data || {};
  const token = cleanText(data.renewalToken, 256);
  if (token.length < 32) throw new HttpsError("invalid-argument", "Yenileme bağlantısı geçersiz.");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const tokenRef = db.ref("renewalTokens/" + tokenHash);
  const tokenSnap = await tokenRef.get();
  if (!tokenSnap.exists()) throw new HttpsError("permission-denied", "Yenileme bağlantısı geçersiz veya süresi dolmuş.");
  const tokenRecord = tokenSnap.val() || {};
  if (tokenRecord.usedAt || tokenRecord.revokedAt || !tokenRecord.studentId ||
      !tokenRecord.expiresAt || Number(tokenRecord.expiresAt) < Date.now()) {
    throw new HttpsError("failed-precondition", "Yenileme bağlantısı kullanılmış veya süresi dolmuş.");
  }
  const changes = data.changes;
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw new HttpsError("invalid-argument", "Yenileme bilgileri geçersiz.");
  }
  const signerName = cleanText(changes.signerName, 100);
  const signatureData = cleanText(changes.signatureData, 200000);
  const termsVersion = cleanText(changes.termsVersion, 40);
  const privacyNoticeVersion = cleanText(changes.privacyNoticeVersion, 40);
  const termsText = cleanText(changes.termsText, 30000);
  if (!signerName || !signatureData.startsWith("data:image/png;base64,") || signatureData.length < 100 ||
      changes.termsAccepted !== true || !termsVersion || !privacyNoticeVersion) {
    throw new HttpsError("invalid-argument", "Yenileme için imza sahibi, imza ve koşul/KVKK onayları zorunludur.");
  }
  const allowedFields = ["parentName","parentPhone","parentEmail","studentPhone","studentEmail","preferredDay","preferredTime","branch","lessonDuration","weeklyLessons","paymentDay","notes"];
  const sanitized = {};
  for (const field of allowedFields) {
    if (changes[field] !== undefined) sanitized[field] = cleanText(changes[field], field === "notes" ? 700 : 150);
  }
  if (!sanitized.parentName || !sanitized.parentPhone || !sanitized.parentEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sanitized.parentEmail)) {
    throw new HttpsError("invalid-argument", "Veli adı, telefonu ve geçerli e-posta adresi zorunludur.");
  }
  // Atomically consume the one-time token and attach the pending request to it.
  const applicationRef = db.ref("renewalApplications").push();
  const pending = {
    studentId: tokenRecord.studentId,
    applicationType: "renewal",
    status: "awaiting_admin_approval",
    changes: sanitized,
    signerName, signatureData, termsAccepted: true, termsVersion, privacyNoticeVersion, termsText,
    baseSnapshot: tokenRecord.prefill || {},
    createdAt: ServerValue.TIMESTAMP,
    updatedAt: ServerValue.TIMESTAMP,
    audit: [{ action: "renewal_submitted", actor: "parent", at: ServerValue.TIMESTAMP }]
  };
  const transaction = await tokenRef.transaction(current => {
    if (!current || current.usedAt || current.revokedAt ||
        !current.expiresAt || Number(current.expiresAt) < Date.now() ||
        current.studentId !== tokenRecord.studentId) return;
    return { ...current, usedAt: Date.now(), renewalApplicationId: applicationRef.key };
  }, undefined, false);
  if (!transaction.committed) throw new HttpsError("already-exists", "Bu yenileme bağlantısı daha önce kullanılmış veya artık geçerli değil.");
  await applicationRef.set(pending);
  await queueParentNotification({applicationId:applicationRef.key,applicationType:"renewal",event:"renewal_received",parentName:sanitized.parentName,parentPhone:sanitized.parentPhone,parentEmail:sanitized.parentEmail,
    message:"RockJazz kayıt yenileme talebinizi aldık. Bilgileriniz kurum yönetimi tarafından incelenecek; onay sonrasında sizinle iletişime geçilecektir."});
  logger.info("Renewal request received", { renewalApplicationId: applicationRef.key });
  return { applicationId: applicationRef.key, status: "awaiting_admin_approval" };
});


exports.listRenewalApplications = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const snap = await db.ref("renewalApplications").limitToLast(100).get();
  const value = snap.val() || {};
  const applications = Object.entries(value).map(([id, item]) => ({
    id, studentId: item.studentId || "", applicationType: "renewal",
    status: item.status || "awaiting_admin_approval",
    parentName: item.changes?.parentName || "",
    parentPhone: item.changes?.parentPhone || "",
    createdAt: item.createdAt || null
  }));
  logger.info("Admin listed renewal applications", { adminUid, count: applications.length });
  return { applications, limit: 100, hasMore: applications.length === 100 };
});

exports.getRenewalApplication = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  if (!id || id.includes("/") || id.includes(".")) throw new HttpsError("invalid-argument", "Yenileme başvuru numarası geçersiz.");
  const snap = await db.ref("renewalApplications/" + id).get();
  if (!snap.exists()) throw new HttpsError("not-found", "Yenileme başvurusu bulunamadı.");
  logger.info("Admin opened renewal application", { adminUid, applicationId: id });
  return { application: { id, ...snap.val() } };
});

exports.listApplications = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const snap = await db.ref("applications").limitToLast(100).get();
  const value = snap.val() || {};
  const applications = Object.entries(value).map(([id, item]) => ({
    id, applicationType: item.applicationType || "new", status: item.status || "new_application",
    submittedLanguage: item.submittedLanguage || "tr", studentName: item.studentName || "",
    parentName: item.parentName || "", createdAt: item.createdAt || null,
    translationStatus: item.notes?.translationStatus || "not_required"
  }));
  logger.info("Admin listed applications", { adminUid, count: applications.length, capped: applications.length === 100 });
  return { applications, limit: 100, hasMore: applications.length === 100 };
});

exports.getApplication = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  if (!id || id.includes("/") || id.includes(".")) throw new HttpsError("invalid-argument", "Başvuru numarası geçersiz.");
  const snap = await db.ref("applications/" + id).get();
  if (!snap.exists()) throw new HttpsError("not-found", "Başvuru bulunamadı.");
  logger.info("Admin opened application", { adminUid, applicationId: id });
  return { application: { id, ...snap.val() } };
});

exports.saveTurkishTranslation = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  const translation = cleanText(request.data?.turkishTranslation, MAX_TEXT);
  if (!id || id.includes("/") || id.includes(".")) throw new HttpsError("invalid-argument", "Başvuru numarası geçersiz.");
  const ref = db.ref("applications/" + id);
  if (!(await ref.get()).exists()) throw new HttpsError("not-found", "Başvuru bulunamadı.");
  await ref.update({ "notes/turkishTranslation": translation, "notes/translationStatus": "admin_reviewed",
    "notes/reviewedBy": adminUid, "notes/reviewedAt": ServerValue.TIMESTAMP, updatedAt: ServerValue.TIMESTAMP });
  await ref.child("audit").push({ action: "translation_reviewed", actor: adminUid, at: ServerValue.TIMESTAMP });
  return { saved: true, translationStatus: "admin_reviewed" };
});


exports.prepareRenewalStudentUpdate = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  if (!id || id.includes("/") || id.includes(".")) throw new HttpsError("invalid-argument", "Yenileme başvuru numarası geçersiz.");
  const snap = await db.ref("renewalApplications/" + id).get();
  if (!snap.exists()) throw new HttpsError("not-found", "Yenileme başvurusu bulunamadı.");
  const a = snap.val() || {};
  if (a.status !== "approved") throw new HttpsError("failed-precondition", "Alan eşlemesi yalnızca onaylanmış yenileme başvurusu için hazırlanabilir.");
  const changes = a.changes || {};
  const baseline = a.baseSnapshot || {};
  const allowedFields = ["parentName","parentPhone","parentEmail","studentPhone","studentEmail","preferredDay","preferredTime"];
  const mapped = {}, beforeAfter = {};
  allowedFields.forEach(field => {
    const proposed = changes[field] === undefined ? "" : cleanText(String(changes[field]), 150);
    if (proposed && proposed !== String(baseline[field] ?? "")) {
      mapped[field] = proposed;
      beforeAfter[field] = { before: cleanText(String(baseline[field] ?? ""), 150), after: proposed };
    }
  });
  const proposalId = createHash("sha256").update(id + ":" + String(a.studentId)).digest("hex").slice(0,24);
  const proposal = {
    proposalId, applicationId:id, studentId:a.studentId, status:"awaiting_legacy_system_review",
    baselineSource:"renewal_link_prefill_snapshot", mappedFields:mapped, beforeAfter,
    signatureCaptured:!!a.signatureData, signerName:cleanText(a.signerName,100),
    termsVersion:cleanText(a.termsVersion,40), privacyNoticeVersion:cleanText(a.privacyNoticeVersion,40),
    createdAt:Date.now(), createdBy:adminUid,
    warning:"Karşılaştırma yalnızca yenileme bağlantısı oluşturulurken alınan ön doldurma görüntüsüne göredir. Canlı öğrenci kartı okunmamış ve değiştirilmemiştir; yönetici canlı kartla karşılaştırmadan uygulamayın."
  };
  const ref=db.ref("renewalUpdateProposals/" + proposalId);
  const result=await ref.transaction(current=>current||proposal);
  await db.ref("audit/renewalUpdateProposals").push({action:"renewal_update_proposal_prepared",applicationId:id,studentId:a.studentId,actor:adminUid,at:ServerValue.TIMESTAMP});
  return { proposal:result.snapshot.val(), studentRecordChanged:false };
});

exports.updateRenewalApplicationStatus = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  const status = cleanText(request.data?.status, 40);
  const allowed = new Set(["under_review", "correction_requested", "approved", "rejected"]);
  if (!id || id.includes("/") || id.includes(".") || !allowed.has(status)) {
    throw new HttpsError("invalid-argument", "Yenileme başvurusu veya durum bilgisi geçersiz.");
  }
  const ref = db.ref("renewalApplications/" + id);
  const snap = await ref.get();
  if (!snap.exists()) throw new HttpsError("not-found", "Yenileme başvurusu bulunamadı.");
  const current = snap.val() || {};
  if (["approved", "rejected"].includes(current.status)) {
    throw new HttpsError("failed-precondition", "Sonuçlandırılmış yenileme başvurusu yeniden değiştirilemez.");
  }
  await ref.update({ status, updatedAt: ServerValue.TIMESTAMP });
  await ref.child("audit").push({ action: "renewal_status_changed", status, actor: adminUid, at: ServerValue.TIMESTAMP });
  const msg=status==="approved"?"RockJazz kayıt yenileme talebiniz onaylandı. Yeni dönem programınızın kesinleşmesi için kurumumuz sizinle iletişime geçecektir.":status==="correction_requested"?"Kayıt yenileme talebinizde tamamlanması gereken bilgiler bulunuyor. Lütfen kurumumuzla iletişime geçin.":status==="rejected"?"Kayıt yenileme talebiniz kurum değerlendirmesi sonucunda onaylanamadı. Ayrıntı için kurumumuzla iletişime geçebilirsiniz.":"Kayıt yenileme talebiniz incelemeye alındı.";
  await queueParentNotification({applicationId:id,applicationType:"renewal",event:"renewal_"+status,parentName:current.changes?.parentName||"",parentPhone:current.changes?.parentPhone||"",parentEmail:current.changes?.parentEmail||"",message:msg});
  return { updated: true, status, studentRecordChanged: false };
});


exports.listNotificationQueue = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAdmin(request);
  const snap=await db.ref("notificationQueue").orderByChild("createdAt").limitToLast(100).get();
  const items=Object.entries(snap.val()||{}).map(([id,item])=>({id,...item})).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
  return {notifications:items};
});
exports.markNotificationHandled = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid=requireAdmin(request),id=cleanText(request.data?.notificationId,100);
  if(!id||id.includes("/")||id.includes("."))throw new HttpsError("invalid-argument","Bildirim kaydı geçersiz.");
  const ref=db.ref("notificationQueue/"+id),snap=await ref.get();
  if(!snap.exists())throw new HttpsError("not-found","Bildirim bulunamadı.");
  await ref.update({status:"handled",handledAt:ServerValue.TIMESTAMP,handledBy:adminUid});
  return {handled:true};
});

exports.listArchivedApplicationDocuments = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAdmin(request);
  const snap = await db.ref("applicationDocuments").orderByChild("archivedAt").limitToLast(100).get();
  const value = snap.val() || {};
  const documents = Object.entries(value).map(([id, item]) => ({
    id, applicationId: item.applicationId, documentType: item.documentType,
    studentName: item.studentName, parentName: item.parentName, branch: item.branch,
    archivedAt: item.archivedAt, submittedAt: item.submittedAt, termsVersion: item.termsVersion,
    priceQuote: item.priceQuote || null
  })).sort((a,b) => Number(b.archivedAt||0)-Number(a.archivedAt||0));
  return { documents };
});

exports.getArchivedApplicationDocument = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  if (!id || id.includes("/") || id.includes(".")) throw new HttpsError("invalid-argument", "Arşiv numarası geçersiz.");
  const snap = await db.ref("applicationDocuments/" + id).get();
  if (!snap.exists()) throw new HttpsError("not-found", "Arşiv belgesi bulunamadı.");
  return { document: snap.val() };
});

exports.archiveApplicationDocument = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  if (!id || id.includes("/") || id.includes(".")) throw new HttpsError("invalid-argument", "Başvuru numarası geçersiz.");
  const snap = await db.ref("applications/" + id).get();
  if (!snap.exists()) throw new HttpsError("not-found", "Başvuru bulunamadı.");
  const a = snap.val() || {};
  if (a.status !== "approved") throw new HttpsError("failed-precondition", "Belge arşivi yalnızca yönetici tarafından onaylanmış başvurular için oluşturulabilir.");
  if (!a.signatureData || !a.termsText || !a.consent?.termsAccepted || !a.consent?.privacyNoticeRead) {
    throw new HttpsError("failed-precondition", "İmza, tam koşul metni veya onay kaydı eksik.");
  }
  const archivedAt = Date.now();
  const documentRecord = {
    applicationId: id, documentType: "approved_application_and_terms_snapshot",
    studentName: a.studentName, parentName: a.parentName, parentPhone: a.parentPhone,
    branch: a.branch, lessonDuration: a.lessonDuration, weeklyLessons: a.weeklyLessons,
    preferredDay: a.preferredDay, preferredTime: a.preferredTime, paymentDay: a.paymentDay,
    priceQuote: a.priceQuote || null, termsText: a.termsText,
    termsVersion: a.termsVersion, privacyNoticeVersion: a.privacyNoticeVersion,
    consent: a.consent, signatureData: a.signatureData, signerName: a.signerName,
    submittedLanguage: a.submittedLanguage, submittedAt: a.createdAt || null,
    approvedAt: a.updatedAt || null, archivedAt, archivedBy: adminUid
  };
  const archiveResult = await db.ref("applicationDocuments/" + id).transaction(current => current ? undefined : documentRecord);
  if (!archiveResult.committed) throw new HttpsError("already-exists", "Bu başvuru belgesi daha önce arşivlenmiş; mevcut arşiv kaydı değiştirilmedi.");
  await db.ref("applications/" + id + "/audit").push({
    action: "document_archived", actor: adminUid, at: ServerValue.TIMESTAMP
  });
  return { archived: true, applicationId: id, archivedAt };
});

exports.archiveRenewalApplicationDocument = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid=requireAdmin(request), id=cleanText(request.data?.applicationId,100);
  if(!id||id.includes("/")||id.includes("."))throw new HttpsError("invalid-argument","Yenileme başvurusu geçersiz.");
  const snap=await db.ref("renewalApplications/"+id).get();
  if(!snap.exists())throw new HttpsError("not-found","Yenileme başvurusu bulunamadı.");
  const a=snap.val()||{};
  if(a.status!=="approved")throw new HttpsError("failed-precondition","Yalnızca onaylı yenileme başvuruları arşivlenebilir.");
  if(!a.signatureData||!a.termsText||!a.termsAccepted||!a.signerName)throw new HttpsError("failed-precondition","İmza veya kabul kanıtı eksik.");
  const archiveKey="renewal_"+id;
  const record={applicationId:archiveKey,sourceApplicationId:id,applicationType:"renewal",documentType:"approved_renewal_and_terms_snapshot",
    studentId:a.studentId,parentName:a.changes?.parentName||"",parentPhone:a.changes?.parentPhone||"",
    parentEmail:a.changes?.parentEmail||"",changes:a.changes||{},baseSnapshot:a.baseSnapshot||{},
    signerName:a.signerName,signatureData:a.signatureData,termsAccepted:a.termsAccepted,
    termsText:a.termsText,termsVersion:a.termsVersion,privacyNoticeVersion:a.privacyNoticeVersion,
    createdAt:a.createdAt||null,approvedAt:a.updatedAt||null,archivedAt:Date.now(),archivedBy:adminUid};
  const result=await db.ref("applicationDocuments/"+archiveKey).transaction(current=>current?undefined:record);
  if(!result.committed)throw new HttpsError("already-exists","Bu yenileme belgesi zaten arşivlenmiş.");
  await db.ref("renewalApplications/"+id+"/audit").push({action:"renewal_document_archived",actor:adminUid,at:ServerValue.TIMESTAMP});
  return {archived:true,applicationId:archiveKey,archivedAt:record.archivedAt};
});

exports.updateApplicationStatus = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const adminUid = requireAdmin(request);
  const id = cleanText(request.data?.applicationId, 100);
  const status = cleanText(request.data?.status, 40);
  const allowed = new Set(["under_review", "correction_requested", "approved", "rejected"]);
  if (!id || id.includes("/") || id.includes(".") || !allowed.has(status)) throw new HttpsError("invalid-argument", "Başvuru veya durum bilgisi geçersiz.");
  const ref = db.ref("applications/" + id);
  if (!(await ref.get()).exists()) throw new HttpsError("not-found", "Başvuru bulunamadı.");
  await ref.update({ status, updatedAt: ServerValue.TIMESTAMP });
  await ref.child("audit").push({ action: "status_changed", status, actor: adminUid, at: ServerValue.TIMESTAMP });
  const a=(await ref.get()).val()||{};
  if(Array.isArray(a.selectedSlotIds)&&a.selectedSlotIds.length){
    const reservationRef=db.ref("slotReservations");
    await reservationRef.transaction(current=>{
      const all=current||{};
      for(const slotId of a.selectedSlotIds){const slot=all[slotId];if(slot?.applicationId===id){if(status==="approved")all[slotId]={...slot,status:"confirmed",expiresAt:null};else if(status==="rejected")all[slotId]={...slot,status:"released",expiresAt:0};}}
      return all;
    });
  }
  const msg=status==="approved"?"RockJazz başvurunuz onaylandı. Ders programınızın kesinleşmesi için kurumumuz sizinle iletişime geçecektir.":status==="correction_requested"?"RockJazz başvurunuzda tamamlanması gereken bilgiler bulunuyor. Lütfen kurumumuzla iletişime geçin.":status==="rejected"?"RockJazz başvurunuz kurum değerlendirmesi sonucunda onaylanamadı. Ayrıntı için kurumumuzla iletişime geçebilirsiniz.":"RockJazz başvurunuz incelemeye alındı.";
  await queueParentNotification({applicationId:id,event:"application_"+status,parentName:a.parentName,parentPhone:a.parentPhone,parentEmail:a.parentEmail,message:msg});
  return { updated: true, status };
});
