package com.xcard.notificationreader;

public class XcardAlertGuardTest {
    static int passed = 0;
    static int failed = 0;

    static void check(String name, boolean ok) {
        if (ok) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            failed++;
            System.out.println("FAIL: " + name);
        }
    }

    public static void main(String[] args) {
        long now = 1_797_850_000_000L;
        long baselineAt = now - 30L * 60_000L;
        long oldTime = now - 2L * 60L * 60_000L;

        // 1) Ignore XCard's own notifications, group summaries, and ongoing notifications.
        check("Ignores XCard own notifications",
            XcardAlertGuard.isIgnoredNotification("com.xcard.app", "com.xcard.app", false, false));
        check("Ignores group summary notifications",
            XcardAlertGuard.isIgnoredNotification("com.google.android.apps.messaging", "com.xcard.app", true, false));
        check("Ignores ongoing notifications",
            XcardAlertGuard.isIgnoredNotification("com.google.android.apps.messaging", "com.xcard.app", false, true));
        check("Allows real non-summary payment notification",
            !XcardAlertGuard.isIgnoredNotification("com.kotak.bank", "com.xcard.app", false, false));

        // 2) Effective event time preserves historical n.when on re-posted notifications.
        check("Uses old notification.when instead of bumped postTime",
            XcardAlertGuard.effectiveEventTime(oldTime, now) == oldTime);
        check("Blocks re-posted old ₹1 SONU KUMAR notification even when postTime is now",
            XcardAlertGuard.isStaleOrPreBaseline(
                XcardAlertGuard.effectiveEventTime(oldTime, now), baselineAt, now, XcardAlertGuard.DEFAULT_MAX_AGE_MS));
        check("Allows fresh payment timestamp",
            !XcardAlertGuard.isStaleOrPreBaseline(
                XcardAlertGuard.effectiveEventTime(now - 5_000L, now), baselineAt, now, XcardAlertGuard.DEFAULT_MAX_AGE_MS));

        // 3) Stable alert keys and content re-post detection.
        XcardPaymentParser.Payment sonu1 = XcardPaymentParser.parse(
            "₹1.00 sent to SONU KUMAR", "Amount debited from XX6548. Check out details.", "com.kotak.bank");
        check("SONU KUMAR sample payment parses as expense ₹1", sonu1 != null && "expense".equals(sonu1.direction) && sonu1.amount == 1.0);

        String c1 = XcardAlertGuard.computeContentKey(sonu1, "com.google.android.apps.messaging", "0|msg|1", "Amount debited from XX6548. Check out details.");
        String c1Repost = XcardAlertGuard.computeContentKey(sonu1, "com.google.android.apps.messaging", "0|msg|1", "Amount debited from XX6548. Check out details.");
        check("Identical re-post produces identical content key", c1.equals(c1Repost));

        // Re-post with n.when == 0 (missing explicit time) -> MUST be blocked as duplicate.
        check("Re-post without explicit event time is blocked",
            XcardAlertGuard.isContentRepostDuplicate(now - 60_000L, now, false, false));
        // Re-post with FLAG_ONLY_ALERT_ONCE -> MUST be blocked.
        check("Re-post with ONLY_ALERT_ONCE is blocked",
            XcardAlertGuard.isContentRepostDuplicate(now - 60_000L, now, true, true));
        // Re-post with unchanged timestamp -> MUST be blocked.
        check("Re-post with same event time is blocked",
            XcardAlertGuard.isContentRepostDuplicate(now - 5_000L, now - 4_500L, true, false));

        // Two genuinely separate ₹1 payments:
        // Case A: different notification key -> different content key -> both alert!
        String c2DiffKey = XcardAlertGuard.computeContentKey(sonu1, "com.google.android.apps.messaging", "0|msg|2", "Amount debited from XX6548. Check out details.");
        check("Two separate ₹1 notifications with different keys have distinct content keys", !c1.equals(c2DiffKey));

        // Case B: same notification key, explicit new message timestamp -> allowed!
        check("Two separate ₹1 messages with distinct explicit timestamps both alert",
            !XcardAlertGuard.isContentRepostDuplicate(now - 120_000L, now - 5_000L, true, false));

        // Case C: different UTR references -> distinct alert keys even with same amount and time!
        XcardPaymentParser.Payment ref1 = XcardPaymentParser.parse(
            "Kotak Bank", "Rs.1.00 debited from A/c XX6548 UPI Ref 535500000001", "com.kotak.bank");
        XcardPaymentParser.Payment ref2 = XcardPaymentParser.parse(
            "Kotak Bank", "Rs.1.00 debited from A/c XX6548 UPI Ref 535500000002", "com.kotak.bank");
        String ak1 = XcardAlertGuard.computeAlertKey(ref1, "com.kotak.bank", "0|k|1", "Kotak Bank", "body1", now);
        String ak1Repost = XcardAlertGuard.computeAlertKey(ref1, "com.kotak.bank", "0|k|99", "Kotak Bank", "body1", now + 60_000L);
        String ak2 = XcardAlertGuard.computeAlertKey(ref2, "com.kotak.bank", "0|k|1", "Kotak Bank", "body2", now);
        check("Same UTR across re-post/reconnect yields identical stable alertKey", ak1.equals(ak1Repost));
        check("Different UTRs of same amount yield distinct alertKeys", !ak1.equals(ak2));

        // Ordinary SMS produces null payment.
        check("Ordinary received SMS is rejected",
            XcardPaymentParser.parse("Friend", "Hi, call me back", "com.google.android.apps.messaging") == null);
        check("Ordinary sent SMS is rejected",
            XcardPaymentParser.parse("Me", "Okay done", "com.google.android.apps.messaging") == null);

        // 4) Cross-source deduplication (App notification <-> SMS).
        check("channelOfPackage identifies SMS apps",
            "sms".equals(XcardAlertGuard.channelOfPackage("com.google.android.apps.messaging"))
            && "sms".equals(XcardAlertGuard.channelOfPackage("com.android.mms"))
            && "sms".equals(XcardAlertGuard.channelOfPackage("com.miui.mms")));
        check("channelOfPackage identifies payment/bank apps",
            "app".equals(XcardAlertGuard.channelOfPackage("com.kotak.bank"))
            && "app".equals(XcardAlertGuard.channelOfPackage("com.phonepe.app")));

        XcardPaymentParser.Payment appIn = XcardPaymentParser.parse(
            "Kotak Bank", "₹1.00 credited to your Kotak Bank A/c XX6548 from TEST SENDER", "com.kotak.bank");
        XcardPaymentParser.Payment smsIn = XcardPaymentParser.parse(
            "VK-KOTAKB", "Received Rs.1.00 in your Kotak Bank AC 6548 from TEST SENDER UPI Ref 535512345678", "com.google.android.apps.messaging");
        check("Same incoming payment via App + SMS matches cross-source (App->SMS)",
            XcardAlertGuard.isCrossSourceMatch(
                "app", appIn.direction, Math.round(appIn.amount * 100), appIn.bankName, appIn.accountHint, appIn.party, appIn.reference, now,
                "sms", smsIn.direction, Math.round(smsIn.amount * 100), smsIn.bankName, smsIn.accountHint, smsIn.party, smsIn.reference, now + 15_000L));
        check("Same incoming payment via SMS + App matches cross-source (SMS->App)",
            XcardAlertGuard.isCrossSourceMatch(
                "sms", smsIn.direction, Math.round(smsIn.amount * 100), smsIn.bankName, smsIn.accountHint, smsIn.party, smsIn.reference, now,
                "app", appIn.direction, Math.round(appIn.amount * 100), appIn.bankName, appIn.accountHint, appIn.party, appIn.reference, now + 15_000L));

        // Same payment where UPI app has no accountHint/bankName yet, matched by counterparty + amount + direction + time.
        check("UPI app without account suffix matches SMS by direction, amount, party, window",
            XcardAlertGuard.isCrossSourceMatch(
                "app", "income", 100L, "", "", "TEST SENDER", "", now,
                "sms", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "535512345678", now + 20_000L));

        // Legitimate separate transactions MUST NOT collapse:
        check("Same-channel payments (app + app) do NOT collapse cross-source",
            !XcardAlertGuard.isCrossSourceMatch(
                "app", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "", now,
                "app", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "", now + 10_000L));
        check("Different bank account suffixes (1111 vs 6548) do NOT collapse",
            !XcardAlertGuard.isCrossSourceMatch(
                "app", "income", 100L, "HDFC Bank", "1111", "TEST SENDER", "", now,
                "sms", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "", now + 10_000L));
        check("Own-account transfer legs (BOI expense 0482 vs Kotak income 6548, same UTR) do NOT collapse",
            !XcardAlertGuard.isCrossSourceMatch(
                "app", "expense", 100L, "Bank of India", "0482", "TEST SENDER", "535512345678", now,
                "sms", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "535512345678", now + 5_000L));
        check("Different UTR references do NOT collapse even with same amount and account",
            !XcardAlertGuard.isCrossSourceMatch(
                "app", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "535500000001", now,
                "sms", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "535500000002", now + 5_000L));
        check("Cross-source outside 3-minute window does NOT collapse",
            !XcardAlertGuard.isCrossSourceMatch(
                "app", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "", now,
                "sms", "income", 100L, "Kotak Mahindra Bank", "6548", "TEST SENDER", "", now + 5L * 60_000L));
        check("Banking apps ending in x.android are NOT excluded",
            !XcardAlertGuard.isExcludedChatApp("com.amex.android")
                && !XcardAlertGuard.isExcludedChatApp("com.kotak.max.android")
                && !XcardAlertGuard.isExcludedChatApp("com.axis.flex.android")
                && !XcardAlertGuard.isExcludedChatApp("com.hdfcbank.x.android"));
        check("X/Twitter Android packages remain excluded",
            XcardAlertGuard.isExcludedChatApp("com.x.android")
                && XcardAlertGuard.isExcludedChatApp("x.android")
                && XcardAlertGuard.isExcludedChatApp("com.twitter.android"));

        System.out.println("\nRESULT: " + passed + " passed, " + failed + " failed.");
        if (failed > 0) System.exit(1);
    }
}
