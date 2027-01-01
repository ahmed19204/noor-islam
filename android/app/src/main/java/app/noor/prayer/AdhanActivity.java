package app.noor.prayer;

import android.app.Activity;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Full-screen adhan screen: any tap or any hardware button stops the adhan. */
public class AdhanActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(0xFF0B0F0E);

        TextView t1 = new TextView(this);
        t1.setText("الأذان");
        t1.setTextColor(0xFF7ED7B7);
        t1.setTextSize(TypedValue.COMPLEX_UNIT_SP, 40);
        t1.setGravity(Gravity.CENTER);

        TextView t2 = new TextView(this);
        t2.setText("اضغط في أي مكان لإيقاف الأذان\nНажмите в любом месте, чтобы остановить");
        t2.setTextColor(0xFFB8C4BE);
        t2.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        t2.setGravity(Gravity.CENTER);
        t2.setPadding(0, 40, 0, 0);

        root.addView(t1);
        root.addView(t2);
        root.setOnClickListener(v -> stop());
        setContentView(root);
    }

    private void stop() {
        AdhanService.stopNow();
        finish();
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() == MotionEvent.ACTION_DOWN) { stop(); return true; }
        return super.onTouchEvent(e);
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) { stop(); return true; }
}
