package com.js2me.githome.plays;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.js2me.githome.MainActivity;
import com.js2me.githome.R;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class ScheduledPlayService extends Service {
    private static final String CHANNEL = "scheduled-plays";
    private final ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor();
    private PowerManager.WakeLock wakeLock;
    private volatile int lastStartId;

    static void start(Context context) {
        try {
            ContextCompat.startForegroundService(context, new Intent(context, ScheduledPlayService.class));
        } catch (IllegalStateException denied) {
            // The user may already have switched apps while the request was being saved.
            if (!PlayRecoveryJob.schedule(context)) throw denied;
        }
    }

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    @Override public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            var channel = new NotificationChannel(CHANNEL, getString(R.string.scheduled_plays), NotificationManager.IMPORTANCE_LOW);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        var open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        var notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_scheduled_play)
            .setContentTitle(getString(R.string.scheduled_plays))
            .setContentText(getString(R.string.waiting_for_play))
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).build();
        try {
            startForeground(1, notification);
        } catch (IllegalStateException denied) {
            PlayRecoveryJob.schedule(this);
            stopSelf();
            return;
        }
        PlayRecoveryJob.cancel(this);
        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GitHome:ScheduledPlay");
        wakeLock.setReferenceCounted(false);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (wakeLock == null) return START_NOT_STICKY;
        boolean first = lastStartId == 0;
        lastStartId = startId;
        if (first) executor.scheduleWithFixedDelay(this::poll, 0, 5, TimeUnit.SECONDS);
        return START_STICKY;
    }

    private void poll() {
        int startId = lastStartId;
        try {
            var queue = PlayStore.get(this);
            if (queue.active() && getSystemService(ConnectivityManager.class).getActiveNetwork() != null) {
                wakeLock.acquire(60_000L);
                try {
                    queue.poll();
                } finally {
                    // Let the device sleep between checks, including after transient failures.
                    if (wakeLock.isHeld()) wakeLock.release();
                }
            }
            if (!queue.active()) stopSelfResult(startId);
        } catch (Exception failure) {
            if (PlayRecoveryJob.schedule(this)) stopSelfResult(startId);
        }
    }

    @Override public void onTimeout(int startId, int fgsType) {
        // Android 15+ limits dataSync foreground services. Continue as a network job.
        PlayRecoveryJob.schedule(this);
        stopSelf();
    }

    @Override public void onDestroy() {
        executor.shutdownNow();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }
}
