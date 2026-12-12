package com.js2me.githome.localgit;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.api.Status;
import org.eclipse.jgit.api.errors.GitAPIException;
import org.eclipse.jgit.diff.DiffEntry;
import org.eclipse.jgit.diff.DiffFormatter;
import org.eclipse.jgit.dircache.DirCacheIterator;
import org.eclipse.jgit.lib.Config;
import org.eclipse.jgit.lib.Constants;
import org.eclipse.jgit.lib.FileMode;
import org.eclipse.jgit.lib.ObjectId;
import org.eclipse.jgit.lib.Repository;
import org.eclipse.jgit.treewalk.CanonicalTreeParser;
import org.eclipse.jgit.treewalk.EmptyTreeIterator;
import org.eclipse.jgit.treewalk.FileTreeIterator;
import org.eclipse.jgit.treewalk.filter.PathFilterGroup;

final class GitWorkingCopy implements AutoCloseable {
    record Remote(String name, String host, String origin, String path) {}
    record Tracking(String remote, String branch) {}
    record Checkout(String branch, String head, Tracking tracking, List<Remote> remotes) {}
    record Change(String group, String path, String oldPath, String status) {}
    private static final OutputStream DISCARD = new OutputStream() {
        @Override public void write(int value) {}
    };
    private final Git git;
    private final Repository repo;

    GitWorkingCopy(File root) throws GitFailure {
        try {
            File metadata = new File(root, ".git");
            if (!metadata.isDirectory() || !metadata.equals(metadata.getCanonicalFile())) {
                throw new GitFailure("notRepository");
            }
            git = Git.open(root);
            repo = git.getRepository();
            if (repo.isBare() || !root.equals(repo.getWorkTree().getCanonicalFile())) {
                git.close();
                throw new GitFailure("notRepository");
            }
        } catch (IOException error) {
            throw new GitFailure("notRepository");
        }
    }

    Checkout inspect() throws IOException {
        String full = repo.getFullBranch();
        String branch = full != null && full.startsWith(Constants.R_HEADS)
            ? full.substring(Constants.R_HEADS.length()) : null;
        ObjectId head = repo.resolve(Constants.HEAD);
        Config config = repo.getConfig();
        List<Remote> remotes = new ArrayList<>();
        for (String name : new TreeSet<>(config.getSubsections("remote"))) {
            for (String value : config.getStringList("remote", name, "url")) {
                Remote remote = remote(name, value);
                if (remote != null) remotes.add(remote);
            }
        }
        return new Checkout(branch, head == null ? null : head.name(), tracking(config, branch), remotes);
    }

    private Remote remote(String name, String value) {
        try {
            URI uri = URI.create(value);
            if (uri.getHost() == null || !Set.of("http", "https").contains(uri.getScheme())
                || uri.getQuery() != null || uri.getFragment() != null) return null;
            String host = uri.getHost().toLowerCase(java.util.Locale.ROOT);
            String origin = uri.getScheme() + "://" + host;
            if (uri.getPort() >= 0 && uri.getPort() != ("https".equals(uri.getScheme()) ? 443 : 80)) {
                origin += ":" + uri.getPort();
            }
            String path = uri.getRawPath().replaceFirst("^/+", "").replaceFirst("/+$", "").replaceFirst("\\.git$", "");
            return path.contains("/") ? new Remote(name, host, origin, path) : null;
        } catch (RuntimeException invalid) {
            return null;
        }
    }

    private Tracking tracking(Config config, String branch) {
        if (branch == null) return null;
        String remote = config.getString("branch", branch, "remote");
        String merge = config.getString("branch", branch, "merge");
        return remote != null && !remote.equals(".") && merge != null && merge.startsWith(Constants.R_HEADS)
            ? new Tracking(remote, merge.substring(Constants.R_HEADS.length())) : null;
    }

    List<String> files() throws IOException, GitAPIException {
        Set<String> paths = new TreeSet<>(git.status().call().getUntracked());
        var index = repo.readDirCache();
        for (int i = 0; i < index.getEntryCount(); i++) {
            var entry = index.getEntry(i);
            if (!FileMode.GITLINK.equals(entry.getFileMode())) paths.add(entry.getPathString());
        }
        paths.removeIf(path -> !WorkingFiles.isSafePath(path));
        return new ArrayList<>(paths);
    }

    WorkingFiles.Preview read(String path) throws IOException, GitAPIException {
        if (!WorkingFiles.isSafePath(path)) return new WorkingFiles.Preview("unavailable");
        var entry = repo.readDirCache().getEntry(path);
        if (entry == null && !git.status().addPath(path).call().getUntracked().contains(path)) {
            return new WorkingFiles.Preview("unavailable");
        }
        return WorkingFiles.read(repo.getWorkTree(), path);
    }

    List<Change> changes() throws IOException, GitAPIException {
        Status status = git.status().call();
        List<Change> result = new ArrayList<>();
        try (DiffFormatter formatter = formatter(DISCARD)) {
            collect(result, "staged", scan(formatter, true), status.getConflicting());
            collect(result, "unstaged", scan(formatter, false), status.getConflicting());
        }
        addPaths(result, status.getUntracked(), "untracked");
        addPaths(result, status.getConflicting(), "conflict");
        return result;
    }

    private void addPaths(List<Change> result, Set<String> paths, String status) {
        for (String path : new TreeSet<>(paths)) {
            if (WorkingFiles.isSafePath(path)) result.add(new Change("unstaged", path, null, status));
        }
    }

