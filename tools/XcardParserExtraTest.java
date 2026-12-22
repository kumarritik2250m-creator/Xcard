package com.xcard.notificationreader;

public class XcardParserExtraTest {
    static void check(String name, String title, String body,
                      String expected, double amount) {
        XcardPaymentParser.Payment p = XcardPaymentParser.parse(title, body);
        boolean ok = expected == null ? p == null :
            p != null && expected.equals(p.direction)
            && Math.abs(p.amount - amount) < 0.001;

        System.out.println((ok ? "PASS: " : "FAIL: ") + name
            + " | actual=" + (p == null ? "REJECTED" :
            p.direction + " ₹" + p.amount));
    }

    public static void main(String[] args) {
        check("Balance amount must not replace transaction amount",
            "Bank alert",
            "Rs 500 debited from your account. Available balance Rs 4500",
            "expense", 500);

        check("Credit message with debit mentioned later",
            "Bank alert",
            "Rs 500 credited to your account. Previous debit Rs 200",
            "income", 500);
    }
}
