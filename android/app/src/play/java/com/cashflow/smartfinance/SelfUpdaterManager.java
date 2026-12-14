package com.cashflow.smartfinance;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;

import org.json.JSONObject;

/**
 * Play Store Flavor No-Op Stub.
 * Contains zero APK download or package-install code to comply 100% with Google Play policy.
 */
public class SelfUpdaterManager {
    public interface Callback {
        void onProgress(JSONObject payload);
        void onReady(JSONObject payload);
        void onError(String message);
    }

    private final Context appContext;

    public SelfUpdaterManager(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public boolean canRequestPackageInstalls() {
        return false;
    }

    public boolean openUnknownSourcesSettings() {
        return false;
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

    public JSONObject getAppVersionInfo() {
        JSONObject obj = new JSONObject();
        try {
            obj.put("versionCode", getCurrentVersionCode());
            obj.put("versionName", getCurrentVersionName());
            obj.put("packageName", appContext.getPackageName());
            obj.put("flavor", BuildConfig.DISTRIBUTION_CHANNEL);
            obj.put("selfUpdaterEnabled", false);
            obj.put("canRequestPackageInstalls", false);
            obj.put("hasPendingVerifiedApk", false);
        } catch (Exception ignored) {
        }
        return obj;
    }

    public void cleanupStaleUpdates() {
        // No-op in Play Store flavor
    }

    public void cancelDownload() {
        // No-op in Play Store flavor
    }

    public void downloadAndVerifyUpdate(String apkUrl, String expectedSha256, long expectedVersionCode, Callback cb) {
        if (cb != null) {
            cb.onError("Pembaruan aplikasi versi Google Play dikelola langsung melalui Play Store.");
        }
    }

    public JSONObject installVerifiedUpdate(Callback cb) {
        JSONObject res = new JSONObject();
        try {
            res.put("started", false);
            res.put("unsupported", true);
        } catch (Exception ignored) {
        }
        return res;
    }
}
