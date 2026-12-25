package com.xcard.notificationreader;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Pure Java guard for native payment notification replay prevention and stable alert identity.
 * Prevents ordinary SMS updates, notification re-posts, group summaries, listener reconnects,
 * and XCard's own notifications from re-alerting historical transactions.
 */
final class XcardAlertGuard {
    static final long BASELINE_GRACE_MS = 60_000L;
    static final long DEFAULT_MAX_AGE_MS = 15L * 60L * 1000L;
    static final long REPOST_TIME_ADVANCE_MS = 1_000L;
    static final long CROSS_SOURCE_WINDOW_MS = 3L * 60L * 1000L;
    static final long ATM_CROSS_SOURCE_WINDOW_MS = 5L * 60L * 1000L;

    private XcardAlertGuard() {}

    private static final java.util.regex.Pattern EXCLUDED_CHAT_APPS = java.util.regex.Pattern.compile(
        "whatsapp|telegram|instagram|facebook|fb\\.orca|fb\\.katana|messenger|snapchat|discord|slack|microsoft\\.teams|org\\.thoughtcrime\\.securesms|signal|chrome|firefox|opera|brave|emmx|youtube|gm\\.android|google\\.android\\.gm|outlook|yahoomail|protonmail|twitter|^(?:com\\.)?x\\.android(?:\\.|$)|reddit|linkedin|skype|viber|wechat|tencent\\.mm|jp\\.naver\\.line|pinterest|tiktok|musically",
        java.util.regex.Pattern.CASE_INSENSITIVE
    );
    private static final java.util.regex.Pattern DLT_HEADER = java.util.regex.Pattern.compile(
        "^[A-Z]{2}-[A-Z0-9]{4,8}(?:-[A-Z])?$",
        java.util.regex.Pattern.CASE_INSENSITIVE
    );

    static boolean isExcludedChatApp(String pkg) {
        return pkg != null && !pkg.trim().isEmpty() && EXCLUDED_CHAT_APPS.matcher(pkg).find();
    }

    static boolean isSmsHeader(String sender) {
        return sender != null && DLT_HEADER.matcher(sender.trim()).matches();
    }

    static String channelOfPackage(String pkg) {
        String p = normalize(pkg);
        if (p.contains("messaging") || p.contains(".mms") || p.contains(".sms")
            || p.contains("android.mms") || p.contains("miui.mms") || p.contains("bank-sms")) {
            return "sms";
        }
        return "app";
    }

    static boolean isSameLocalDay(long timeA, long timeB) {
        if (timeA <= 0L || timeB <= 0L) return true;
        java.util.Calendar a = java.util.Calendar.getInstance();
        java.util.Calendar b = java.util.Calendar.getInstance();
        a.setTimeInMillis(timeA);
        b.setTimeInMillis(timeB);
        return a.get(java.util.Calendar.YEAR) == b.get(java.util.Calendar.YEAR)
            && a.get(java.util.Calendar.DAY_OF_YEAR) == b.get(java.util.Calendar.DAY_OF_YEAR);
    }

    static boolean isAtmPartyOrText(String text) {
        String t = normalize(text);
        return t.contains("atm") || t.contains("cash withdraw");
    }

    /**
     * Cross-source ATM withdrawal match (SMS <-> Bank Notification):
     * Same bank, expense/withdrawal direction, exact minor amount, same local calendar date,
     * within ATM_CROSS_SOURCE_WINDOW_MS (5 min), no conflicting UTR/reference.
     * Account suffix differences do not automatically block matching.
     */
    static boolean isAtmCrossSourceMatch(
            String channelA, String dirA, long amountMinorA, String bankA, String refA, long timeA,
            String channelB, String dirB, long amountMinorB, String bankB, String refB, long timeB) {
        if (channelA == null || channelB == null || channelA.isEmpty() || channelB.isEmpty()) return false;
        if (channelA.equals(channelB)) return false;
        if (!"expense".equalsIgnoreCase(dirA) || !"expense".equalsIgnoreCase(dirB)) return false;
        if (amountMinorA <= 0L || amountMinorA != amountMinorB) return false;
        if (!isSameLocalDay(timeA, timeB)) return false;
        if (timeA > 0L && timeB > 0L && Math.abs(timeA - timeB) > ATM_CROSS_SOURCE_WINDOW_MS) return false;
        String bA = normalize(bankA);
        String bB = normalize(bankB);
        if (bA.isEmpty() || bB.isEmpty() || !bA.equals(bB)) return false;
        String rA = normalize(refA);
        String rB = normalize(refB);
        if (!rA.isEmpty() && !rB.isEmpty() && !rA.equals(rB)) return false;
        return true;
    }

