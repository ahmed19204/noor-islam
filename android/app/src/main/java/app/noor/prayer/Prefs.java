package app.noor.prayer;

import android.content.Context;
import android.content.SharedPreferences;

public final class Prefs {
    private Prefs() {}

    public static SharedPreferences p(Context c) {
        return c.getSharedPreferences("noor", Context.MODE_PRIVATE);
    }

    public static boolean adhanOn(Context c) { return p(c).getBoolean("adhan_on", true); }
    public static void setAdhanOn(Context c, boolean v) { p(c).edit().putBoolean("adhan_on", v).apply(); }

    public static boolean salawatOn(Context c) { return p(c).getBoolean("salawat_on", true); }
    public static void setSalawatOn(Context c, boolean v) { p(c).edit().putBoolean("salawat_on", v).apply(); }

    public static int salawatMin(Context c) { return p(c).getInt("salawat_min", 10); }
    public static void setSalawatMin(Context c, int v) { p(c).edit().putInt("salawat_min", v).apply(); }

    public static String cache(Context c) { return p(c).getString("times", ""); }
    public static void setCache(Context c, String v) { p(c).edit().putString("times", v).apply(); }

    public static long lastFetch(Context c) { return p(c).getLong("last_fetch", 0L); }
    public static void setLastFetch(Context c, long v) { p(c).edit().putLong("last_fetch", v).apply(); }

    public static long lastUpdateCheck(Context c) { return p(c).getLong("last_upd", 0L); }
    public static void setLastUpdateCheck(Context c, long v) { p(c).edit().putLong("last_upd", v).apply(); }

    public static boolean playing(Context c) { return p(c).getBoolean("playing", false); }
    public static void setPlaying(Context c, boolean v) { p(c).edit().putBoolean("playing", v).apply(); }

    public static long dlId(Context c) { return p(c).getLong("dl_id", -1L); }
    public static void setDlId(Context c, long v) { p(c).edit().putLong("dl_id", v).apply(); }
}
