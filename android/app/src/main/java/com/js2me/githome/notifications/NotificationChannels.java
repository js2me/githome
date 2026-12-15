package com.js2me.githome.notifications;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.js2me.githome.MainActivity;
import com.js2me.githome.R;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class NotificationChannels {
    private static final String EVENTS = "gitlab-events";
    static final String FAST = "frequent-checks";
    private static final String OPEN = "com.js2me.githome.OPEN_EVENT";
    private static final String TARGET = "githome.event";
    private static final String SESSION = "githome.session";

    static boolean allowed(Context context, boolean fast) {
        var manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < 26) return true;
        var events = manager.getNotificationChannel(EVENTS);
        var service = fast ? manager.getNotificationChannel(FAST) : null;
        return (events == null || events.getImportance() != NotificationManager.IMPORTANCE_NONE) &&
            (service == null || service.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static void configure(Context context, JSONObject labels) {
        if (Build.VERSION.SDK_INT < 26) return;
        var manager = context.getSystemService(NotificationManager.class);
        // The test notification can be sent before any subscriptions exist.
        if (labels.has("channel") || manager.getNotificationChannel(EVENTS) == null)
            manager.createNotificationChannel(new NotificationChannel(EVENTS,
                labels.optString("channel", "GitHome"), NotificationManager.IMPORTANCE_DEFAULT));
        if (labels.has("fast"))
            manager.createNotificationChannel(new NotificationChannel(FAST,
                labels.optString("fast"), NotificationManager.IMPORTANCE_LOW));
    }

    private static PendingIntent open(Context context, int id, JSONObject target) {
        var intent = new Intent(context, MainActivity.class);
        if (target != null) {
            // MainActivity is exported. Accept only intents issued for this device's subscription session.
            var prefs = context.getSharedPreferences(EVENTS, Context.MODE_PRIVATE);
            String session = prefs.getString(SESSION, null);
            if (session == null) {
                session = UUID.randomUUID().toString();
                prefs.edit().putString(SESSION, session).apply();
            }
            intent.setAction(OPEN).putExtra(TARGET, target.toString()).putExtra(SESSION, session);
        }
        return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static JSONObject takeTarget(Context context, Intent intent) throws JSONException {
        if (intent == null || !OPEN.equals(intent.getAction()) ||
            (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return null;
        var session = context.getSharedPreferences(EVENTS, Context.MODE_PRIVATE).getString(SESSION, null);
        var data = intent.getStringExtra(TARGET);
        intent.removeExtra(TARGET);
        if (data == null || session == null || !session.equals(intent.getStringExtra(SESSION))) return null;
        return new JSONObject(data);
    }

    static int eventId(JSONObject target) throws JSONException {
        // Replace "running" with the result of the same pipeline. A job attempt
        // keeps its own notification and PendingIntent, as do other accounts.
        if (target == null || !target.has("pipelineId")) return UUID.randomUUID().hashCode();
        String key = new JSONArray().put(target.getString("connectionId")).put(target.getString("revision"))
            .put(target.getLong("projectId")).put(target.getLong("pipelineId")).put(target.optLong("jobId")).toString();
        return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8)).hashCode();
    }

    static void show(Context context, JSONObject message) throws JSONException {
        var manager = context.getSystemService(NotificationManager.class);
        String body = message.getString("body");
        var target = message.optJSONObject("target");
        int id = eventId(target);
        var notification = new NotificationCompat.Builder(context, EVENTS)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(message.getString("title")).setContentText(body.split("\n", 2)[0])
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open(context, id, target))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true).build();
        manager.notify(EVENTS, id, notification);
    }

    static Notification ongoing(Context context, JSONObject labels) {
        var stop = PendingIntent.getService(context, 0,
            new Intent(context, NotificationService.class).setAction(NotificationService.STOP), PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(context, FAST)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(labels.optString("fast"))
            .setContentText(labels.optString("fastDescription"))
            .setContentIntent(open(context, 7372, null))
            .setOnlyAlertOnce(true).setOngoing(true).setSilent(true)
            .addAction(0, labels.optString("stop"), stop).build();
    }

    static void clear(Context context) {
        var prefs = context.getSharedPreferences(EVENTS, Context.MODE_PRIVATE);
        prefs.edit().remove(SESSION).apply();
        var manager = context.getSystemService(NotificationManager.class);
        for (var notification : manager.getActiveNotifications()) {
            if (EVENTS.equals(notification.getTag())) manager.cancel(EVENTS, notification.getId());
        }
    }
}
