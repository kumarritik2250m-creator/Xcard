package com.xcard.notificationreader;

public class XcardPaymentParserTest {

    static int passed = 0;
    static int failed = 0;

    static void check(String name, String title, String body,
                      String expectedDirection, double expectedAmount) {
        XcardPaymentParser.Payment p =
            XcardPaymentParser.parse(title, body);

        boolean ok;
        if (expectedDirection == null) {
            ok = p == null;
        } else {
            ok = p != null
                && expectedDirection.equals(p.direction)
                && Math.abs(p.amount - expectedAmount) < 0.001;
        }

        if (ok) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            failed++;
            System.out.println("FAIL: " + name
                + " | actual=" + (p == null ? "REJECTED"
                    : p.direction + " ₹" + p.amount)
                + " | expected=" + (expectedDirection == null
                    ? "REJECTED"
                    : expectedDirection + " ₹" + expectedAmount));
        }
    }

    public static void main(String[] args) {
        check("Incoming bank credit",
            "Bank alert", "₹500 credited to your account",
            "income", 500);

        check("Outgoing bank debit",
            "Bank alert", "Rs 750 debited from your account",
            "expense", 750);

        check("Debit then other account credit",
            "Bank alert",
            "Rs 900 debited from your account and credited to Rahul",
            "expense", 900);

        check("Credit then other account debit",
            "Bank alert",
            "Rs 900 credited to your account and debited from Rahul",
            "income", 900);

        check("Successful payment of amount",
            "Payment", "Payment of Rs 250 to Rahul successful",
            "expense", 250);

        check("OTP rejection",
            "Bank alert", "OTP 123456 for Rs 500",
            null, 0);

        check("Failed payment rejection",
            "Payment failed", "Rs 500 payment failed",
            null, 0);

        check("Pending payment rejection",
            "Payment pending", "Rs 500 is pending",
            null, 0);

        check("Scheduled debit rejection",
            "Bank alert", "Rs 500 will be debited tomorrow",
            null, 0);

        check("Promotional offer rejection",
            "Special offer", "Get reward worth Rs 500. Shop now",
            null, 0);

        check("Real debit with promotional footer",
            "Bank alert",
            "Rs 500 debited from your account. Special offer available",
            "expense", 500);

        check("Insufficient balance without completed payment",
            "Bank alert", "Insufficient balance Rs 500",
            null, 0);

        check("Multiple amounts",
            "Bank alert",
            "Rs 500 debited from your account. Available balance Rs 4500",
            "expense", 500);

        check("PhonePe has sent to your bank account is CREDIT",
            "2 new completed transactions",
            "RITIK KUMAR has sent ₹1 to your bank account Bank Of India-0482",
            "income", 1);

        check("Kotak sent to Babita is DEBIT",
            "₹1.00 sent to BABITA",
            "Amount debited from XX6548. Check out details.",
            "expense", 1);

        check("BOI outgoing transfer with other-side credit",
            "Bank alert",
            "Rs.3.00 debited A/cXX0482 and credited to RITIK KUMAR via UPI Ref 535512345678",
            "expense", 3);

        check("Kotak incoming transfer received in your AC",
            "Kotak Bank",
            "Received Rs.3.00 in your Kotak Bank AC 6548 from BABITA DEVI UPI Ref 535512345678",
            "income", 3);

        check("Dual clause where other account debited and your account credited",
            "Bank alert",
            "Debited Rs 500 from Rahul's account, credited to your A/c XX6548 via IMPS Ref 112233445566",
            "income", 500);

        check("Zero amount rejection",
            "Bank alert", "Rs.0.00 debited from your A/c XX0482",
            null, 0);

        check("Above max range rejection",
            "Bank alert", "Rs.1,00,00,00,000.00 debited from your A/c XX0482",
            null, 0);

        check("AutoPay debit of format",
            "Bank alert", "AutoPay debit of Rs 199.00 from A/c XX6548",
            "expense", 199);

        check("Cash deposit at ATM is INCOME",
            "Bank alert", "Cash deposit of Rs 50,000.00 at ATM into A/c XX0482",
            "income", 50000);

        String[] amountLabels = {
            "0.01", "0.50", "1", "3", "3.25", "10", "99", "500",
            "1,000", "1,250.75", "10,000", "50,000", "1,00,000", "99,99,99,999.99"
        };
        double[] amountValues = {
            0.01, 0.50, 1, 3, 3.25, 10, 99, 500,
            1000, 1250.75, 10000, 50000, 100000, 999999999.99
        };
        for (int i = 0; i < amountLabels.length; i++) {
            check("Param BOI debit ₹" + amountLabels[i],
                "Bank alert",
                "Rs." + amountLabels[i] + " debited A/cXX0482 and credited to RITIK KUMAR via UPI Ref 535512345678",
                "expense", amountValues[i]);
            check("Param Kotak credit ₹" + amountLabels[i],
                "Kotak Bank",
                "Received INR  " + amountLabels[i] + " in your Kotak Bank AC 6548 from BABITA DEVI UPI Ref 535512345678",
                "income", amountValues[i]);
            check("Param PhonePe incoming ₹" + amountLabels[i],
                "Completed transaction",
                "RITIK KUMAR has sent ₹" + amountLabels[i] + " to your bank account Bank Of India-0482",
                "income", amountValues[i]);
        }

        // Verify enriched metadata for dynamic notifications (no full account numbers exposed)
        XcardPaymentParser.Payment richIn = XcardPaymentParser.parse(
            "Kotak Bank",
            "Received Rs.1,250.50 in your Kotak Bank AC 6548 from SAMPLE SENDER UPI Ref 535512345678",
            "com.kotak.bank"
        );
        boolean richInOk = richIn != null
            && "income".equals(richIn.direction)
            && "Kotak Mahindra Bank".equals(richIn.bankName)
            && "6548".equals(richIn.accountHint)
            && "UPI".equals(richIn.sourceLabel)
            && "535512345678".equals(richIn.reference)
            && "SAMPLE SENDER".equals(richIn.party);
        if (richInOk) { passed++; System.out.println("PASS: Rich credit notification metadata"); }
        else { failed++; System.out.println("FAIL: Rich credit notification metadata"); }

        XcardPaymentParser.Payment richOut = XcardPaymentParser.parse(
            "BOI alert",
            "Rs.750.00 debited A/cXX0482 and credited to SAMPLE RECIPIENT via UPI Ref 667788990011",
            "com.boi.mobile"
        );
        boolean richOutOk = richOut != null
            && "expense".equals(richOut.direction)
            && "Bank of India".equals(richOut.bankName)
            && "0482".equals(richOut.accountHint)
            && "UPI".equals(richOut.sourceLabel)
            && "667788990011".equals(richOut.reference)
            && "SAMPLE RECIPIENT".equals(richOut.party);
        if (richOutOk) { passed++; System.out.println("PASS: Rich debit notification metadata"); }
        else {
            failed++;
            System.out.println("FAIL: Rich debit notification metadata | actual="
                + (richOut == null ? "null" : ("dir=" + richOut.direction + " bank=" + richOut.bankName
                    + " acct=" + richOut.accountHint + " src=" + richOut.sourceLabel
                    + " ref=" + richOut.reference + " party=" + richOut.party)));
        }

        XcardPaymentParser.Payment boiTransfer = XcardPaymentParser.parse(
            "",
            "Rs 500 debited from your A/c XX0482 and credited to Kotak A/c XX6548",
            "com.boi.app"
        );
        if (boiTransfer != null && "Bank of India".equals(boiTransfer.bankName) && "0482".equals(boiTransfer.accountHint)) {
            passed++; System.out.println("PASS: Transfer attributes posting bank (BOI->Kotak)");
        } else {
            failed++; System.out.println("FAIL: Transfer attributes posting bank (BOI->Kotak) | actual=" + (boiTransfer == null ? "null" : boiTransfer.bankName));
        }

        XcardPaymentParser.Payment axisTransfer = XcardPaymentParser.parse(
            "",
            "Rs 250 debited from Axis A/c XX2222 transferred to ICICI A/c XX3333",
            "com.google.android.apps.messaging"
        );
        if (axisTransfer != null && "Axis Bank".equals(axisTransfer.bankName) && "2222".equals(axisTransfer.accountHint)) {
            passed++; System.out.println("PASS: Transfer attributes sender account bank (Axis->ICICI)");
        } else {
            failed++; System.out.println("FAIL: Transfer attributes sender account bank (Axis->ICICI) | actual=" + (axisTransfer == null ? "null" : axisTransfer.bankName));
        }

        String san1 = XcardPaymentParser.sanitizeMessage("A/c 123456789012 debited Rs 500. Ref no 412345678901");
        String san2 = XcardPaymentParser.sanitizeMessage("A/c 123456789012 debited Rs 500. Ref No. 412345678901");
        if ("A/c XX9012 debited Rs 500. Ref no 412345678901".equals(san1)
            && "A/c XX9012 debited Rs 500. Ref No. 412345678901".equals(san2)) {
            passed++; System.out.println("PASS: sanitizeMessage masks account while preserving Ref no/No.");
        } else {
            failed++; System.out.println("FAIL: sanitizeMessage | san1=" + san1 + " san2=" + san2);
        }

        System.out.println("\nRESULT: " + passed + " passed, "
            + failed + " failed.");
        if (failed > 0) System.exit(1);
    }
}
