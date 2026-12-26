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
const ALLOWED_BRANCHES = new Set(["Gitar", "Bağlama", "Piyano", "Ukulele", "Bateri", "Şan", "Satranç", "Robotik / Yapay Zekâ"]);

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
  const parentName = cleanText(data.parentName, 100);
  const parentPhone = cleanText(data.parentPhone, 25);
  const parentEmail = cleanText(data.parentEmail, 120);
  const branch = cleanText(data.branch, 60);
  const notes = cleanText(data.notes, 700);
  if (!studentName || !parentName || !parentPhone || !parentEmail || !branch) throw new HttpsError("invalid-argument", "Zorunlu alanlardan biri eksik.");
  if (!ALLOWED_BRANCHES.has(branch)) throw new HttpsError("invalid-argument", "Branş seçimi geçersiz.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) throw new HttpsError("invalid-argument", "E-posta adresi geçersiz.");
  return {
    submittedLanguage: language,
    studentName, birthDate: cleanText(data.birthDate, 10), studentPhone: cleanText(data.studentPhone, 25),
    studentEmail: cleanText(data.studentEmail, 120), parentName, parentPhone, parentEmail,
    relation: cleanText(data.relation, 30), secondParentName: cleanText(data.secondParentName, 100),
    secondParentPhone: cleanText(data.secondParentPhone, 25), emergencyName: cleanText(data.emergencyName, 100),
    emergencyPhone: cleanText(data.emergencyPhone, 25), branch,
    lessonDuration: cleanText(data.lessonDuration, 3), weeklyLessons: cleanText(data.weeklyLessons, 1),
    preferredDay: cleanText(data.preferredDay, 30), preferredTime: cleanText(data.preferredTime, 30),
    otherDay: cleanText(data.otherDay, 30), paymentDay: cleanText(data.paymentDay, 2),
    programLength: cleanText(data.programLength, 2),
    notes: {
      originalText: notes, originalLanguage: language, turkishTranslation: "",
      translationStatus: language === "tr" || !notes ? "not_required" : "pending",
      translationProvider: "", translatedAt: null, reviewedBy: null, reviewedAt: null, translationNote: ""
    },
    status: "new_application", applicationType: "new",
    signatureData: cleanText(data.signatureData, 200000),
    termsVersion: cleanText(data.termsVersion, 40), privacyNoticeVersion: cleanText(data.privacyNoticeVersion, 40),
    consent: { termsAccepted: data.termsAccepted === true, privacyNoticeRead: data.privacyNoticeRead === true }
  };
}

exports.submitApplication = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  const application = validateApplication(request.data);
  if (!application.consent.termsAccepted || !application.consent.privacyNoticeRead) throw new HttpsError("failed-precondition", "Gerekli bilgilendirme ve kabul alanları tamamlanmalı.");
  if (!application.signatureData) throw new HttpsError("failed-precondition", "İmza alanı boş olamaz.");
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
