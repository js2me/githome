package com.js2me.githome;

import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Objects;

@CapacitorPlugin(name = "GitHomeNetwork")
public class ConnectivityPlugin extends Plugin {
    private ConnectivityManager manager;
    private Network current;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable refresh = () -> execute(() -> update(manager.getActiveNetwork()));
    private final ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
        @Override public void onAvailable(Network network) {
            handler.removeCallbacks(refresh);
            execute(() -> update(network));
        }

        @Override public void onLost(Network network) {
            // During VPN handoff Android may still report the lost network or
            // briefly return null before announcing its replacement.
            handler.removeCallbacks(refresh);
            handler.postDelayed(refresh, 200);
        }

        @Override public void onBlockedStatusChanged(Network network, boolean blocked) {
            if (blocked) onLost(network);
            else onAvailable(network);
        }
    };

    @Override public void load() {
        manager = getContext().getSystemService(ConnectivityManager.class);
    }

    private JSObject status(Network network) {
        // A corporate VPN may reach GitLab without Android's public internet validation.
        return new JSObject().put("connected", network != null);
    }

    @PluginMethod public void getStatus(PluginCall call) {
        call.resolve(status(manager.getActiveNetwork()));
    }

    private void update(Network next) {
        if (Objects.equals(current, next)) return;
        current = next;
        notifyListeners("change", status(next));
    }

    @Override protected void handleOnResume() {
        manager.registerDefaultNetworkCallback(callback);
        refresh.run();
    }

    @Override protected void handleOnPause() {
        manager.unregisterNetworkCallback(callback);
        handler.removeCallbacks(refresh);
    }
}
