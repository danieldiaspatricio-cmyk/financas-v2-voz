package br.xtuff.bike;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * Liga aparelhos na mesma rede Wi-Fi, sem servidor externo. Java puro, para poder ser testado fora do Android.
 * O anfitrião anuncia a sala por UDP; os convidados entram por TCP. Cada mensagem é uma linha de texto.
 * Eventos: room(endereço|nome), join(id), open(), msg(id, texto), left(id), closed(motivo).
 */
final class LanLink {
    interface Listener { void event(String type, int id, String data); }

    static final int BEACON = 47825, MAX_GUESTS = 3, MAX_LINE = 4096, TIMEOUT = 8000;
    private static final String MAGIC = "XTUFF4|";
    private final Listener out;
    private volatile Session cur;

    LanLink(Listener l) { out = l; }

    /** Uma sala, busca ou conexão; fechar a sessão encerra tudo o que ela abriu. */
    private final class Session {
        final Map<Integer, Peer> peers = new ConcurrentHashMap<>();
        volatile boolean open = true, locked;
        volatile ServerSocket server;
        volatile DatagramSocket udp;

        void emit(String t, int id, String d) { if (open && cur == this) out.event(t, id, d); }
        void run(Runnable r) { Thread t = new Thread(r, "lan"); t.setDaemon(true); t.start(); }
        synchronized void close() {
            open = false;
            quiet(server); if (udp != null) udp.close();
            for (Peer p : peers.values()) p.close();
            peers.clear();
        }
    }

    private final class Peer {
        final Session s; final int id; final Socket k;
        final ArrayBlockingQueue<String> q = new ArrayBlockingQueue<>(256);
        Peer(Session s, int id, Socket k) { this.s = s; this.id = id; this.k = k; }

        void start() { s.run(this::write); s.run(this::read); }
        void send(String line) { if (!q.offer(line)) close(); } // aparelho travado: sai da sala
        void close() { quiet(k); }

        private void write() {
            try {
                OutputStream o = k.getOutputStream();
                while (s.open && !k.isClosed()) {
                    String m = q.poll(2, TimeUnit.SECONDS); // linha vazia = sinal de vida
                    o.write(((m == null ? "" : m) + "\n").getBytes(StandardCharsets.UTF_8)); o.flush();
                }
            } catch (IOException | InterruptedException e) { close(); }
        }

        private void read() {
            try (InputStream in = new BufferedInputStream(k.getInputStream())) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                for (int c; (c = in.read()) >= 0; ) {
                    if (c != '\n') { if (b.size() >= MAX_LINE) break; b.write(c); continue; }
                    if (b.size() > 0) s.emit("msg", id, new String(b.toByteArray(), StandardCharsets.UTF_8));
                    b.reset();
                }
            } catch (IOException e) { /* caiu ou fechou */ }
            close();
            if (s.peers.remove(id) != null) s.emit(id == 0 ? "closed" : "left", id, "lost");
        }
    }

    private synchronized Session fresh() { stop(); return cur = new Session(); }

    synchronized void stop() { Session s = cur; cur = null; if (s != null) s.close(); }

    void host(String name) {
        Session s = fresh();
        s.run(() -> {
            try {
                ServerSocket sv = s.server = new ServerSocket(0);
                if (!s.open) { quiet(sv); return; }
                s.run(() -> announce(s, name, sv.getLocalPort()));
                s.emit("hosting", 0, String.valueOf(sv.getLocalPort()));
                while (s.open) {
                    Socket k = sv.accept();
                    int id = 0;
                    if (!s.locked) for (int i = 1; i <= MAX_GUESTS && id == 0; i++) if (!s.peers.containsKey(i)) id = i;
                    if (id == 0) { quiet(k); continue; }
                    k.setTcpNoDelay(true); k.setSoTimeout(TIMEOUT);
                    Peer p = new Peer(s, id, k); s.peers.put(id, p); s.emit("join", id, ""); p.start();
                }
            } catch (IOException e) { s.emit("closed", 0, "host"); }
        });
    }

    /** Durante a corrida, ninguém novo entra. */
    void lock(boolean on) { Session s = cur; if (s != null) s.locked = on; }

    private void announce(Session s, String name, int port) {
        try (DatagramSocket u = new DatagramSocket()) {
            s.udp = u; u.setBroadcast(true);
            byte[] d = (MAGIC + port + "|" + name).getBytes(StandardCharsets.UTF_8);
            while (s.open) {
                if (!s.locked) for (InetAddress a : targets()) try { u.send(new DatagramPacket(d, d.length, a, BEACON)); } catch (IOException e) { /* interface sem saída */ }
                Thread.sleep(900);
            }
        } catch (IOException | InterruptedException e) { /* sala encerrada */ }
    }

    private static Set<InetAddress> targets() throws IOException {
        Set<InetAddress> r = new LinkedHashSet<>();
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
            if (n.isUp()) for (InterfaceAddress a : n.getInterfaceAddresses())
                if (a.getBroadcast() != null) r.add(a.getBroadcast());
        r.add(InetAddress.getByName("255.255.255.255"));
        return r;
    }

    void search() {
        Session s = fresh();
        s.run(() -> {
            try (DatagramSocket u = new DatagramSocket(null)) {
                s.udp = u; u.setReuseAddress(true); u.bind(new InetSocketAddress(BEACON));
                DatagramPacket p = new DatagramPacket(new byte[256], 256);
                while (s.open) {
                    p.setLength(256); u.receive(p);
                    String m = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                    String[] f = m.split("\\|", 3);
                    if (m.startsWith(MAGIC) && f.length == 3 && f[1].matches("\\d{1,5}")) s.emit("room", 0, p.getAddress().getHostAddress() + ":" + f[1] + "|" + f[2]);
                }
            } catch (IOException e) { s.emit("closed", 0, "search"); }
        });
    }

    void join(String addr) {
        int c = addr.lastIndexOf(':');
        if (c < 1) return;
        Session s = fresh();
        s.run(() -> {
            Socket k = new Socket();
            try {
                k.connect(new InetSocketAddress(addr.substring(0, c), Integer.parseInt(addr.substring(c + 1))), 4000);
                k.setTcpNoDelay(true); k.setSoTimeout(TIMEOUT);
                if (!s.open) { quiet(k); return; }
                Peer p = new Peer(s, 0, k); s.peers.put(0, p); s.emit("open", 0, ""); p.start();
            } catch (IOException | IllegalArgumentException e) { quiet(k); s.emit("closed", 0, "connect"); }
        });
    }

    /** id: convidado de destino (0 = anfitrião, quando se é convidado) ou -1 para todos; except nunca recebe. */
    void send(int id, int except, String text) {
        Session s = cur;
        if (s == null || text == null || text.length() > MAX_LINE / 2 || text.indexOf('\n') >= 0) return;
        for (Peer p : s.peers.values()) if ((id < 0 || p.id == id) && p.id != except) p.send(text);
    }

    private static void quiet(AutoCloseable c) { try { if (c != null) c.close(); } catch (Exception e) { /* já fechado */ } }
}
