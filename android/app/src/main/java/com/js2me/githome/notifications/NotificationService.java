package com.js2me.githome.notifications;

import android.app.Service;
import android.content.Intent;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

public class NotificationService extends Service {
    static final String STOP = "com.js2me.githome.STOP_FREQUENT_CHECKS";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            var runtime = NotificationRuntime.get(NotificationService.this);
            if (!NotificationChannels.allowed(NotificationService.this, false)) {
                runtime.disable();
                return;
            }
            if (!runtime.fast() || !NotificationChannels.allowed(NotificationService.this, true)) {
                stopSelf();
                return;
            }
            runtime.start(NotificationService.this, null);
            handler.postDelayed(this, 60_000);
        }
    };

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        var labels = NotificationRuntime.get(this).serviceLabels();
        if (labels == null || intent == null || STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            startForeground(7372, NotificationChannels.ongoing(this, labels));
            handler.removeCallbacks(tick);
            handler.post(tick);
        } catch (IllegalStateException | SecurityException denied) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override public void onTimeout(int startId, int fgsType) {
        // Android 15+ limits dataSync services. The periodic job stays scheduled.
        stopSelf();
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(tick);
        NotificationRuntime.get(this).serviceStopped(this);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
