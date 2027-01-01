package app.noor.prayer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public final class Notifier {
    public static final String CH_ADHAN = "adhan";
    public static final String CH_PRAYER = "prayer";
    public static final String CH_SALAWAT = "salawat";

    private Notifier() {}

    public static void channels(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel adhan = new NotificationChannel(CH_ADHAN, c.getString(R.string.channel_adhan), NotificationManager.IMPORTANCE_HIGH);
        adhan.setDescription("الأذان عند دخول وقت الصلاة · Adhan at prayer time");
        adhan.setSound(null, null);
        adhan.enableVibration(true);
        nm.createNotificationChannel(adhan);

        NotificationChannel prayer = new NotificationChannel(CH_PRAYER, c.getString(R.string.channel_prayer), NotificationManager.IMPORTANCE_DEFAULT);
        prayer.setDescription("تنبيه وقت كل صلاة · Prayer time alerts");
        nm.createNotificationChannel(prayer);

        NotificationChannel sal = new NotificationChannel(CH_SALAWAT, c.getString(R.string.channel_salawat), NotificationManager.IMPORTANCE_DEFAULT);
        sal.setDescription("تذكير بالصلاة على النبي · Salawat reminders");
        sal.setSound(null, null);
        sal.enableVibration(false);
        nm.createNotificationChannel(sal);
    }

    private static PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(c, 7001, i, flags);
    }

    public static void prayer(Context c, int idx) {
        channels(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        String name = Api.AR[idx] + " · " + Api.RU[idx];
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(c, CH_PRAYER) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle("حان الآن وقت صلاة " + Api.AR[idx])
                .setContentText("Время молитвы " + Api.RU[idx] + " · " + name)
                .setAutoCancel(true)
                .setContentIntent(open(c));
        nm.notify(2000 + idx, b.build());
    }

    public static void salawat(Context c) {
        channels(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(c, CH_SALAWAT) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle("صلّ على محمد ﷺ")
                .setContentText("Salawat · Салават")
                .setAutoCancel(true)
                .setContentIntent(open(c));
        nm.notify(3001, b.build());
    }
}
