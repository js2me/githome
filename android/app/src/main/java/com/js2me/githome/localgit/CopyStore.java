package com.js2me.githome.localgit;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.File;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class CopyStore {
    record Scope(String connectionId, int projectId) {}
    record Entry(String id, Scope scope, String path) {}
    static final String DEFAULT_DIRECTORY = "repositories";
    private static final String DIRECTORY = "clone-directory";
    private static final String COPIES = "copies";
    private final SharedPreferences prefs;
    private final File files;
    private Entry pending;

    CopyStore(Context context) {
        this.prefs = context.getSharedPreferences("githome-local-git", Context.MODE_PRIVATE);
        this.files = context.getNoBackupFilesDir();
    }

    File home() throws IOException {
        return CloneTarget.childDirectory(files.getCanonicalFile(), "git");
    }

    String directoryName() {
        return prefs.getString(DIRECTORY, DEFAULT_DIRECTORY);
    }

    File cloneDirectory() throws IOException, GitFailure {
        String name = directoryName();
        if (!isStorageName(name)) throw new GitFailure("storageFailed");
        return CloneTarget.childDirectory(home(), name);
    }

    File setCloneDirectory(String name) throws GitFailure, IOException {
        if (!isStorageName(name)) throw new GitFailure("folderUnavailable");
        File directory = CloneTarget.childDirectory(home(), name);
        if (!prefs.edit().putString(DIRECTORY, name).commit()) throw new GitFailure("storageFailed");
        return directory;
    }

    private static boolean isStorageName(String name) {
        return name.matches("[\\p{L}\\p{N}_. -]{1,100}") && !name.startsWith(".") && !name.endsWith(".");
    }

    List<File> repositories() throws IOException {
        var queue = new ArrayDeque<File>();
        queue.add(home());
        List<File> copies = new ArrayList<>();
        while (!queue.isEmpty()) {
            File folder = queue.remove();
            if (!folder.equals(folder.getCanonicalFile())) continue;
            if (new File(folder, ".git").isDirectory()) {
                copies.add(folder);
                continue;
            }
            File[] children = folder.listFiles(file -> !file.getName().startsWith(".") && file.isDirectory());
            if (children != null) for (File child : children) queue.add(child);
        }
        copies.sort(Comparator.comparing(File::getPath));
        return copies;
    }

    synchronized List<Entry> list(Scope scope) throws GitFailure {
        List<Entry> result = new ArrayList<>();
        for (Entry entry : load()) if (entry.scope().equals(scope)) result.add(entry);
        return result;
    }

    synchronized Entry get(String id) throws GitFailure {
        for (Entry entry : load()) if (entry.id().equals(id)) return entry;
        throw new GitFailure("folderUnavailable");
    }

    File resolve(Entry entry) throws IOException, GitFailure {
        File file = new File(entry.path());
        if (!file.getPath().startsWith(home().getPath() + File.separator)
            || !file.isDirectory() || !file.equals(file.getCanonicalFile())) throw new GitFailure("folderUnavailable");
        return file;
    }

    synchronized Entry prepare(Scope scope, File path) throws GitFailure {
        pending = entryFor(scope, path);
        return pending;
    }

    synchronized Entry remember(String id) throws GitFailure {
        if (pending == null || !pending.id().equals(id)) return get(id);
        Entry entry = pending;
        add(entry);
        pending = null;
        return entry;
    }

    synchronized Entry register(Scope scope, File path) throws GitFailure {
        Entry entry = entryFor(scope, path);
        add(entry);
        return entry;
    }

    synchronized void forget(String id) throws GitFailure {
        get(id);
        List<Entry> entries = load();
        entries.removeIf(entry -> entry.id().equals(id));
        save(entries);
        if (pending != null && pending.id().equals(id)) pending = null;
    }

    private Entry entryFor(Scope scope, File path) throws GitFailure {
        for (Entry entry : list(scope)) if (entry.path().equals(path.getPath())) return entry;
        return new Entry(UUID.randomUUID().toString(), scope, path.getPath());
    }

    private void add(Entry entry) throws GitFailure {
        List<Entry> entries = load();
        if (entries.contains(entry)) return;
        entries.add(entry);
        save(entries);
    }

    private List<Entry> load() throws GitFailure {
        try {
            JSONArray array = new JSONArray(prefs.getString(COPIES, "[]"));
            List<Entry> entries = new ArrayList<>();
            for (int i = 0; i < array.length(); i++) {
                JSONObject row = array.getJSONObject(i);
                entries.add(new Entry(row.getString("id"),
                    new Scope(row.getString("connectionId"), row.getInt("projectId")), row.getString("path")));
            }
            return entries;
        } catch (JSONException error) {
            throw new GitFailure("storageFailed");
        }
    }

    private void save(List<Entry> entries) throws GitFailure {
        JSONArray array = new JSONArray();
        for (Entry entry : entries) array.put(GitJson.entry(entry));
        if (!prefs.edit().putString(COPIES, array.toString()).commit()) throw new GitFailure("storageFailed");
    }
}
