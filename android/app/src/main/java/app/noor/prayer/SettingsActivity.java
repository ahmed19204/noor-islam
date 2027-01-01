package app.noor.prayer;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.ArrayAdapter;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

public class SettingsActivity extends Activity {
    private final int[] MINUTES = {5, 10, 15, 20, 30, 60};

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView label(String text, int sizeSp, int color) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        t.setTextColor(color);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        return b;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Notifier.channels(this);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(0xFF111415);
        box.setPadding(dp(18), dp(24), dp(18), dp(32));

        box.addView(label("إعدادات التطبيق · Настройки", 22, 0xFFE1E3E4));

        final Switch adhan = new Switch(this);
        adhan.setText("الأذان عند وقت الصلاة · Азан в وقت молитвы");
        adhan.setTextColor(0xFFE1E3E4);
        adhan.setChecked(Prefs.adhanOn(this));
        adhan.setOnCheckedChangeListener((v, checked) -> {
            Prefs.setAdhanOn(this, checked);
            Scheduler.scheduleAll(this);
        });
        box.addView(adhan);

        final Switch salawat = new Switch(this);
        salawat.setText("تذكير بالصلاة على النبي · Напоминание салавата");
        salawat.setTextColor(0xFFE1E3E4);
        salawat.setChecked(Prefs.salawatOn(this));
        box.addView(salawat);

        box.addView(label("كل كم دقيقة؟ · Каждые сколько минут?", 13, 0xFF9FB0A8));
        final Spinner sp = new Spinner(this);
        String[] items = new String[MINUTES.length];
        for (int i = 0; i < MINUTES.length; i++) items[i] = MINUTES[i] + " " + "دقيقة · мин";
        ArrayAdapter<String> ad = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, items);
        sp.setAdapter(ad);
        int cur = Prefs.salawatMin(this);
        for (int i = 0; i < MINUTES.length; i++) if (MINUTES[i] == cur) sp.setSelection(i);
        box.addView(sp);

        salawat.setOnCheckedChangeListener((v, checked) -> {
            Prefs.setSalawatOn(this, checked);
            Scheduler.scheduleSalawat(this);
        });
        Button saveInterval = button("حفظ الفاصل · Сохранить интервал", v -> {
            int sel = sp.getSelectedItemPosition();
            int min = MINUTES[sel < 0 ? 1 : sel];
            Prefs.setSalawatMin(this, min);
            Scheduler.scheduleSalawat(this);
            Toast.makeText(this, "كل " + min + " دقيقة", Toast.LENGTH_SHORT).show();
        });
        box.addView(saveInterval);

        box.addView(label("الأذان يعمل والتطبيق مغلق عبر منبهات دقيقة. إن رفضت السماح بالمنبهات الدقيقة سيعمل التطبيق بمنبهات تقريبية (± ١٠ دقائق).", 12, 0xFF9FB0A8));

        box.addView(button("السماح بالمنبهات الدقيقة · Точные будильники", v -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    Toast.makeText(this, "غير متاح على هذا الجهاز", Toast.LENGTH_SHORT).show();
                }
            } else {
                Toast.makeText(this, "مسموح تلقائياً · Разрешено", Toast.LENGTH_SHORT).show();
            }
        }));

        box.addView(button("السماح بالإشعارات · Уведомления", v -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 42);
            } else {
                try {
                    Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(i);
                } catch (Exception ignored) { }
            }
        }));

        box.addView(button("السماح بتثبيت التحديثات · Установка обновлений", v -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                } catch (Exception ignored) { }
            }
        }));

        box.addView(button("تحقق من التحديث · Проверить обновление", v -> {
            Updater.check(this, true);
            Toast.makeText(this, "جارٍ التحقق… · Проверяем…", Toast.LENGTH_SHORT).show();
        }));

        box.addView(button("إيقاف الأذان الآن · Остановить азан", v -> AdhanService.stopNow()));

        box.addView(button("صفحة التحميل · Страница загрузки", v -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Api.BASE + "/app")));
            } catch (Exception ignored) { }
        }));

        TextView ver = label("الإصدار · Версия " + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")", 12, 0xFF6F7C76);
        box.addView(ver);

        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(0xFF111415);
        sv.addView(box);
        setContentView(sv);
    }
}
