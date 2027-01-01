package app.noor.prayer;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import org.json.JSONObject;

public final class Updater {
    public static final String MANIFEST = Api.BASE + "/app/version.json";
    public static final String MIME = "application/vnd.android.package-archive";

    private Updater() {}

    public static void check(Context c, boolean force) {
        long now = System.currentTimeMillis();
        if (!force && now - Prefs.lastUpdateCheck(c) < 6L * 3600 * 1000) return;
        Prefs.setLastUpdateCheck(c, now);
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                String body = Api.get(MANIFEST);
                JSONObject o = new JSONObject(body);
                int code = o.optInt("versionCode", 0);
                String url = o.optString("apkUrl", "");
                if (code > BuildConfig.VERSION_CODE && url.startsWith("https://")) download(app, url, code);
            } catch (Exception ignored) { }
        }).start();
    }

    static void download(Context c, String url, int code) {
        try {
            DownloadManager dm = (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) return;
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle("Noor Prayer Times " + code);
            r.setDescription("تحديث التطبيق · Обновление приложения");
            r.setMimeType(MIME);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalFilesDir(c, Environment.DIRECTORY_DOWNLOADS, "noor-" + code + ".apk");
            long id = dm.enqueue(r);
            Prefs.setDlId(c, id);
        } catch (Exception ignored) { }
    }

    static void install(Context c, long id) {
        try {
            DownloadManager dm = (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) return;
            Uri uri = dm.getUriForDownloadedFile(id);
            if (uri == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !c.getPackageManager().canRequestPackageInstalls()) {
                Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(s);
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, MIME);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
        } catch (Exception ignored) { }
    }
}
