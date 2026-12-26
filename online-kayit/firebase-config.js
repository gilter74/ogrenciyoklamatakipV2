// RockJazz Online Kayıt Merkezi — public web app configuration.
// This file contains Firebase's public web configuration only.
// Never place Admin SDK credentials or service-account private keys here.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFunctions } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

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
