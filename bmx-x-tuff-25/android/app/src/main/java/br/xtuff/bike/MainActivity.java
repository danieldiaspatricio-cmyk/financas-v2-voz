package br.xtuff.bike;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Map;

import org.json.JSONException;
import org.json.JSONObject;

/** Mostra o jogo em tela cheia. A rede é usada na corrida por Wi-Fi local e para baixar versões novas do jogo. */
public class MainActivity extends Activity {
    private static final String REPO = "danieldiaspatricio-cmyk/financas-v2-voz/", DIR = "/bmx-x-tuff-25/", BRANCH = "claude/determined-maxwell-a53a88";
    private static final String RAW = "https://raw.githubusercontent.com/" + REPO, APK = "https://github.com/" + REPO + "raw/" + BRANCH + DIR + "VikingXTuff25.apk";
    /** Endereço interno das versões baixadas; nunca sai do aparelho, os arquivos são entregues por serve(). */
    private static final String HOME = "https://jogo.xtuff.invalid/";
    private static final int PATIENCE = 45000;
    private WebView web;
    private Updater up;
    private SharedPreferences save;
    private boolean shown;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final Runnable late = () -> { if (up.failed()) open(); };
    private WifiManager.MulticastLock wifi;
    private final LanLink lan = new LanLink((type, id, data) -> runOnUiThread(() -> {
        if (web != null) web.evaluateJavascript("window.lanEvent&&lanEvent('" + type + "'," + id + "," + JSONObject.quote(data) + ")", null);
    }));

    /** Ponte usada pelo jogo; a página carregada é sempre a do próprio aplicativo. */
    private final class Bridge {
        @JavascriptInterface public void host(String name) { useWifi(); listen(true); lan.host(name); }
        @JavascriptInterface public void search() { useWifi(); listen(true); lan.search(); }
        @JavascriptInterface public void join(String addr) { useWifi(); listen(false); lan.join(addr); }
        @JavascriptInterface public void send(int id, int except, String text) { lan.send(id, except, text); }
        @JavascriptInterface public void lock(boolean on) { lan.lock(on); }
        @JavascriptInterface public void stop() { listen(false); lan.stop(); freeWifi(); }
    }

    /** Progresso do jogador (guardado fora da página, para sobreviver a qualquer atualização) e atualização. */
    private final class AppBridge {
        @JavascriptInterface public String all() {
            JSONObject o = new JSONObject();
            try { for (Map.Entry<String, ?> e : save.getAll().entrySet()) o.put(e.getKey(), String.valueOf(e.getValue())); } catch (JSONException e) { /* chave nula não acontece */ }
            return o.toString();
        }
        @JavascriptInterface public void put(String k, String v) { if (k != null && v != null && k.length() < 64 && v.length() < 100000) save.edit().putString(k, v).apply(); }
        @JavascriptInterface public void ok() { runOnUiThread(() -> { clock.removeCallbacks(late); shown = true; }); up.ok(); }
        @JavascriptInterface public void broken() { runOnUiThread(late); }
        @JavascriptInterface public void check() { look(); }
        @JavascriptInterface public void restart() { runOnUiThread(() -> { up.choose(); open(); }); }
        @JavascriptInterface public void download() { runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK))); } catch (RuntimeException e) { tell("fail"); } }); }
    }

    private void look() { new Thread(() -> tell(up.check()), "update").start(); }
    private void tell(String r) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.appEvent&&appEvent('" + r + "')", null); }); }

    /** Abre a versão escolhida. A baixada só entra depois que o progresso já está guardado no aparelho. */
    private void open() {
        clock.removeCallbacks(late); shown = false;
        if (up.updated() && save.contains("_")) { web.loadUrl(HOME + "index.html"); clock.postDelayed(late, PATIENCE); }
        else { if (up.updated()) up.skip(); web.loadUrl("file:///android_asset/index.html"); }
    }

    private WebResourceResponse serve(Uri u) {
        if (!"http".equals(u.getScheme()) && !"https".equals(u.getScheme())) return null;
        String n = u.getLastPathSegment();
        try {
            InputStream in = u.toString().startsWith(HOME) && n != null ? up.open(n) : null;
            if (in != null) return new WebResourceResponse(n.endsWith(".html") ? "text/html" : n.endsWith(".js") ? "text/javascript" : "application/octet-stream", "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), in);
        } catch (IOException e) { /* responde 404 */ }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); // a página não acessa a internet
    }

    /** Com dados móveis ligados, o Android pode mandar o tráfego para fora do Wi-Fi; aqui ele fica preso ao Wi-Fi. */
    @SuppressWarnings("deprecation")
    private void useWifi() {
        ConnectivityManager c = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (c == null) return;
        Network found = null;
        for (Network n : c.getAllNetworks()) {
            NetworkCapabilities k = c.getNetworkCapabilities(n);
            if (k != null && k.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && !k.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) found = n;
        }
        c.bindProcessToNetwork(found); // nulo (ex.: este aparelho é o roteador) = padrão do sistema
    }

    private void freeWifi() {
        ConnectivityManager c = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (c != null) c.bindProcessToNetwork(null);
    }

    /** Alguns aparelhos só recebem o anúncio das salas com esta trava ligada. */
    private synchronized void listen(boolean on) {
        if (wifi == null) {
            WifiManager w = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (w == null) return;
            wifi = w.createMulticastLock("xtuff"); wifi.setReferenceCounted(false);
        }
        if (on) wifi.acquire(); else if (wifi.isHeld()) wifi.release();
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(23, 25, 28));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; } // a página nunca navega

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                recreate(); // falta de memória gráfica: reabre em vez de fechar
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Lan");
        setContentView(web);
        save = getSharedPreferences("progresso", MODE_PRIVATE);
        SharedPreferences v = getSharedPreferences("versao", MODE_PRIVATE);
        up = new Updater(new File(getFilesDir(), "jogo"), getAssets()::open, new Updater.Prefs() {
            @Override public String get(String k) { return v.getString(k, ""); }
            @Override @SuppressLint("ApplySharedPref") public void put(String k, String x) { v.edit().putString(k, x).commit(); } // gravado já: serve para detectar falha
        }, apkVersion(), RAW + BRANCH + DIR + "web/", RAW + "main" + DIR + "web/");
        web.addJavascriptInterface(new AppBridge(), "App");
        up.choose(); open();
        clock.postDelayed(this::look, 4000);
    }

    @SuppressWarnings("deprecation")
    private int apkVersion() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (PackageManager.NameNotFoundException e) { return 0; } }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override protected void onPause() { clock.removeCallbacks(late); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); if (!shown && web.getUrl() != null && web.getUrl().startsWith(HOME)) { clock.removeCallbacks(late); clock.postDelayed(late, PATIENCE); } }
    @Override protected void onDestroy() { clock.removeCallbacksAndMessages(null); listen(false); lan.stop(); web.destroy(); web = null; super.onDestroy(); }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.androidBack && androidBack())", r -> { if (!"true".equals(r)) finish(); });
    }
}
