package app.noor.prayer;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

public class AdhanService extends Service {
    public static final String ACTION_START = "app.noor.prayer.ADHAN_START";
    public static final String ACTION_STOP = "app.noor.prayer.ADHAN_STOP";
    private static AdhanService INSTANCE;

    private MediaPlayer mp;
    private MediaSession session;
    private PowerManager.WakeLock wl;
    private AudioManager am;
    private AudioFocusRequest focusReq;

    public static boolean isPlaying() {
        return INSTANCE != null && INSTANCE.mp != null;
    }

    /** Stop from anywhere in this process (activity, media button, notification). */
    public static void stopNow() {
        AdhanService s = INSTANCE;
        if (s != null) s.stopPlayback();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        INSTANCE = this;
        Notifier.channels(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopPlayback();
            return START_NOT_STICKY;
        }
        int idx = intent == null ? 0 : intent.getIntExtra("idx", 0);
        startForeground(1001, buildNotification(idx));
        if (mp == null) play(idx);
        return START_NOT_STICKY;
    }

    private Notification buildNotification(int idx) {
        Intent stop = new Intent(this, AdhanService.class).setAction(ACTION_STOP);
        int f = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) f |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent stopPi = PendingIntent.getService(this, 6001, stop, f);

        Intent full = new Intent(this, AdhanActivity.class);
        full.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent fullPi = PendingIntent.getActivity(this, 6002, full, f);

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, Notifier.CH_ADHAN) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle("الأذان — " + Api.AR[Math.min(idx, 4)])
                .setContentText("اضغط لإيقاف الأذان · Нажмите, чтобы остановить")
                .setOngoing(true)
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true)
                .addAction(new Notification.Action.Builder(null, getString(R.string.stop), stopPi).build());
        return b.build();
    }

    private void play(int idx) {
        try {
            AudioManager a = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            this.am = a;
            if (a != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                            .setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_ALARM)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                            .build();
                    a.requestAudioFocus(focusReq);
                } else {
                    a.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
                }
            }
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "noor:adhan");
                wl.acquire(15 * 60 * 1000L);
            }
            mp = MediaPlayer.create(this, R.raw.adhan);
            if (mp == null) { stopPlayback(); return; }
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setOnCompletionListener(m -> stopPlayback());
            mp.setOnErrorListener((m, w, e) -> { stopPlayback(); return true; });
            mp.start();
            Prefs.setPlaying(this, true);
            startMediaSession();
        } catch (Exception e) {
            stopPlayback();
        }
    }

    private void startMediaSession() {
        try {
            session = new MediaSession(this, "noor-adhan");
            session.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { stopNow(); }
                @Override public void onPause() { stopNow(); }
                @Override public void onStop() { stopNow(); }
                @Override public void onSkipToNext() { stopNow(); }
                @Override public void onSkipToPrevious() { stopNow(); }
            });
            session.setPlaybackState(new PlaybackState.Builder()
                    .setState(PlaybackState.STATE_PLAYING, 0, 1f)
                    .setActions(PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_PLAY)
                    .build());
            session.setActive(true);
        } catch (Exception ignored) { }
    }

    private void stopPlayback() {
        try { if (mp != null) { if (mp.isPlaying()) mp.stop(); mp.release(); } } catch (Exception ignored) { }
        mp = null;
        try { if (session != null) { session.setActive(false); session.release(); } } catch (Exception ignored) { }
        session = null;
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception ignored) { }
        wl = null;
        try {
            if (am != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusReq != null) am.abandonAudioFocusRequest(focusReq);
                else am.abandonAudioFocus(null);
            }
        } catch (Exception ignored) { }
        Prefs.setPlaying(this, false);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        try { if (mp != null) { mp.release(); mp = null; } } catch (Exception ignored) { }
        Prefs.setPlaying(this, false);
        if (INSTANCE == this) INSTANCE = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
