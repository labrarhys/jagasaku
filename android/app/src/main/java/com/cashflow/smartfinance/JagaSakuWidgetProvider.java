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

import org.json.JSONObject;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Currency;
import java.util.Date;
import java.util.Locale;

public class JagaSakuWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "jagasaku_widget_prefs";
    public static final String KEY_SNAPSHOT_JSON = "widget_snapshot_json";
    public static final String DEEP_LINK_EXPENSE = "jagasaku://action/add-expense?source=widget";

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

    public static void saveSnapshot(Context context, String jsonPayload) {
        if (context == null || TextUtils.isEmpty(jsonPayload)) {
            return;
        }
        try {
            JSONObject validated = new JSONObject(jsonPayload);
            SharedPreferences prefs = context.getApplicationContext()
                    .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_SNAPSHOT_JSON, validated.toString()).apply();
            refreshAllWidgets(context);
        } catch (Exception ignored) {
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

        SharedPreferences prefs = context.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(KEY_SNAPSHOT_JSON, null);

        boolean isEn = Locale.getDefault().getLanguage().startsWith("en");
        String balanceText = formatCurrencyFallback(0.0, "IDR", "id-ID", 0);
        String budgetValueText = context.getString(R.string.widget_budget_unset);
        String budgetSubText = context.getString(R.string.widget_budget_sub_default);
        int budgetColor = Color.parseColor("#CBD5E1");
        String footerSyncText = context.getString(R.string.widget_footer_local);

        String labelBalance = context.getString(R.string.widget_label_balance);
        String labelBudget = context.getString(R.string.widget_label_budget);
        String pillText = context.getString(R.string.widget_btn_quick_expense);
        String footerCta = context.getString(R.string.widget_footer_cta);

        if (!TextUtils.isEmpty(rawJson)) {
            try {
                JSONObject data = new JSONObject(rawJson);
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
                labelBudget = isEn ? "BUDGET LEFT" : "SISA ANGGARAN";
                pillText = isEn ? "+ Expense" : "+ Catat";
                footerCta = isEn ? "Add Expense →" : "Catat Pengeluaran →";

                boolean hasBudgets = data.optBoolean("hasBudgets", false);
                double totalLimit = data.optDouble("totalBudgetLimit", 0.0);
                double totalSpent = data.optDouble("totalBudgetSpent", 0.0);
                String snapMonth = data.optString("monthKey", "");
                String currentMonth = new SimpleDateFormat("yyyy-MM", Locale.US).format(new Date());

                if (hasBudgets && totalLimit > 0) {
                    boolean sameMonth = TextUtils.isEmpty(snapMonth) || currentMonth.equals(snapMonth);
                    double effectiveSpent = sameMonth ? totalSpent : 0.0;
                    double remaining = totalLimit - effectiveSpent;
                    long pct = Math.round((effectiveSpent / totalLimit) * 100.0);

                    if (sameMonth && data.has("remainingBudgetText") && !TextUtils.isEmpty(data.optString("remainingBudgetText"))) {
                        budgetValueText = data.optString("remainingBudgetText");
                    } else {
                        budgetValueText = formatCurrencyFallback(remaining, currencyCode, currencyLocale, fractionDigits);
                    }

                    if (remaining < 0) {
                        budgetColor = Color.parseColor("#FCA5A5");
                        budgetSubText = isEn ? "Over monthly limit" : "Melebihi batas bulan ini";
                    } else if (pct >= 80) {
                        budgetColor = Color.parseColor("#FBBF24");
                        budgetSubText = isEn ? (pct + "% used this month") : (pct + "% terpakai bulan ini");
                    } else {
                        budgetColor = Color.parseColor("#34D399");
                        budgetSubText = isEn ? (pct + "% used this month") : (pct + "% terpakai bulan ini");
                    }
                } else {
                    budgetValueText = isEn ? "Not set" : "Belum diatur";
                    budgetSubText = isEn ? "This month" : "Bulan ini";
                    budgetColor = Color.parseColor("#CBD5E1");
                }

                long updatedAt = data.optLong("updatedAt", 0L);
                if (updatedAt > 0L) {
                    String timeStr = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(updatedAt));
                    footerSyncText = (isEn ? "Local data · " : "Data lokal · ") + timeStr;
                } else {
                    footerSyncText = isEn ? "Local data" : "Data lokal";
                }
            } catch (Exception ignored) {
            }
        }

        views.setTextViewText(R.id.widget_label_balance, labelBalance);
        views.setTextViewText(R.id.widget_value_balance, balanceText);
        views.setTextViewText(R.id.widget_label_budget, labelBudget);
        views.setTextViewText(R.id.widget_value_budget, budgetValueText);
        views.setTextViewText(R.id.widget_sub_budget, budgetSubText);
        views.setTextColor(R.id.widget_value_budget, budgetColor);
        views.setTextViewText(R.id.widget_quick_add_pill, pillText);
        views.setTextViewText(R.id.widget_footer_sync, footerSyncText);
        views.setTextViewText(R.id.widget_footer_cta, footerCta);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setAction(Intent.ACTION_VIEW);
        launchIntent.setData(Uri.parse(DEEP_LINK_EXPENSE));
        launchIntent.setPackage(context.getPackageName());
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                1001 + appWidgetId,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        return views;
    }

    private static String formatCurrencyFallback(double amount, String currencyCode, String localeTag, int fractionDigits) {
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
