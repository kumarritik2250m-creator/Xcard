import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isExcludedChatApp,
  parsePaymentText,
  channelOf
} from "../src/payment-engine.js";
import {
  sanitizeNotificationMessage,
  isEligibleUnknownFinancialMessage
} from "../src/sync-core.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("anchored x.android exclusion blocks X/Twitter without dropping banking apps", () => {
  for (const pkg of ["com.amex.android", "com.kotak.max.android", "com.axis.flex.android", "com.hdfcbank.x.android"]) {
    assert.equal(isExcludedChatApp(pkg), false, `Must NOT exclude ${pkg}`);
    const parsed = parsePaymentText("Rs 500 debited from A/c XX1234. Ref 412345678901", {
      packageName: pkg,
      source: "notification",
      postTime: 1700000000000
    });
    assert.ok(parsed, `Should parse payment notification from ${pkg}`);
    assert.equal(
      isEligibleUnknownFinancialMessage({
        packageName: pkg,
        title: "Alert",
        text: "Rs 500 due on 12 Jan for card XX1234"
      }),
      true,
      `Unknown financial filter must NOT drop ${pkg}`
    );
  }
  for (const pkg of ["com.x.android", "x.android", "com.twitter.android"]) {
    assert.equal(isExcludedChatApp(pkg), true, `Must exclude ${pkg}`);
    assert.equal(
      isEligibleUnknownFinancialMessage({
        packageName: pkg,
        title: "Alert",
        text: "Rs 500 debited from A/c XX1234"
      }),
      false,
      `Unknown financial filter must drop ${pkg}`
    );
  }
});

test("bank attribution prefers posting bank package, SMS header, and account context on transfers", () => {
  const boiToKotak = parsePaymentText(
    "Rs 500 debited from your A/c XX0482 and credited to Kotak A/c XX6548",
    { packageName: "com.boi.app", source: "notification", postTime: 1700000000000 }
  );
  assert.equal(boiToKotak?.bankKey, "boi");
  assert.equal(boiToKotak?.bankName, "Bank of India");
  assert.equal(boiToKotak?.accountHint, "0482");
  assert.equal(boiToKotak?.direction, "expense");

  const sbiToHdfc = parsePaymentText(
    "Rs 1000 debited from your A/c XX1111 sent to HDFC Bank",
    { packageName: "com.sbi.lotusintouch", source: "notification", postTime: 1700000000000 }
  );
  assert.equal(sbiToHdfc?.bankKey, "sbi");
  assert.equal(sbiToHdfc?.bankName, "State Bank of India");

  const axisToIcici = parsePaymentText(
    "Rs 250 debited from Axis A/c XX2222 transferred to ICICI A/c XX3333",
    { packageName: "com.google.android.apps.messaging", source: "notification", postTime: 1700000000000 }
  );
  assert.equal(axisToIcici?.bankKey, "axis");
  assert.equal(axisToIcici?.bankName, "Axis Bank");
  assert.equal(axisToIcici?.accountHint, "2222");

  const smsHeader = parsePaymentText(
    "Rs 500 debited from A/c XX0482 sent to HDFC Bank",
    { packageName: "com.custom.textapp", title: "VK-BOIIND", source: "notification", postTime: 1700000000000 }
  );
  assert.equal(smsHeader?.bankKey, "boi");
  assert.equal(smsHeader?.sender, "VK-BOIIND");
  assert.equal(channelOf(smsHeader), "sms");
});

test("sanitizeNotificationMessage masks account numbers while preserving Ref no / Ref No. / Ref Number IDs", () => {
  assert.equal(
    sanitizeNotificationMessage("A/c 123456789012 debited Rs 500. Ref no 412345678901"),
    "A/c XX9012 debited Rs 500. Ref no 412345678901"
  );
  assert.equal(
    sanitizeNotificationMessage("A/c 123456789012 debited Rs 500. Ref No. 412345678901"),
    "A/c XX9012 debited Rs 500. Ref No. 412345678901"
  );
  assert.equal(
    sanitizeNotificationMessage("A/c 123456789012 debited Rs 500. Ref Number: 412345678901"),
    "A/c XX9012 debited Rs 500. Ref Number: 412345678901"
  );
  assert.equal(
    sanitizeNotificationMessage("A/c 123456789012 debited Rs 500. Txn ID 412345678901"),
    "A/c XX9012 debited Rs 500. Txn ID 412345678901"
  );
});

test("native, plugin, manifest, backend, and CI workflow fixes remain intact", () => {
  const nativeSrc = fs.readFileSync(path.join(root, "src/native.js"), "utf8");
  assert.ok(nativeSrc.includes("XcardNotificationReader.markAlertDone"));
  assert.ok(nativeSrc.includes("title:n.title||''"));
  assert.ok(nativeSrc.includes("function resetAlertState()"));
  assert.ok(nativeSrc.includes("const a=await syncWholeApp();\n    if(a===null)return;"));

  const listenerSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardNotificationListener.java"),
    "utf8"
  );
  assert.ok(listenerSrc.includes("synchronized(ALERT_DISPATCH_LOCK){\n   for(PendingSpeech p:items)"));

  const pluginSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardNotificationReaderPlugin.java"),
    "utf8"
  );
  assert.ok(pluginSrc.includes("public void markAlertDone(PluginCall call)"));

  const scannerManifest = fs.readFileSync(
    path.join(root, "plugins/xcard-scanner/android/src/main/AndroidManifest.xml"),
    "utf8"
  );
  assert.ok(scannerManifest.includes("android.permission.VIBRATE"));

  const functionsSrc = fs.readFileSync(path.join(root, "functions/index.js"), "utf8");
  assert.ok(functionsSrc.includes('((from.match(/@([^> ]+)/)||[])[1]||"Bank email")'));

  const androidApkWf = fs.readFileSync(path.join(root, ".github/workflows/android-apk.yml"), "utf8");
  assert.ok(androidApkWf.includes("cp android-config/google-services.json android/app/google-services.json"));
  assert.ok(androidApkWf.includes("cp ci/debug.keystore android/app/debug.keystore"));

  const buildApkWf = fs.readFileSync(path.join(root, ".github/workflows/build-apk.yml"), "utf8");
  assert.ok(buildApkWf.includes('re.search(r"debug\\s*\\{\\s*signingConfig\\s+signingConfigs\\.debug\\s*\\}", s)'));
  assert.ok(!buildApkWf.includes("\\\\n\\\\napply plugin"));
});
