package app.noor.prayer;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

public final class Scheduler {
    public static final String A_PRAYER = "app.noor.prayer.PRAYER";
    public static final String A_REFRESH = "app.noor.prayer.REFRESH";
    public static final String A_SALAWAT = "app.noor.prayer.SALAWAT";

    private Scheduler() {}

    private static AlarmManager am(Context c) {
        return (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    }

    private static boolean exactOk(Context c) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager a = am(c);
            return a != null && a.canScheduleExactAlarms();
        }
        return true;
    }

    private static void setExact(Context c, long at, PendingIntent pi) {
        AlarmManager a = am(c);
        if (a == null) return;
        try {
            if (exactOk(c)) {
                a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    public static PendingIntent prayerPi(Context c, String date, int idx) {
        Intent i = new Intent(c, AlarmReceiver.class);
        i.setAction(A_PRAYER);
        i.putExtra("date", date);
        i.putExtra("idx", idx);
        int req = Math.abs((date + "#" + idx).hashCode()) % 100000;
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, req, i, flags);
    }

    public static void scheduleAll(Context c) {
        JSONObject cache = Api.load(c);
        boolean on = Prefs.adhanOn(c);
        String today = Api.today();
        long now = System.currentTimeMillis();
        for (int d = 0; d < 3; d++) {
            String date = Api.plusDays(today, d);
            JSONArray times = cache.optJSONArray(date);
            for (int i = 0; i < Api.KEYS.length; i++) {
                PendingIntent pi = prayerPi(c, date, i);
                if (times == null || i >= times.length()) { am(c).cancel(pi); continue; }
                long at = Api.millis(date, times.optString(i));
                if (!on || at <= now + 5000) { am(c).cancel(pi); continue; }
                setExact(c, at, pi);
            }
        }
        scheduleRefresh(c);
        scheduleSalawat(c);
    }

    public static void scheduleRefresh(Context c) {
        Intent i = new Intent(c, AlarmReceiver.class);
        i.setAction(A_REFRESH);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(c, 900001, i, flags);
        AlarmManager a = am(c);
        if (a == null) return;
        Calendar cal = Calendar.getInstance(Api.zone());
        cal.add(Calendar.DAY_OF_MONTH, 1);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 25);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        a.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
    }

    public static PendingIntent salawatPi(Context c) {
        Intent i = new Intent(c, SalawatReceiver.class);
        i.setAction(A_SALAWAT);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, 900002, i, flags);
    }

    public static void scheduleSalawat(Context c) {
        AlarmManager a = am(c);
        if (a == null) return;
        PendingIntent pi = salawatPi(c);
        a.cancel(pi);
        if (!Prefs.salawatOn(c)) return;
        int min = Math.max(1, Prefs.salawatMin(c));
        long at = System.currentTimeMillis() + min * 60000L;
        setExact(c, at, pi);
    }
}
