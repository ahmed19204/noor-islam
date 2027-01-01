package app.noor.prayer;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import java.util.TimeZone;

public final class Api {
    public static final String BASE = "https://noor-islam-prayer.vercel.app";
    public static final String TZ = "Europe/Moscow";
    public static final String[] KEYS = {"fajr", "dhuhr", "asr", "maghrib", "isha"};
    public static final String[] AR = {"الفجر", "الظهر", "العصر", "المغرب", "العشاء"};
    public static final String[] RU = {"Фаджр", "Зухр", "Аср", "Магриб", "Иша"};

    private Api() {}

    public static TimeZone zone() { return TimeZone.getTimeZone(TZ); }

    public static String get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "NoorAndroid/" + BuildConfig.VERSION_NAME);
        int code = c.getResponseCode();
        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        if (is != null) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
            is.close();
        }
        c.disconnect();
        if (code >= 400) throw new Exception("HTTP " + code);
        return bo.toString("UTF-8");
    }

    /** Fetch this month and next month, merge into the cached date->times map. */
    public static boolean refresh(Context ctx) {
        try {
            JSONObject cache = load(ctx);
            SimpleDateFormat mf = new SimpleDateFormat("yyyy-MM", Locale.US);
            Calendar cal = Calendar.getInstance(zone());
            for (int i = 0; i < 2; i++) {
                String month = mf.format(cal.getTime());
                String body = get(BASE + "/api/prayer-times/monthly?month=" + month);
                JSONObject root = new JSONObject(body);
                JSONObject data = root.optJSONObject("data");
                JSONArray rows = data == null ? null : data.optJSONArray("rows");
                if (rows != null) {
                    for (int r = 0; r < rows.length(); r++) {
                        JSONObject row = rows.getJSONObject(r);
                        String date = row.optString("date", "");
                        if (date.isEmpty()) continue;
                        JSONArray times = new JSONArray();
                        boolean ok = true;
                        for (String k : KEYS) {
                            String v = row.optString(k, "");
                            if (v.isEmpty()) { ok = false; break; }
                            times.put(v.length() >= 5 ? v.substring(0, 5) : v);
                        }
                        if (ok) cache.put(date, times);
                    }
                }
                cal.add(Calendar.MONTH, 1);
                cal.set(Calendar.DAY_OF_MONTH, 1);
            }
            // drop dates older than 40 days
            long cutoff = System.currentTimeMillis() - 40L * 24 * 3600 * 1000;
            Iterator<String> it = cache.keys();
            while (it.hasNext()) {
                String d = it.next();
                try {
                    Date dd = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(d);
                    if (dd != null && dd.getTime() < cutoff) it.remove();
                } catch (Exception ignored) { }
            }
            Prefs.setCache(ctx, cache.toString());
            Prefs.setLastFetch(ctx, System.currentTimeMillis());
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static JSONObject load(Context ctx) {
        try {
            String raw = Prefs.cache(ctx);
            if (raw != null && raw.length() > 2) return new JSONObject(raw);
        } catch (Exception ignored) { }
        return new JSONObject();
    }

    /** epoch millis for a "HH:MM" time on the given yyyy-MM-dd in Moscow time. */
    public static long millis(String date, String hhmm) {
        try {
            String[] d = date.split("-");
            String[] t = hhmm.split(":");
            Calendar c = Calendar.getInstance(zone());
            c.clear();
            c.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]),
                    Integer.parseInt(t[0]), Integer.parseInt(t[1]), 0);
            return c.getTimeInMillis();
        } catch (Exception e) {
            return 0L;
        }
    }

    public static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(System.currentTimeMillis()));
    }

    public static String plusDays(String date, int days) {
        try {
            Date d = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(date);
            Calendar c = Calendar.getInstance(zone());
            c.setTime(d);
            c.add(Calendar.DAY_OF_MONTH, days);
            return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime());
        } catch (Exception e) {
            return date;
        }
    }
}
