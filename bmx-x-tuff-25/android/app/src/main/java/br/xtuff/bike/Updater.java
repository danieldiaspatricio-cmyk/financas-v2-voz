package br.xtuff.bike;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Atualiza o conteúdo do jogo (pasta web/) sem reinstalar o aplicativo. Java puro, para poder ser testado fora do Android.
 * Cada versão fica em sua pasta e só é usada depois de completa e com todos os SHA-256 conferidos.
 * Uma versão nova que não termina de abrir é descartada, e a anterior volta.
 */
final class Updater {
    interface Assets { InputStream open(String name) throws IOException; }
    interface Prefs { String get(String k); void put(String k, String v); }

    static final String LIST = "version.json";
    private static final int MAX_FILE = 6_000_000, TRIES = 3;
    private static final Pattern FILE = Pattern.compile("\"([a-z0-9][a-z0-9.]{0,39})\"\\s*:\\s*\"([0-9a-f]{64})\"");

    private final File root; private final Assets assets; private final Prefs prefs; private final int apk; private final String[] urls;
    private Manifest active; // nulo = a versão que veio no instalador

    Updater(File root, Assets assets, Prefs prefs, int apk, String... urls) { this.root = root; this.assets = assets; this.prefs = prefs; this.apk = apk; this.urls = urls; }

    static final class Manifest {
        final String text; final int build, minApk; final Map<String, String> files = new LinkedHashMap<>();
        Manifest(String t) throws IOException {
            text = t; build = num(t, "build"); minApk = num(t, "minApk");
            int i = t.indexOf("\"files\""); if (i < 0) throw new IOException("lista sem arquivos");
            Matcher m = FILE.matcher(t.substring(i)); while (m.find()) files.put(m.group(1), m.group(2));
            if (!files.containsKey("index.html") || files.size() > 40) throw new IOException("lista inválida");
        }
        private static int num(String t, String k) throws IOException { Matcher m = Pattern.compile("\"" + k + "\"\\s*:\\s*(\\d{1,8})\\b").matcher(t); if (!m.find()) throw new IOException("sem " + k); return Integer.parseInt(m.group(1)); }
    }

    private Manifest bundled() throws IOException { return new Manifest(text(read(assets.open(LIST)))); }
    private File dir(int build) { return new File(root, "v" + build); }
    private Manifest saved(String key) {
        String b = prefs.get(key); if (b == null || b.isEmpty()) return null;
        try { File d = dir(Integer.parseInt(b)); Manifest m = new Manifest(text(read(new FileInputStream(new File(d, LIST))))); for (String f : m.files.keySet()) if (!new File(d, f).isFile()) return null; return m.build == Integer.parseInt(b) && m.minApk <= apk ? m : null; }
        catch (IOException | NumberFormatException e) { return null; }
    }

    /** Escolhe o que abrir. Uma versão ainda não aprovada tem poucas chances, para o caso de o aplicativo ter sido só fechado no meio. */
    synchronized void choose() {
        active = null; int base;
        try { base = bundled().build; } catch (IOException e) { base = 0; }
        Manifest n = saved("next");
        if (n != null && n.build > base) {
            String t = prefs.get("tried"); int c = t == null ? 0 : t.length();
            if (c >= TRIES) reject(n.build); else { prefs.put("tried", (t == null ? "" : t) + "x"); active = n; return; }
        } else if (n != null) prefs.put("next", "");
        Manifest g = saved("good"); if (g != null && g.build > base) active = g;
    }

    private void reject(int build) { prefs.put("bad", String.valueOf(build)); prefs.put("next", ""); prefs.put("tried", ""); wipe(dir(build)); }

    /** O jogo abriu e desenhou: a versão em uso está aprovada. */
    synchronized void ok() {
        prefs.put("tried", "");
        if (active == null || !String.valueOf(active.build).equals(prefs.get("next"))) return;
        prefs.put("good", String.valueOf(active.build)); prefs.put("next", ""); clean();
    }

    /** A versão nova não abriu a tempo. Devolve true se havia o que desfazer. */
    synchronized boolean failed() {
        if (active == null || !String.valueOf(active.build).equals(prefs.get("next"))) return false;
        reject(active.build); choose(); return true;
    }

    /** Desiste da versão baixada só nesta abertura. */
    synchronized void skip() { active = null; prefs.put("tried", ""); }

    synchronized boolean updated() { return active != null; }

    /** Arquivo da versão baixada em uso, ou nulo. Só entrega o que está na lista. */
    synchronized InputStream open(String name) throws IOException { return active != null && active.files.containsKey(name) ? new FileInputStream(new File(dir(active.build), name)) : null; }

    /** Procura e baixa. Resultado: "ready", "none", "apk" (precisa de instalador novo) ou "fail". */
    String check() {
        Manifest best = null; String from = null;
        for (String u : urls) try { Manifest m = new Manifest(text(get(u + LIST, 60_000))); if (best == null || m.build > best.build) { best = m; from = u; } } catch (IOException e) { /* tenta o próximo endereço */ }
        if (best == null) return "fail";
        try {
            Manifest cur; synchronized (this) { cur = active != null ? active : bundled(); }
            if (best.build <= cur.build || String.valueOf(best.build).equals(prefs.get("bad"))) return "none";
            if (best.minApk > apk) return "apk";
            Manifest n = saved("next"); if (n != null && n.build == best.build) return "ready";
            File tmp = new File(root, "tmp"); wipe(tmp); if (!tmp.mkdirs()) return "fail";
            Manifest base = bundled();
            for (Map.Entry<String, String> f : best.files.entrySet()) {
                String k = f.getKey(), h = f.getValue(); byte[] b;
                if (h.equals(base.files.get(k))) b = read(assets.open(k)); else { InputStream in = h.equals(cur.files.get(k)) ? open(k) : null; b = in != null ? read(in) : get(from + k, MAX_FILE); }
                if (!h.equals(sha(b))) { wipe(tmp); return "fail"; } // incompleto ou alterado: não usa
                write(new File(tmp, k), b);
            }
            write(new File(tmp, LIST), best.text.getBytes(StandardCharsets.UTF_8));
            synchronized (this) {
                File d = dir(best.build); wipe(d); if (!tmp.renameTo(d)) return "fail";
                prefs.put("next", String.valueOf(best.build)); prefs.put("tried", "");
            }
            return "ready";
        } catch (IOException e) { return "fail"; }
    }

    private void clean() { File[] l = root.listFiles(); if (l != null) for (File f : l) if (!f.getName().equals("v" + prefs.get("good")) && !f.getName().equals("v" + prefs.get("next"))) wipe(f); }
    private static void wipe(File f) { File[] l = f.listFiles(); if (l != null) for (File c : l) wipe(c); f.delete(); }
    private static void write(File f, byte[] b) throws IOException { try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); o.getFD().sync(); } }
    private static String text(byte[] b) { return new String(b, StandardCharsets.UTF_8); }
    private static byte[] read(InputStream in) throws IOException { return read(in, MAX_FILE); }
    private static byte[] read(InputStream s, int max) throws IOException {
        try (InputStream in = s) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = in.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > max) throw new IOException("grande demais"); } return o.toByteArray(); }
    }
    private static byte[] get(String u, int max) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setConnectTimeout(8000); c.setReadTimeout(15000); c.setUseCaches(false);
        try { if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode()); return read(c.getInputStream(), max); } finally { c.disconnect(); }
    }
    static String sha(byte[] b) throws IOException {
        try { StringBuilder s = new StringBuilder(); for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) s.append(String.format("%02x", x)); return s.toString(); } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
    }
}
