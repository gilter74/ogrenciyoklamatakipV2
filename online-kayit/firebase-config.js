// RockJazz Online Kayıt Merkezi — public web app configuration.
// This file contains Firebase's public web configuration only.
// Never place Admin SDK credentials or service-account private keys here.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js";

const firebaseConfig = {
  apiKey: "AIzaSyD6B8NZL33KhYsBffMxHwG84jhUZGwpYrI",
  authDomain: "rockjazz-onlinekayit.firebaseapp.com",
  projectId: "rockjazz-onlinekayit",
  storageBucket: "rockjazz-onlinekayit.firebasestorage.app",
  messagingSenderId: "678739316162",
  appId: "1:678739316162:web:8c79c9011eeb6a6dc25a5b"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const functions = getFunctions(app, "europe-west1");
export const getPublicTariff = httpsCallable(functions, "getPublicTariff");
export const getAvailableLessonSlots = httpsCallable(functions, "getAvailableLessonSlots");
export const reserveLessonSlots = httpsCallable(functions, "reserveLessonSlots");
export const setWeeklyAvailability = httpsCallable(functions, "saveWeeklyAvailability");
export const getApplicationQuote = httpsCallable(functions, "getApplicationQuote");
export const submitApplication = httpsCallable(functions, "submitApplication");
export const getRenewalDetails = httpsCallable(functions, "getRenewalDetails");
export const submitRenewalRequest = httpsCallable(functions, "submitRenewalRequest");

// App Check site key is intentionally unset until the real hosting domain is registered
// and the reCAPTCHA v3 key is created in Firebase Console.
const APP_CHECK_SITE_KEY = "REPLACE_WITH_ROCKJAZZ_RECAPTCHA_V3_SITE_KEY";
export let appCheckReady = false;
if (APP_CHECK_SITE_KEY && !APP_CHECK_SITE_KEY.startsWith("REPLACE_WITH_")) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(APP_CHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true
  });
  appCheckReady = true;
}
