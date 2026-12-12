package com.js2me.githome.localgit;

import android.text.InputType;
import android.widget.EditText;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.js2me.githome.R;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

@CapacitorPlugin(name = "LocalGit")
public class LocalGitPlugin extends Plugin {
    private final ExecutorService executor = Executors.newFixedThreadPool(3);
    private CopyStore store;

    @Override public void load() {
        AndroidGitConfig.install(getContext().getNoBackupFilesDir());
        store = new CopyStore(getContext());
    }

    @Override protected void handleOnDestroy() {
        executor.shutdown();
        super.handleOnDestroy();
    }

    @PluginMethod public void getDirectory(PluginCall call) {
        run(call, () -> store.cloneDirectory().getPath());
    }

    @PluginMethod public void chooseDirectory(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (getActivity().isFinishing()) {
                resolve(call, null);
                return;
            }
            var input = new EditText(getActivity());
            input.setSingleLine(true);
            input.setInputType(InputType.TYPE_CLASS_TEXT);
            input.setText(store.directoryName());
            input.setSelectAllOnFocus(true);
            new AlertDialog.Builder(getActivity())
                .setTitle(R.string.local_git_repository_folder)
                .setMessage(R.string.local_git_folder_prompt)
                .setView(input)
                .setNegativeButton(android.R.string.cancel, (dialog, which) -> resolve(call, null))
                .setOnCancelListener(dialog -> resolve(call, null))
                .setPositiveButton(android.R.string.ok, (dialog, which) -> {
                    String name = input.getText().toString().trim();
                    run(call, () -> store.setCloneDirectory(name).getPath());
                }).show();
        });
    }

    @PluginMethod public void cloneRepository(PluginCall call) {
        run(call, () -> {
            CopyStore.Scope scope = scope(call);
            JSObject mr = call.getObject("mergeRequest");
            CloneTarget clone = CloneTarget.resolve(call.getString("gitlabUrl", ""), call.getString("projectPath", ""),
                scope.projectId(), mr == null ? null : mr.optInt("iid", 0), mr == null ? null : mr.getString("branch"));
            store.list(scope);
            File checkout = clone.cloneInto(store.cloneDirectory(), call.getString("token", ""));
            return GitJson.entry(store.register(scope, checkout));
        });
    }

    @PluginMethod public void chooseCopy(PluginCall call) {
        executor.execute(() -> {
            try {
                CopyStore.Scope scope = scope(call);
                var copies = store.repositories();
                String prefix = store.home().getPath() + File.separator;
                String[] paths = copies.stream().map(file -> file.getPath().substring(prefix.length())).toArray(String[]::new);
                getActivity().runOnUiThread(() -> {
                    if (getActivity().isFinishing()) {
                        resolve(call, null);
                        return;
                    }
                    var picker = new AlertDialog.Builder(getActivity())
                        .setTitle(R.string.local_git_choose_copy)
                        .setNegativeButton(android.R.string.cancel, (dialog, which) -> resolve(call, null))
                        .setOnCancelListener(dialog -> resolve(call, null));
                    if (paths.length == 0) picker.setMessage(R.string.local_git_no_copies);
                    else picker.setItems(paths, (dialog, index) -> run(call, () -> {
                        CopyStore.Entry entry = store.prepare(scope, copies.get(index));
                        try (var repo = open(entry)) {
                            return GitJson.checkout(entry, repo.inspect());
                        }
                    }));
                    picker.show();
                });
            } catch (Exception error) {
                fail(call, error);
            }
        });
    }

    @PluginMethod public void listCopies(PluginCall call) {
        run(call, () -> {
            JSONArray entries = new JSONArray();
            for (CopyStore.Entry entry : store.list(scope(call))) entries.put(GitJson.entry(entry));
            return entries;
        });
    }

    @PluginMethod public void rememberCopy(PluginCall call) {
        run(call, () -> GitJson.entry(store.remember(id(call))));
    }

    @PluginMethod public void forgetCopy(PluginCall call) {
        run(call, () -> {
            store.forget(id(call));
            return null;
        });
    }

    @PluginMethod public void inspectCopy(PluginCall call) {
        withCopy(call, (entry, repo) -> GitJson.checkout(entry, repo.inspect()));
    }

    @PluginMethod public void listFiles(PluginCall call) {
        withCopy(call, (entry, repo) -> new JSONArray(repo.files()));
    }

    @PluginMethod public void readFile(PluginCall call) {
        withCopy(call, (entry, repo) -> GitJson.preview(repo.read(call.getString("path", ""))));
    }

    @PluginMethod public void listChanges(PluginCall call) {
        withCopy(call, (entry, repo) -> {
            var checkout = repo.inspect();
            var changes = repo.changes();
            if (!checkout.equals(repo.inspect())) throw new GitFailure("checkoutChanged");
            return new JSObject().put("checkout", GitJson.checkout(entry, checkout)).put("changes", GitJson.changes(changes));
        });
    }

    @PluginMethod public void readDiff(PluginCall call) {
        withCopy(call, (entry, repo) -> {
            var checkout = repo.inspect();
            if (!GitJson.matchesCheckout(call.getObject("checkout"), GitJson.checkout(entry, checkout))) {
                throw new GitFailure("checkoutChanged");
            }
            JSObject change = call.getObject("change");
            if (change == null) throw new GitFailure("gitFailed");
            var preview = repo.diff(new GitWorkingCopy.Change(change.optString("group"), change.optString("path"),
                change.getString("oldPath"), change.optString("status")));
            if (!checkout.equals(repo.inspect())) throw new GitFailure("checkoutChanged");
            return GitJson.preview(preview);
        });
    }

    private GitWorkingCopy open(CopyStore.Entry entry) throws Exception {
        return new GitWorkingCopy(store.resolve(entry));
    }

    private CopyStore.Scope scope(PluginCall call) throws GitFailure {
        String connection = call.getString("connectionId", "");
        int project = call.getInt("projectId", 0);
        if (connection.isEmpty() || project <= 0) throw new GitFailure("gitFailed");
        return new CopyStore.Scope(connection, project);
    }

    private String id(PluginCall call) {
        return call.getString("id", "");
    }

    private void withCopy(PluginCall call, CopyTask work) {
        run(call, () -> {
            CopyStore.Entry entry = store.get(id(call));
            try (GitWorkingCopy repo = open(entry)) {
                return work.run(entry, repo);
            }
        });
    }

    private void run(PluginCall call, GitTask work) {
        executor.execute(() -> {
            try {
                resolve(call, work.run());
            } catch (Exception error) {
                fail(call, error);
            }
        });
    }

    private static void resolve(PluginCall call, Object value) {
        call.resolve(new JSObject().put("ok", true).put("value", GitJson.nullable(value)));
    }

    private static void fail(PluginCall call, Exception error) {
        String code = error instanceof GitFailure failure ? failure.code : "gitFailed";
        call.resolve(new JSObject().put("ok", false).put("error", code));
    }

    private interface GitTask {
        Object run() throws Exception;
    }

    private interface CopyTask {
        Object run(CopyStore.Entry entry, GitWorkingCopy repo) throws Exception;
    }
}
