package app.noor.prayer;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView web;
    private long lastSchedule = 0L;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Notifier.channels(this);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(), "NoorApp");
        web.setWebChromeClient(new WebChromeClient());

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String host = u.getHost() == null ? "" : u.getHost();
                if (host.endsWith("noor-islam-prayer.vercel.app")) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadUrl("file:///android_asset/offline.html");
            }
        });

        web.setDownloadListener((url, ua, cd, mime, len) -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception ignored) { }
        });

        setContentView(web);
        web.loadUrl(Api.BASE);

        askNotifications();
        refreshInBackground();
        Updater.check(this, false);
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 41);
        }
    }

    private void refreshInBackground() {
        final long now = System.currentTimeMillis();
        if (now - lastSchedule < 60000L) return;
        lastSchedule = now;
        final android.content.Context app = getApplicationContext();
        new Thread(() -> {
            if (now - Prefs.lastFetch(app) > 3L * 3600 * 1000 || Api.load(app).length() == 0) Api.refresh(app);
            Scheduler.scheduleAll(app);
        }).start();
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshInBackground();
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (AdhanService.isPlaying() && (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN
                || code == KeyEvent.KEYCODE_HEADSETHOOK || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                || code == KeyEvent.KEYCODE_MEDIA_STOP || code == KeyEvent.KEYCODE_MEDIA_NEXT
                || code == KeyEvent.KEYCODE_MEDIA_PREVIOUS || code == KeyEvent.KEYCODE_ENTER
                || code == KeyEvent.KEYCODE_SPACE || code == KeyEvent.KEYCODE_BACK)) {
            AdhanService.stopNow();
            return true;
        }
        return super.onKeyDown(code, e);
    }

    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent ev) {
        if (ev.getAction() == android.view.MotionEvent.ACTION_DOWN && AdhanService.isPlaying()) {
            AdhanService.stopNow();
        }
        return super.dispatchTouchEvent(ev);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    public class Bridge {
        @JavascriptInterface
        public String version() { return BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")"; }

        @JavascriptInterface
        public void openSettings() {
            runOnUiThread(() -> startActivity(new Intent(MainActivity.this, SettingsActivity.class)));
        }

        @JavascriptInterface
        public void stopAdhan() { AdhanService.stopNow(); }

        @JavascriptInterface
        public boolean adhanOn() { return Prefs.adhanOn(MainActivity.this); }

        @JavascriptInterface
        public void setAdhanOn(boolean v) {
            Prefs.setAdhanOn(MainActivity.this, v);
            Scheduler.scheduleAll(MainActivity.this);
        }

        @JavascriptInterface
        public boolean salawatOn() { return Prefs.salawatOn(MainActivity.this); }

        @JavascriptInterface
        public int salawatMinutes() { return Prefs.salawatMin(MainActivity.this); }

        @JavascriptInterface
        public void setSalawat(boolean on, int minutes) {
            Prefs.setSalawatOn(MainActivity.this, on);
            Prefs.setSalawatMin(MainActivity.this, Math.max(1, minutes));
            Scheduler.scheduleSalawat(MainActivity.this);
        }

        @JavascriptInterface
        public void checkUpdate() { Updater.check(MainActivity.this, true); }

        @JavascriptInterface
        public void refreshTimes() {
            final android.content.Context app = getApplicationContext();
            new Thread(() -> { Api.refresh(app); Scheduler.scheduleAll(app); }).start();
        }

        @JavascriptInterface
        public boolean exactAlarmsAllowed() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                android.app.AlarmManager a = (android.app.AlarmManager) getSystemService(ALARM_SERVICE);
                return a != null && a.canScheduleExactAlarms();
            }
            return true;
        }
    }
}
