package com.js2me.githome.plays;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.HashSet;

@CapacitorPlugin(name = "ScheduledPlays", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class ScheduledPlaysPlugin extends Plugin {
    @PluginMethod public void syncAccounts(PluginCall call) {
        try {
            var accounts = new HashSet<String>();
            var ids = call.getData().getJSONArray("accounts");
            for (int i = 0; i < ids.length(); i++) accounts.add(ids.getString(i));
            var queue = PlayStore.get(getContext());
            queue.retainAccounts(accounts);
            if (queue.active()) ScheduledPlayService.start(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not restore scheduled jobs.");
        }
    }

    @PluginMethod public void request(PluginCall call) {
        try {
            var data = call.getData();
            var scope = PlayQueue.Scope.from(data);
            var queue = PlayStore.get(getContext());
            switch (call.getString("operation", "")) {
                case "add" -> {
                    var key = new PlayQueue.Key(scope, data.getLong("jobId"));
                    queue.add(key, call.getString("token"), () -> ScheduledPlayService.start(getContext()));
                    data.remove("token");
                    // Android can run the service even if the notification permission is declined.
                    if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT) {
                        requestPermissionForAlias("notifications", call, "notificationResult");
                        return;
                    }
                }
                case "cancel" -> queue.cancel(new PlayQueue.Key(scope, data.getLong("jobId")));
                case "list" -> {}
                default -> throw new IllegalArgumentException();
            }
            call.resolve(JSObject.fromJSONObject(queue.state(scope)));
        } catch (Exception e) {
            call.reject("Could not update scheduled jobs.");
        }
    }

    @PermissionCallback private void notificationResult(PluginCall call) {
        if (call == null) return;
        call.getData().put("operation", "list");
        request(call);
    }
}
