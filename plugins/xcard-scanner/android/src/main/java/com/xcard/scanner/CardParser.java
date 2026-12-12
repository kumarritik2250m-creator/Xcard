package com.xcard.scanner;

import java.util.*;
import java.util.regex.*;

/** Pure-Java card text parser. Accepts ONLY 16-digit Luhn-valid numbers. */
public class CardParser {
  public static String number(String text) {
    if (text == null) return "";
    String t = text.toUpperCase();
    List<String> cands = new ArrayList<>();
    String[] lines = t.split("\\r?\\n");
    StringBuilder run = new StringBuilder();
    for (String l : lines) {
      String d = digits(l);
      int letters = l.replaceAll("[^A-Z]", "").length();
      if (d.length() >= 4 && letters <= 3) {
        cands.add(d);
        if (d.length() == 4 || d.length() == 8 || d.length() == 12) run.append(d);
        else { flush(run, cands); }
        if (run.length() >= 16) flush(run, cands);
      } else flush(run, cands);
    }
    flush(run, cands);
    cands.add(digits(t.replaceAll("[^0-9 \\-\\n]", " ").replaceAll("\\n", " ")));
    for (String c : cands) {
      for (int i = 0; i + 16 <= c.length(); i++) {
        String s = c.substring(i, i + 16);
        if (brand(s) && luhn(s)) return s;
      }
    }
    return "";
  }
  private static void flush(StringBuilder b, List<String> c) { if (b.length() >= 16) c.add(b.toString()); b.setLength(0); }
  static String digits(String s) {
    StringBuilder b = new StringBuilder();
    int dg = 0; for (char ch : s.toCharArray()) if (ch >= '0' && ch <= '9') dg++;
    boolean heavy = dg >= 4;
    for (char ch : s.toCharArray()) {
      if (ch >= '0' && ch <= '9') b.append(ch);
      else if (heavy && (ch == 'O' || ch == 'Q' || ch == 'D')) b.append('0');
      else if (heavy && (ch == 'I' || ch == 'L' || ch == '|')) b.append('1');
      else if (heavy && ch == 'S') b.append('5');
      else if (heavy && ch == 'B') b.append('8');
    }
    return b.toString();
  }
  static boolean luhn(String s) {
    int sum = 0; boolean alt = false;
    for (int i = s.length() - 1; i >= 0; i--) { int n = s.charAt(i) - '0'; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; }
    return sum % 10 == 0;
  }
  static boolean brand(String s) {
    int p1 = Integer.parseInt(s.substring(0, 1)), p2 = Integer.parseInt(s.substring(0, 2)), p4 = Integer.parseInt(s.substring(0, 4)), p3 = Integer.parseInt(s.substring(0, 3));
    return p1 == 4 || (p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720) || p2 == 60 || p2 == 62 || p2 == 65 || p2 == 81 || p2 == 82 || p3 == 508 || p2 == 35;
  }
  public static String expiry(String text) {
    if (text == null) return "";
    Matcher m = Pattern.compile("(?<!\\d)(0[1-9]|1[0-2])\\s*[/\\-]\\s*(\\d{2})(?!\\d)").matcher(text);
    Calendar c = Calendar.getInstance(); int ny = c.get(Calendar.YEAR) % 100, nm = c.get(Calendar.MONTH) + 1;
    int best = -1; String out = "";
    while (m.find()) {
      int mo = Integer.parseInt(m.group(1)), y = Integer.parseInt(m.group(2));
      if (y < ny || (y == ny && mo < nm) || y > ny + 15) continue;
      int k = y * 12 + mo; if (k > best) { best = k; out = m.group(1) + "/" + m.group(2); }
    }
    return out;
  }
  private static final Pattern BAD = Pattern.compile("VISA|MASTER|RUPAY|AMEX|AMERICAN|EXPRESS|DEBIT|CREDIT|BANK|VALID|THRU|EXPIR|PLATINUM|GOLD|CLASSIC|CARD|MEMBER|SINCE|GOOD|INTERNATIONAL|PREMIUM|SIGNATURE|WORLD|ELITE|TITANIUM|CONTACTLESS|LIMITED|LTD|INDIA|HDFC|SBI|ICICI|AXIS|KOTAK|PNB|CUSTOMER|CARE|AUTHORI|SIGN|DISCOVER|NETWORK|PAY|VALIDITY|MONTH|YEAR|DATE|ISSUED|TERMS|CVV|CVC");
  public static String name(String text) {
    if (text == null) return "";
    String best = ""; int bs = -1;
    for (String raw : text.toUpperCase().split("\\r?\\n")) {
      String l = raw.trim();
      if (!l.matches("[A-Z][A-Z .'-]{3,25}") || BAD.matcher(l).find() || !l.matches(".*[A-Z]{2}.*")) continue;
      int s = l.split("\\s+").length > 1 ? 2 : 0; if (l.length() >= 8) s++;
      if (s > bs) { bs = s; best = l; }
    }
    return best;
  }
}
