package com.cashflow.smartfinance;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

public class MainActivity extends BridgeActivity {
    private static final int REQ_RECORD_AUDIO = 4102;

    private SpeechRecognizer speechRecognizer;
    private String pendingVoiceLang = null;
    private boolean voiceListening = false;
    private byte[] pendingSaveDocumentBytes = null;
    private String pendingSaveDocumentName = null;
    private WebView activePrintWebView = null;
    private SelfUpdaterManager selfUpdaterManager = null;
    private volatile String pendingLaunchActionUri = "";

    private final ActivityResultLauncher<Intent> jsonPickerLauncher =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (result.getResultCode() == RESULT_OK && result.getData() != null && result.getData().getData() != null) {
                Uri uri = result.getData().getData();
                try {
                    String displayName = "JagaSaku_Backup.json";
                    long fileSize = 0L;
                    try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
                        if (cursor != null && cursor.moveToFirst()) {
                            int nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                            int sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE);
                            if (nameIdx >= 0 && cursor.getString(nameIdx) != null) displayName = cursor.getString(nameIdx);
                            if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) fileSize = cursor.getLong(sizeIdx);
                        }
                    } catch (Exception ignored) {
                    }

                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    try (InputStream is = getContentResolver().openInputStream(uri)) {
                        if (is == null) throw new Exception("Stream unavailable");
                        byte[] chunk = new byte[8192];
                        int read;
                        while ((read = is.read(chunk)) != -1) {
                            buffer.write(chunk, 0, read);
                        }
                    }
                    byte[] rawBytes = buffer.toByteArray();
                    if (fileSize <= 0) fileSize = rawBytes.length;
                    String content = new String(rawBytes, StandardCharsets.UTF_8);
                    if (content.startsWith("\uFEFF")) {
                        content = content.substring(1);
                    }
                    emitFileBridgeCallback("window.onAndroidJsonPicked", new JSONObject()
                        .put("success", true)
                        .put("name", displayName)
                        .put("size", fileSize)
                        .put("content", content));
                    return;
                } catch (Exception e) {
                    emitFileBridgeError("window.onAndroidJsonPicked", e.getMessage());
                    return;
                }
            }
            emitFileBridgeCancelled("window.onAndroidJsonPicked");
        });

    private final ActivityResultLauncher<Intent> createDocumentLauncher =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            byte[] bytes = pendingSaveDocumentBytes;
            String fname = pendingSaveDocumentName;
            pendingSaveDocumentBytes = null;
            pendingSaveDocumentName = null;
            if (result.getResultCode() == RESULT_OK && result.getData() != null && result.getData().getData() != null && bytes != null) {
                Uri uri = result.getData().getData();
                try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                    if (os == null) throw new Exception("Cannot open output stream");
                    os.write(bytes);
                    os.flush();
                    emitFileBridgeCallback("window.onAndroidDocumentSaved", new JSONObject()
                        .put("success", true)
                        .put("displayName", fname != null ? fname : "file"));
                    return;
                } catch (Exception e) {
                    emitFileBridgeError("window.onAndroidDocumentSaved", e.getMessage());
                    return;
                }
            }
            emitFileBridgeCancelled("window.onAndroidDocumentSaved");
        });

    private final ActivityResultLauncher<Intent> speechIntentLauncher =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            voiceListening = false;
            if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (matches != null && !matches.isEmpty()) {
                    emitVoiceEvent("final", matches.get(0), null, 0f);
                    emitVoiceEvent("end", null, null, 0f);
                    return;
                }
            }
            emitVoiceEvent("error", null, "no_match", 0f);
            emitVoiceEvent("end", null, null, 0f);
        });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 0. Prevent any black/white flash and keep full-screen edge-to-edge while ALWAYS keeping top status bar visible
        try {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.parseColor("#050B18")));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                getWindow().setAttributes(lp);
            }
            applySplashImmersiveMode(false);
        } catch (Exception ignored) {
        }

        // 1. Force High Refresh Rate (90Hz / 120Hz / 144Hz) on Android 6.0+
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Display display;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    display = getDisplay();
                } else {
                    display = getWindowManager().getDefaultDisplay();
                }

                if (display != null) {
                    Display.Mode[] modes = display.getSupportedModes();
                    Display.Mode maxMode = null;
                    float maxRefreshRate = 60.0f;

                    for (Display.Mode mode : modes) {
                        if (mode.getRefreshRate() > maxRefreshRate) {
                            maxRefreshRate = mode.getRefreshRate();
                            maxMode = mode;
                        }
                    }

                    if (maxMode != null) {
                        WindowManager.LayoutParams params = getWindow().getAttributes();
                        params.preferredDisplayModeId = maxMode.getModeId();
                        getWindow().setAttributes(params);
                    }
                }
            } catch (Exception ignored) {
            }
        }

        // 2. Hardware Acceleration, WebView Optimization, & Native Voice Bridge
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                webView.setBackgroundColor(Color.parseColor("#050B18"));
                webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

                WebSettings settings = webView.getSettings();
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

                webView.addJavascriptInterface(new JagaSakuVoiceBridge(), "AndroidVoiceBridge");
                webView.addJavascriptInterface(new JagaSakuFileBridge(), "AndroidFileBridge");
            }
        } catch (Exception ignored) {
        }

        try {
            selfUpdaterManager = new SelfUpdaterManager(this);
            selfUpdaterManager.cleanupStaleUpdates();
        } catch (Exception ignored) {
        }

        captureLaunchActionFromIntent(getIntent(), false);
        JagaSakuWidgetProvider.refreshAllWidgets(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureLaunchActionFromIntent(intent, true);
    }

    @Override
    public void onResume() {
        super.onResume();
        JagaSakuWidgetProvider.refreshAllWidgets(this);
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                webView.post(() -> {
                    try {
                        webView.evaluateJavascript(
                            "if(window.JagaSakuDeepLink && typeof window.JagaSakuDeepLink.onAppForegrounded==='function'){window.JagaSakuDeepLink.onAppForegrounded();}",
                            null
                        );
                    } catch (Exception ignored) {
                    }
                });
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onStop() {
        JagaSakuWidgetProvider.refreshAllWidgets(this);
        super.onStop();
    }

    private void captureLaunchActionFromIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!"jagasaku".equalsIgnoreCase(data.getScheme())) return;
        final String rawUri = data.toString();
        pendingLaunchActionUri = rawUri;
        if (dispatchImmediately) {
            dispatchDeepLinkToWebView(rawUri);
        }
    }

    private void dispatchDeepLinkToWebView(String rawUri) {
        if (rawUri == null || rawUri.isEmpty()) return;
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            final WebView webView = getBridge().getWebView();
            final String script = "window.onJagaSakuDeepLink && window.onJagaSakuDeepLink(" + JSONObject.quote(rawUri) + ");";
            webView.post(() -> webView.evaluateJavascript(script, null));
        } catch (Exception ignored) {
        }
    }

    private void emitFileBridgeCallback(String fnName, JSONObject payload) {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            WebView webView = getBridge().getWebView();
            final String script = fnName + " && " + fnName + "(" + payload.toString() + ");";
            webView.post(() -> webView.evaluateJavascript(script, null));
        } catch (Exception ignored) {
        }
    }

    private void emitFileBridgeError(String fnName, String message) {
        try {
            emitFileBridgeCallback(fnName, new JSONObject()
                .put("success", false)
                .put("error", message != null ? message : "Unknown error"));
        } catch (Exception ignored) {
        }
    }

    private void emitFileBridgeCancelled(String fnName) {
        try {
            emitFileBridgeCallback(fnName, new JSONObject().put("cancelled", true));
        } catch (Exception ignored) {
        }
    }

    private byte[] decodePayloadBytes(String data, boolean isBase64) {
        if (data == null) return new byte[0];
        if (isBase64) {
            return Base64.decode(data, Base64.DEFAULT);
        }
        return data.getBytes(StandardCharsets.UTF_8);
    }

    private String sanitizeFilename(String filename) {
        if (filename == null || filename.trim().isEmpty()) return "JagaSaku_Export.txt";
        return filename.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private File writeExportCacheFile(String filename, byte[] bytes) throws Exception {
        File exportsDir = new File(getCacheDir(), "exports");
        if (!exportsDir.exists() && !exportsDir.mkdirs()) {
            throw new Exception("Failed to prepare export cache directory");
        }
        File outFile = new File(exportsDir, sanitizeFilename(filename));
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(bytes);
            fos.flush();
        }
        return outFile;
    }

    private void emitVoiceEvent(String type, String text, String code, float level) {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            WebView webView = getBridge().getWebView();
            JSONObject payload = new JSONObject();
            payload.put("type", type);
            if (text != null) payload.put("text", text);
            if (code != null) payload.put("code", code);
            payload.put("level", level);
            final String script = "window.onAndroidVoiceEvent && window.onAndroidVoiceEvent(" + payload.toString() + ");";
            webView.post(() -> webView.evaluateJavascript(script, null));
        } catch (Exception ignored) {
        }
    }

    private void startNativeSpeechInternal(String langTag) {
        final String lang = (langTag != null && !langTag.isEmpty()) ? langTag : "id-ID";
        runOnUiThread(() -> {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                pendingVoiceLang = lang;
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
                return;
            }

            if (SpeechRecognizer.isRecognitionAvailable(this)) {
                try {
                    if (speechRecognizer != null) {
                        speechRecognizer.destroy();
                        speechRecognizer = null;
                    }
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
                    speechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override
                        public void onReadyForSpeech(Bundle params) {
                            voiceListening = true;
                            emitVoiceEvent("ready", null, null, 0f);
                        }

                        @Override
                        public void onBeginningOfSpeech() {}

                        @Override
                        public void onRmsChanged(float rmsdB) {
                            float normalized = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
                            emitVoiceEvent("rms", null, null, normalized);
                        }

                        @Override
                        public void onBufferReceived(byte[] buffer) {}

                        @Override
                        public void onEndOfSpeech() {
                            emitVoiceEvent("processing", null, null, 0f);
                        }

                        @Override
                        public void onError(int error) {
                            voiceListening = false;
                            String code;
                            switch (error) {
                                case SpeechRecognizer.ERROR_AUDIO:
                                    code = "audio";
                                    break;
                                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                                    code = "permission_denied";
                                    break;
                                case SpeechRecognizer.ERROR_NETWORK:
                                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                                    code = "network";
                                    break;
                                case SpeechRecognizer.ERROR_NO_MATCH:
                                    code = "no_match";
                                    break;
                                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                                    code = "timeout";
                                    break;
                                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                                    code = "busy";
                                    break;
                                default:
                                    code = "speech_error_" + error;
                                    break;
                            }
                            emitVoiceEvent("error", null, code, 0f);
                            emitVoiceEvent("end", null, null, 0f);
                        }

                        @Override
                        public void onResults(Bundle results) {
                            voiceListening = false;
                            ArrayList<String> matches = results != null
                                ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                : null;
                            if (matches != null && !matches.isEmpty()) {
                                emitVoiceEvent("final", matches.get(0), null, 0f);
                            }
                            emitVoiceEvent("end", null, null, 0f);
                        }

                        @Override
                        public void onPartialResults(Bundle partialResults) {
                            ArrayList<String> partial = partialResults != null
                                ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                : null;
                            if (partial != null && !partial.isEmpty()) {
                                emitVoiceEvent("partial", partial.get(0), null, 0f);
                            }
                        }

                        @Override
                        public void onEvent(int eventType, Bundle params) {}
                    });

                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
                    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);

                    speechRecognizer.startListening(intent);
                    voiceListening = true;
                    return;
                } catch (Exception ignored) {
                }
            }

            // Fallback to system Speech Recognizer Activity Intent if direct service unavailable
            try {
                Intent fallbackIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                fallbackIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                fallbackIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                fallbackIntent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Ucapkan transaksi Anda (mis. Makan siang 35 ribu)");
                if (fallbackIntent.resolveActivity(getPackageManager()) != null) {
                    voiceListening = true;
                    emitVoiceEvent("ready", null, null, 0f);
                    speechIntentLauncher.launch(fallbackIntent);
                } else {
                    emitVoiceEvent("error", null, "unavailable", 0f);
                    emitVoiceEvent("end", null, null, 0f);
                }
            } catch (Exception e) {
                emitVoiceEvent("error", null, "unavailable", 0f);
                emitVoiceEvent("end", null, null, 0f);
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RECORD_AUDIO) {
            String lang = pendingVoiceLang;
            pendingVoiceLang = null;
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                startNativeSpeechInternal(lang != null ? lang : "id-ID");
            } else {
                emitVoiceEvent("error", null, "permission_denied", 0f);
                emitVoiceEvent("end", null, null, 0f);
            }
        }
    }

    @Override
    public void onDestroy() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.destroy();
            } catch (Exception ignored) {
            }
            speechRecognizer = null;
        }
        super.onDestroy();
    }

    public class JagaSakuVoiceBridge {
        @JavascriptInterface
        public boolean isSupported() {
            if (SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                return true;
            }
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            return intent.resolveActivity(getPackageManager()) != null;
        }

        @JavascriptInterface
        public boolean hasAudioPermission() {
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void startListening(String langTag) {
            startNativeSpeechInternal(langTag);
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> {
                if (speechRecognizer != null && voiceListening) {
                    try {
                        speechRecognizer.stopListening();
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void cancelListening() {
            runOnUiThread(() -> {
                voiceListening = false;
                if (speechRecognizer != null) {
                    try {
                        speechRecognizer.cancel();
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    public class JagaSakuFileBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public String saveFileToDownloads(String filename, String mimeType, String data, boolean isBase64) {
            try {
                String safeName = sanitizeFilename(filename);
                String safeMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType : "application/octet-stream";
                byte[] bytes = decodePayloadBytes(data, isBase64);

                // Always keep a copy in cache/exports for immediate Open / Share actions
                writeExportCacheFile(safeName, bytes);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, safeMime);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/JagaSaku");
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        throw new Exception("MediaStore insert returned null");
                    }
                    try (OutputStream os = resolver.openOutputStream(uri)) {
                        if (os == null) throw new Exception("Unable to open MediaStore stream");
                        os.write(bytes);
                        os.flush();
                    }
                    values.clear();
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(uri, values, null, null);

                    return new JSONObject()
                        .put("success", true)
                        .put("displayName", safeName)
                        .put("location", "Download/JagaSaku/" + safeName)
                        .toString();
                } else {
                    File targetDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    File appDir = new File(targetDir, "JagaSaku");
                    if (!appDir.exists()) appDir.mkdirs();
                    if (!appDir.canWrite()) {
                        File extAppDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (extAppDir == null) extAppDir = getFilesDir();
                        appDir = new File(extAppDir, "JagaSaku");
                        if (!appDir.exists()) appDir.mkdirs();
                    }
                    File outFile = new File(appDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    return new JSONObject()
                        .put("success", true)
                        .put("displayName", safeName)
                        .put("location", outFile.getAbsolutePath())
                        .toString();
                }
            } catch (Exception e) {
                try {
                    return new JSONObject()
                        .put("success", false)
                        .put("error", e.getMessage() != null ? e.getMessage() : "Save failed")
                        .toString();
                } catch (Exception ignored) {
                    return "{\"success\":false}";
                }
            }
        }

        @JavascriptInterface
        public String shareExportFile(String filename, String mimeType, String data, boolean isBase64, String title) {
            try {
                String safeName = sanitizeFilename(filename);
                String safeMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType : "application/octet-stream";
                byte[] bytes = decodePayloadBytes(data, isBase64);
                File outFile = writeExportCacheFile(safeName, bytes);

                Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(safeMime);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, (title != null && !title.isEmpty()) ? title : "Bagikan " + safeName);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                runOnUiThread(() -> startActivity(chooser));

                return new JSONObject().put("success", true).put("displayName", safeName).toString();
            } catch (Exception e) {
                try {
                    return new JSONObject().put("success", false).put("error", e.getMessage()).toString();
                } catch (Exception ignored) {
                    return "{\"success\":false}";
                }
            }
        }

        @JavascriptInterface
        public String openExportFile(String filename, String mimeType, String data, boolean isBase64) {
            try {
                String safeName = sanitizeFilename(filename);
                String safeMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType : "application/octet-stream";
                byte[] bytes = decodePayloadBytes(data, isBase64);
                File outFile = writeExportCacheFile(safeName, bytes);

                Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );

                runOnUiThread(() -> {
                    try {
                        Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                        viewIntent.setDataAndType(contentUri, safeMime);
                        viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(viewIntent);
                    } catch (Exception noViewer) {
                        try {
                            Intent fallbackShare = new Intent(Intent.ACTION_SEND);
                            fallbackShare.setType(safeMime);
                            fallbackShare.putExtra(Intent.EXTRA_STREAM, contentUri);
                            fallbackShare.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            Intent chooser = Intent.createChooser(fallbackShare, "Buka / Bagikan " + safeName);
                            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(chooser);
                        } catch (Exception ignored) {
                        }
                    }
                });

                return new JSONObject().put("success", true).put("displayName", safeName).toString();
            } catch (Exception e) {
                try {
                    return new JSONObject().put("success", false).put("error", e.getMessage()).toString();
                } catch (Exception ignored) {
                    return "{\"success\":false}";
                }
            }
        }

        @JavascriptInterface
        public void saveFileWithPicker(String filename, String mimeType, String data, boolean isBase64) {
            try {
                String safeName = sanitizeFilename(filename);
                String safeMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType : "application/octet-stream";
                pendingSaveDocumentBytes = decodePayloadBytes(data, isBase64);
                pendingSaveDocumentName = safeName;

                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(safeMime);
                intent.putExtra(Intent.EXTRA_TITLE, safeName);
                runOnUiThread(() -> createDocumentLauncher.launch(intent));
            } catch (Exception e) {
                emitFileBridgeError("window.onAndroidDocumentSaved", e.getMessage());
            }
        }

        @JavascriptInterface
        public String printHtmlDocument(String htmlContent, String jobName) {
            try {
                final String safeJob = (jobName != null && !jobName.trim().isEmpty())
                    ? jobName.trim()
                    : "JagaSaku_Jurnal_Kas";
                final String safeHtml = htmlContent != null ? htmlContent : "<html><body></body></html>";
                runOnUiThread(() -> {
                    try {
                        WebView printWebView = new WebView(MainActivity.this);
                        printWebView.getSettings().setJavaScriptEnabled(false);
                        printWebView.setWebViewClient(new WebViewClient() {
                            @Override
                            public void onPageFinished(WebView view, String url) {
                                try {
                                    PrintManager printManager = (PrintManager) getSystemService(PRINT_SERVICE);
                                    if (printManager != null) {
                                        PrintDocumentAdapter printAdapter = view.createPrintDocumentAdapter(safeJob);
                                        printManager.print(
                                            safeJob,
                                            printAdapter,
                                            new PrintAttributes.Builder()
                                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                                .build()
                                        );
                                    } else {
                                        emitFileBridgeError("window.onAndroidPrintResult", "Print service unavailable");
                                    }
                                } catch (Exception ex) {
                                    emitFileBridgeError("window.onAndroidPrintResult", ex.getMessage());
                                }
                            }
                        });
                        activePrintWebView = printWebView;
                        printWebView.loadDataWithBaseURL(null, safeHtml, "text/html; charset=UTF-8", "UTF-8", null);
                    } catch (Exception uiErr) {
                        emitFileBridgeError("window.onAndroidPrintResult", uiErr.getMessage());
                    }
                });
                return new JSONObject().put("success", true).put("jobName", safeJob).toString();
            } catch (Exception e) {
                try {
                    return new JSONObject().put("success", false).put("error", e.getMessage()).toString();
                } catch (Exception ignored) {
                    return "{\"success\":false}";
                }
            }
        }

        @JavascriptInterface
        public String renderPdfPageToImage(String base64Pdf, int pageIndex, int targetWidth) {
            File tempPdf = null;
            ParcelFileDescriptor pfd = null;
            PdfRenderer renderer = null;
            PdfRenderer.Page page = null;
            try {
                if (base64Pdf == null || base64Pdf.trim().isEmpty()) {
                    throw new Exception("Empty PDF payload");
                }
                String cleanB64 = base64Pdf;
                int commaIdx = cleanB64.indexOf(',');
                if (commaIdx >= 0 && cleanB64.substring(0, commaIdx).contains("base64")) {
                    cleanB64 = cleanB64.substring(commaIdx + 1);
                }
                byte[] pdfBytes = Base64.decode(cleanB64, Base64.DEFAULT);
                File cacheSub = new File(getCacheDir(), "pdf_scan");
                if (!cacheSub.exists()) cacheSub.mkdirs();
                tempPdf = new File(cacheSub, "scan_" + System.currentTimeMillis() + ".pdf");
                try (FileOutputStream fos = new FileOutputStream(tempPdf)) {
                    fos.write(pdfBytes);
                    fos.flush();
                }
                pfd = ParcelFileDescriptor.open(tempPdf, ParcelFileDescriptor.MODE_READ_ONLY);
                renderer = new PdfRenderer(pfd);
                int totalPages = renderer.getPageCount();
                if (totalPages <= 0) {
                    throw new Exception("PDF has no pages");
                }
                int safeIdx = Math.max(0, Math.min(totalPages - 1, pageIndex));
                page = renderer.openPage(safeIdx);

                int srcW = Math.max(1, page.getWidth());
                int srcH = Math.max(1, page.getHeight());
                int desiredW = targetWidth > 300 ? Math.min(2000, targetWidth) : 1550;
                double scale = (double) desiredW / (double) srcW;
                int outW = Math.max(200, (int) Math.round(srcW * scale));
                int outH = Math.max(200, (int) Math.round(srcH * scale));
                if (outH > 3200) {
                    double clamp = 3200.0 / outH;
                    outW = Math.max(200, (int) Math.round(outW * clamp));
                    outH = 3200;
                }

                Bitmap bitmap = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bitmap);
                canvas.drawColor(Color.WHITE);
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT);

                ByteArrayOutputStream pngOut = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.PNG, 95, pngOut);
                bitmap.recycle();
                String pngB64 = Base64.encodeToString(pngOut.toByteArray(), Base64.NO_WRAP);

                return new JSONObject()
                    .put("success", true)
                    .put("pageCount", totalPages)
                    .put("pageIndex", safeIdx)
                    .put("width", outW)
                    .put("height", outH)
                    .put("imageData", "data:image/png;base64," + pngB64)
                    .toString();
            } catch (Exception e) {
                try {
                    return new JSONObject()
                        .put("success", false)
                        .put("error", e.getMessage() != null ? e.getMessage() : "PDF render failed")
                        .toString();
                } catch (Exception ignored) {
                    return "{\"success\":false}";
                }
            } finally {
                try { if (page != null) page.close(); } catch (Exception ignored) {}
                try { if (renderer != null) renderer.close(); } catch (Exception ignored) {}
                try { if (pfd != null) pfd.close(); } catch (Exception ignored) {}
                try { if (tempPdf != null && tempPdf.exists()) tempPdf.delete(); } catch (Exception ignored) {}
            }
        }

        @JavascriptInterface
        public void openJsonFilePicker() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                        "application/json",
                        "text/plain",
                        "application/octet-stream"
                    });
                    jsonPickerLauncher.launch(intent);
                } catch (Exception e) {
                    emitFileBridgeError("window.onAndroidJsonPicked", e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void setImmersiveSplash(boolean immersive) {
            runOnUiThread(() -> applySplashImmersiveMode(immersive));
        }

        @JavascriptInterface
        public boolean sharePlainText(String title, String text) {
            if (text == null || text.trim().isEmpty()) {
                return false;
            }
            final String safeTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "JagaSaku";
            final String safeText = text;
            runOnUiThread(() -> {
                try {
                    android.content.Intent sendIntent = new android.content.Intent(android.content.Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(android.content.Intent.EXTRA_SUBJECT, safeTitle);
                    sendIntent.putExtra(android.content.Intent.EXTRA_TEXT, safeText);
                    android.content.Intent chooser = android.content.Intent.createChooser(sendIntent, safeTitle);
                    chooser.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(chooser);
                } catch (Exception ignored) {
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            if (url == null) {
                return false;
            }
            final String trimmed = url.trim();
            final String lower = trimmed.toLowerCase(java.util.Locale.US);
            if (!(lower.startsWith("https://") || lower.startsWith("http://") || lower.startsWith("market://") || lower.startsWith("mailto:"))) {
                return false;
            }
            runOnUiThread(() -> {
                try {
                    android.content.Intent viewIntent = new android.content.Intent(
                        android.content.Intent.ACTION_VIEW,
                        android.net.Uri.parse(trimmed)
                    );
                    viewIntent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(viewIntent);
                } catch (android.content.ActivityNotFoundException e) {
                    if (lower.startsWith("market://details?id=")) {
                        try {
                            String pkgQuery = trimmed.substring("market://details?id=".length());
                            android.content.Intent webIntent = new android.content.Intent(
                                android.content.Intent.ACTION_VIEW,
                                android.net.Uri.parse("https://play.google.com/store/apps/details?id=" + pkgQuery)
                            );
                            webIntent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(webIntent);
                        } catch (Exception ignored) {
                        }
                    }
                } catch (Exception ignored) {
                }
            });
            return true;
        }

        @JavascriptInterface
        public String getNativeAppInfo() {
            try {
                if (selfUpdaterManager == null) {
                    selfUpdaterManager = new SelfUpdaterManager(MainActivity.this);
                }
                return selfUpdaterManager.getAppVersionInfo().toString();
            } catch (Exception e) {
                return "{\"selfUpdaterEnabled\":false,\"flavor\":\"unknown\"}";
            }
        }

        private SelfUpdaterManager.Callback createUpdateBridgeCallback() {
            return new SelfUpdaterManager.Callback() {
                @Override
                public void onProgress(JSONObject payload) {
                    emitFileBridgeCallback("window.onAndroidUpdateEvent", payload);
                }

                @Override
                public void onReady(JSONObject payload) {
                    emitFileBridgeCallback("window.onAndroidUpdateEvent", payload);
                }

                @Override
                public void onError(String message) {
                    try {
                        JSONObject err = new JSONObject();
                        err.put("type", "error");
                        err.put("error", message != null ? message : "Gagal memproses pembaruan.");
                        emitFileBridgeCallback("window.onAndroidUpdateEvent", err);
                    } catch (Exception ignored) {
                    }
                }
            };
        }

        @JavascriptInterface
        public boolean startSelfUpdateDownload(String apkUrl, String expectedSha256, long expectedVersionCode) {
            try {
                if (selfUpdaterManager == null) {
                    selfUpdaterManager = new SelfUpdaterManager(MainActivity.this);
                }
                selfUpdaterManager.downloadAndVerifyUpdate(apkUrl, expectedSha256, expectedVersionCode, createUpdateBridgeCallback());
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void cancelSelfUpdateDownload() {
            try {
                if (selfUpdaterManager != null) {
                    selfUpdaterManager.cancelDownload();
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean openInstallPermissionSettings() {
            try {
                if (selfUpdaterManager == null) {
                    selfUpdaterManager = new SelfUpdaterManager(MainActivity.this);
                }
                return selfUpdaterManager.openUnknownSourcesSettings();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String installDownloadedUpdate() {
            try {
                if (selfUpdaterManager == null) {
                    selfUpdaterManager = new SelfUpdaterManager(MainActivity.this);
                }
                return selfUpdaterManager.installVerifiedUpdate(createUpdateBridgeCallback()).toString();
            } catch (Exception e) {
                return "{\"started\":false,\"error\":\"Gagal memulai installer.\"}";
            }
        }

        @JavascriptInterface
        public boolean syncWidgetSnapshot(String jsonPayload) {
            try {
                JagaSakuWidgetProvider.saveSnapshot(MainActivity.this, jsonPayload);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String consumePendingLaunchAction() {
            String uri = pendingLaunchActionUri != null ? pendingLaunchActionUri : "";
            pendingLaunchActionUri = "";
            return uri;
        }

        @JavascriptInterface
        public String consumePendingWidgetTransactions() {
            try {
                return JagaSakuWidgetProvider.consumePendingTransactions(MainActivity.this);
            } catch (Exception e) {
                return "[]";
            }
        }
    }

    private void applySplashImmersiveMode(boolean immersive) {
        try {
            WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                getWindow().setStatusBarColor(Color.TRANSPARENT);
                getWindow().setNavigationBarColor(Color.parseColor("#050B18"));
            }
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            if (controller != null) {
                controller.setAppearanceLightStatusBars(false);
                controller.setAppearanceLightNavigationBars(false);
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        } catch (Exception ignored) {
        }
    }
}