    /**
     * Cross-source match rule matching payment-engine.js fuseChannels():
     * Two records represent the same canonical payment across different sources (app vs sms)
     * when direction, exact minor amount, and time window (3 min; 5 min for ATM) match,
     * without conflicting references, account suffixes, or bank names.
     * Same-channel payments are NEVER collapsed so distinct same-amount payments stay separate.
     */
    static boolean isCrossSourceMatch(
            String channelA, String dirA, long amountMinorA, String bankA, String acctA, String partyA, String refA, long timeA,
            String channelB, String dirB, long amountMinorB, String bankB, String acctB, String partyB, String refB, long timeB) {
        if (channelA == null || channelB == null || channelA.isEmpty() || channelB.isEmpty()) return false;
        if (channelA.equals(channelB)) return false;
        if (dirA == null || dirB == null || !dirA.equalsIgnoreCase(dirB)) return false;
        if (amountMinorA <= 0L || amountMinorA != amountMinorB) return false;
        boolean atmHint = isAtmPartyOrText(partyA) || isAtmPartyOrText(partyB);
        long windowMs = atmHint ? ATM_CROSS_SOURCE_WINDOW_MS : CROSS_SOURCE_WINDOW_MS;
        if (timeA > 0L && timeB > 0L && Math.abs(timeA - timeB) > windowMs) return false;
        if (atmHint && !isSameLocalDay(timeA, timeB)) return false;

        String na = acctA == null ? "" : acctA.trim();
        String nb = acctB == null ? "" : acctB.trim();
        if (!atmHint && !na.isEmpty() && !nb.isEmpty() && !na.equals(nb)) return false;

        String rA = normalize(refA);
        String rB = normalize(refB);
        if (!rA.isEmpty() && !rB.isEmpty()) {
            return rA.equals(rB);
        }

        String bA = normalize(bankA);
        String bB = normalize(bankB);
        if (!bA.isEmpty() && !bB.isEmpty() && !bA.equals(bB)) return false;

        if (!na.isEmpty() && na.equals(nb)) return true;
        if (!bA.isEmpty() && bA.equals(bB)) return true;

        String pA = normalize(partyA);
        String pB = normalize(partyB);
        return !pA.isEmpty() && pA.equals(pB);
    }

    static boolean isIgnoredNotification(String sourcePkg, String ownPkg, boolean isGroupSummary, boolean isOngoing) {
        if (sourcePkg == null || sourcePkg.trim().isEmpty()) return true;
        if (ownPkg != null && !ownPkg.trim().isEmpty() && sourcePkg.equalsIgnoreCase(ownPkg)) return true;
        if (isGroupSummary) return true;
        return isOngoing;
    }

    /**
     * Prefer the notification/message event timestamp (when > 0 and not in the future relative to postTime)
     * so an Android re-post of an older notification keeps its real historical timestamp.
     */
    static long effectiveEventTime(long messageOrNotificationWhen, long postTime) {
        if (messageOrNotificationWhen > 0L) {
            if (postTime <= 0L || messageOrNotificationWhen <= postTime + BASELINE_GRACE_MS) {
                return messageOrNotificationWhen;
            }
        }
        return postTime > 0L ? postTime : 0L;
    }

    static boolean isStaleOrPreBaseline(long effectiveTime, long baselineAt, long now, long maxAgeMs) {
        if (effectiveTime <= 0L) return false;
        if (baselineAt > 0L && effectiveTime < baselineAt - BASELINE_GRACE_MS) return true;
        return maxAgeMs > 0L && now - effectiveTime > maxAgeMs;
    }

    static String normalize(String text) {
        if (text == null) return "";
        return text.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    /**
     * Stable alert identity:
     * - When a bank/UPI reference exists: direction + accountHint + reference.
     * - Otherwise: package + notification key + effective event time + normalized title/body.
     */
    static String computeAlertKey(XcardPaymentParser.Payment payment, String pkg, String notificationKey,
                                  String title, String body, long effectiveTime) {
        if (payment != null && payment.reference != null && !payment.reference.trim().isEmpty()) {
            String dir = payment.direction == null ? "" : payment.direction.toLowerCase(Locale.ROOT);
            String acct = payment.accountHint == null ? "" : payment.accountHint.trim();
            String ref = payment.reference.trim().toLowerCase(Locale.ROOT);
            return "ref:" + dir + ":" + acct + ":" + ref;
        }
        String raw = normalize(pkg) + "\n" + (notificationKey == null ? "" : notificationKey)
            + "\n" + effectiveTime + "\n" + normalize(title) + "\n" + normalize(body);
        return "msg:" + sha256(raw);
    }

    /**
     * Content-based re-post identity scoped to the source notification key.
     * Blocks Android re-posts of the exact same active payment notification even when postTime or n.when changes.
     */
    static String computeContentKey(XcardPaymentParser.Payment payment, String pkg, String notificationKey,
                                    String body) {
        if (payment == null) return "";
        long amountMinor = Math.round(payment.amount * 100.0);
        String dir = payment.direction == null ? "" : payment.direction.toLowerCase(Locale.ROOT);
        String acct = payment.accountHint == null ? "" : payment.accountHint.trim();
        String party = normalize(payment.party);
        String raw = normalize(pkg) + "\n" + (notificationKey == null ? "" : notificationKey)
            + "\n" + dir + "\n" + amountMinor + "\n" + acct + "\n" + party + "\n" + normalize(body);
        return "rep:" + sha256(raw);
    }

    /**
     * Decides whether a matching contentKey represents a duplicate re-post vs a genuinely new payment
     * sharing the same notification key.
     */
    static boolean isContentRepostDuplicate(long previousEventTime, long currentEventTime,
                                            boolean hasExplicitEventTime, boolean onlyAlertOnce) {
        if (onlyAlertOnce) return true;
        if (!hasExplicitEventTime) return true;
        if (previousEventTime <= 0L) return true;
        return currentEventTime <= previousEventTime + REPOST_TIME_ADVANCE_MS;
    }

    static String sha256(String input) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest((input == null ? "" : input).getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder(digest.length * 2);
            for (byte b : digest) out.append(String.format(Locale.US, "%02x", b & 0xff));
            return out.toString();
        } catch (Exception e) {
            return Integer.toHexString(input == null ? 0 : input.hashCode());
        }
    }
}
