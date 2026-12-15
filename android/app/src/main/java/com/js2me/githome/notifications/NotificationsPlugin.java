package com.js2me.githome.notifications;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "GitHomeNotifications", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class NotificationsPlugin extends Plugin {
    private final Runnable onStopped = () -> notifyListeners("fastStopped", new JSObject());

    private NotificationRuntime runtime() {
        return NotificationRuntime.get(getContext());
    }

    private boolean canAsk() {
        return Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT;
    }

    @PluginMethod public void check(PluginCall call) {
        runtime().check();
        call.resolve();
    }

    @PluginMethod public void getState(PluginCall call) {
        boolean allowed = NotificationChannels.allowed(getContext(), false);
        boolean fastAllowed = allowed && NotificationChannels.allowed(getContext(), true);
        if (!fastAllowed && runtime().fast()) runtime().setFast(false);
        var state = new JSObject();
        state.put("permission", allowed ? "granted" : canAsk() ? "prompt" : "denied");
        state.put("fastBlocked", allowed && !fastAllowed);
        state.put("fast", runtime().fast());
        state.put("readError", runtime().hasErrors());
        call.resolve(state);
    }

    @PluginMethod public void allow(PluginCall call) {
        if (canAsk()) requestPermissionForAlias("notifications", call, "permissionResult");
        else getState(call);
    }

    @PermissionCallback private void permissionResult(PluginCall call) {
        if (call != null) getState(call);
    }

    @PluginMethod public void settings(PluginCall call) {
        try {
            String packageName = getContext().getPackageName();
            var intent = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + packageName));
            if (Build.VERSION.SDK_INT >= 26 && NotificationChannels.allowed(getContext(), false) &&
                !NotificationChannels.allowed(getContext(), true)) {
                intent.setAction(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_CHANNEL_ID, NotificationChannels.FAST);
            }
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open notification settings.");
        }
    }

    @PluginMethod public void show(PluginCall call) {
        try {
            if (!NotificationChannels.allowed(getContext(), false)) throw new IllegalStateException();
            NotificationChannels.configure(getContext(), new JSONObject());
            NotificationChannels.show(getContext(), new JSONObject().put("title", call.getString("title"))
                .put("body", call.getString("body")));
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not post notification.");
        }
    }

    @PluginMethod public void sync(PluginCall call) {
        var data = call.getData();
        try {
            var items = data.getJSONArray("items");
            data.remove("items");
            runtime().sync(items, data.getJSONObject("labels"), onStopped);
            getState(call);
        } catch (Exception error) {
            call.reject("Could not sync notification rules.");
        }
    }

    @PluginMethod public void setFast(PluginCall call) {
        try {
            runtime().setFast(Boolean.TRUE.equals(call.getBoolean("enabled")));
            getState(call);
        } catch (Exception error) {
            call.reject("Could not change notification frequency.");
        }
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        try {
            var target = NotificationChannels.takeTarget(getContext(), intent);
            if (target != null) notifyListeners("open", JSObject.fromJSONObject(target), true);
        } catch (JSONException ignored) {
            // No navigation for unrecognized intents.
        }
    }
}
