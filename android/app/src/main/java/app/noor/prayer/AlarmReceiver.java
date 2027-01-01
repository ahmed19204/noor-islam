package app.noor.prayer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String action = intent == null ? "" : intent.getAction();
        Notifier.channels(c);
        if (Scheduler.A_REFRESH.equals(action)) {
            final PendingResult pr = goAsync();
            new Thread(() -> {
                try {
                    Api.refresh(c);
                    Scheduler.scheduleAll(c);
                } finally {
                    pr.finish();
                }
            }).start();
            return;
        }
        if (Scheduler.A_PRAYER.equals(action)) {
            int idx = intent.getIntExtra("idx", 0);
            if (idx < 0 || idx > 4) idx = 0;
            Notifier.prayer(c, idx);
            if (Prefs.adhanOn(c)) {
                Intent svc = new Intent(c, AdhanService.class).setAction(AdhanService.ACTION_START);
                svc.putExtra("idx", idx);
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(svc);
                    else c.startService(svc);
                } catch (Exception ignored) { }
            }
        }
    }
}