    private Change fromDiff(String group, DiffEntry diff) {
        if (FileMode.GITLINK.equals(diff.getOldMode()) || FileMode.GITLINK.equals(diff.getNewMode())) return null;
        boolean deletion = diff.getChangeType() == DiffEntry.ChangeType.DELETE;
        String path = deletion ? diff.getOldPath() : diff.getNewPath();
        String oldPath = diff.getChangeType() == DiffEntry.ChangeType.RENAME ? diff.getOldPath() : null;
        if (!WorkingFiles.isSafePath(path) || (oldPath != null && !WorkingFiles.isSafePath(oldPath))) return null;
        String status = switch (diff.getChangeType()) {
            case ADD, COPY -> "added";
            case DELETE -> "deleted";
            case RENAME -> "renamed";
            case MODIFY -> "modified";
        };
        return new Change(group, path, oldPath, status);
    }

    private void collect(List<Change> result, String group, List<DiffEntry> entries, Set<String> conflicts) {
        for (DiffEntry diff : entries) {
            // The working tree iterator also yields untracked additions; status supplies those separately.
            if (group.equals("unstaged") && diff.getChangeType() == DiffEntry.ChangeType.ADD) continue;
            Change change = fromDiff(group, diff);
            if (change != null && !conflicts.contains(change.path())) result.add(change);
        }
    }

    private DiffFormatter formatter(OutputStream out) {
        DiffFormatter formatter = new DiffFormatter(out);
        formatter.setRepository(repo);
        formatter.setBinaryFileThreshold(WorkingFiles.BYTE_LIMIT);
        return formatter;
    }

    private List<DiffEntry> scan(DiffFormatter formatter, boolean staged) throws IOException {
        formatter.setDetectRenames(staged);
        DirCacheIterator index = new DirCacheIterator(repo.readDirCache());
        if (!staged) return formatter.scan(index, new FileTreeIterator(repo));
        ObjectId tree = repo.resolve("HEAD^{tree}");
        if (tree == null) return formatter.scan(new EmptyTreeIterator(), index);
        try (var reader = repo.newObjectReader()) {
            var head = new CanonicalTreeParser();
            head.reset(reader, tree);
            return formatter.scan(head, index);
        }
    }

    WorkingFiles.Preview diff(Change change) throws IOException, GitAPIException {
        if (!WorkingFiles.isSafePath(change.path())
            || (change.oldPath() != null && !WorkingFiles.isSafePath(change.oldPath()))
            || !Set.of("staged", "unstaged").contains(change.group())
            || change.status().equals("conflict")) return new WorkingFiles.Preview("unavailable");
        if (change.status().equals("untracked")) return untrackedDiff(change.path());

        try (var out = new PatchOutput(); DiffFormatter formatter = formatter(out)) {
            List<String> paths = change.oldPath() == null ? List.of(change.path()) : List.of(change.oldPath(), change.path());
            formatter.setPathFilter(PathFilterGroup.createFromStrings(paths));
            for (DiffEntry entry : scan(formatter, change.group().equals("staged"))) {
                if (change.equals(fromDiff(change.group(), entry))) {
                    formatter.format(entry);
                    return out.preview();
                }
            }
            return new WorkingFiles.Preview("unavailable");
        } catch (PatchTooLarge tooLarge) {
            return new WorkingFiles.Preview("tooLarge");
        }
    }

    private WorkingFiles.Preview untrackedDiff(String path) throws GitAPIException {
        if (!git.status().addPath(path).call().getUntracked().contains(path)) return new WorkingFiles.Preview("unavailable");
        WorkingFiles.Preview file = WorkingFiles.read(repo.getWorkTree(), path);
        if (!file.kind().equals("text") || file.text().isEmpty()) return file;
        String source = file.text();
        String[] lines = source.split("\n", -1);
        boolean newline = source.endsWith("\n");
        int count = lines.length - (newline ? 1 : 0);
        StringBuilder patch = new StringBuilder("@@ -0,0 +1,").append(count).append(" @@\n");
        for (int i = 0; i < count; i++) patch.append('+').append(lines[i]).append('\n');
        if (!newline) patch.append("\\ No newline at end of file\n");
        return new WorkingFiles.Preview("text", patch.toString());
    }

    @Override public void close() {
        git.close();
    }

    private static final class PatchTooLarge extends IOException {}

    private static final class PatchOutput extends OutputStream {
        private final ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        @Override public void write(int value) throws IOException {
            if (buffer.size() == WorkingFiles.BYTE_LIMIT) throw new PatchTooLarge();
            buffer.write(value);
        }

        @Override public void write(byte[] bytes, int offset, int length) throws IOException {
            if (length > WorkingFiles.BYTE_LIMIT - buffer.size()) throw new PatchTooLarge();
            buffer.write(bytes, offset, length);
        }

        WorkingFiles.Preview preview() {
            WorkingFiles.Preview raw = WorkingFiles.text(buffer.toByteArray());
            if (!raw.kind().equals("text")) return raw;
            String text = raw.text();
            int hunk = text.indexOf("\n@@");
            if (hunk >= 0) return new WorkingFiles.Preview("text", text.substring(hunk + 1));
            if (text.contains("\nBinary files differ\n") || text.contains("\nGIT binary patch\n"))
                return new WorkingFiles.Preview("binary");
            return new WorkingFiles.Preview("text", "");
        }
    }
}
