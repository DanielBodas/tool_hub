import test from "node:test";
import assert from "node:assert/strict";
import { asDeviceSubscription, authorizeReminder, familyPushConfig, isBrowserJson, validBrowserEndpoint } from "./pushServer.ts";

const publicKey = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64url");
const privateKey = Buffer.alloc(32, 2).toString("base64url");
const auth = Buffer.alloc(16, 3).toString("base64url");
const cronSecret = "synthetic-branch-only-cron-secret-32";
const endpoint = "https://fcm.googleapis.com/fcm/send/testing";
const preview = new URL("https://toolhub.example.test");

test("accepts known browser push origins only", () => {
  for (const url of [endpoint, "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a"]) assert.ok(validBrowserEndpoint(url));
  for (const url of [
    "http://fcm.googleapis.com/fcm/send/a",
    "https://web.push.apple.com.evil.example/a",
    "https://notweb.push.apple.com/a",
    "https://fcm.googleapis.com:8443/fcm/send/a",
    "https://test@fcm.googleapis.com/fcm/send/a",
    "https://updates.push.services.mozilla.com/a#other",
    "https://web.push.apple.com/",
    "https://127.0.0.1/a",
  ]) assert.equal(validBrowserEndpoint(url), false, url);
  assert.deepEqual(asDeviceSubscription({ endpoint, expirationTime: null, keys: { p256dh: publicKey, auth } }), {
    endpoint, keys: { p256dh: publicKey, auth },
  });
  assert.equal(asDeviceSubscription({ endpoint, keys: { p256dh: publicKey + "=", auth } }), null);
  assert.equal(asDeviceSubscription({ endpoint, keys: { p256dh: publicKey, auth: "short" } }), null);
});

test("registration requests reject cross-origin and non-JSON inputs", () => {
  const request = (origin: string, site: string, type = "application/json") => new Request(new URL("/api/family-calendar/push", preview), {
    method: "POST", headers: { origin, "sec-fetch-site": site, "content-type": type },
  });
  assert.ok(isBrowserJson(request(preview.origin, "same-origin", "application/json; charset=utf-8")));
  assert.ok(!isBrowserJson(request("https://another.example.test", "same-site")));
  assert.ok(!isBrowserJson(request(preview.origin, "cross-site")));
  assert.ok(!isBrowserJson(request(preview.origin, "same-origin", "text/plain")));
});

test("push requires exact branch, protected Preview, isolated DB and valid configuration", () => {
  const env = {
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "dot/family-calendar",
    FAMILY_CALENDAR_PREVIEW_PUSH: "1",
    FAMILY_CALENDAR_PROTECTED_PREVIEW: "1",
    FAMILY_CALENDAR_DB_NAME: "toolhub_family_calendar_preview",
    FAMILY_CALENDAR_VAPID_PUBLIC_KEY: publicKey,
    FAMILY_CALENDAR_VAPID_PRIVATE_KEY: privateKey,
    CRON_SECRET: cronSecret,
  };
  const old = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const config = familyPushConfig();
    assert.ok(config);
    assert.ok(authorizeReminder(new Request(preview, { headers: { Authorization: "Bearer " + cronSecret } }), config));
    assert.ok(!authorizeReminder(new Request(preview, { headers: { Authorization: "Bearer invalid" } }), config));
    for (const [key, value] of Object.entries({
      VERCEL_ENV: "production",
      VERCEL_GIT_COMMIT_REF: "main",
      FAMILY_CALENDAR_DB_NAME: "toolhub_family_calendar_prod",
      FAMILY_CALENDAR_PROTECTED_PREVIEW: "0",
      CRON_SECRET: "short",
    })) {
      process.env[key] = value;
      assert.equal(familyPushConfig(), null, key);
      process.env[key] = env[key as keyof typeof env];
    }
  } finally {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
