package com.hithub.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.Log;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * hithub — a small, offline-first shell around the local web UI. Search and
 * repository metadata come from GitHub's REST API; the UI runs from assets so
 * the app has no server dependency of its own.
 */
public class MainActivity extends Activity {
    private static final String TAG = "Hithub";
    private static final String PREFS = "hithub_downloads";
    private static final String KEY_IDS = "ids";
    private static final String KEY_NAMES = "names";
    private static final int REQUEST_STORAGE = 4101;
    private static final int MAX_DOWNLOAD_RECORDS = 80;
    private static final int MAX_NAME_HISTORY = 200;

    private WebView webView;
    private SharedPreferences prefs;
    private PendingDownload pendingDownload;

    private static class PendingDownload {
        final String url;
        final String filename;

        PendingDownload(String url, String filename) {
            this.url = url;
            this.filename = filename;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);

        Window window = getWindow();
        window.setStatusBarColor(0xFF0D1117);
        window.setNavigationBarColor(0xFF0D1117);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0D1117);
        root.setFitsSystemWindows(true);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0D1117);
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        configureWebView();
        webView.addJavascriptInterface(new HithubBridge(), "HithubNative");
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimetype, long contentLength) {
                String name = guessName(url, contentDisposition);
                String result = startDownloadInternal(url, name);
                try {
                    JSONObject json = new JSONObject(result);
                    if (!json.optBoolean("ok", false)) {
                        toast(json.optString("error", "无法开始下载"));
                    }
                } catch (Exception ignored) {
                    // startDownloadInternal always has a human-readable toast on failure
                }
            }
        });
        webView.loadUrl("file:///android_asset/index.html");
    }

    @SuppressWarnings("deprecation")
    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setLoadsImagesAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(settings.getUserAgentString() + " Hithub/1.0");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(false);
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onConsoleMessage(String message, int lineNumber, String sourceID) {
                Log.d(TAG, sourceID + ":" + lineNumber + " " + message);
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(Uri.parse(url));
            }

            private boolean handleUrl(Uri uri) {
                if (uri == null) return true;
                String scheme = uri.getScheme();
                if ("file".equalsIgnoreCase(scheme) && uri.toString().startsWith("file:///android_asset/")) {
                    return false;
                }
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    openExternalInternal(uri.toString());
                }
                return true;
            }
        });
    }

    private void openExternalInternal(String url) {
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                toast("只能打开 http/https 链接");
                return;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            toast("没有可以打开链接的浏览器");
        } catch (Exception e) {
            toast("无法打开链接");
        }
    }

    /** URL-safe fallback name, mostly used when the page itself triggers a download. */
    private String guessName(String url, String contentDisposition) {
        String name = null;
        if (contentDisposition != null) {
            String[] parts = contentDisposition.split("filename=");
            if (parts.length > 1) {
                name = parts[1].replace("\"", "").replace("'", "").trim();
            }
        }
        if (name == null || name.isEmpty()) {
            try {
                name = Uri.parse(url).getLastPathSegment();
            } catch (Exception ignored) {
                name = null;
            }
        }
        if (name == null || name.isEmpty()) name = "github-download";
        int slash = name.lastIndexOf('/');
        if (slash >= 0) name = name.substring(slash + 1);
        int question = name.indexOf('?');
        if (question >= 0) name = name.substring(0, question);
        return name;
    }

    private static String mimeFor(String filename) {
        String lower = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".apk")) return "application/vnd.android.package-archive";
        if (lower.endsWith(".zip")) return "application/zip";
        if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz") || lower.endsWith(".gz")) return "application/gzip";
        if (lower.endsWith(".7z")) return "application/x-7z-compressed";
        if (lower.endsWith(".rar")) return "application/vnd.rar";
        if (lower.endsWith(".tar")) return "application/x-tar";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".exe") || lower.endsWith(".msi")) return "application/octet-stream";
        if (lower.endsWith(".dmg")) return "application/x-apple-diskimage";
        if (lower.endsWith(".deb")) return "application/vnd.debian.binary-package";
        if (lower.endsWith(".txt") || lower.endsWith(".md")) return "text/plain";
        if (lower.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private static String sanitizeFilename(String name) {
        if (name == null) return "github-download";
        String clean = name.replaceAll("[\\u0000-\\u001f\\u007f]", "")
                .replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        clean = clean.replaceAll("\\.+$", "").replaceAll("^[. ]+", "");
        if (clean.isEmpty()) clean = "github-download";
        if (clean.length() > 120) {
            int dot = clean.lastIndexOf('.');
            if (dot > 0 && clean.length() - dot <= 12) {
                clean = clean.substring(0, 120 - (clean.length() - dot)) + clean.substring(dot);
            } else {
                clean = clean.substring(0, 120);
            }
        }
        return clean;
    }

    private Set<String> readUsedNames() {
        Set<String> names = new LinkedHashSet<>();
        String raw = prefs.getString(KEY_NAMES, "");
        if (raw != null && !raw.isEmpty()) {
            for (String name : raw.split("\n")) {
                if (!name.isEmpty()) names.add(name);
            }
        }
        return names;
    }

    private void saveUsedNames(Set<String> names) {
        StringBuilder out = new StringBuilder();
        for (String name : names) {
            if (out.length() > 0) out.append('\n');
            out.append(name);
        }
        prefs.edit().putString(KEY_NAMES, out.toString()).apply();
    }

    /**
     * DownloadManager will not overwrite a destination that already exists
     * (it fails with ERROR_FILE_ALREADY_EXISTS), and on Android 10+ a raw
     * File.exists check in the public Downloads folder may be unreliable.
     * Keep our own reservation list so a second tap or a repeat download gets
     * "name (1).zip" instead of failing.
     */
    private String uniqueFilename(String name) {
        Set<String> used = readUsedNames();
        File folder = null;
        try {
            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            folder = new File(dir, "hithub");
            if (!folder.exists()) folder.mkdirs();
        } catch (Exception ignored) {
            folder = null;
        }
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        String chosen = name;
        for (int i = 0; i < 1000; i++) {
            String candidate = i == 0 ? name : stem + " (" + i + ")" + ext;
            boolean exists = false;
            try {
                exists = folder != null && new File(folder, candidate).exists();
            } catch (Exception ignored) {
                exists = false;
            }
            if (!used.contains(candidate) && !exists) {
                chosen = candidate;
                break;
            }
        }
        used.add(chosen);
        while (used.size() > MAX_NAME_HISTORY) {
            Iterator<String> oldest = used.iterator();
            oldest.next();
            oldest.remove();
        }
        saveUsedNames(used);
        return chosen;
    }

    private synchronized String startDownloadInternal(String url, String filename) {
        JSONObject out = new JSONObject();
        try {
            if (url == null || url.trim().isEmpty()) {
                return errorJson("下载地址为空");
            }
            Uri uri = Uri.parse(url.trim());
            String scheme = uri.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                return errorJson("只支持 http/https 下载");
            }

            // Before Android 10, writing to the public Downloads folder needs a
            // runtime permission. Ask, remember the request, and start it as
            // soon as the person allows it.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                    && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    != PackageManager.PERMISSION_GRANTED) {
                pendingDownload = new PendingDownload(url.trim(), filename);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE},
                                REQUEST_STORAGE);
                    }
                });
                out.put("ok", false);
                out.put("pending", true);
                out.put("error", "请允许存储权限，允许后会自动开始下载");
                return out.toString();
            }

            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) return errorJson("系统下载服务不可用");

            String safeName = sanitizeFilename(filename);
            String uniqueName = uniqueFilename(safeName);
            DownloadManager.Request request = new DownloadManager.Request(uri);
            request.setTitle(safeName);
            request.setDescription("来自 hithub");
            request.setMimeType(mimeFor(uniqueName));
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(false);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "hithub/" + uniqueName);

            long id = manager.enqueue(request);
            rememberDownload(id);
            out.put("ok", true);
            out.put("id", id);
            out.put("filename", uniqueName);
            out.put("folder", "Download/hithub");
            notifyDownloadStarted();
            return out.toString();
        } catch (SecurityException e) {
            Log.w(TAG, "download permission", e);
            return errorJson("系统不允许写入下载目录");
        } catch (Exception e) {
            Log.w(TAG, "download failed to start", e);
            return errorJson("无法开始下载：" + e.getMessage());
        }
    }

    private static String errorJson(String message) {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", false);
            out.put("error", message);
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    private void notifyDownloadStarted() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView == null) return;
                webView.evaluateJavascript(
                        "window.hithubOnDownloadStarted && window.hithubOnDownloadStarted()", null);
            }
        });
    }

    private synchronized void rememberDownload(long id) {
        List<Long> ids = readDownloadIds();
        ids.remove(id);
        ids.add(0, id);
        while (ids.size() > MAX_DOWNLOAD_RECORDS) ids.remove(ids.size() - 1);
        StringBuilder csv = new StringBuilder();
        for (Long each : ids) {
            if (csv.length() > 0) csv.append(',');
            csv.append(each);
        }
        prefs.edit().putString(KEY_IDS, csv.toString()).apply();
    }

    private List<Long> readDownloadIds() {
        List<Long> ids = new ArrayList<>();
        String raw = prefs.getString(KEY_IDS, "");
        if (raw == null || raw.isEmpty()) return ids;
        Set<Long> seen = new HashSet<>();
        for (String part : raw.split(",")) {
            try {
                long id = Long.parseLong(part.trim());
                if (id > 0 && seen.add(id)) ids.add(id);
            } catch (NumberFormatException ignored) {
            }
        }
        return ids;
    }

    /** JSON array, newest first, so the in-app downloads tab can show progress. */
    private String getDownloadsJson() {
        JSONArray rows = new JSONArray();
        try {
            List<Long> ids = readDownloadIds();
            if (ids.isEmpty()) return rows.toString();
            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) return rows.toString();

            long[] idArray = new long[ids.size()];
            for (int i = 0; i < ids.size(); i++) idArray[i] = ids.get(i);
            DownloadManager.Query query = new DownloadManager.Query();
            query.setFilterById(idArray);
            Map<Long, JSONObject> found = new HashMap<>();
            Cursor cursor = manager.query(query);
            if (cursor != null) {
                try {
                    while (cursor.moveToNext()) {
                        long id = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_ID));
                        JSONObject row = new JSONObject();
                        row.put("id", id);
                        row.put("title", getString(cursor, DownloadManager.COLUMN_TITLE));
                        row.put("status", getInt(cursor, DownloadManager.COLUMN_STATUS, -1));
                        row.put("bytes", getLong(cursor, DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR, 0));
                        row.put("total", getLong(cursor, DownloadManager.COLUMN_TOTAL_SIZE_BYTES, -1));
                        row.put("reason", getInt(cursor, DownloadManager.COLUMN_REASON, 0));
                        row.put("mime", getString(cursor, DownloadManager.COLUMN_MEDIA_TYPE));
                        row.put("localUri", getString(cursor, DownloadManager.COLUMN_LOCAL_URI));
                        row.put("uri", getString(cursor, DownloadManager.COLUMN_URI));
                        found.put(id, row);
                    }
                } finally {
                    cursor.close();
                }
            }
            for (Long id : ids) {
                JSONObject row = found.get(id);
                if (row != null) rows.put(row);
            }
        } catch (Exception e) {
            Log.w(TAG, "query downloads", e);
        }
        return rows.toString();
    }

    private static String getString(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        if (index < 0) return "";
        String value = cursor.getString(index);
        return value == null ? "" : value;
    }

    private static int getInt(Cursor cursor, String column, int fallback) {
        int index = cursor.getColumnIndex(column);
        if (index < 0) return fallback;
        try {
            return cursor.getInt(index);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static long getLong(Cursor cursor, String column, long fallback) {
        int index = cursor.getColumnIndex(column);
        if (index < 0) return fallback;
        try {
            return cursor.getLong(index);
        } catch (Exception e) {
            return fallback;
        }
    }

    private void openDownloadedFile(final long id) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (manager == null) {
                        toast("系统下载服务不可用");
                        return;
                    }
                    Uri uri = manager.getUriForDownloadedFile(id);
                    if (uri == null) {
                        toast("文件还没有下载完成");
                        return;
                    }
                    String mime = "application/octet-stream";
                    Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id));
                    if (cursor != null) {
                        try {
                            if (cursor.moveToFirst()) {
                                String found = getString(cursor, DownloadManager.COLUMN_MEDIA_TYPE);
                                if (found != null && !found.isEmpty()) mime = found;
                            }
                        } finally {
                            cursor.close();
                        }
                    }
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(uri, mime);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(intent);
                } catch (ActivityNotFoundException e) {
                    toast("没有可以打开这个文件的应用");
                } catch (Exception e) {
                    toast("无法打开文件");
                }
            }
        });
    }

    private void toast(final String message) {
        if (message == null || message.isEmpty()) return;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_STORAGE) return;
        PendingDownload pending = pendingDownload;
        pendingDownload = null;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            if (pending != null) {
                String result = startDownloadInternal(pending.url, pending.filename);
                try {
                    JSONObject json = new JSONObject(result);
                    if (json.optBoolean("ok", false)) {
                        toast("已开始下载");
                    } else {
                        toast(json.optString("error", "无法开始下载"));
                    }
                } catch (Exception ignored) {
                    toast("无法开始下载");
                }
            }
        } else {
            toast("未授予存储权限，无法保存到下载目录");
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return !!(window.hithubBack && window.hithubBack());}catch(e){return false;}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"true".equals(value)) {
                            finish();
                        }
                    }
                });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("HithubNative");
                webView.destroy();
            } catch (Exception ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }

    /**
     * Methods callable from the local page only. Every value crossing this
     * bridge is treated as a string and validated again on this side.
     */
    private class HithubBridge {
        @JavascriptInterface
        public String startDownload(String url, String filename) {
            return startDownloadInternal(url, filename);
        }

        @JavascriptInterface
        public String getDownloads() {
            return getDownloadsJson();
        }

        @JavascriptInterface
        public void openDownloaded(String id) {
            try {
                openDownloadedFile(Long.parseLong(id));
            } catch (Exception e) {
                toast("下载记录编号无效");
            }
        }

        @JavascriptInterface
        public void openExternal(String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openExternalInternal(url);
                }
            });
        }

        @JavascriptInterface
        public void copyText(String text) {
            try {
                ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (clipboard == null) return;
                clipboard.setPrimaryClip(ClipData.newPlainText("hithub", text == null ? "" : text));
            } catch (Exception e) {
                toast("复制失败");
            }
        }

        @JavascriptInterface
        public void shareText(String text, String title) {
            try {
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                if (title != null && !title.isEmpty()) intent.putExtra(Intent.EXTRA_SUBJECT, title);
                Intent chooser = Intent.createChooser(intent, "分享项目");
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            startActivity(chooser);
                        } catch (ActivityNotFoundException e) {
                            toast("没有可以分享的应用");
                        }
                    }
                });
            } catch (Exception e) {
                toast("分享失败");
            }
        }

        @JavascriptInterface
        public void toast(String message) {
            MainActivity.this.toast(message);
        }

        @JavascriptInterface
        public String appInfo() {
            try {
                JSONObject info = new JSONObject();
                info.put("versionName", getPackageManager().getPackageInfo(getPackageName(), 0).versionName);
                info.put("versionCode", Build.VERSION.SDK_INT >= 28
                        ? getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode()
                        : getPackageManager().getPackageInfo(getPackageName(), 0).versionCode);
                info.put("packageName", getPackageName());
                return info.toString();
            } catch (Exception e) {
                return "{}";
            }
        }
    }
}
