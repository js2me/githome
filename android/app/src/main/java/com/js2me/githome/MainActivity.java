package com.js2me.githome;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.js2me.githome.localgit.LocalGitPlugin;
import com.js2me.githome.notifications.NotificationsPlugin;
import com.js2me.githome.plays.ScheduledPlaysPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(ConnectivityPlugin.class);
        registerPlugin(LocalGitPlugin.class);
        registerPlugin(NotificationsPlugin.class);
        registerPlugin(ScheduledPlaysPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
