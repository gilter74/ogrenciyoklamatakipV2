const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase, ServerValue } = require("firebase-admin/database");
const { logger } = require("firebase-functions");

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
  if (!signatureData.startsWith("data:image/png;base64,") || signatureData.length < 100) throw new HttpsError("invalid-argument", "İmza verisi geçersiz.");

  return {
    submittedLanguage: language,
    studentName, birthDate, studentPhone: cleanText(data.studentPhone, 25),
    studentEmail: cleanText(data.studentEmail, 120), parentName, parentPhone, parentEmail, signerName,
    relation: cleanText(data.relation, 30), secondParentName: cleanText(data.secondParentName, 100),
    secondParentPhone: cleanText(data.secondParentPhone, 25), emergencyName: cleanText(data.emergencyName, 100),
    emergencyPhone: cleanText(data.emergencyPhone, 25), branch,
    lessonDuration, weeklyLessons, preferredDay, preferredTime,
    otherDay: cleanText(data.otherDay, 30), paymentDay, programLength,
    notes: {
      originalText: notes, originalLanguage: language, turkishTranslation: "",
      translationStatus: language === "tr" || !notes ? "not_required" : "pending",
      translationProvider: "", translatedAt: null, reviewedBy: null, reviewedAt: null, translationNote: ""
    },
    status: "new_application", applicationType: "new", signatureData,
    termsVersion: cleanText(data.termsVersion, 40), privacyNoticeVersion: cleanText(data.privacyNoticeVersion, 40),
    consent: { termsAccepted: data.termsAccepted === true, privacyNoticeRead: data.privacyNoticeRead === true }
  };
}

exports.submitApplication = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const application = validateApplication(request.data);
  if (!application.consent.termsAccepted || !application.consent.privacyNoticeRead) throw new HttpsError("failed-precondition", "Gerekli bilgilendirme ve kabul alanları tamamlanmalı.");
  if (!application.termsVersion || !application.privacyNoticeVersion) throw new HttpsError("failed-precondition", "Koşul ve bilgilendirme metni sürümleri belirtilmeli.");
  const ref = db.ref("applications").push();
  await ref.set({ ...application, createdAt: ServerValue.TIMESTAMP, updatedAt: ServerValue.TIMESTAMP,
    audit: [{ action: "application_submitted", actor: "applicant", at: ServerValue.TIMESTAMP }] });
  logger.info("Online application received", { applicationId: ref.key, language: application.submittedLanguage });
  return { applicationId: ref.key, status: "new_application" };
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
  return { updated: true, status };
});
