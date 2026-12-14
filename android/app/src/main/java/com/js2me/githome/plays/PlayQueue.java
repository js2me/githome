package com.js2me.githome.plays;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shared by the Capacitor bridge and the native services, never owned by an Activity. */
final class PlayQueue {
    record Scope(String account, String gitlabUrl, long projectId, String projectPath, long pipelineId) {
        static Scope from(JSONObject data) throws JSONException {
            String account = data.getString("account");
            String url = data.getString("gitlabUrl");
            String projectPath = data.getString("projectPath");
            long projectId = data.getLong("projectId");
            long pipelineId = data.getLong("pipelineId");
            URI uri = URI.create(url);
            if (!("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                || uri.getHost() == null || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null
                || account.isEmpty() || projectPath.isEmpty() || projectId <= 0 || pipelineId <= 0) {
                throw new IllegalArgumentException("Invalid scheduled Play target");
            }
            return new Scope(account, url, projectId, projectPath, pipelineId);
        }
    }

    record Key(Scope scope, long jobId) {
        Key {
            if (jobId <= 0) throw new IllegalArgumentException("Invalid job ID");
        }
    }

    private static final class Entry {
        final String token;
        boolean checking;
        boolean playing;

        Entry(String token) {
            if (token == null || token.isEmpty()) throw new IllegalArgumentException("Missing token");
            this.token = token;
        }
    }

    interface Store {
        JSONArray read() throws Exception;
        void write(JSONArray items) throws Exception;
    }

    private final Store store;
    private final GitLabPlay gitlab;
    private final Map<Key, Entry> pending = new LinkedHashMap<>();
    private final Map<Key, String> errors = new LinkedHashMap<>();

    PlayQueue(Store store, GitLabPlay gitlab) throws Exception {
        this.store = store;
        this.gitlab = gitlab;
        JSONArray items = store.read();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.getJSONObject(i);
            Key key = new Key(Scope.from(item), item.getLong("jobId"));
            pending.put(key, new Entry(item.getString("token")));
        }
    }

    private void save() throws Exception {
        var items = new JSONArray();
        for (var item : pending.entrySet()) {
            Scope scope = item.getKey().scope();
            items.put(new JSONObject().put("account", scope.account()).put("gitlabUrl", scope.gitlabUrl())
                .put("projectId", scope.projectId()).put("projectPath", scope.projectPath())
                .put("pipelineId", scope.pipelineId()).put("jobId", item.getKey().jobId())
                .put("token", item.getValue().token));
        }
        store.write(items);
    }

    synchronized boolean active() {
        return !pending.isEmpty();
    }

    synchronized void add(Key key, String token, Runnable start) throws Exception {
        if (pending.containsKey(key)) return;
        pending.put(key, new Entry(token));
        try {
            save();
        } catch (Exception e) {
            pending.remove(key);
            throw e;
        }
        try {
            start.run();
        } catch (RuntimeException e) {
            pending.remove(key);
            save();
            throw e;
        }
        errors.remove(key);
    }

    synchronized void cancel(Key key) throws Exception {
        Entry entry = pending.get(key);
        if (entry != null && entry.playing) throw new IllegalStateException("HTTP 409");
        if (entry != null) {
            pending.remove(key);
            try {
                save();
            } catch (Exception e) {
                pending.put(key, entry);
                throw e;
            }
        }
        errors.remove(key);
    }

    synchronized void retainAccounts(Set<String> accounts) throws Exception {
        errors.keySet().removeIf(key -> !accounts.contains(key.scope().account()));
        if (pending.keySet().removeIf(key -> !accounts.contains(key.scope().account()))) save();
    }

    synchronized JSONObject state(Scope scope) throws JSONException {
        var jobs = new JSONArray();
        var messages = new JSONArray();
        for (var item : pending.entrySet()) {
            if (item.getKey().scope().equals(scope)) {
                jobs.put(new JSONObject().put("id", item.getKey().jobId()).put("playing", item.getValue().playing));
            }
        }
        for (var item : errors.entrySet()) {
            if (item.getKey().scope().equals(scope)) messages.put("#" + item.getKey().jobId() + " — " + item.getValue());
        }
        return new JSONObject().put("jobs", jobs).put("errors", messages);
    }

    void poll() throws Exception {
        ArrayList<Key> keys;
        synchronized (this) {
            keys = new ArrayList<>(pending.keySet());
        }
        for (Key key : keys) {
            if (Thread.currentThread().isInterrupted()) return;
            check(key);
        }
    }

    private void check(Key key) throws Exception {
        Entry entry;
        synchronized (this) {
            entry = pending.get(key);
            if (entry == null || entry.checking) return;
            entry.checking = true;
        }
        boolean finished = false;
        String message = null;
        try {
            GitLabPlay.Status status = gitlab.lookup(key, entry.token);
            if (status == GitLabPlay.Status.WAIT) return;
            if (status == GitLabPlay.Status.READY) {
                synchronized (this) {
                    // Cancellation and re-adding the same job invalidate an in-flight lookup.
                    if (pending.get(key) != entry || Thread.currentThread().isInterrupted()) return;
                    entry.playing = true;
                }
                gitlab.play(key, entry.token);
            }
            finished = true;
        } catch (IOException transientFailure) {
            // Even if a POST timed out, retry only after a fresh lookup of the same attempt.
        } catch (GitLabPlay.Failure failure) {
            finished = true;
            message = failure.getMessage();
        } catch (JSONException invalidGraph) {
            finished = true;
            message = "Invalid GitLab pipeline response";
        } finally {
            synchronized (this) {
                entry.checking = entry.playing = false;
                if (finished && pending.remove(key, entry)) {
                    if (message != null) errors.put(key, message);
                    save();
                }
            }
        }
    }
}
