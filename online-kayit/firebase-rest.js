// RockJazz Online Kayıt Merkezi — Firebase REST client (HTML/browser only).
// No Node.js, npm, Cloud Functions or Admin SDK.
// Tokens remain in memory; never persist passwords or refresh tokens in localStorage.
const API_KEY = "AIzaSyD6B8NZL33KhYsBffMxHwG84jhUZGwpYrI";
const AUTH_BASE = "https://identitytoolkit.googleapis.com/v1";
const TOKEN_BASE = "https://securetoken.googleapis.com/v1";
const DB_BASE = "https://rockjazz-onlinekayit-default-rtdb.europe-west1.firebasedatabase.app";

let session = null;

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = body?.error?.message || `HTTP_${response.status}`;
    const messages = {
      EMAIL_NOT_VERIFIED: "E-posta adresinizi doğrulamanız gerekiyor.",
      INVALID_PASSWORD: "E-posta veya şifre hatalı.",
      EMAIL_NOT_FOUND: "Bu e-posta ile kayıtlı hesap bulunamadı.",
      USER_DISABLED: "Bu hesap devre dışı bırakılmış.",
      PERMISSION_DENIED: "Bu işlem için Firebase veritabanı izni bulunmuyor.",
      EXPIRED_TOKEN: "Oturum süresi doldu. Yeniden giriş yapın."
    };
    throw new Error(messages[code] || code.replaceAll("_", " "));
  }
  return { data: body, etag: response.headers.get("ETag") };
}

function remember(data) {
  session = {
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresAt: Date.now() + Math.max(1, Number(data.expiresIn || 3600) - 60) * 1000,
    localId: data.localId,
    email: data.email,
    emailVerified: false
  };
  return session;
}

export function currentUser() {
  return session ? { uid: session.localId, email: session.email, emailVerified: session.emailVerified } : null;
}

export async function signIn(email, password) {
  const { data } = await request(`${AUTH_BASE}/accounts:signInWithPassword?key=${API_KEY}`, {
    method: "POST", body: JSON.stringify({ email: String(email).trim(), password, returnSecureToken: true })
  });
  remember(data);
  await reloadUser();
  return currentUser();
}

export async function reloadUser() {
  if (!session?.idToken) throw new Error("Önce giriş yapın.");
  const { data } = await request(`${AUTH_BASE}/accounts:lookup?key=${API_KEY}`, {
    method: "POST", body: JSON.stringify({ idToken: session.idToken })
  });
  const user = data.users?.[0];
  if (!user) throw new Error("Kullanıcı bilgisi alınamadı.");
  session.email = user.email || session.email;
  session.emailVerified = user.emailVerified === true;
  return currentUser();
}

export async function sendVerificationEmail() {
  if (!session?.idToken) throw new Error("Önce giriş yapın.");
  await request(`${AUTH_BASE}/accounts:sendOobCode?key=${API_KEY}`, {
    method: "POST", body: JSON.stringify({ requestType: "VERIFY_EMAIL", idToken: session.idToken })
  });
}

export function signOut() {
  session = null;
}

async function validToken() {
  if (!session?.idToken) throw new Error("Giriş gerekli.");
  if (Date.now() < session.expiresAt) return session.idToken;
  const { data } = await request(`${TOKEN_BASE}/v1/token?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refreshToken })
  });
  session.idToken = data.id_token;
  session.refreshToken = data.refresh_token;
  session.expiresAt = Date.now() + Math.max(1, Number(data.expires_in || 3600) - 60) * 1000;
  return session.idToken;
}

function dbUrl(path, token, query = "") {
  const clean = String(path).replace(/^\/+|\/+$/g, "");
  return `${DB_BASE}/${clean}.json?auth=${encodeURIComponent(token)}${query}`;
}

export async function dbGet(path) {
  const token = await validToken();
  const { data, etag } = await request(dbUrl(path, token), { headers: { "X-Firebase-ETag": "true" } });
  return { value: data, etag };
}

export async function dbPut(path, value) {
  const token = await validToken();
  return (await request(dbUrl(path, token), { method: "PUT", body: JSON.stringify(value) })).data;
}

export async function dbPost(path, value) {
  const token = await validToken();
  return (await request(dbUrl(path, token), { method: "POST", body: JSON.stringify(value) })).data;
}

export async function dbPatch(path, value) {
  const token = await validToken();
  return (await request(dbUrl(path, token), { method: "PATCH", body: JSON.stringify(value) })).data;
}

export async function dbDelete(path) {
  const token = await validToken();
  return (await request(dbUrl(path, token), { method: "DELETE" })).data;
}

// Compare-and-set primitive for safe concurrent updates.
// The caller must re-check all business invariants after a 412 conflict.
export async function dbCompareAndSet(path, transform, maxAttempts = 5) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const token = await validToken();
    const { value, etag } = await dbGet(path);
    const next = transform(value);
    const result = await fetch(dbUrl(path, token), {
      method: "PUT",
      headers: { "Content-Type": "application/json", "if-match": etag || "null_etag" },
      body: JSON.stringify(next)
    });
    if (result.status === 412) continue;
    const body = await result.json().catch(() => ({}));
    if (!result.ok) throw new Error(body?.error || `HTTP_${result.status}`);
    return body;
  }
  throw new Error("Kayıt eşzamanlı olarak değişti. Lütfen tekrar deneyin.");
}

export const REST_CONFIGURATION = Object.freeze({
  projectId: "rockjazz-onlinekayit",
  databaseRegion: "europe-west1",
  backend: "Firebase Authentication REST + Realtime Database REST",
  functionsRequired: false
});
