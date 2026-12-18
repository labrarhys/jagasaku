package com.cashflow.smartfinance;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Lightweight transparent floating overlay launched directly from the Home Screen Widget.
 * Allows instant Expense, Income, and 1-Tap Habit recording without booting the full WebView app.
 */
public class QuickWidgetActionActivity extends AppCompatActivity {

    public static final String EXTRA_MODE = "quick_mode";
    public static final String MODE_EXPENSE = "expense";
    public static final String MODE_INCOME = "income";
    public static final String MODE_HABITS = "habits";

    private String currentMode = MODE_EXPENSE;
    private boolean isEn = false;
    private String currencyCode = "IDR";
    private String currencySymbol = "Rp";
    private String currencyLocale = "id-ID";
    private int fractionDigits = 0;

    private String selectedCategory = "";
    private String selectedWalletId = "w_default";
    private JSONObject snapshotData;

    private TextView titleView;
    private TextView subtitleView;
    private LinearLayout typeSwitcher;
    private TextView tabExpense;
    private TextView tabIncome;
    private LinearLayout txContainer;
    private LinearLayout habitsContainer;
    private EditText amountInput;
    private EditText noteInput;
    private TextView saveBtn;
    private LinearLayout categoryRow;
    private LinearLayout walletSection;
    private LinearLayout walletRow;
    private boolean formattingAmount = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setSoftInputMode(
                WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
                        | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        );
        setContentView(R.layout.activity_quick_widget_action);

        View backdrop = findViewById(R.id.quick_overlay_backdrop);
        if (backdrop != null) {
            ViewCompat.setOnApplyWindowInsetsListener(backdrop, (v, insets) -> {
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                int topPad = bars.top + dp(12);
                int bottomPad = Math.max(ime.bottom, bars.bottom) + dp(12);
                v.setPadding(dp(14), topPad, dp(14), bottomPad);
                return insets;
            });
            ViewCompat.requestApplyInsets(backdrop);
        }

        snapshotData = JagaSakuWidgetProvider.getSnapshotObject(this);
        String lang = snapshotData.optString("language", Locale.getDefault().getLanguage());
        isEn = "en".equalsIgnoreCase(lang);
        currencyCode = snapshotData.optString("currencyCode", "IDR");
        currencySymbol = snapshotData.optString("currencySymbol", "Rp");
        currencyLocale = snapshotData.optString("currencyLocale", "id-ID");
        fractionDigits = snapshotData.optInt("fractionDigits", 0);

        String requestedMode = getIntent() != null ? getIntent().getStringExtra(EXTRA_MODE) : MODE_EXPENSE;
        if (MODE_INCOME.equalsIgnoreCase(requestedMode)) {
            currentMode = MODE_INCOME;
        } else if (MODE_HABITS.equalsIgnoreCase(requestedMode)) {
            currentMode = MODE_HABITS;
        } else {
            currentMode = MODE_EXPENSE;
        }

