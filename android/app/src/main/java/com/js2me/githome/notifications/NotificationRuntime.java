package com.js2me.githome.notifications;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import com.js2me.githome.storage.EncryptedFile;
import java.io.InputStreamReader;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shared by the Capacitor plugin, scheduled job and optional foreground service. */
final class NotificationRuntime {
    private static NotificationRuntime instance;
    private final Context context;
    private final EncryptedFile file;
    private NotificationBatch batch;
    private GitLabRead active;
    private Thread worker;
    private Object owner;
    private Consumer<Boolean> jobFinished;
    // The service can outlive the WebView that started it.
    private WeakReference<Runnable> stopped = new WeakReference<>(null);
    private boolean fast;
    private boolean readError;
    private long started;

    static synchronized NotificationRuntime get(Context context) {
        if (instance == null) instance = new NotificationRuntime(context.getApplicationContext());
        return instance;
    }

    private NotificationRuntime(Context context) {
        this.context = context;
        file = new EncryptedFile(context, "notifications");
    }

    synchronized boolean fast() {
        return fast;
    }

    synchronized boolean hasErrors() {
        if (readError) return true;
        if (batch != null) for (var item : batch.items) if (item.failed || item.pending.length() > 0) return true;
        return false;
    }

    synchronized void sync(JSONArray items, JSONObject labels, Runnable onStopped) throws Exception {
        if (items.length() == 0 || !NotificationChannels.allowed(context, false)) {
            disable();
            return;
        }
        try {
            restore();
            stopped = new WeakReference<>(onStopped);
            var next = NotificationBatch.create(items, labels, batch);
            NotificationChannels.configure(context, labels);
            NotificationJob.schedule(context);
            if (fast && !NotificationChannels.allowed(context, true)) setFast(false);
            var saved = next.save();
            if (batch != null && batch.save().equals(saved)) {
                check();
                return;
            }
            boolean relabel = fast && !batch.labels.toString().equals(labels.toString());
            cancel(null);
            file.write(saved);
            batch = next;
            started = 0;
            if (relabel) {
                try {
                    setFast(true);
                } catch (IllegalStateException | SecurityException denied) {
                    // Android may restrict foreground services while the app is backgrounded.
                    setFast(false);
                }
            }
        } catch (Exception error) {
            // Never leave older credentials active after a failed account change.
            disable();
            throw error;
        }
        start(this, null);
    }

    synchronized void check() {
        if (batch != null && !batch.items.isEmpty()) start(this, null);
    }

    private void restore() throws Exception {
        if (batch != null) return;
        String saved = file.read();
        if (saved != null) batch = NotificationBatch.restore(saved);
    }

    synchronized void disable() {
        cancel(null);
        stopped.clear();
        batch = null;
        readError = false;
        file.delete();
        NotificationJob.cancel(context);
        setFast(false);
        NotificationChannels.clear(context);
    }

    synchronized void setFast(boolean enabled) {
        var service = new Intent(context, NotificationService.class);
        if (enabled) {
            if (batch == null || batch.items.isEmpty() || !NotificationChannels.allowed(context, true))
                throw new IllegalStateException();
            ContextCompat.startForegroundService(context, service);
            fast = true;
        } else {
            fast = false;
            context.stopService(service);
        }
    }

    synchronized JSONObject serviceLabels() {
        return fast && batch != null ? batch.labels : null;
    }

    synchronized void serviceStopped(NotificationService service) {
        var notify = fast ? stopped.get() : null;
        fast = false;
        cancel(service);
        if (notify != null) notify.run();
    }

    synchronized boolean cancel(Object requester) {
        if (active == null || (requester != null && requester != owner)) return false;
        worker.interrupt();
        active.cancel();
        started = 0;
        active = null;
        worker = null;
        owner = null;
        // A configuration change can supersede a job without the system calling onStopJob.
        if (requester == null && jobFinished != null) jobFinished.accept(false);
        jobFinished = null;
        return true;
    }

    synchronized boolean start(Object requester, Consumer<Boolean> finished) {
        if (active != null || (started != 0 && SystemClock.elapsedRealtime() - started < 55_000)) return false;
        if (requester instanceof NotificationService && !fast) return false;
        var read = new GitLabRead();
        active = read;
        owner = requester;
        jobFinished = finished;
        worker = new Thread(() -> {
            boolean retry = true;
            try {
                retry = poll(read);
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            } catch (Exception error) {
                synchronized (this) {
                    if (read == active) readError = true;
                }
            } finally {
                synchronized (this) {
                    if (active == read) {
                        active = null;
                        worker = null;
                        owner = null;
                        if (retry) started = 0;
                        if (jobFinished != null) jobFinished.accept(retry);
                        jobFinished = null;
                    }
                }
            }
        }, "GitHomeNotifications");
        worker.start();
        return true;
    }

    private String script() throws Exception {
        try (var input = new InputStreamReader(context.getAssets().open("notifications.js"), StandardCharsets.UTF_8)) {
            var source = new StringBuilder();
            var buffer = new char[8192];
            int count;
            while ((count = input.read(buffer)) != -1) source.append(buffer, 0, count);
            return source.toString();
        }
    }

    // The encrypted file already has these messages. Remove only those accepted by Android.
    private void deliver(Iterable<NotificationBatch.Watch> items) throws Exception {
        boolean changed = false;
        for (var item : items) {
            int count = item.pending.length();
            if (count == 0) continue;
            item.deliver(message -> NotificationChannels.show(context, message));
            if (item.pending.length() < count) changed = true;
        }
        if (changed) file.write(batch.save());
    }

    private boolean poll(GitLabRead read) throws Exception {
        NotificationBatch next;
        synchronized (this) {
            read.check();
            restore();
            if (batch == null || !NotificationChannels.allowed(context, false)) {
                disable();
                return false;
            }
            // A prior post may have been interrupted after the encrypted checkpoint.
            deliver(batch.items);
            if (context.getSystemService(ConnectivityManager.class).getActiveNetwork() == null) return true;
            started = SystemClock.elapsedRealtime();
            next = NotificationBatch.restore(batch.save());
        }

        // HTTP never holds the runtime lock. Shutdown can disconnect an in-flight request
        // and invalidate the entire pass, including any already collected messages.
        var ready = new ArrayList<NotificationBatch.Watch>();
        try (var reader = new NotificationReader(script())) {
            String labels = next.labels.toString();
            for (var item : next.items) {
                read.check();
                if (item.pending.length() > 0 || item.retryAt > System.currentTimeMillis()) continue;
                item.retryAt = 0;
                try {
                    NotificationReader.Transport transport = path -> read.read(item.url, item.token, item.projectId, path);
                    var result = new JSONObject(reader.poll(item.subscription, item.snapshot, labels,
                        path -> next.read(item, path, transport)));
                    item.collect(result);
                    if (item.pending.length() > 0) ready.add(item);
                } catch (Exception failure) {
                    read.check();
                    next.failed(item, failure);
                }
            }
        }
        synchronized (this) {
            read.check();
            if (active != read) return false;
            if (!NotificationChannels.allowed(context, false)) {
                disable();
                return false;
            }
            // Save the messages with their new cursor before handing them to Android.
            file.write(next.save());
            batch = next;
            deliver(ready);
            readError = false;
            return next.needsRetry();
        }
    }
}
