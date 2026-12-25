package com.xcard.notificationreader;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class XcardPaymentParser {

    static final class Payment {
        final double amount;
        final String direction;
        final String party;
        final String bankName;
        final String accountHint;
        final String sourceLabel;
        final String reference;

        Payment(double amount, String direction, String party) {
            this(amount, direction, party, "", "", "", "");
        }

        Payment(double amount, String direction, String party,
                String bankName, String accountHint,
                String sourceLabel, String reference) {
            this.amount = amount;
            this.direction = direction;
            this.party = party == null ? "" : party;
            this.bankName = bankName == null ? "" : bankName;
            this.accountHint = accountHint == null ? "" : accountHint;
            this.sourceLabel = sourceLabel == null ? "" : sourceLabel;
            this.reference = reference == null ? "" : reference;
        }
    }

    private static final Pattern REF_PATTERN = Pattern.compile(
        "(?:\\butr\\b|\\brrn\\b|\\bupi\\s*ref(?:erence)?\\b|\\btxn\\s*id\\b|\\btransaction\\s*id\\b|\\bref(?:erence)?(?:\\s*no)?\\b)\\s*[:#-]?\\s*([A-Za-z0-9]{8,24})",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern ACCT_WORD = Pattern.compile(
        "(?:a/c|\\bac\\b|a\\.c\\.?|acct|account|acc\\b|card)(?=\\b|[x*•\\d])",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern ACCT_SEG = Pattern.compile(
        "^[\\s.:#-]*(?:no\\.?|number)?[\\s.:#-]*((?:ending|ends?)(?:\\s*(?:with|in))?|last\\s*4(?:\\s*digits?)?|digits?)?[\\s:.-]*([x*•.\\-\\s]{0,14}?)(\\d{4,})\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern BANK_BEFORE_ACCT = Pattern.compile(
        "\\b(?:bank|[a-z]+bk|[a-z]+bnk|hdfc|icici|sbi|axis|kotak|pnb|boi|bob|canara|idfc|yes|indusind|federal|idbi|bandhan|rbl|aubl|uco|iob|ippb|dbs|hsbc|scb|kvb|sib|tmb|jkb|psb)(?:\\s+(?:mahindra|first|payments|small\\s+finance|co-?op(?:erative)?))?(?:\\s+bank)?\\s*$",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern BANK_SUFFIX = Pattern.compile(
        "\\b([A-Za-z][A-Za-z .&-]{1,36}?\\s+Bank(?:\\s+of\\s+[A-Za-z]+)?|kotak|hdfc|icici|sbi|axis|pnb|boi|bob|canara|idfc|indusind|federal|idbi|bandhan|rbl|ippb|dbs|hsbc|scb)\\s*[-–—]\\s*(\\d{4})\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern GENERIC_BANK_NAME = Pattern.compile(
        "\\b([A-Z][A-Za-z&.-]+(?:\\s+[A-Z][A-Za-z&.-]+){0,3}\\s+Bank(?:\\s+of\\s+[A-Za-z]+)?)\\b"
    );

    private static final Pattern BAD_GENERIC_BANK = Pattern.compile(
        "^(?:your|my|our|the|this|that|a|an|any|net|mobile|internet|online|digital|sms|upi|bank|card|credit|debit|savings|current|app|from|to|via|at|in|on)\\s+bank\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern STANDALONE_MASK = Pattern.compile(
        "(?:^|[^a-z0-9])(?:[x*•]{1,}\\s?[x*•]*)(\\d{4})\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final String[][] BANK_NAMES = new String[][]{
        {"hdfc", "HDFC Bank"}, {"hdfcbk", "HDFC Bank"},
        {"icici", "ICICI Bank"}, {"icicib", "ICICI Bank"},
        {"state bank", "State Bank of India"}, {"sbi", "State Bank of India"},
        {"sbiinb", "State Bank of India"}, {"sbipsg", "State Bank of India"}, {"sbisms", "State Bank of India"},
        {"axis", "Axis Bank"}, {"axisbk", "Axis Bank"},
        {"kotak", "Kotak Mahindra Bank"}, {"kotakb", "Kotak Mahindra Bank"}, {"kotakm", "Kotak Mahindra Bank"},
        {"punjab national", "Punjab National Bank"}, {"pnb", "Punjab National Bank"}, {"pnbsms", "Punjab National Bank"},
        {"bank of india", "Bank of India"}, {"bankofindia", "Bank of India"}, {"boi", "Bank of India"}, {"boiind", "Bank of India"},
        {"bank of baroda", "Bank of Baroda"}, {"bankofbaroda", "Bank of Baroda"}, {"bob", "Bank of Baroda"}, {"bobtxn", "Bank of Baroda"},
        {"canara", "Canara Bank"}, {"canbnk", "Canara Bank"},
        {"union bank", "Union Bank of India"}, {"unionbank", "Union Bank of India"}, {"uboi", "Union Bank of India"}, {"unionb", "Union Bank of India"},
        {"idfc", "IDFC FIRST Bank"}, {"idfccb", "IDFC FIRST Bank"},
        {"yes bank", "YES BANK"}, {"yesbank", "YES BANK"}, {"yesbnk", "YES BANK"},
        {"indusind", "IndusInd Bank"}, {"indusb", "IndusInd Bank"},
        {"federal", "Federal Bank"}, {"fedbnk", "Federal Bank"},
        {"idbi", "IDBI Bank"}, {"idbibn", "IDBI Bank"},
        {"bandhan", "Bandhan Bank"}, {"bndnbk", "Bandhan Bank"},
        {"rbl bank", "RBL Bank"}, {"rblbank", "RBL Bank"}, {"rblbnk", "RBL Bank"},
        {"au small finance", "AU Small Finance Bank"}, {"aubank", "AU Small Finance Bank"}, {"aubl", "AU Small Finance Bank"},
        {"indian bank", "Indian Bank"}, {"indianbank", "Indian Bank"}, {"indbnk", "Indian Bank"},
        {"central bank", "Central Bank of India"}, {"centralbank", "Central Bank of India"}, {"centbk", "Central Bank of India"},
        {"uco bank", "UCO Bank"}, {"ucobank", "UCO Bank"}, {"ucobnk", "UCO Bank"},
        {"indian overseas", "Indian Overseas Bank"}, {"iob", "Indian Overseas Bank"},
        {"india post", "India Post Payments Bank"}, {"ippb", "India Post Payments Bank"},
        {"airtel payments", "Airtel Payments Bank"}, {"airbnk", "Airtel Payments Bank"},
        {"dbs", "DBS Bank"}, {"dbsbnk", "DBS Bank"},
        {"hsbc", "HSBC Bank"},
        {"standard chartered", "Standard Chartered Bank"}, {"scb", "Standard Chartered Bank"},
        {"equitas", "Equitas Small Finance Bank"},
        {"ujjivan", "Ujjivan Small Finance Bank"},
        {"karur vysya", "Karur Vysya Bank"}, {"kvb", "Karur Vysya Bank"},
        {"south indian bank", "South Indian Bank"}, {"sib", "South Indian Bank"},
        {"karnataka bank", "Karnataka Bank"}, {"ktkbnk", "Karnataka Bank"},
        {"tamilnad mercantile", "Tamilnad Mercantile Bank"}, {"tmb", "Tamilnad Mercantile Bank"},
        {"jkbank", "J&K Bank"}, {"jkb", "J&K Bank"},
        {"bank of maharashtra", "Bank of Maharashtra"}, {"mahabank", "Bank of Maharashtra"}, {"mahabk", "Bank of Maharashtra"},
        {"punjab and sind", "Punjab & Sind Bank"}, {"psb", "Punjab & Sind Bank"}
    };

    private static final double MAX_AMOUNT = 999999999.99;

    private static final Pattern AMOUNT_PREFIX = Pattern.compile(
        "(?:rs\\.?|inr|₹)\\s*([\\d,]+(?:\\.\\d{1,2})?)",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern AMOUNT_SUFFIX = Pattern.compile(
        "([\\d,]+(?:\\.\\d{1,2})?)\\s*(?:rs\\.?|inr|₹)",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern NOT_A_PAYMENT = Pattern.compile(
        "\\botp\\b|one.?time password|do not share|requested?\\b|" +
        "request from|collect request|will be debited|has been scheduled|" +
        "reminder|payment (?:failed|declined|unsuccessful)|" +
        "transaction (?:failed|declined)|failed|declined|insufficient|" +
        "due (?:on|by|date)|min(?:imum)? due|pay now|offer|" +
        "cashback offer|win |earn ",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern HARD_REJECT = Pattern.compile(
        "(?:\\bwill\\s+be\\s+debited\\b|\\b(?:pending|failed|declined|" +
        "unsuccessful|scheduled)\\b|could not be paid|" +
        "payment not completed|transaction not completed|" +
        "\\b(?:requested|request from|collect request)\\b|" +
        "\\b(?:otp|one.?time password|verification code)\\b|" +
        "\\b(?:due date|minimum due|pay now|payment reminder|" +
        "statement is ready)\\b|mandate (?:request|created|registered))",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern PROMO = Pattern.compile(
        "special offer|limited.?time offer|limited period|coupon|voucher|reward offer|" +
        "cashback offer|cashback (?:of )?up ?to|assured cashback|instant cashback|" +
        "extra cashback|bonus cashback|" +
        "flat (?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s*(?:cashback|off|discount|bonus|reward)|" +
        "(?:flat|up ?to)\\s+\\d{1,3}%\\s*(?:off|cashback|discount)|" +
        "(?:get|earn|win|enjoy|unlock|grab|avail)\\s+(?:(?:assured|flat|extra|instant|exciting)\\s+)?(?:up ?to\\s+)?(?:₹|rs\\.?|inr)?\\s*[\\d,.]*\\s*(?:cashback|rewards?|bonus|discount|off)\\b|" +
        "get up ?to\\s*(?:₹|rs\\.?|inr)\\s*[\\d,]+|" +
        "up ?to\\s*(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s*(?:cashback|off|discount|bonus|reward)|" +
        "(?:transaction|payment|order|cart|reward|cashback)\\s+is\\s+waiting|" +
        "top\\s*up\\s+(?:your\\s+)?(?:[a-z]+\\s+)?wallet.{0,60}(?:cashback|offer|reward|bonus|discount|get up ?to)|" +
        "make\\s+your\\s+(?:(?:first|next|rent|bill|upi|card)\\s+){0,2}(?:payment|recharge|transaction|booking|order)\\s+and\\s+(?:get|earn|win|enjoy|save|unlock|grab|avail)|" +
        "pre.?approved|loan offer|refer(?:ral)? bonus|refer and earn|claim (?:now|your)|" +
        "shop now|apply now|win (?:a|up to)|discount code|promo ?code|use code\\b|" +
        "exclusive deal|t\\s*&\\s*c\\s*apply|terms\\s+(?:&|and)\\s+conditions\\s+apply|" +
        "applicable\\s+t\\s*&\\s*c|offer\\s+(?:valid|expires|ends)|hurry\\b|don'?t\\s+miss\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern COMPLETED = Pattern.compile(
        "(?:\\b(?:debited|credited)\\b|" +
        "\\b(?:paid|payment)\\b.{0,45}\\b(?:successful|completed)\\b|" +
        "\\bpaid\\s+(?:(?:of\\s+)?(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s+)?to\\b|" +
        "\\bpayment\\s+(?:(?:of\\s+)?(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s+)?(?:done|made|sent\\s+)?to\\s+(?!get\\b|earn\\b|win\\b|enjoy\\b|claim\\b|avail\\b|unlock\\b|save\\b|grab\\b|pay\\b|add\\b|top\\b|make\\b|view\\b|check\\b|know\\b|apply\\b|redeem\\b|complete\\b|finish\\b|use\\b|activate\\b|start\\b|continue\\b)|" +
        "\\b(?:money|payment) received\\b|" +
        "\\breceived (?:₹|rs\\.?|inr)|\\bdeposited\\b|" +
        "\\bwithdrawn from\\b|\\b(?:atm|cash)\\s+withdrawal\\b|\\brefund(?:ed)?\\b)",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern USER_CREDIT_PHRASE = Pattern.compile(
        "\\bhas\\s+sent\\s+(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s+to\\s+your\\s+(?:bank\\s+)?account|" +
        "credited\\s+(?:to|in|into)\\s+(?:your\\s+)?(?:[a-z]+\\s+){0,3}(?:a/c|\\bac\\b|a\\.c\\.?|acct|account|bank\\s+account|card|[x*•]{1,}\\s?\\d{4})|" +
        "\\byour\\s+(?:[a-z]+\\s+){0,3}(?:a/c|\\bac\\b|a\\.c\\.?|acct|account|card)(?:\\s*(?:no\\.?|number))?\\s*(?:[x*•.\\-\\s]{0,14}\\d{4})?\\s+(?:has\\s+been\\s+|is\\s+)?credited\\b|" +
        "\\b(?:received|credited)\\s+(?:(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s+)?(?:in|into)\\s+your\\b|" +
        "\\bdeposited\\s+(?:in|into|to)\\s+your\\b|" +
        "\\bdeposit\\s+of\\s+(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?.*\\b(?:in|into|to)\\s+(?:your\\s+)?(?:[a-z]+\\s+){0,3}(?:a/c|\\bac\\b|acct|account)|" +
        "\\b(?:money|payment|credit)\\s+received\\b|" +
        "\\b(?:sent|paid)\\s+you\\b|" +
        "\\brefund(?:ed)?\\s+(?:to|in|into)\\s+your\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern USER_DEBIT_PHRASE = Pattern.compile(
        "\\bdebited\\s+(?:from\\s+)?(?:your\\s+)?(?:[a-z]+\\s+){0,3}(?:a/c|\\bac\\b|a\\.c\\.?|acct|account|card|[x*•]{1,}\\s?\\d{4})|" +
        "\\bdebit\\s+(?:of\\s+)?(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s+from\\b|" +
        "\\bdebited\\s+from\\s+(?!\\b[a-z]+'s\\b)(?:your\\s+)?(?:[x*•]{1,}\\s?\\d{4})|" +
        "\\bamount\\s+debited\\s+from\\b|" +
        "\\byour\\s+(?:[a-z]+\\s+){0,3}(?:a/c|\\bac\\b|a\\.c\\.?|acct|account|card)(?:\\s*(?:no\\.?|number))?\\s*(?:[x*•.\\-\\s]{0,14}\\d{4})?\\s+(?:has\\s+been\\s+|is\\s+)?debited\\b|" +
        "\\bwithdrawn\\s+from\\s+(?:your\\s+)?(?:a/c|\\bac\\b|acct|account|atm|card)\\b|" +
        "\\b(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?\\s+sent\\s+to\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern IN_PHRASE = Pattern.compile(
        "\\bhas sent\\s+(?:₹|rs\\.?|inr)\\s?[\\d,]+(?:\\.\\d{1,2})?\\s+to your bank account|" +
        "credited (?:to|in|into|with)|credit received|money received|" +
        "(?:you(?:'ve| have)? )?received|sent you|paid you|" +
        "deposited|refund(?:ed)?|cashback (?:received|credited)",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern OUT_PHRASE = Pattern.compile(
        "debited (?:from|by|with|for)|(?:you )?paid|" +
        "you sent|sent to|payment (?:of|to) .* (?:successful|completed)|" +
        "withdrawn|\\b(?:atm|cash)\\s+withdrawal\\b|spent|purchase|deducted|transferred to",
        Pattern.CASE_INSENSITIVE
    );

    private XcardPaymentParser() {}

    static Payment parse(String title, String body) {
        return parse(title, body, "");
    }

    static Payment parse(String title, String body, String packageName) {
        String pkg = packageName == null ? "" : packageName;
        String all = ((title == null ? "" : title) + " " +
                      (body == null ? "" : body)).trim();

        if (all.isEmpty() || HARD_REJECT.matcher(all).find()) return null;

        if (PROMO.matcher(all).find() &&
            !COMPLETED.matcher(all).find()) return null;

        // Match the canonical JS amount priority:
        // currency-before-amount first, then amount-before-currency.
        Matcher amountMatch = AMOUNT_PREFIX.matcher(all);
        if (!amountMatch.find()) {
            amountMatch = AMOUNT_SUFFIX.matcher(all);
            if (!amountMatch.find()) return null;
        }

        String amountText = amountMatch.group(1);
        double amount;
        try {
            amount = Double.parseDouble(amountText.replace(",", ""));
        } catch (Exception e) {
            return null;
        }

        if (!Double.isFinite(amount) || amount < 0.01 || amount > MAX_AMOUNT) return null;

        // Mirror the canonical JS direction gate.
        if (NOT_A_PAYMENT.matcher(all).find() &&
            !Pattern.compile("credited|debited|received|paid|sent",
                Pattern.CASE_INSENSITIVE).matcher(all).find()) {
            return null;
        }

        if (Pattern.compile("\\brequested?\\b|request from|collect request|" +
                "payment (?:failed|declined)|transaction (?:failed|declined)|\\bOTP\\b",
                Pattern.CASE_INSENSITIVE).matcher(all).find()) {
            return null;
        }

        // Check user-owned account side first for dual debit/credit messages.
        Matcher uc = USER_CREDIT_PHRASE.matcher(all);
        Matcher ud = USER_DEBIT_PHRASE.matcher(all);
        boolean hasUc = uc.find();
        boolean hasUd = ud.find();

        String direction;
        if (hasUc && !hasUd) {
            direction = "income";
        } else if (hasUd && !hasUc) {
            direction = "expense";
        } else if (hasUc && hasUd) {
            direction = uc.start() < ud.start() ? "income" : "expense";
        } else {
            Matcher in = IN_PHRASE.matcher(all);
            Matcher out = OUT_PHRASE.matcher(all);
            boolean hasIn = in.find();
            boolean hasOut = out.find();

            if (hasIn && !hasOut) {
                direction = "income";
            } else if (hasOut && !hasIn) {
                direction = "expense";
            } else if (hasIn && hasOut) {
                direction = in.start() < out.start() ? "income" : "expense";
            } else {
                Matcher credit = Pattern.compile(
                    "\\b(?:credited|credit(?!\\s+(?:card|limit|score|line|bureau|history|report|facility)\\b)|received|deposit(?:ed)?)\\b",
                    Pattern.CASE_INSENSITIVE).matcher(all);
                Matcher debit = Pattern.compile(
                    "\\b(?:debited|debit(?!\\s+card\\b)|paid|sent|transferred)\\b",
                    Pattern.CASE_INSENSITIVE).matcher(all);

                boolean c = credit.find();
                boolean d = debit.find();

                if (c && !d) direction = "income";
                else if (d && !c) direction = "expense";
                else if (c && d) direction =
                    credit.start() < debit.start() ? "income" : "expense";
                else return null;
            }
        }

        boolean incoming = "income".equals(direction);
        String accountHint = extractAccountSuffix(all);
        String bankName = extractBankName(pkg, title == null ? "" : title, all, accountHint);
        String sourceLabel = extractSourceLabel(pkg, all, incoming);
        String reference = extractReference(all);
        String party = extractParty(all, incoming);

        return new Payment(amount, direction, party, bankName, accountHint, sourceLabel, reference);
    }

    private static String extractAccountSuffix(String text) {
        Matcher m = ACCT_WORD.matcher(text);
        while (m.find()) {
            int bStart = Math.max(0, m.start() - 40);
            String before = text.substring(bStart, m.start());
            int sEnd = Math.min(text.length(), m.end() + 48);
            String seg = text.substring(m.end(), sEnd);
            Matcher r = ACCT_SEG.matcher(seg);
            if (r.find()) {
                String mask = r.group(2) == null ? "" : r.group(2);
                String endWord = r.group(1);
                String digits = r.group(3) == null ? "" : r.group(3);
                boolean ok = mask.matches("(?i).*[x*•].*")
                    || (endWord != null && !endWord.isEmpty())
                    || digits.length() >= 9
                    || BANK_BEFORE_ACCT.matcher(before).find();
                if (ok && digits.length() >= 4) {
                    return digits.substring(digits.length() - 4);
                }
            }
            Matcher bs = BANK_SUFFIX.matcher(seg);
            if (bs.find()) return bs.group(2);
        }
        Matcher bsm = BANK_SUFFIX.matcher(text);
        if (bsm.find()) return bsm.group(2);
        Matcher sm = STANDALONE_MASK.matcher(text);
        return sm.find() ? sm.group(1) : "";
    }

    private static String extractBankName(String pkg, String title, String all, String accountHint) {
        if (pkg != null && !pkg.isEmpty()) {
            String fromPkg = extractBankName(pkg);
            if (!fromPkg.isEmpty()) return fromPkg;
        }
        if (title != null && !title.isEmpty()) {
            String fromTitle = extractBankName(title);
            if (!fromTitle.isEmpty()) return fromTitle;
        }
        if (accountHint != null && accountHint.length() == 4) {
            int idx = all.indexOf(accountHint);
            if (idx > 0) {
                String before = all.substring(Math.max(0, idx - 40), idx);
                String fromAcct = extractBankName(before);
                if (!fromAcct.isEmpty()) return fromAcct;
            }
        }
        return extractBankName(all);
    }

    private static String extractBankName(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        String bestName = "";
        int bestIndex = Integer.MAX_VALUE;
        int bestLen = -1;
        for (String[] entry : BANK_NAMES) {
            String token = entry[0];
            if (token.length() <= 6 && !token.contains(" ")) {
                Matcher m = Pattern.compile("\\b" + Pattern.quote(token) + "\\b").matcher(lower);
                if (m.find() && (m.start() < bestIndex || (m.start() == bestIndex && m.group().length() > bestLen))) {
                    bestName = entry[1];
                    bestIndex = m.start();
                    bestLen = m.group().length();
                }
            } else {
                int idx = lower.indexOf(token);
                if (idx >= 0 && (idx < bestIndex || (idx == bestIndex && token.length() > bestLen))) {
                    bestName = entry[1];
                    bestIndex = idx;
                    bestLen = token.length();
                }
            }
        }
        if (!bestName.isEmpty()) return bestName;
        Matcher gm = GENERIC_BANK_NAME.matcher(text.replaceAll("\\s+", " "));
        if (gm.find()) {
            String raw = gm.group(1).trim().replaceFirst("^(?i)(?:from|to|via|at|in|on|your|my|our|the|of|a|an)\\s+", "").trim();
            if (raw.length() >= 6 && !BAD_GENERIC_BANK.matcher(raw).find()) {
                return raw;
            }
        }
        return "";
    }

    private static String extractSourceLabel(String pkg, String all, boolean incoming) {
        String p = pkg.toLowerCase(Locale.ROOT);
        if (p.contains("nbu.paisa") || p.contains("googlepay") || p.contains("gpay")) return "Google Pay";
        if (p.contains("phonepe")) return "PhonePe";
        if (p.contains("paytm")) return "Paytm";
        if (p.contains("bhim")) return "BHIM";
        if (p.contains("amazonpay")) return "Amazon Pay";
        if (p.contains("mobikwik")) return "MobiKwik";
        if (p.contains("freecharge")) return "Freecharge";
        String lower = all.toLowerCase(Locale.ROOT);
        if (lower.contains("upi")) return "UPI";
        if (lower.contains("imps")) return "IMPS";
        if (lower.contains("neft")) return "NEFT";
        if (lower.contains("rtgs")) return "RTGS";
        if (!incoming && lower.contains("atm")) return "ATM";
        if (lower.contains("card")) return "Card";
        if (p.contains("messaging") || p.contains("mms")) return "Bank SMS";
        return "";
    }

    private static String extractReference(String all) {
        Matcher m = REF_PATTERN.matcher(all);
        return m.find() ? m.group(1) : "";
    }

    private static String extractParty(String all, boolean incoming) {
        String t = all.replaceAll("\\s+", " ").trim();
        String name = "";
        if (incoming) {
            Matcher m1 = Pattern.compile(
                "(?:^|\\b(?:transactions?|alert|update|notice)\\s+)([A-Za-z][A-Za-z .'-]{1,75}?)\\s+has\\s+sent\\s+(?:₹|rs\\.?|inr)",
                Pattern.CASE_INSENSITIVE
            ).matcher(t);
            if (m1.find()) name = m1.group(1).trim();
            if (name.isEmpty()) {
                Matcher m2 = Pattern.compile(
                    "(?:from|by)\\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,78}?)(?=\\s+(?:on|via|under|using|upi|ref|vpa|a/c|acct|account|to|at|-)\\b|[.,(;]|$)",
                    Pattern.CASE_INSENSITIVE
                ).matcher(t);
                if (m2.find()) name = m2.group(1).trim();
            }
            if (name.isEmpty()) {
                Matcher m3 = Pattern.compile(
                    "^(?:Payment\\s+)?(?:from\\s+)?([A-Za-z][A-Za-z .'-]{1,75}?)\\s+(?:sent|paid)\\s+you",
                    Pattern.CASE_INSENSITIVE
                ).matcher(t);
                if (m3.find()) name = m3.group(1).trim();
            }
        } else {
            Matcher m = Pattern.compile(
                "(?:to|at)\\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,78}?)(?=\\s+(?:on|via|under|using|upi|ref|vpa|a/c|acct|account|from|-)\\b|[.,(;]|$)",
                Pattern.CASE_INSENSITIVE
            ).matcher(t);
            if (m.find()) name = m.group(1).trim();
        }
        name = name.replaceFirst("^(?:\\d+\\s+new\\s+completed\\s+transactions?\\s+)", "").trim();
        if (name.length() < 2 || Pattern.compile("^(?:your|you|a/c|account|bank|upi|vpa|the)\\b", Pattern.CASE_INSENSITIVE).matcher(name).find()) {
            return "";
        }
        return name;
    }

    private static final Pattern SANITIZE_NUM_PATTERN = Pattern.compile(
        "(?i)((?:utr|rrn|ref(?:erence)?|txn|transaction|id)(?:\\s*(?:no\\.?|number))?[:\\s#-]+\\d{9,19})\\b|\\b\\d{5,15}(\\d{4})\\b"
    );

    static String sanitizeMessage(String raw) {
        if (raw == null) return "";
        String t = raw.replaceAll("\\s+", " ").trim();
        if (t.isEmpty()) return "";
        // Mask any full 9-19 digit account/card numbers while keeping UTR/Ref IDs (including "Ref no", "Ref No.", "Ref Number") intact.
        Matcher m = SANITIZE_NUM_PATTERN.matcher(t);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            if (m.group(1) != null) {
                m.appendReplacement(sb, Matcher.quoteReplacement(m.group(1)));
            } else {
                m.appendReplacement(sb, "XX" + m.group(2));
            }
        }
        m.appendTail(sb);
        String out = sb.toString();
        if (out.length() > 280) out = out.substring(0, 280).trim();
        return out;
    }

}