        bindViews();
        applyModeUI();
    }

    private void bindViews() {
        View backdrop = findViewById(R.id.quick_overlay_backdrop);
        View closeBtn = findViewById(R.id.quick_close_btn);
        titleView = findViewById(R.id.quick_title);
        subtitleView = findViewById(R.id.quick_subtitle);
        typeSwitcher = findViewById(R.id.quick_type_switcher);
        tabExpense = findViewById(R.id.quick_tab_expense);
        tabIncome = findViewById(R.id.quick_tab_income);
        txContainer = findViewById(R.id.quick_tx_container);
        habitsContainer = findViewById(R.id.quick_habits_container);
        amountInput = findViewById(R.id.quick_amount_input);
        noteInput = findViewById(R.id.quick_note_input);
        saveBtn = findViewById(R.id.quick_save_btn);
        categoryRow = findViewById(R.id.quick_category_row);
        walletSection = findViewById(R.id.quick_wallet_section);
        walletRow = findViewById(R.id.quick_wallet_row);

        TextView prefixView = findViewById(R.id.quick_currency_prefix);
        prefixView.setText(currencySymbol);

        TextView catLabel = findViewById(R.id.quick_cat_label);
        TextView walletLabel = findViewById(R.id.quick_wallet_label);
        catLabel.setText(isEn ? "Category" : "Kategori");
        walletLabel.setText(isEn ? "Wallet" : "Dompet");
        noteInput.setHint(isEn ? "Short note (optional)" : "Catatan singkat (opsional)");
        tabExpense.setText(isEn ? "Expense" : "Pengeluaran");
        tabIncome.setText(isEn ? "Income" : "Pemasukan");

        backdrop.setOnClickListener(v -> {
            hideSoftKeyboard();
            finish();
        });
        closeBtn.setOnClickListener(v -> {
            hideSoftKeyboard();
            finish();
        });

        tabExpense.setOnClickListener(v -> {
            hideSoftKeyboard();
            currentMode = MODE_EXPENSE;
            applyModeUI();
        });
        tabIncome.setOnClickListener(v -> {
            hideSoftKeyboard();
            currentMode = MODE_INCOME;
            applyModeUI();
        });

        View clearAmountBtn = findViewById(R.id.quick_clear_amount_btn);
        if (clearAmountBtn != null) {
            clearAmountBtn.setOnClickListener(v -> {
                formattingAmount = true;
                amountInput.setText("");
                formattingAmount = false;
            });
        }

        amountInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                hideSoftKeyboard();
                return true;
            }
            return false;
        });
        noteInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                hideSoftKeyboard();
                return true;
            }
            return false;
        });

        bindQuickAmountBtn(R.id.quick_amt_10k, 10000);
        bindQuickAmountBtn(R.id.quick_amt_25k, 25000);
        bindQuickAmountBtn(R.id.quick_amt_50k, 50000);
        bindQuickAmountBtn(R.id.quick_amt_100k, 100000);

        amountInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override
            public void afterTextChanged(Editable s) {
                if (formattingAmount) return;
                String digits = s.toString().replaceAll("[^0-9]", "");
                if (digits.isEmpty()) return;
                try {
                    long val = Long.parseLong(digits);
                    String formatted = NumberFormat.getNumberInstance(Locale.GERMANY).format(val);
                    if (!formatted.equals(s.toString())) {
                        formattingAmount = true;
                        amountInput.setText(formatted);
                        amountInput.setSelection(formatted.length());
                        formattingAmount = false;
                    }
                } catch (Exception ignored) {
                }
            }
        });

        saveBtn.setOnClickListener(v -> submitQuickTransaction());
        renderWalletChips();
    }

    private void bindQuickAmountBtn(int viewId, final long delta) {
        TextView btn = findViewById(viewId);
        if (btn == null) return;
        btn.setOnClickListener(v -> {
            hideSoftKeyboard();
            long current = parseAmountDigits(amountInput.getText().toString());
            long next = current + delta;
            String formatted = NumberFormat.getNumberInstance(Locale.GERMANY).format(next);
            formattingAmount = true;
            amountInput.setText(formatted);
            amountInput.setSelection(formatted.length());
            formattingAmount = false;
        });
    }

    private void hideSoftKeyboard() {
        try {
            View focused = getCurrentFocus();
            if (focused == null) focused = amountInput;
            if (focused != null) {
                InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) {
                    imm.hideSoftInputFromWindow(focused.getWindowToken(), 0);
                }
                focused.clearFocus();
            }
            if (amountInput != null) amountInput.clearFocus();
            if (noteInput != null) noteInput.clearFocus();
        } catch (Exception ignored) {
        }
    }

    private void applyModeUI() {
        hideSoftKeyboard();
        if (MODE_HABITS.equals(currentMode)) {
            titleView.setText(isEn ? "Quick Habits (1-Tap)" : "Catat Cepat Kebiasaan");
            subtitleView.setText(isEn ? "Tap a habit to record immediately" : "1-ketuk langsung tercatat tanpa buka aplikasi");
            typeSwitcher.setVisibility(View.GONE);
            txContainer.setVisibility(View.GONE);
            saveBtn.setVisibility(View.GONE);
            habitsContainer.setVisibility(View.VISIBLE);
            renderHabitsList();
            return;
        }

        boolean isIncome = MODE_INCOME.equals(currentMode);
        titleView.setText(isIncome
                ? (isEn ? "Quick Income" : "Catat Pemasukan Cepat")
                : (isEn ? "Quick Expense" : "Catat Pengeluaran Cepat"));
        subtitleView.setText(isEn ? "Saved locally without opening full app" : "Langsung tersimpan lokal tanpa buka aplikasi");
        typeSwitcher.setVisibility(View.VISIBLE);
        txContainer.setVisibility(View.VISIBLE);
        saveBtn.setVisibility(View.VISIBLE);
        habitsContainer.setVisibility(View.GONE);

        tabExpense.setBackgroundResource(isIncome ? R.drawable.quick_overlay_chip_bg : R.drawable.quick_overlay_chip_active_bg);
        tabExpense.setTextColor(Color.parseColor(isIncome ? "#CBD5E1" : "#FFFFFF"));
        tabIncome.setBackgroundResource(isIncome ? R.drawable.quick_overlay_chip_active_bg : R.drawable.quick_overlay_chip_bg);
        tabIncome.setTextColor(Color.parseColor(isIncome ? "#FFFFFF" : "#CBD5E1"));

        saveBtn.setText(isIncome
                ? (isEn ? "Save Income" : "Simpan Pemasukan")
                : (isEn ? "Save Expense" : "Simpan Pengeluaran"));

        renderCategoryChips(isIncome);
    }

    private void renderCategoryChips(boolean isIncome) {
        categoryRow.removeAllViews();
        List<String> cats = new ArrayList<>();
        JSONArray arr = snapshotData.optJSONArray(isIncome ? "incomeCategories" : "expenseCategories");
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                String c = arr.optString(i, "").trim();
                if (!c.isEmpty()) cats.add(c);
            }
        }
        if (cats.isEmpty()) {
            if (isIncome) {
                cats.add("Gaji");
                cats.add("Bonus");
                cats.add("Hasil Usaha");
                cats.add("Hadiah");
            } else {
                cats.add("Makan & Minum");
                cats.add("Transportasi");
                cats.add("Belanja");
                cats.add("Tagihan");
                cats.add("Hiburan");
            }
        }
        if (selectedCategory.isEmpty() || !cats.contains(selectedCategory)) {
            selectedCategory = cats.get(0);
        }

        for (final String cat : cats) {
            TextView chip = createChipView(cat, cat.equals(selectedCategory));
            chip.setOnClickListener(v -> {
                hideSoftKeyboard();
                selectedCategory = cat;
                renderCategoryChips(isIncome);
            });
            categoryRow.addView(chip);
        }
    }

    private void renderWalletChips() {
        walletRow.removeAllViews();
        JSONArray wallets = snapshotData.optJSONArray("wallets");
        if (wallets == null || wallets.length() <= 1) {
            walletSection.setVisibility(View.GONE);
            if (wallets != null && wallets.length() == 1) {
                JSONObject w = wallets.optJSONObject(0);
                if (w != null) selectedWalletId = w.optString("id", "w_default");
            }
            return;
        }
        walletSection.setVisibility(View.VISIBLE);
        boolean found = false;
        for (int i = 0; i < wallets.length(); i++) {
            JSONObject w = wallets.optJSONObject(i);
            if (w != null && w.optString("id", "").equals(selectedWalletId)) {
                found = true;
                break;
            }
        }
        if (!found) {
            for (int i = 0; i < wallets.length(); i++) {
                JSONObject w = wallets.optJSONObject(i);
                if (w != null && w.optBoolean("isDefault", false)) {
                    selectedWalletId = w.optString("id", "w_default");
                    found = true;
                    break;
                }
            }
            if (!found) {
                JSONObject first = wallets.optJSONObject(0);
                if (first != null) selectedWalletId = first.optString("id", "w_default");
            }
        }

        for (int i = 0; i < wallets.length(); i++) {
            JSONObject w = wallets.optJSONObject(i);
            if (w == null) continue;
            final String wid = w.optString("id", "w_default");
            final String wname = w.optString("name", "Dompet");
            TextView chip = createChipView(wname, wid.equals(selectedWalletId));
            chip.setOnClickListener(v -> {
                hideSoftKeyboard();
                selectedWalletId = wid;
                renderWalletChips();
            });
            walletRow.addView(chip);
        }
    }

    private void renderHabitsList() {
        habitsContainer.removeAllViews();
        JSONArray habits = snapshotData.optJSONArray("habits");
        if (habits == null || habits.length() == 0) {
            TextView empty = new TextView(this);
            empty.setText(isEn
                    ? "No quick habits saved yet. Open JagaSaku to add your favorite 1-tap habits."
                    : "Belum ada kebiasaan tersimpan. Buka JagaSaku untuk menambahkan kebiasaan 1-ketuk Anda.");
            empty.setTextColor(Color.parseColor("#CBD5E1"));
            empty.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            empty.setPadding(dp(4), dp(8), dp(4), dp(14));
            habitsContainer.addView(empty);

            TextView openBtn = new TextView(this);
            openBtn.setText(isEn ? "Open JagaSaku" : "Buka JagaSaku");
            openBtn.setTextColor(Color.WHITE);
            openBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
            openBtn.setGravity(Gravity.CENTER);
            openBtn.setBackgroundResource(R.drawable.quick_overlay_chip_active_bg);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(44));
            openBtn.setLayoutParams(lp);
            openBtn.setOnClickListener(v -> {
                Intent appIntent = new Intent(this, MainActivity.class);
                appIntent.setAction(Intent.ACTION_VIEW);
                appIntent.setData(Uri.parse(JagaSakuWidgetProvider.DEEP_LINK_EXPENSE));
                appIntent.setPackage(getPackageName());
                appIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(appIntent);
                finish();
            });
            habitsContainer.addView(openBtn);
            return;
        }

        for (int i = 0; i < habits.length(); i++) {
            final JSONObject h = habits.optJSONObject(i);
            if (h == null) continue;
            final String hId = h.optString("id", "");
            final String hTitle = h.optString("title", h.optString("category", "Kebiasaan"));
            final String hCat = h.optString("category", hTitle);
            final String hType = "income".equalsIgnoreCase(h.optString("type", "expense")) ? "income" : "expense";
            final double hAmt = h.optDouble("amount", 0.0);
            final String hNote = h.optString("note", "");
            final String hWalletId = h.optString("walletId", selectedWalletId);

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setBackgroundResource(R.drawable.quick_overlay_input_bg);
            row.setPadding(dp(12), dp(10), dp(12), dp(10));
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            rowLp.bottomMargin = dp(8);
            row.setLayoutParams(rowLp);

            LinearLayout left = new LinearLayout(this);
            left.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams leftLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            left.setLayoutParams(leftLp);

            TextView tvTitle = new TextView(this);
            tvTitle.setText(hTitle);
            tvTitle.setTextColor(Color.WHITE);
            tvTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
            tvTitle.setTypeface(null, android.graphics.Typeface.BOLD);
            left.addView(tvTitle);

            String formattedAmt = JagaSakuWidgetProvider.formatCurrencyFallback(hAmt, currencyCode, currencyLocale, fractionDigits);
            TextView tvSub = new TextView(this);
            tvSub.setText(hCat + " · " + ("income".equals(hType) ? "+" : "-") + formattedAmt);
            tvSub.setTextColor(Color.parseColor("income".equals(hType) ? "#34D399" : "#FCA5A5"));
            tvSub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
            left.addView(tvSub);

            TextView cta = new TextView(this);
            cta.setText(isEn ? "Log" : "Catat");
            cta.setTextColor(Color.WHITE);
            cta.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
            cta.setTypeface(null, android.graphics.Typeface.BOLD);
            cta.setBackgroundResource(R.drawable.quick_overlay_chip_active_bg);
            cta.setPadding(dp(12), dp(6), dp(12), dp(6));

            row.addView(left);
            row.addView(cta);
            row.setOnClickListener(v -> {
                boolean ok = JagaSakuWidgetProvider.recordPendingTransaction(
                        this, hType, hAmt, hCat, hNote, hWalletId, hId
                );
                if (ok) {
                    Toast.makeText(
                            this,
                            (isEn ? "Recorded: " : "Tercatat: ") + hTitle + " (" + formattedAmt + ")",
                            Toast.LENGTH_SHORT
                    ).show();
                    finish();
                }
            });
            habitsContainer.addView(row);
        }
    }

    private void submitQuickTransaction() {
        long amount = parseAmountDigits(amountInput.getText().toString());
        if (amount <= 0) {
            Toast.makeText(this, isEn ? "Enter a valid amount" : "Masukkan nominal lebih dari 0", Toast.LENGTH_SHORT).show();
            return;
        }
        String note = noteInput.getText() != null ? noteInput.getText().toString().trim() : "";
        boolean ok = JagaSakuWidgetProvider.recordPendingTransaction(
                this,
                currentMode,
                (double) amount,
                selectedCategory,
                note,
                selectedWalletId,
                null
        );
        if (ok) {
            String formattedAmt = JagaSakuWidgetProvider.formatCurrencyFallback(amount, currencyCode, currencyLocale, fractionDigits);
            String label = MODE_INCOME.equals(currentMode)
                    ? (isEn ? "Income saved: " : "Pemasukan tercatat: ")
                    : (isEn ? "Expense saved: " : "Pengeluaran tercatat: ");
            Toast.makeText(this, label + formattedAmt, Toast.LENGTH_SHORT).show();
            finish();
        }
    }

    private TextView createChipView(String label, boolean active) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        tv.setTextColor(Color.parseColor(active ? "#FFFFFF" : "#CBD5E1"));
        tv.setTypeface(null, android.graphics.Typeface.BOLD);
        tv.setBackgroundResource(active ? R.drawable.quick_overlay_chip_active_bg : R.drawable.quick_overlay_chip_bg);
        tv.setPadding(dp(12), dp(8), dp(12), dp(8));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.rightMargin = dp(6);
        tv.setLayoutParams(lp);
        return tv;
    }

    private long parseAmountDigits(String raw) {
        if (TextUtils.isEmpty(raw)) return 0L;
        String digits = raw.replaceAll("[^0-9]", "");
        if (digits.isEmpty()) return 0L;
        try {
            return Long.parseLong(digits);
        } catch (Exception e) {
            return 0L;
        }
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }
}
