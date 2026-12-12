package com.js2me.githome.localgit;

import java.io.File;
import java.io.IOException;
import java.net.Proxy;
import java.net.URI;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.lib.Constants;
import org.eclipse.jgit.lib.Repository;
import org.eclipse.jgit.transport.TransportHttp;
import org.eclipse.jgit.transport.UsernamePasswordCredentialsProvider;
import org.eclipse.jgit.transport.http.HttpConnection;
import org.eclipse.jgit.transport.http.JDKHttpConnectionFactory;
import org.eclipse.jgit.util.FileUtils;

record CloneTarget(URI url, List<String> destination, String branch) {
    private static final Object PUBLISH_LOCK = new Object();

    static CloneTarget resolve(String baseUrl, String projectPath, int projectId, Integer iid, String branch)
        throws GitFailure {
        URI base;
        try {
            base = URI.create(baseUrl);
        } catch (IllegalArgumentException invalid) {
            throw new GitFailure("cloneHttps");
        }
        if (!"https".equalsIgnoreCase(base.getScheme()) || base.getHost() == null
            || base.getUserInfo() != null || base.getQuery() != null || base.getFragment() != null) {
            throw new GitFailure("cloneHttps");
        }
        String[] parts = projectPath.split("/", -1);
        if (projectId < 1 || parts.length < 2 || Arrays.stream(parts).anyMatch(part -> !isFolderName(part))) {
            throw new GitFailure("cloneFailed");
        }
        if (iid != null && (iid < 1 || branch == null || branch.length() > 1024
            || !Repository.isValidRefName(Constants.R_HEADS + branch))) {
            throw new GitFailure("cloneFailed");
        }
        String host = base.getHost().replaceAll("[^a-zA-Z0-9.-]", "_");
        if (base.getPort() != -1) host += "_" + base.getPort();
        List<String> destination = new ArrayList<>();
        destination.add(host);
        destination.addAll(Arrays.asList(parts));
        if (iid != null) {
            destination.set(destination.size() - 1, parts[parts.length - 1] + "-mr-" + projectId + "-" + iid);
        }
        String path = base.getRawPath().replaceAll("/+$", "");
        URI remote = URI.create("https://" + base.getRawAuthority() + path + "/" + projectPath + ".git");
        return new CloneTarget(remote, destination, iid == null ? null : branch);
    }

    static boolean isFolderName(String part) {
        return part.matches("[a-zA-Z0-9_.-]{1,200}") && !part.endsWith(".") && !part.equalsIgnoreCase(".git");
    }

    File cloneInto(File root, String token) throws GitFailure {
        if (token.isEmpty() || token.length() > 16384) throw new GitFailure("cloneFailed");
        File parent = root;
        try {
            for (String component : destination.subList(0, destination.size() - 1)) {
                parent = childDirectory(parent, component);
            }
        } catch (IOException error) {
            throw new GitFailure("folderUnavailable");
        }
        File target = new File(parent, destination.get(destination.size() - 1));
        if (target.exists()) throw new GitFailure("cloneExists");
        File staging = null;
        try {
            staging = java.nio.file.Files.createTempDirectory(parent.toPath(), ".clone-").toFile();
            var command = Git.cloneRepository()
                .setDirectory(staging)
                .setURI(url.toString())
                .setTimeout(30)
                .setCloneSubmodules(false)
                .setCredentialsProvider(new UsernamePasswordCredentialsProvider("oauth2", token))
                .setTransportConfigCallback(transport -> {
                    if (!(transport instanceof TransportHttp http)) throw new IllegalArgumentException();
                    http.setHttpConnectionFactory(new SameOriginConnections(url));
                });
            if (branch != null) command.setBranch(Constants.R_HEADS + branch);
            try (Git clone = command.call()) {
                if (branch != null && !Objects.equals(clone.getRepository().getFullBranch(), Constants.R_HEADS + branch)) {
                    throw new GitFailure("cloneFailed");
                }
            }
            synchronized (PUBLISH_LOCK) {
                if (target.exists() || !target.equals(target.getCanonicalFile())) throw new GitFailure("cloneExists");
                if (!staging.renameTo(target)) throw new GitFailure("folderUnavailable");
            }
            return target;
        } catch (GitFailure error) {
            throw error;
        } catch (Exception error) {
            throw new GitFailure("cloneFailed");
        } finally {
            if (staging != null) {
                try {
                    FileUtils.delete(staging, FileUtils.RECURSIVE | FileUtils.SKIP_MISSING | FileUtils.IGNORE_ERRORS);
                } catch (IOException ignored) {
                    // The staging directory belongs to this operation and is never registered.
                }
            }
        }
    }

    static File childDirectory(File parent, String name) throws IOException {
        File child = new File(parent, name);
        if (!child.equals(child.getCanonicalFile())) throw new IOException("Invalid directory");
        if (!child.isDirectory() && !child.mkdir() && !child.isDirectory()) {
            throw new IOException("Directory unavailable");
        }
        return child;
    }

    private static final class SameOriginConnections extends JDKHttpConnectionFactory {
        private final URI origin;

        SameOriginConnections(URI origin) {
            this.origin = origin;
        }

        private void verify(URL request) throws IOException {
            int expectedPort = origin.getPort() == -1 ? 443 : origin.getPort();
            int actualPort = request.getPort() == -1 ? 443 : request.getPort();
            if (!"https".equalsIgnoreCase(request.getProtocol()) || request.getUserInfo() != null
                || !origin.getHost().equalsIgnoreCase(request.getHost()) || expectedPort != actualPort) {
                throw new IOException("Git redirect outside the configured server");
            }
        }

        @Override public HttpConnection create(URL url) throws IOException {
            verify(url);
            return super.create(url);
        }

        @Override public HttpConnection create(URL url, Proxy proxy) throws IOException {
            verify(url);
            return super.create(url, proxy);
        }
    }
}
