package br.xtuff.bike;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

/** Mostra o jogo (assets/index.html) em tela cheia. A rede só é usada na corrida por Wi-Fi local. */
public class MainActivity extends Activity {
    private WebView web;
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
        @JavascriptInterface public void stop() { listen(false); lan.stop(); }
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
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                recreate(); // falta de memória gráfica: reabre em vez de fechar
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Lan");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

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

    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { listen(false); lan.stop(); web.destroy(); web = null; super.onDestroy(); }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.androidBack && androidBack())", r -> { if (!"true".equals(r)) finish(); });
    }
}
