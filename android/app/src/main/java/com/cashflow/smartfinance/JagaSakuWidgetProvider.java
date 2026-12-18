package com.cashflow.smartfinance;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.text.TextUtils;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Currency;
import java.util.Date;
import java.util.Locale;

public class JagaSakuWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "jagasaku_widget_prefs";
    public static final String KEY_SNAPSHOT_JSON = "widget_snapshot_json";
    public static final String KEY_PENDING_TXS_JSON = "widget_pending_txs_json";
    public static final String DEEP_LINK_EXPENSE = "jagasaku://action/add-expense?source=widget";
    public static final String DEEP_LINK_SCAN = "jagasaku://action/scan-struk?source=widget";
    public static final String DEEP_LINK_HEALTH = "jagasaku://action/health-report?source=widget";

    private static final Object LOCK = new Object();

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (context == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || Intent.ACTION_DATE_CHANGED.equals(action)) {
            refreshAllWidgets(context);
        }
    }

    public static JSONObject getSnapshotObject(Context context) {
        if (context == null) return new JSONObject();
        synchronized (LOCK) {
            try {
                SharedPreferences prefs = context.getApplicationContext()
                        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String raw = prefs.getString(KEY_SNAPSHOT_JSON, null);
                if (!TextUtils.isEmpty(raw)) {
                    return new JSONObject(raw);
                }
            } catch (Exception ignored) {
            }
            return new JSONObject();
        }
    }

    public static void saveSnapshot(Context context, String jsonPayload) {
        if (context == null || TextUtils.isEmpty(jsonPayload)) {
            return;
        }
        synchronized (LOCK) {
            try {
                JSONObject validated = new JSONObject(jsonPayload);
                SharedPreferences prefs = context.getApplicationContext()
                        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

                // Never clobber unconsumed widget quick-transactions that haven't been drained by JS yet
                String pendingRaw = prefs.getString(KEY_PENDING_TXS_JSON, "[]");
                if (!TextUtils.isEmpty(pendingRaw) && !"[]".equals(pendingRaw)) {
                    try {
                        JSONArray queue = new JSONArray(pendingRaw);
                        if (queue.length() > 0) {
                            double balanceDelta = 0.0;
                            double budgetSpentDelta = 0.0;
                            String currentMonth = new SimpleDateFormat("yyyy-MM", Locale.US).format(new Date());
                            String snapMonth = validated.optString("monthKey", currentMonth);
                            boolean hasBudgets = validated.optBoolean("hasBudgets", false);
                            double totalLimit = validated.optDouble("totalBudgetLimit", 0.0);
                            JSONArray budgetCats = validated.optJSONArray("budgetCategories");

                            for (int i = 0; i < queue.length(); i++) {
                                JSONObject tx = queue.optJSONObject(i);
                                if (tx == null) continue;
                                double amt = tx.optDouble("amount", 0.0);
                                if (amt <= 0) continue;
                                String txType = tx.optString("type", "expense");
                                if ("income".equalsIgnoreCase(txType)) {
                                    balanceDelta += amt;
                                } else {
                                    balanceDelta -= amt;
                                    String txDate = tx.optString("date", "");
                                    if (hasBudgets && totalLimit > 0 && txDate.startsWith(snapMonth)) {
                                        boolean matchesBudget = true;
                                        if (budgetCats != null && budgetCats.length() > 0) {
                                            matchesBudget = false;
                                            String catLower = tx.optString("category", "").trim().toLowerCase(Locale.US);
                                            for (int j = 0; j < budgetCats.length(); j++) {
                                                if (catLower.equals(budgetCats.optString(j, "").trim().toLowerCase(Locale.US))) {
                                                    matchesBudget = true;
                                                    break;
                                                }
                                            }
                                        }
                                        if (matchesBudget) {
                                            budgetSpentDelta += amt;
                                        }
                                    }
                                }
                            }

                            String currencyCode = validated.optString("currencyCode", "IDR");
                            String currencyLocale = validated.optString("currencyLocale", "id-ID");
                            int fractionDigits = validated.optInt("fractionDigits", 0);

                            if (balanceDelta != 0.0) {
                                double adjustedBalance = validated.optDouble("totalBalance", 0.0) + balanceDelta;
                                validated.put("totalBalance", adjustedBalance);
                                validated.put("totalBalanceText", formatCurrencyFallback(adjustedBalance, currencyCode, currencyLocale, fractionDigits));
                            }
                            if (budgetSpentDelta > 0.0 && hasBudgets && totalLimit > 0) {
                                double nextSpent = validated.optDouble("totalBudgetSpent", 0.0) + budgetSpentDelta;
                                double nextRem = totalLimit - nextSpent;
                                validated.put("totalBudgetSpent", nextSpent);
                                validated.put("remainingBudget", nextRem);
                                validated.put("remainingBudgetText", formatCurrencyFallback(nextRem, currencyCode, currencyLocale, fractionDigits));
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }

                prefs.edit().putString(KEY_SNAPSHOT_JSON, validated.toString()).apply();
            } catch (Exception ignored) {
            }
        }
        refreshAllWidgets(context);
    }

    public static boolean recordPendingTransaction(
            Context context,
            String type,
            double amount,
            String category,
            String note,
            String walletId,
            String recurringRuleId
    ) {
        if (context == null || amount <= 0) {
            return false;
        }
        final String safeType = "income".equalsIgnoreCase(type) ? "income" : "expense";
        final String safeCat = !TextUtils.isEmpty(category)
                ? category.trim()
                : ("income".equals(safeType) ? "Pemasukan" : "Pengeluaran");
        final String safeNote = note != null ? note.trim() : "";
        final long nowMs = System.currentTimeMillis();
        final String dateStr = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(nowMs));
        final String monthKey = new SimpleDateFormat("yyyy-MM", Locale.US).format(new Date(nowMs));
        final String isoNow = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).format(new Date(nowMs));

        synchronized (LOCK) {
            try {
                SharedPreferences prefs = context.getApplicationContext()
                        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

                JSONObject snap = getSnapshotObject(context);
                String resolvedWalletId = walletId;
                if (TextUtils.isEmpty(resolvedWalletId)) {
                    JSONArray wallets = snap.optJSONArray("wallets");
                    if (wallets != null && wallets.length() > 0) {
                        for (int i = 0; i < wallets.length(); i++) {
                            JSONObject w = wallets.optJSONObject(i);
                            if (w != null && w.optBoolean("isDefault", false)) {
                                resolvedWalletId = w.optString("id", "w_default");
                                break;
                            }
                        }
                        if (TextUtils.isEmpty(resolvedWalletId)) {
                            JSONObject first = wallets.optJSONObject(0);
                            if (first != null) resolvedWalletId = first.optString("id", "w_default");
                        }
                    }
                }
                if (TextUtils.isEmpty(resolvedWalletId)) {
                    resolvedWalletId = "w_default";
                }

                JSONObject tx = new JSONObject();
                tx.put("id", "wtx_" + nowMs + "_" + (int) (Math.random() * 9000 + 1000));
                tx.put("type", safeType);
                tx.put("amount", amount);
                tx.put("category", safeCat);
                tx.put("note", safeNote);
                tx.put("date", dateStr);
                tx.put("walletId", resolvedWalletId);
                tx.put("source", "widget");
                tx.put("createdAt", isoNow);
                if (!TextUtils.isEmpty(recurringRuleId)) {
                    tx.put("recurringRuleId", recurringRuleId);
                }

                String pendingRaw = prefs.getString(KEY_PENDING_TXS_JSON, "[]");
                JSONArray queue;
                try {
                    queue = new JSONArray(pendingRaw);
                } catch (Exception e) {
                    queue = new JSONArray();
                }
                queue.put(tx);

                // Immediately reflect transaction on cached widget snapshot
                String currencyCode = snap.optString("currencyCode", "IDR");
                String currencyLocale = snap.optString("currencyLocale", "id-ID");
                int fractionDigits = snap.optInt("fractionDigits", 0);

                double nextBalance = snap.optDouble("totalBalance", 0.0)
                        + ("income".equals(safeType) ? amount : -amount);
                snap.put("totalBalance", nextBalance);
                snap.put("totalBalanceText", formatCurrencyFallback(nextBalance, currencyCode, currencyLocale, fractionDigits));

                boolean hasBudgets = snap.optBoolean("hasBudgets", false);
                double totalLimit = snap.optDouble("totalBudgetLimit", 0.0);
                if ("expense".equals(safeType) && hasBudgets && totalLimit > 0) {
                    String prevMonth = snap.optString("monthKey", monthKey);
                    double prevSpent = monthKey.equals(prevMonth) ? snap.optDouble("totalBudgetSpent", 0.0) : 0.0;
                    boolean matchesBudget = true;
                    JSONArray budgetCats = snap.optJSONArray("budgetCategories");
                    if (budgetCats != null && budgetCats.length() > 0) {
                        matchesBudget = false;
                        String targetLower = safeCat.toLowerCase(Locale.US);
                        for (int i = 0; i < budgetCats.length(); i++) {
                            if (targetLower.equals(budgetCats.optString(i, "").toLowerCase(Locale.US))) {
                                matchesBudget = true;
                                break;
                            }
                        }
                    }
                    double nextSpent = matchesBudget ? (prevSpent + amount) : prevSpent;
                    double nextRem = totalLimit - nextSpent;
                    snap.put("monthKey", monthKey);
                    snap.put("totalBudgetSpent", nextSpent);
                    snap.put("remainingBudget", nextRem);
                    snap.put("remainingBudgetText", formatCurrencyFallback(nextRem, currencyCode, currencyLocale, fractionDigits));
                }
                snap.put("updatedAt", nowMs);

                prefs.edit()
                        .putString(KEY_PENDING_TXS_JSON, queue.toString())
                        .putString(KEY_SNAPSHOT_JSON, snap.toString())
                        .apply();
            } catch (Exception e) {
                return false;
            }
        }
        refreshAllWidgets(context);
        return true;
    }

    public static String consumePendingTransactions(Context context) {
        if (context == null) return "[]";
        synchronized (LOCK) {
            try {
                SharedPreferences prefs = context.getApplicationContext()
                        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String raw = prefs.getString(KEY_PENDING_TXS_JSON, "[]");
                if (!TextUtils.isEmpty(raw) && !"[]".equals(raw)) {
                    prefs.edit().remove(KEY_PENDING_TXS_JSON).apply();
                    return raw;
                }
            } catch (Exception ignored) {
            }
            return "[]";
        }
    }

    public static void refreshAllWidgets(Context context) {
        if (context == null) {
            return;
        }
        try {
            Context appCtx = context.getApplicationContext();
            AppWidgetManager manager = AppWidgetManager.getInstance(appCtx);
            if (manager == null) {
                return;
            }
            ComponentName provider = new ComponentName(appCtx, JagaSakuWidgetProvider.class);
            int[] appWidgetIds = manager.getAppWidgetIds(provider);
            if (appWidgetIds != null && appWidgetIds.length > 0) {
                updateWidgets(appCtx, manager, appWidgetIds);
            }
        } catch (Exception ignored) {
        }
    }

    private static void updateWidgets(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null || appWidgetManager == null || appWidgetIds == null || appWidgetIds.length == 0) {
            return;
        }
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = buildRemoteViews(context, appWidgetId);
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }

    private static RemoteViews buildRemoteViews(Context context, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_jagasaku_quick);

        JSONObject data = getSnapshotObject(context);
        boolean hasData = data.length() > 0;

        boolean isEn = Locale.getDefault().getLanguage().startsWith("en");
        String balanceText = formatCurrencyFallback(0.0, "IDR", "id-ID", 0);
        String healthValueText = "—";
        String healthMaxText = "";
        String healthStatusText = context.getString(R.string.widget_health_empty);
        int healthColor = Color.parseColor("#94A3B8");
        String footerSyncText = context.getString(R.string.widget_footer_local);

        String labelBalance = context.getString(R.string.widget_label_balance);
        String labelHealth = context.getString(R.string.widget_label_health);
        String txtExpense = context.getString(R.string.widget_action_expense);
        String txtIncome = context.getString(R.string.widget_action_income);
        String txtHabits = context.getString(R.string.widget_action_habits);
        String txtScan = context.getString(R.string.widget_action_scan);

        if (hasData) {
            try {
                String lang = data.optString("language", isEn ? "en" : "id");
                isEn = "en".equalsIgnoreCase(lang);

                String currencyCode = data.optString("currencyCode", "IDR");
                String currencyLocale = data.optString("currencyLocale", "id-ID");
                int fractionDigits = data.optInt("fractionDigits", 0);

                String preBalanceText = data.optString("totalBalanceText", "");
                if (!TextUtils.isEmpty(preBalanceText)) {
                    balanceText = preBalanceText;
                } else {
                    balanceText = formatCurrencyFallback(
                            data.optDouble("totalBalance", 0.0),
                            currencyCode,
                            currencyLocale,
                            fractionDigits
                    );
                }

                labelBalance = isEn ? "TOTAL BALANCE" : "TOTAL SALDO";
                labelHealth = isEn ? "HEALTH SCORE" : "SKOR KESEHATAN";
                txtExpense = isEn ? "Expense" : "Keluar";
                txtIncome = isEn ? "Income" : "Masuk";
                txtHabits = isEn ? "Habits" : "Kebiasaan";
                txtScan = "Scan OCR";

                boolean healthHasData = data.optBoolean("healthHasData", false);
                if (healthHasData) {
                    int score = data.optInt("healthScore", 0);
                    healthValueText = String.valueOf(score);
                    healthMaxText = "/100";
                    String tone = data.optString("healthTone", "");
                    String labelFromSnap = data.optString("healthLabel", "");
                    if (!TextUtils.isEmpty(labelFromSnap)) {
                        healthStatusText = labelFromSnap;
                    } else if (score >= 80) {
                        healthStatusText = isEn ? "Prime" : "Prima";
                    } else if (score >= 60) {
                        healthStatusText = isEn ? "Healthy" : "Sehat";
                    } else if (score >= 40) {
                        healthStatusText = isEn ? "Fair" : "Cukup";
                    } else if (score >= 15) {
                        healthStatusText = isEn ? "Caution" : "Waspada";
                    } else {
                        healthStatusText = isEn ? "Critical" : "Kritis";
                    }

                    if ("prime".equals(tone) || (TextUtils.isEmpty(tone) && score >= 80)) {
                        healthColor = Color.parseColor("#34D399");
                    } else if ("healthy".equals(tone) || (TextUtils.isEmpty(tone) && score >= 60)) {
                        healthColor = Color.parseColor("#38BDF8");
                    } else if ("fair".equals(tone) || (TextUtils.isEmpty(tone) && score >= 40)) {
                        healthColor = Color.parseColor("#A5B4FC");
                    } else if ("caution".equals(tone) || (TextUtils.isEmpty(tone) && score >= 15)) {
                        healthColor = Color.parseColor("#FBBF24");
                    } else {
                        healthColor = Color.parseColor("#FB7185");
                    }
                } else {
                    healthValueText = "—";
                    healthMaxText = "";
                    healthStatusText = isEn ? "No data" : "Belum ada";
                    healthColor = Color.parseColor("#94A3B8");
                }

                long updatedAt = data.optLong("updatedAt", 0L);
                if (updatedAt > 0L) {
                    String timeStr = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(updatedAt));
                    footerSyncText = (isEn ? "Local · " : "Lokal · ") + timeStr;
                } else {
                    footerSyncText = isEn ? "Local data" : "Data lokal";
                }
            } catch (Exception ignored) {
            }
        }

        views.setTextViewText(R.id.widget_label_balance, labelBalance);
        views.setTextViewText(R.id.widget_value_balance, balanceText);
        views.setTextViewText(R.id.widget_label_health, labelHealth);
        views.setTextViewText(R.id.widget_value_health, healthValueText);
        views.setTextViewText(R.id.widget_health_max, healthMaxText);
        views.setTextViewText(R.id.widget_status_health, healthStatusText);
        views.setTextColor(R.id.widget_value_health, healthColor);
        views.setTextColor(R.id.widget_status_health, healthColor);
        views.setTextViewText(R.id.widget_footer_sync, footerSyncText);
        views.setTextViewText(R.id.widget_txt_expense, txtExpense);
        views.setTextViewText(R.id.widget_txt_income, txtIncome);
        views.setTextViewText(R.id.widget_txt_habits, txtHabits);
        views.setTextViewText(R.id.widget_txt_scan, txtScan);

        // Header/metrics tap opens JagaSaku home cleanly
        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setAction(Intent.ACTION_MAIN);
        openAppIntent.addCategory(Intent.CATEGORY_LAUNCHER);
        openAppIntent.setPackage(context.getPackageName());
        openAppIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(
                R.id.widget_header_area,
                PendingIntent.getActivity(context, 1000 + appWidgetId, openAppIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
        );

        // Health Score card tap opens Financial Health Report directly
        Intent healthIntent = new Intent(context, MainActivity.class);
        healthIntent.setAction(Intent.ACTION_VIEW);
        healthIntent.setData(Uri.parse(DEEP_LINK_HEALTH));
        healthIntent.setPackage(context.getPackageName());
        healthIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(
                R.id.widget_health_area,
                PendingIntent.getActivity(context, 6000 + appWidgetId, healthIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
        );

        // 1. Expense (Floating Quick Overlay — zero app boot!)
        views.setOnClickPendingIntent(
                R.id.widget_btn_expense,
                createQuickOverlayPendingIntent(context, QuickWidgetActionActivity.MODE_EXPENSE, 2000 + appWidgetId)
        );

        // 2. Income (Floating Quick Overlay — zero app boot!)
        views.setOnClickPendingIntent(
                R.id.widget_btn_income,
                createQuickOverlayPendingIntent(context, QuickWidgetActionActivity.MODE_INCOME, 3000 + appWidgetId)
        );

        // 3. Habits 1-Tap (Floating Quick Overlay — zero app boot!)
        views.setOnClickPendingIntent(
                R.id.widget_btn_habits,
                createQuickOverlayPendingIntent(context, QuickWidgetActionActivity.MODE_HABITS, 4000 + appWidgetId)
        );

        // 4. Scan Struk OCR (Deep Link directly into Scan Struk OCR tab)
        Intent scanIntent = new Intent(context, MainActivity.class);
        scanIntent.setAction(Intent.ACTION_VIEW);
        scanIntent.setData(Uri.parse(DEEP_LINK_SCAN));
        scanIntent.setPackage(context.getPackageName());
        scanIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(
                R.id.widget_btn_scan,
                PendingIntent.getActivity(context, 5000 + appWidgetId, scanIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
        );

        return views;
    }

    private static PendingIntent createQuickOverlayPendingIntent(Context context, String mode, int requestCode) {
        Intent intent = new Intent(context, QuickWidgetActionActivity.class);
        intent.setAction("com.cashflow.smartfinance.QUICK_" + mode.toUpperCase(Locale.US));
        intent.putExtra(QuickWidgetActionActivity.EXTRA_MODE, mode);
        intent.setPackage(context.getPackageName());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    public static String formatCurrencyFallback(double amount, String currencyCode, String localeTag, int fractionDigits) {
        try {
            Locale locale = !TextUtils.isEmpty(localeTag)
                    ? Locale.forLanguageTag(localeTag)
                    : new Locale("id", "ID");
            NumberFormat nf = NumberFormat.getCurrencyInstance(locale);
            if (!TextUtils.isEmpty(currencyCode)) {
                nf.setCurrency(Currency.getInstance(currencyCode));
            }
            int fd = Math.max(0, Math.min(2, fractionDigits));
            nf.setMinimumFractionDigits(fd);
            nf.setMaximumFractionDigits(fd);
            return nf.format(amount);
        } catch (Exception e) {
            long rounded = Math.round(amount);
            return (rounded < 0 ? "-Rp " : "Rp ") + String.format(Locale.GERMANY, "%,d", Math.abs(rounded));
        }
    }
}
