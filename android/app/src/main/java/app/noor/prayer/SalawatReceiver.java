package app.noor.prayer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SalawatReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (!Prefs.salawatOn(c)) return;
        Notifier.salawat(c);
        Scheduler.scheduleSalawat(c);
    }
}
