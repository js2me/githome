package com.js2me.githome.notifications;

import org.mozilla.javascript.Context;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.ScriptableObject;

/** Runs the packaged, transport-independent GitLab reader. No Java objects are exposed to JS. */
final class NotificationReader implements AutoCloseable {
    private final Context context;
    private final ScriptableObject scope;
    private final Function session;

    NotificationReader(String source) {
        context = Context.enter();
        try {
            context.setOptimizationLevel(-1);
            context.setLanguageVersion(Context.VERSION_ES6);
            context.setClassShutter(name -> false);
            scope = context.initSafeStandardObjects();
            context.evaluateString(scope, source, "notifications.js", 1, null);
            var module = (ScriptableObject) ScriptableObject.getProperty(scope, "GitHomeNotifications");
            session = (Function) ScriptableObject.getProperty(module, "session");
        } catch (Throwable failure) {
            context.close();
            throw failure;
        }
    }

    interface Transport {
        String read(String path) throws Exception;
    }

    String poll(String settings, String snapshot, String labels, Transport transport) throws Exception {
        var step = (Function) session.call(context, scope, scope, new Object[]{settings, snapshot, labels});
        Object[] input = {};
        while (true) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
            String result = Context.toString(step.call(context, scope, scope, input));
            if (result.startsWith("{")) return result;
            input = new Object[]{transport.read(result)};
        }
    }

    @Override public void close() {
        context.close();
    }
}
