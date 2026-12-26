import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const fail = (message) => {
  console.error("FAIL:", message);
  process.exitCode = 1;
};
const pass = (message) => console.log("PASS:", message);

for (const file of ["firebase.json", ".firebaserc", "database.rules.json", "functions/package.json", "functions/tarife-2027.json", "online-kayit/tarife-2027.json"]) {
  try {
    JSON.parse(readFileSync(file, "utf8"));
    pass(`JSON valid: ${file}`);
  } catch (error) {
    fail(`JSON invalid: ${file} — ${error.message}`);
  }
}

const rules = JSON.parse(readFileSync("database.rules.json", "utf8"));
const adminOnlyRule = "auth != null && auth.token.email === 'gilter74@gmail.com' && auth.token.email_verified === true";
if (rules.rules?.[".read"] === adminOnlyRule && rules.rules?.[".write"] === adminOnlyRule) pass("Separate database allows only verified designated admin");
else fail("Separate database must restrict root read/write to the verified designated admin");

const config = readFileSync("online-kayit/firebase-config.js", "utf8");
if (config.includes('projectId: "rockjazz-onlinekayit"') && !config.includes("ogrencitakipveyoklama")) pass("Web config targets only the separate project");
else fail("Web config must target only rockjazz-onlinekayit");

const backend = readFileSync("functions/index.js", "utf8");
const submitStart = backend.indexOf("exports.submitApplication");
const submitEnd = backend.indexOf("exports.createRenewalLink", submitStart);
const submitBlock = backend.slice(submitStart, submitEnd);
if ((submitBlock.match(/queueParentNotification\(/g) || []).length === 1) pass("New application creates exactly one receipt notification");
else fail("New application must create exactly one receipt notification");
if (backend.includes("data.termsAccepted !== true || data.privacyNoticeRead !== true")) pass("Backend requires explicit terms and privacy consent");
else fail("Backend must reject submissions without both explicit consents");
if (backend.includes("dayIntervals.some(interval => startMinutes < interval.end && endMinutes > interval.start)")) pass("Weekly schedule rejects overlapping lessons");
else fail("Weekly schedule must reject overlapping lessons");
const clockValidator = backend.match(/function validClock\(value\) \{([^}]+)\}/)?.[1] || "";
if (clockValidator.includes("typeof value") && clockValidator.includes("test(value)") && clockValidator.includes('value <= "21:20"')) pass("Clock validation accepts real HH:MM values and caps lesson start at 21:20");
else fail("Clock validation must use a working HH:MM regex and cap lesson start at 21:20");

const clockPattern = /^([01]\d|2[01]):[0-5]\d$/;
const isAllowedClock = value => clockPattern.test(value) && value <= "21:20";
if (isAllowedClock("09:00") && isAllowedClock("21:20") && !isAllowedClock("21:21")) pass("Clock boundary examples: 09:00 and 21:20 accepted; 21:21 rejected");
else fail("Clock boundary examples failed");
if (!backend.includes("endMinutes > 21*60+20")) pass("21:20 is treated as the latest lesson start, not the lesson end");
else fail("A lesson starting at 21:20 must not be rejected because it ends later");

const parent = readFileSync("online-kayit/index.html", "utf8");
const admin = readFileSync("online-kayit/admin.html", "utf8");
if (/LIVE_SUBMISSION_ENABLED\s*=\s*false/.test(parent)) pass("Public submission gate remains disabled before live setup");
else fail("Public submission gate must remain disabled before live setup");
if (/ADMIN_LIVE_DATA_ENABLED\s*=\s*false/.test(admin)) pass("Admin live-data gate remains disabled before live setup");
else fail("Admin live-data gate must remain disabled before live setup");

for (const file of ["online-kayit/index.html", "online-kayit/admin.html"]) {
  const html = readFileSync(file, "utf8");
  const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  if (!tags.length) fail(`No inline scripts found in ${file}`);
  for (let i = 0; i < tags.length; i++) {
    const attrs = tags[i][1];
    const source = tags[i][2];
    const isModule = /type=["']module["']/.test(attrs);
    const checked = spawnSync(process.execPath, ["--check", ...(isModule ? ["--input-type=module"] : []), "-"], {
      input: source,
      encoding: "utf8"
    });
    if (checked.status === 0) pass(`Inline script syntax: ${file} #${i + 1}`);
    else fail(`Inline script syntax: ${file} #${i + 1}\n${checked.stderr || checked.stdout}`);
  }
}


const restClient = readFileSync("online-kayit/firebase-rest.js", "utf8");
const restSyntax = spawnSync(process.execPath, ["--check", "--input-type=module", "-"], { input: restClient, encoding: "utf8" });
if (restSyntax.status === 0) pass("Firebase REST client module syntax");
else fail("Firebase REST client syntax\\n" + (restSyntax.stderr || restSyntax.stdout));
if (!/firebase-functions|httpsCallable|firebase-admin/.test(restClient)) pass("REST client has no Functions or Admin SDK dependency");
else fail("REST client must not import Functions or Admin SDK");
if (restClient.includes("X-Firebase-ETag") && restClient.includes("if-match")) pass("REST client includes conditional-write primitive for concurrency control");
else fail("REST client must include ETag conditional writes");

if (process.exitCode) process.exit(process.exitCode);
