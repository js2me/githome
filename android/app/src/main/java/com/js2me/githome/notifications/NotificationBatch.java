package com.js2me.githome.notifications;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Persist cursors only for identical rules on the same account. A new rule starts silently. */
final class NotificationBatch {
    final JSONObject labels;
    final List<Watch> items = new ArrayList<>();

    interface Sender {
        void show(JSONObject message) throws JSONException;
    }

    static final class Watch {
        final String subscription;
        final String url;
        final String token;
        final long projectId;
        String snapshot = "{}";
        JSONArray pending = new JSONArray();
        long retryAt;
        boolean failed;

        Watch(JSONObject item) throws JSONException {
            subscription = item.getString("subscription");
            projectId = new JSONObject(subscription).getLong("projectId");
            url = item.getString("gitlabUrl");
            token = item.getString("token");
            if (token.isEmpty() || projectId <= 0) throw new IllegalArgumentException();
        }

        boolean sameAccount(Watch other) {
            return url.equals(other.url) && token.equals(other.token);
        }

        void collect(JSONObject result) throws JSONException {
            var changes = result.getJSONArray("messages");
            snapshot = result.getJSONObject("snapshot").toString();
            pending = changes;
            failed = false;
        }

        void deliver(Sender sender) throws JSONException {
            // Lists arrive newest first. Post in reverse so the newest alert ends up on top.
            for (int i = pending.length() - 1; i >= 0; i--) {
                var message = pending.getJSONObject(i);
                try {
                    if (System.currentTimeMillis() > message.optLong("approvalExpiresAt", Long.MAX_VALUE)) {
                        if (!message.has("bodyWithoutApproval")) {
                            pending.remove(i);
                            continue;
                        }
                        message.put("body", message.getString("bodyWithoutApproval"));
                    }
                    sender.show(message);
                    pending.remove(i);
                } catch (RuntimeException | JSONException error) {
                    // Keep only failed posts for retry, even across process restarts.
                }
            }
        }

        // Older queues stored only the localized body, without the approval time.
        // Inspect the event prefix only, never the MR title or commit subject.
        void removeUndatedApprovals(String approval) throws JSONException {
            if (approval.isEmpty()) return;
            for (int i = pending.length() - 1; i >= 0; i--) {
                var message = pending.getJSONObject(i);
                var target = message.optJSONObject("target");
                if (target == null || !target.has("iid") || message.has("approvalExpiresAt")) continue;
                String body = message.optString("body");
                int end = body.indexOf(" · ");
                if (end < 0) continue;
                var events = new ArrayList<>(java.util.Arrays.asList(body.substring(0, end).split(", ")));
                if (!events.remove(approval)) continue;
                if (events.isEmpty()) pending.remove(i);
                else message.put("body", String.join(", ", events) + body.substring(end));
            }
        }

        JSONObject toJson() throws JSONException {
            return new JSONObject().put("subscription", subscription).put("gitlabUrl", url)
                .put("token", token).put("snapshot", snapshot).put("retryAt", retryAt).put("failed", failed)
                .put("pending", pending);
        }
    }

    private NotificationBatch(JSONObject labels) {
        this.labels = labels;
    }

    static NotificationBatch restore(String data) throws JSONException {
        var config = new JSONObject(data);
        var batch = new NotificationBatch(config.getJSONObject("labels"));
        var saved = config.getJSONArray("items");
        for (int index = 0; index < saved.length(); index++) {
            var item = saved.getJSONObject(index);
            var watch = new Watch(item);
            watch.snapshot = item.getString("snapshot");
            if (item.has("pending")) watch.pending = item.getJSONArray("pending");
            watch.removeUndatedApprovals(batch.labels.optString("approved"));
            watch.retryAt = item.optLong("retryAt");
            watch.failed = item.optBoolean("failed");
            batch.items.add(watch);
        }
        return batch;
    }

    static NotificationBatch create(JSONArray items, JSONObject labels, NotificationBatch previous) throws Exception {
        var batch = new NotificationBatch(labels);
        for (int index = 0; index < items.length(); index++) {
            var watch = new Watch(items.getJSONObject(index));
            GitLabRead.endpoint(watch.url, watch.projectId, "/user");
            if (previous != null) {
                for (var old : previous.items) {
                    if (watch.sameAccount(old) && watch.subscription.equals(old.subscription)) {
                        watch.snapshot = old.snapshot;
                        watch.pending = old.pending;
                        watch.retryAt = old.retryAt;
                        watch.failed = old.failed;
                        break;
                    }
                }
            }
            batch.items.add(watch);
        }
        return batch;
    }

    String save() throws JSONException {
        var data = new JSONArray();
        for (var item : items) data.put(item.toJson());
        return new JSONObject().put("labels", labels).put("items", data).toString();
    }

    boolean needsRetry() {
        for (var item : items) {
            if (item.pending.length() > 0 || (item.failed && item.retryAt == 0)) return true;
        }
        return false;
    }

    private void pauseAccount(Watch item, GitLabRead.Failure failure) {
        if (failure.status != 429 && failure.status != 401) return;
        for (var other : items) {
            if (item.sameAccount(other)) other.retryAt = Math.max(other.retryAt, failure.retryAt);
        }
    }

    String read(Watch item, String path, NotificationReader.Transport transport) throws Exception {
        try {
            return transport.read(path);
        } catch (IOException | JSONException error) {
            if (!path.contains("/repository/commits/")) throw error;
            if (error instanceof GitLabRead.Failure failure) pauseAccount(item, failure);
            return "{\"data\":null,\"unavailable\":true}";
        }
    }

    void failed(Watch item, Exception error) {
        item.failed = true;
        if (error instanceof GitLabRead.Failure failure) {
            item.retryAt = failure.retryAt;
            pauseAccount(item, failure);
        }
    }
}
