package com.cashflow.smartfinance;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native In-App Self-Updater Engine (Direct Distribution Flavor Only).
 * Downloads APK updates exclusively from trusted GitHub Releases HTTPS hosts,
 * verifies SHA-256 integrity + packageName + versionCode + 100% matching signing certificate,
 * and submits the verified package via Android's official PackageInstaller.Session API.
 */
public class SelfUpdaterManager {
    public interface Callback {
        void onProgress(JSONObject payload);
        void onReady(JSONObject payload);
        void onError(String message);
    }

    private static final String UPDATE_DIR = "updates";
    private static final String UPDATE_FILENAME = "jagasaku-update.apk";
    private static final String UPDATE_TMP_FILENAME = "jagasaku-update.apk.tmp";
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;

    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(Arrays.asList(
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "github-releases.githubusercontent.com"
    ));

    private static final AtomicBoolean INSTALL_IN_PROGRESS = new AtomicBoolean(false);
    private static volatile Callback activeInstallCallback = null;

    private final Context appContext;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final AtomicBoolean cancelled = new AtomicBoolean(false);

    public SelfUpdaterManager(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        try {
            return appContext.getPackageManager().canRequestPackageInstalls();
        } catch (Exception e) {
            return false;
        }
    }

    public boolean openUnknownSourcesSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + appContext.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            appContext.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private long getCurrentVersionCode() {
        try {
            PackageInfo info = appContext.getPackageManager().getPackageInfo(appContext.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (Exception e) {
            return BuildConfig.VERSION_CODE;
        }
    }

    private String getCurrentVersionName() {
        try {
            PackageInfo info = appContext.getPackageManager().getPackageInfo(appContext.getPackageName(), 0);
            if (info.versionName != null && !info.versionName.isEmpty()) {
                return info.versionName;
            }
        } catch (Exception ignored) {
        }
        return BuildConfig.VERSION_NAME;
    }

    private File getUpdatesDir() {
        File dir = new File(appContext.getCacheDir(), UPDATE_DIR);
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    public JSONObject getAppVersionInfo() {
        JSONObject obj = new JSONObject();
        try {
            File verifiedApk = new File(getUpdatesDir(), UPDATE_FILENAME);
            obj.put("versionCode", getCurrentVersionCode());
            obj.put("versionName", getCurrentVersionName());
            obj.put("packageName", appContext.getPackageName());
            obj.put("flavor", BuildConfig.DISTRIBUTION_CHANNEL);
            obj.put("selfUpdaterEnabled", true);
            obj.put("canRequestPackageInstalls", canRequestPackageInstalls());
            obj.put("hasPendingVerifiedApk", verifiedApk.exists() && verifiedApk.length() > 0);
        } catch (Exception ignored) {
        }
        return obj;
    }

    public void cleanupStaleUpdates() {
        if (downloading.get() || INSTALL_IN_PROGRESS.get()) return;
        deleteUpdateCacheFiles(appContext);
    }

    private static void deleteUpdateCacheFiles(Context context) {
        try {
            File dir = new File(context.getCacheDir(), UPDATE_DIR);
            if (!dir.exists() || !dir.isDirectory()) return;
            File[] files = dir.listFiles();
            if (files == null) return;
            for (File f : files) {
                if (f != null && f.isFile() && (f.getName().endsWith(".apk") || f.getName().endsWith(".tmp"))) {
                    f.delete();
                }
            }
        } catch (Exception ignored) {
        }
    }

    public void cancelDownload() {
        cancelled.set(true);
        try {
            File tmp = new File(getUpdatesDir(), UPDATE_TMP_FILENAME);
            if (tmp.exists()) tmp.delete();
        } catch (Exception ignored) {
        }
    }

    public static boolean isAllowedHttpsUrl(String rawUrl) {
        if (rawUrl == null) return false;
        try {
            URL url = new URL(rawUrl.trim());
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost();
            if (host == null) return false;
            return ALLOWED_HOSTS.contains(host.toLowerCase(Locale.US));
        } catch (Exception e) {
            return false;
        }
    }

    public void downloadAndVerifyUpdate(final String apkUrl, final String expectedSha256, final long expectedVersionCode, final Callback cb) {
        if (!isAllowedHttpsUrl(apkUrl)) {
            if (cb != null) cb.onError("URL APK tidak berasal dari host HTTPS resmi GitHub.");
            return;
        }
        final String cleanExpectedSha = expectedSha256 != null ? expectedSha256.trim().toLowerCase(Locale.US) : "";
        if (!cleanExpectedSha.matches("^[0-9a-f]{64}$")) {
            if (cb != null) cb.onError("Checksum SHA-256 pada manifest tidak valid.");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            if (cb != null) cb.onError("Proses unduhan pembaruan sedang berjalan.");
            return;
        }
        cancelled.set(false);

        executor.execute(() -> {
            File tmpFile = new File(getUpdatesDir(), UPDATE_TMP_FILENAME);
            File finalFile = new File(getUpdatesDir(), UPDATE_FILENAME);
            HttpURLConnection conn = null;
            try {
                if (tmpFile.exists()) tmpFile.delete();
                if (finalFile.exists()) finalFile.delete();

                String currentUrl = apkUrl.trim();
                int redirects = 0;
                while (true) {
                    if (cancelled.get()) {
                        throw new Exception("Unduhan dibatalkan oleh pengguna.");
                    }
                    if (!isAllowedHttpsUrl(currentUrl)) {
                        throw new Exception("Redirect mengarah ke host tidak tepercaya.");
                    }
                    URL parsed = new URL(currentUrl);
                    conn = (HttpURLConnection) parsed.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                    conn.setReadTimeout(READ_TIMEOUT_MS);
                    conn.setRequestProperty("User-Agent", "JagaSaku-Updater/" + getCurrentVersionName());
                    conn.connect();

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                        code == HttpURLConnection.HTTP_MOVED_TEMP ||
                        code == HttpURLConnection.HTTP_SEE_OTHER ||
                        code == 307 || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.trim().isEmpty()) {
                            throw new Exception("Redirect tidak memiliki header Location.");
                        }
                        redirects++;
                        if (redirects > MAX_REDIRECTS) {
                            throw new Exception("Terlalu banyak redirect saat mengunduh APK.");
                        }
                        currentUrl = new URL(parsed, location).toString();
                        continue;
                    }
                    if (code != HttpURLConnection.HTTP_OK) {
                        throw new Exception("Server mengembalikan status HTTP " + code + ".");
                    }
                    break;
                }

                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloaded = 0L;
                int lastPercent = -1;
                long lastEmitTs = 0L;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(tmpFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled.get()) {
                            throw new Exception("Unduhan dibatalkan oleh pengguna.");
                        }
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloaded += read;

                        int percent = (totalBytes > 0) ? (int) Math.min(100, (downloaded * 100L) / totalBytes) : -1;
                        long now = System.currentTimeMillis();
                        if (cb != null && (percent != lastPercent || (now - lastEmitTs) >= 350)) {
                            lastPercent = percent;
                            lastEmitTs = now;
                            JSONObject prog = new JSONObject();
                            prog.put("type", "progress");
                            prog.put("percent", percent);
                            prog.put("downloadedBytes", downloaded);
                            prog.put("totalBytes", totalBytes);
                            cb.onProgress(prog);
                        }
                    }
                    out.flush();
                }

                // 1. Constant-time SHA-256 integrity verification
                String actualSha = bytesToHex(digest.digest());
                if (!MessageDigest.isEqual(
                    actualSha.getBytes(StandardCharsets.US_ASCII),
                    cleanExpectedSha.getBytes(StandardCharsets.US_ASCII)
                )) {
                    throw new Exception("Verifikasi SHA-256 gagal! Berkas APK tidak cocok dengan manifest resmi.");
                }

                // 2. PackageName, versionCode, and 100% Signing Certificate verification
                PackageInfo archiveInfo = verifyApkArchive(tmpFile, expectedVersionCode);

                if (!tmpFile.renameTo(finalFile)) {
                    throw new Exception("Gagal memfinalisasi berkas APK terverifikasi di cache lokal.");
                }

                if (cb != null) {
                    JSONObject ready = new JSONObject();
                    ready.put("type", "ready");
                    ready.put("verified", true);
                    ready.put("sha256", actualSha);
                    ready.put("sizeBytes", finalFile.length());
                    ready.put("versionCode", getPackageVersionCode(archiveInfo));
                    ready.put("versionName", archiveInfo.versionName != null ? archiveInfo.versionName : "");
                    ready.put("canRequestPackageInstalls", canRequestPackageInstalls());
                    cb.onReady(ready);
                }
            } catch (Exception e) {
                if (tmpFile.exists()) tmpFile.delete();
                if (finalFile.exists()) finalFile.delete();
                if (cb != null) {
                    cb.onError(e.getMessage() != null ? e.getMessage() : "Gagal mengunduh atau memverifikasi pembaruan.");
                }
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
                downloading.set(false);
            }
        });
    }

    @SuppressWarnings("deprecation")
    private long getPackageVersionCode(PackageInfo info) {
        if (info == null) return 0L;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return info.getLongVersionCode();
        }
        return info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private Set<String> extractSigningCertDigests(PackageInfo info) throws Exception {
        Set<String> digests = new HashSet<>();
        if (info == null) return digests;
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
            SigningInfo signingInfo = info.signingInfo;
            sigs = signingInfo.hasMultipleSigners()
                ? signingInfo.getApkContentsSigners()
                : signingInfo.getSigningCertificateHistory();
        } else {
            sigs = info.signatures;
        }
        if (sigs == null) return digests;
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        for (Signature s : sigs) {
            if (s != null) {
                digests.add(bytesToHex(sha.digest(s.toByteArray())));
            }
        }
        return digests;
    }

    @SuppressWarnings("deprecation")
    private PackageInfo verifyApkArchive(File apkFile, long expectedVersionCode) throws Exception {
        PackageManager pm = appContext.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;

        PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
        if (archiveInfo == null) {
            throw new Exception("Berkas APK rusak atau tidak dapat dibaca oleh sistem Android.");
        }
        if (!appContext.getPackageName().equals(archiveInfo.packageName)) {
            throw new Exception("Package ID APK tidak cocok (" + archiveInfo.packageName + ").");
        }
        long currentCode = getCurrentVersionCode();
        long archiveCode = getPackageVersionCode(archiveInfo);
        if (archiveCode <= currentCode) {
            throw new Exception("Versi APK tidak lebih baru dari versi terpasang (" + archiveCode + " <= " + currentCode + ").");
        }
        if (expectedVersionCode > 0 && archiveCode < expectedVersionCode) {
            throw new Exception("Versi APK lebih rendah dari manifest (" + archiveCode + " < " + expectedVersionCode + ").");
        }

        PackageInfo installedInfo = pm.getPackageInfo(appContext.getPackageName(), flags);
        Set<String> installedDigests = extractSigningCertDigests(installedInfo);
        Set<String> archiveDigests = extractSigningCertDigests(archiveInfo);
        if (installedDigests.isEmpty() || archiveDigests.isEmpty() || !installedDigests.equals(archiveDigests)) {
            throw new Exception("Sertifikat tanda tangan APK tidak cocok 100% dengan JagaSaku yang terpasang.");
        }
        return archiveInfo;
    }

    public JSONObject installVerifiedUpdate(final Callback cb) {
        JSONObject res = new JSONObject();
        try {
            final File apkFile = new File(getUpdatesDir(), UPDATE_FILENAME);
            if (!apkFile.exists() || apkFile.length() <= 0) {
                res.put("started", false);
                res.put("error", "Berkas APK terverifikasi belum tersedia di cache.");
                return res;
            }
            if (!canRequestPackageInstalls()) {
                res.put("started", false);
                res.put("needsPermission", true);
                return res;
            }
            if (!INSTALL_IN_PROGRESS.compareAndSet(false, true)) {
                res.put("started", true);
                res.put("inProgress", true);
                return res;
            }
            activeInstallCallback = cb;

            executor.execute(() -> {
                PackageInstaller.Session session = null;
                int sessionId = -1;
                PackageInstaller packageInstaller = appContext.getPackageManager().getPackageInstaller();
                try {
                    // Abandon any stale un-committed sessions owned by this package first
                    try {
                        List<PackageInstaller.SessionInfo> oldSessions = packageInstaller.getMySessions();
                        if (oldSessions != null) {
                            for (PackageInstaller.SessionInfo si : oldSessions) {
                                if (si != null) {
                                    try { packageInstaller.abandonSession(si.getSessionId()); } catch (Exception ignored) {}
                                }
                            }
                        }
                    } catch (Exception ignored) {
                    }

                    PackageInstaller.SessionParams params =
                        new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                    params.setAppPackageName(appContext.getPackageName());
                    params.setSize(apkFile.length());
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
                    }

                    sessionId = packageInstaller.createSession(params);
                    session = packageInstaller.openSession(sessionId);

                    long apkLen = apkFile.length();
                    try (InputStream in = new FileInputStream(apkFile);
                         OutputStream out = session.openWrite("jagasaku_update_session", 0, apkLen)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            out.write(buf, 0, n);
                        }
                        session.fsync(out);
                    }

                    Intent commitIntent = new Intent(appContext, SelfUpdateInstallReceiver.class);
                    commitIntent.setAction(appContext.getPackageName() + ".ACTION_SELF_UPDATE_COMMIT");
                    int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        pendingFlags |= PendingIntent.FLAG_MUTABLE;
                    }
                    PendingIntent pendingIntent = PendingIntent.getBroadcast(
                        appContext,
                        sessionId,
                        commitIntent,
                        pendingFlags
                    );
                    session.commit(pendingIntent.getIntentSender());
                    session.close();
                    session = null;

                    if (cb != null) {
                        JSONObject committed = new JSONObject();
                        committed.put("type", "install_committed");
                        committed.put("sessionId", sessionId);
                        cb.onProgress(committed);
                    }
                } catch (Exception e) {
                    INSTALL_IN_PROGRESS.set(false);
                    if (session != null) {
                        try { session.abandon(); } catch (Exception ignored) {}
                    } else if (sessionId >= 0) {
                        try { packageInstaller.abandonSession(sessionId); } catch (Exception ignored) {}
                    }
                    if (cb != null) {
                        cb.onError(e.getMessage() != null ? e.getMessage() : "Gagal memulai sesi PackageInstaller Android.");
                    }
                }
            });

            res.put("started", true);
            res.put("method", "package_installer_session");
        } catch (Exception e) {
            INSTALL_IN_PROGRESS.set(false);
            try {
                res.put("started", false);
                res.put("error", e.getMessage() != null ? e.getMessage() : "Gagal memulai installer Android.");
            } catch (Exception ignored) {
            }
        }
        return res;
    }

    @SuppressWarnings("deprecation")
    private static Intent extractLegacyConfirmIntent(Intent intent) {
        return intent.getParcelableExtra(Intent.EXTRA_INTENT);
    }

    static void handleInstallStatusIntent(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Callback cb = activeInstallCallback;

        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmIntent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : extractLegacyConfirmIntent(intent);
            if (confirmIntent != null) {
                try {
                    confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(confirmIntent);
                    if (cb != null) {
                        JSONObject prompt = new JSONObject();
                        prompt.put("type", "install_prompt");
                        cb.onProgress(prompt);
                    }
                } catch (Exception e) {
                    INSTALL_IN_PROGRESS.set(false);
                    if (cb != null) {
                        cb.onError("Gagal menampilkan dialog konfirmasi pembaruan Android: " + e.getMessage());
                    }
                }
            } else {
                INSTALL_IN_PROGRESS.set(false);
                if (cb != null) {
                    cb.onError("Intent konfirmasi instalasi tidak tersedia dari sistem Android.");
                }
            }
            return;
        }

        INSTALL_IN_PROGRESS.set(false);
        if (status == PackageInstaller.STATUS_SUCCESS) {
            deleteUpdateCacheFiles(context);
            if (cb != null) {
                try {
                    JSONObject ok = new JSONObject();
                    ok.put("type", "install_success");
                    cb.onProgress(ok);
                } catch (Exception ignored) {
                }
            }
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            if (cb != null) {
                try {
                    JSONObject aborted = new JSONObject();
                    aborted.put("type", "install_aborted");
                    cb.onProgress(aborted);
                } catch (Exception ignored) {
                }
            }
        } else {
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            if (cb != null) {
                cb.onError(msg != null && !msg.trim().isEmpty()
                    ? "Instalasi gagal: " + msg
                    : "Sistem Android membatalkan instalasi (kode status " + status + ").");
            }
        }
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }
}
