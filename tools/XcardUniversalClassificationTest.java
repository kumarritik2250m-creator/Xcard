package com.xcard.notificationreader;

public class XcardUniversalClassificationTest {
    static int passed = 0;
    static int failed = 0;

    static void expectRejected(String name, String pkg, String title, String body) {
        XcardPaymentParser.Payment p = XcardPaymentParser.parse(title, body, pkg);
        if (p == null) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            failed++;
            System.out.println("FAIL: " + name + " | expected=REJECTED | actual=" + p.direction + " ₹" + p.amount + " bank=" + p.bankName + " acct=" + p.accountHint);
        }
    }

    static void expectTx(String name, String pkg, String title, String body, String dir, double amt, String bank, String acct) {
        XcardPaymentParser.Payment p = XcardPaymentParser.parse(title, body, pkg);
        boolean ok = p != null
            && dir.equals(p.direction)
            && Math.abs(p.amount - amt) < 0.001
            && (bank == null || bank.equals(p.bankName))
            && (acct == null || acct.equals(p.accountHint));
        if (ok) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            failed++;
            System.out.println("FAIL: " + name + " | expected=" + dir + " ₹" + amt + " bank=" + bank + " acct=" + acct
                + " | actual=" + (p == null ? "REJECTED" : p.direction + " ₹" + p.amount + " bank=" + p.bankName + " acct=" + p.accountHint));
        }
    }

    public static void main(String[] args) {
        // Reference Kotak monthly activity summary
        String kotakMonthly = "Your monthly a/c activity so far:\n₹60,022 was credited & ₹59,998 was debited from your account.";
        expectRejected("Kotak monthly activity (notification)", "com.kotak.bank", "Kotak Bank", kotakMonthly);
        expectRejected("Kotak monthly activity (SMS)", "com.google.android.apps.messaging", "JD-KOTAKB", kotakMonthly);

        // Monthly/daily summaries with credit & debit totals
        expectRejected("Total credited & debited summary", "com.kotak.bank", "Account Summary", "Total credited: Rs. 1,25,000 | Total debited: Rs. 98,500");
        expectRejected("No-header dual credit & debit", "com.hdfcbank.app", "Update", "₹45,000 was credited and ₹42,300 was debited from your A/c XX6548");
        expectRejected("Daily summary", "com.google.android.apps.messaging", "AD-HDFCBK", "Today's summary: Rs. 2,500.00 debited and Rs. 4,000.00 credited.");
        expectRejected("Spending summary", "com.sbi.lotusintouch", "Spending Report", "Your spending summary for this month: ₹34,500 spent across 18 txns");
        expectRejected("Total credited so far", "com.kotak.bank", "Activity", "Total credited so far: ₹60,022");

        // Balance, statement, limit, status, initiated/cancelled/processing alerts
        expectRejected("Available balance alert", "com.kotak.bank", "Balance Alert", "Your available balance in A/c XX6548 is ₹15,240.50");
        expectRejected("Credit card statement", "com.hdfcbank.app", "Statement", "Your Credit Card statement for December is generated. Total amount due: Rs. 24,500.00");
        expectRejected("Credit limit increase", "com.icicibank.imobile", "Limit Alert", "Your credit card limit has been increased to ₹2,00,000");
        expectRejected("KYC pending alert", "com.axis.mobile", "Account Status", "Your A/c XX1234 KYC update is pending.");
        expectRejected("Initiated payment", "com.phonepe.app", "Payment initiated", "Your UPI payment of ₹1,500 to Shop has been initiated");
        expectRejected("Cancelled payment", "net.one97.paytm", "Cancelled", "Payment of ₹2,000 to Amazon was cancelled");
        expectRejected("Processing payment", "com.google.android.apps.nbu.paisa.user", "Processing", "Transfer of Rs. 3,000 to Rahul is in progress");
        expectRejected("Vague amount only", "com.kotak.bank", "Alert", "Rs. 50,000 mentioned in your account notification");

        // Promotional messages with large amounts
        expectRejected("Large cashback promo", "com.phonepe.app", "Big Cashback!", "Get flat ₹5,000 cashback on your next flight booking. T&C apply");
        expectRejected("Pre-approved loan promo", "com.hdfcbank.app", "Loan Offer", "Instant personal loan of ₹10,00,000 pre-approved for you! Apply now");
        expectRejected("Scratch card promo", "com.google.android.apps.nbu.paisa.user", "Scratch Card", "You won a scratch card worth ₹5,000! Tap to claim");

        // Genuine individual completed transactions
        expectTx("Genuine debit with Avl Bal", "com.google.android.apps.messaging", "AD-HDFCBK",
            "Rs. 1,450.50 debited from HDFC Bank A/c XX1111 via UPI Ref 111222333444. Avl Bal Rs. 8,549.50",
            "expense", 1450.50, "HDFC Bank", "1111");
        expectTx("Genuine credit", "com.google.android.apps.messaging", "VM-SBIINB",
            "INR 25,000.00 credited to your SBI A/c XX4321 by NEFT Ref 222333444555",
            "income", 25000, "State Bank of India", "4321");
        expectTx("Genuine refund", "net.one97.paytm", "Refund credited",
            "Refund of ₹399.00 credited to your A/c XX6548 Ref 444555666777",
            "income", 399, null, "6548");

        // Sender bank differs from actual transaction account bank
        expectTx("Sender bank differs from account bank", "com.kotak.bank", "Kotak Bank",
            "Rs. 1,500.00 debited from SBI A/c XX1234 Ref 321321321321",
            "expense", 1500, "State Bank of India", "1234");

        // Genuine credit-card purchases with trailing limit or statement-status footers
        expectTx("Card purchase with trailing Avl credit limit", "com.hdfcbank.app", "Card Alert",
            "Rs. 1,250.00 spent on HDFC Bank Credit Card XX9876 at Amazon on 27-Dec-26. Avl credit limit: Rs. 84,750.00",
            "expense", 1250, "HDFC Bank", "9876");
        expectTx("Card debit with trailing Available limit (SMS)", "com.google.android.apps.messaging", "VK-ICICIB",
            "INR 2,499.00 debited from ICICI Credit Card XX4321 at Swiggy. Available limit INR 47,501.00.",
            "expense", 2499, "ICICI Bank", "4321");
        expectTx("Card spend with trailing statement-status footer", "com.google.android.apps.messaging", "AX-AXISBK",
            "Rs. 899.00 spent on Axis Bank Card ending 1234 at Uber. Avl Limit Rs. 35,000. Statement will be generated on 15th.",
            "expense", 899, "Axis Bank", "1234");
        expectTx("Card debit with trailing statement is ready footer", "com.kotak.bank", "Kotak Bank",
            "Rs. 750.00 debited from your Kotak Bank Card XX6548 at Cafe Coffee Day. Your statement is ready on the app.",
            "expense", 750, "Kotak Mahindra Bank", "6548");

        // Standalone / hard limit, statement & bill-status alerts remain rejected
        expectRejected("Standalone Avl credit limit", "com.hdfcbank.app", "Limit Update",
            "Avl credit limit on card XX9876 is Rs. 45,000.00");
        expectRejected("Standalone available credit limit", "com.hdfcbank.app", "Limit Alert",
            "Available credit limit: INR 1,45,000 on your HDFC Credit Card XX9876");
        expectRejected("Limit before spend rejected", "com.hdfcbank.app", "Limit Alert",
            "Available limit Rs. 50,000.00. Rs. 1,250.00 spent on card XX9876 at Amazon");
        expectRejected("Total amount due after spend rejected", "com.hdfcbank.app", "Statement",
            "Rs. 1,250.00 spent on card XX9876 at Amazon. Total amount due: Rs. 12,500.00");
        expectRejected("Limit increased after spend rejected", "com.hdfcbank.app", "Limit Alert",
            "Rs. 1,250.00 spent on card XX9876 at Amazon. Your credit limit has been increased to Rs. 2,00,000");

        // Summary header check for InboxStyle protection (including newline-separated totals)
        boolean headerOk = XcardPaymentParser.isSummaryOrInfoHeader("Your monthly a/c activity so far:");
        boolean dualAmpOk = XcardPaymentParser.isDualSummaryMessage("₹60,022 was credited & ₹59,998 was debited from your account.");
        boolean dualNlOk = XcardPaymentParser.isDualSummaryMessage("₹60,022 was credited\n₹59,998 was debited from your account.");
        if (headerOk && dualAmpOk && dualNlOk) {
            passed++;
            System.out.println("PASS: InboxStyle summary header & dual summary check (incl. newline)");
        } else {
            failed++;
            System.out.println("FAIL: InboxStyle summary header & dual summary check | header=" + headerOk + " amp=" + dualAmpOk + " nl=" + dualNlOk);
        }

        System.out.println("\nRESULT: " + passed + " passed, " + failed + " failed.");
        if (failed > 0) System.exit(1);
    }
}
