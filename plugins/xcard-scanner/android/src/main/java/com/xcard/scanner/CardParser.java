package com.xcard.scanner;

import java.util.*;
import java.util.regex.*;

/** Pure-Java card text parser. Accepts Luhn-valid numbers using 8-digit/6-digit BIN/IIN ranges. */
public class CardParser {
  private static final int[][] IIN_RANGES_8 = {
    {35300000, 35399999, 3}, {35600000, 35699999, 3},
    {50800000, 50899999, 3}, {60600000, 60899999, 3}, {65210000, 65369999, 3},
    {81000000, 81999999, 3}, {82000000, 82999999, 3},
    {22210000, 27209999, 2}, {51000000, 55999999, 2},
    {34000000, 34999999, 4}, {37000000, 37999999, 4},
    {40000000, 49999999, 1}
  };
  private static final int[][] IIN_RANGES_6 = {
    {353000, 353999, 3}, {356000, 356999, 3},
    {508000, 508999, 3}, {606000, 608999, 3}, {652100, 653699, 3},
    {810000, 819999, 3}, {820000, 829999, 3},
    {222100, 272099, 2}, {510000, 559999, 2},
    {340000, 349999, 4}, {370000, 379999, 4},
    {400000, 499999, 1}
  };
  private static final int[] CANDIDATE_LENGTHS = {19, 16, 15, 13};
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
        if (run.length() >= 19) flush(run, cands);
      } else flush(run, cands);
    }
    flush(run, cands);
    cands.add(digits(t.replaceAll("[^0-9 \\-\\n]", " ").replaceAll("\\n", " ")));
    for (int len : CANDIDATE_LENGTHS) {
      for (String c : cands) {
        for (int i = 0; i + len <= c.length(); i++) {
          String s = c.substring(i, i + len);
          String net = network(s);
          if (!net.isEmpty() && isValidLength(s, net) && luhn(s)) return s;
        }
      }
    }
    return "";
  }
  private static void flush(StringBuilder b, List<String> c) { if (b.length() >= 13) c.add(b.toString()); b.setLength(0); }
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
  private static String lookup(String s, int[][] ranges, int len) {
    if (s.length() < len) return "";
    int v = Integer.parseInt(s.substring(0, len));
    for (int[] r : ranges) {
      if (v >= r[0] && v <= r[1]) {
        if (r[2] == 1) return "Visa";
        if (r[2] == 2) return "Mastercard";
        if (r[2] == 3) return "RuPay";
        if (r[2] == 4) return "Amex";
      }
    }
    return "";
  }
  public static String network(String s) {
    if (s == null) return "";
    String d = s.replaceAll("\\D", "");
    if (d.length() < 6) return "";
    if (d.length() >= 8) {
      String m8 = lookup(d, IIN_RANGES_8, 8);
      if (!m8.isEmpty()) return m8;
    }
    return lookup(d, IIN_RANGES_6, 6);
  }
  static boolean isValidLength(String s, String net) {
    int l = s.length();
    if ("Amex".equals(net)) return l == 15;
    if ("Mastercard".equals(net)) return l == 16;
    if ("Visa".equals(net)) return l == 13 || l == 16 || l == 19;
    if ("RuPay".equals(net)) return l == 16 || l == 19;
    return l >= 12 && l <= 19;
  }
  static boolean brand(String s) {
    return !network(s).isEmpty();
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
