// =====================================================================
//  BACKUP & RESTORE SYSTEM (Tahap 3 — Full Local Database JSON)
// =====================================================================

let pendingRestorePayload = null;

function safeSheetText(val) {
    const str = String(val === null || val === undefined ? '' : val).trim();
    return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function showFileSavedFeedback(targetElId, message) {
    if (!targetElId || typeof document === 'undefined') return;
    const el = document.getElementById(targetElId);
    if (!el) return;
    el.innerHTML = `<span class="material-symbols-outlined" style="font-size:15px; vertical-align:text-bottom; margin-right:4px;">check_circle</span>${escapeHTML(message)}`;
    el.style.display = 'block';
}

/**
 * Pengirim file ekspor universal: Android Native MediaStore/Share/Open/Picker -> Capacitor Filesystem -> Web Blob
 */
function deliverExportFile({ filename, mimeType, content, isBase64 = false, action = 'download', title = '', feedbackTargetId = '' }) {
    const hasNativeBridge = typeof window !== 'undefined'
        && window.AndroidFileBridge
        && typeof window.AndroidFileBridge.saveFileToDownloads === 'function';

    if (hasNativeBridge) {
        let rawRes = null;
        if (action === 'share' && typeof window.AndroidFileBridge.shareExportFile === 'function') {
            rawRes = window.AndroidFileBridge.shareExportFile(filename, mimeType, content, isBase64, title || filename);
        } else if (action === 'open' && typeof window.AndroidFileBridge.openExportFile === 'function') {
            rawRes = window.AndroidFileBridge.openExportFile(filename, mimeType, content, isBase64);
        } else if (action === 'picker' && typeof window.AndroidFileBridge.saveFileWithPicker === 'function') {
            window.AndroidFileBridge.saveFileWithPicker(filename, mimeType, content, isBase64);
            return { success: true, mode: 'android_picker', displayName: filename };
        } else {
            rawRes = window.AndroidFileBridge.saveFileToDownloads(filename, mimeType, content, isBase64);
        }

        let parsedRes = { success: true, displayName: filename, location: `Download/JagaSaku/${filename}` };
        if (typeof rawRes === 'string' && rawRes.trim().startsWith('{')) {
            try { parsedRes = JSON.parse(rawRes); } catch (e) { }
        }
        if (!parsedRes.success) {
            throw new Error(parsedRes.error || 'Gagal menyimpan file di Android.');
        }
        if (feedbackTargetId && action === 'download') {
            showFileSavedFeedback(feedbackTargetId, `Tersimpan di ${parsedRes.location || parsedRes.displayName}`);
        }
        return { ...parsedRes, mode: `android_${action}` };
    }

    if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('Filesystem')) {
        try {
            const { Filesystem } = window.Capacitor.Plugins;
            if (Filesystem && typeof Filesystem.writeFile === 'function') {
                Filesystem.writeFile({
                    path: `JagaSaku/${filename}`,
                    data: content,
                    directory: 'DOCUMENTS',
                    encoding: isBase64 ? undefined : 'utf8',
                    recursive: true
                }).catch(() => {});
            }
        } catch (e) { }
    }

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined' && typeof document !== 'undefined') {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => {
            try { URL.revokeObjectURL(url); } catch (e) { }
        }, 1200);
        if (feedbackTargetId) {
            showFileSavedFeedback(feedbackTargetId, `File ${filename} berhasil diunduh.`);
        }
        return { success: true, mode: 'web_blob', displayName: filename };
    }

    if (feedbackTargetId) {
        showFileSavedFeedback(feedbackTargetId, `File ${filename} siap.`);
    }
    return { success: true, mode: 'memory_sandbox', displayName: filename };
}

window.onAndroidDocumentSaved = function (res) {
    if (!res || res.cancelled) return;
    if (res.success) {
        showToast(`Cadangan "${res.displayName || 'JSON'}" berhasil disimpan!`, 'success');
        showFileSavedFeedback('backup-last-saved-info', `Tersimpan di lokasi pilihan: ${res.displayName || 'JSON'}`);
    } else {
        showToast(`Gagal menyimpan file: ${res.error || 'Kesalahan penyimpanan'}`, 'error');
    }
};

function renderBackupStatsChips(dataObj) {
    return `
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.transactions || []).length}</span>
            <span class="backup-stat-lbl">Transaksi</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.wallets || []).length}</span>
            <span class="backup-stat-lbl">Dompet</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.bills || []).length}</span>
            <span class="backup-stat-lbl">Tagihan</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.assets || []).length}</span>
            <span class="backup-stat-lbl">Aset</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.lifeEvents || []).length}</span>
            <span class="backup-stat-lbl">Life Events</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.recurringRules || []).length}</span>
            <span class="backup-stat-lbl">Kebiasaan</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.debts || []).length}</span>
            <span class="backup-stat-lbl">Hutang/Piutang</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.budgets || []).length}</span>
            <span class="backup-stat-lbl">Anggaran</span>
        </div>
        <div class="backup-stat-chip">
            <span class="backup-stat-num">${(dataObj.scanHistory || []).length}</span>
            <span class="backup-stat-lbl">Struk OCR</span>
        </div>
    `;
}

/**
 * Buka modal Backup & Restore serta perbarui statistik data terkini
 */
window.openBackupModal = function () {
    const statsContainer = document.getElementById('backup-current-stats');
    if (statsContainer) {
        statsContainer.innerHTML = renderBackupStatsChips({
            transactions: state.transactions,
            wallets: state.wallets,
            bills: state.bills,
            assets: state.assets,
            lifeEvents: state.lifeEvents,
            recurringRules: state.recurringRules,
            debts: state.debts,
            budgets: state.budgets,
            scanHistory: scanHistory
        });
    }
    if (typeof updateAutoBackupStatusUI === 'function') updateAutoBackupStatusUI();

    const previewPanel = document.getElementById('restore-preview-panel');
    if (previewPanel) previewPanel.style.display = 'none';

    const pasteWrap = document.getElementById('restore-paste-wrap');
    if (pasteWrap) pasteWrap.style.display = 'none';

    const pasteTextarea = document.getElementById('restore-paste-textarea');
    if (pasteTextarea) pasteTextarea.value = '';

    const savedBanner = document.getElementById('backup-last-saved-info');
    if (savedBanner) savedBanner.style.display = 'none';

    const fileInput = document.getElementById('restore-file-input');
    if (fileInput) fileInput.value = '';

    pendingRestorePayload = null;
    openModal('backup-modal');
};

/**
 * Buat payload objek cadangan lengkap dari seluruh state aplikasi
 * @returns {object}
 */
function generateBackupPayload() {
    const now = new Date();
    return {
        meta: {
            app: "JagaSaku",
            appVersion: "2.5.0",
            exportDate: now.toISOString(),
            exportTimestamp: now.getTime(),
            schemaVersion: 2
        },
        profile: state.profile || {},
        wallets: state.wallets || [],
        transactions: state.transactions || [],
        bills: state.bills || [],
        assets: state.assets || [],
        challenges: state.challenges || [],
        shoppingList: state.shoppingList || [],
        debts: state.debts || [],
        lifeEvents: state.lifeEvents || [],
        recurringRules: state.recurringRules || [],
        expenseCycles: state.expenseCycles || [],
        priceComparisons: state.priceComparisons || [],
        budgets: state.budgets || [],
        financialFreedom: state.financialFreedom || null,
        settings: state.settings || {},
        scanHistory: scanHistory || [],
        voiceHistory: voiceHistory || [],
        theme: state.theme || localStorage.getItem('cashflow_theme') || 'dark',
        stats: {
            transactionsCount: (state.transactions || []).length,
            walletsCount: (state.wallets || []).length,
            billsCount: (state.bills || []).length,
            assetsCount: (state.assets || []).length,
            lifeEventsCount: (state.lifeEvents || []).length,
            recurringCount: (state.recurringRules || []).length,
            budgetsCount: (state.budgets || []).length,
            challengesCount: (state.challenges || []).length,
            shoppingCount: (state.shoppingList || []).length,
            debtsCount: (state.debts || []).length,
            scanHistoryCount: (scanHistory || []).length,
            voiceHistoryCount: (voiceHistory || []).length
        }
    };
}
window.generateBackupPayload = generateBackupPayload;

function buildBackupFilename() {
    const now = new Date();
    const dateStr = getLocalIsoDateString(now);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    return `JagaSaku_Backup_${dateStr}_${timeStr}.json`;
}

/**
 * Ekspor seluruh database ke file JSON dan unduh/simpan ke perangkat pengguna
 */
window.backupDataJSON = function () {
    try {
        const jsonStr = JSON.stringify(generateBackupPayload(), null, 2);
        const filename = buildBackupFilename();
        const res = deliverExportFile({
            filename,
            mimeType: 'application/json;charset=utf-8;',
            content: jsonStr,
            action: 'download',
            feedbackTargetId: 'backup-last-saved-info'
        });
        showToast(res.mode === 'android_download'
            ? `Cadangan JSON disimpan ke ${res.location || 'Download/JagaSaku'}!`
            : 'Cadangan data JSON berhasil diunduh!', 'success');
        return res;
    } catch (err) {
        console.error('Gagal mencadangkan data JSON:', err);
        showToast('Gagal membuat file cadangan: ' + err.message, 'error');
        return null;
    }
};

window.shareBackupJSON = function () {
    try {
        const jsonStr = JSON.stringify(generateBackupPayload(), null, 2);
        const filename = buildBackupFilename();
        const res = deliverExportFile({
            filename,
            mimeType: 'application/json',
            content: jsonStr,
            action: 'share',
            title: 'Bagikan Cadangan JagaSaku',
            feedbackTargetId: 'backup-last-saved-info'
        });
        if (res.mode !== 'android_share') {
            showToast('Cadangan JSON siap dibagikan!', 'success');
        }
        return res;
    } catch (err) {
        showToast('Gagal membagikan cadangan: ' + err.message, 'error');
        return null;
    }
};

window.saveBackupWithPicker = function () {
    try {
        const jsonStr = JSON.stringify(generateBackupPayload(), null, 2);
        const filename = buildBackupFilename();
        return deliverExportFile({
            filename,
            mimeType: 'application/json',
            content: jsonStr,
            action: 'picker',
            feedbackTargetId: 'backup-last-saved-info'
        });
    } catch (err) {
        showToast('Gagal membuka pemilih folder: ' + err.message, 'error');
        return null;
    }
};

function processRestoreRawJsonText(rawContent, fileName = 'JagaSaku_Backup.json', fileSize = 0) {
    try {
        const cleaned = String(rawContent || '').replace(/^\uFEFF/, '').trim();
        if (!cleaned) {
            showToast('Isi file cadangan JSON kosong.', 'warning');
            return false;
        }
        const parsed = JSON.parse(cleaned);
        let data = parsed;
        if (parsed && parsed.data && typeof parsed.data === 'object') {
            data = parsed.data;
        }

        const hasRecognizedData = (parsed && parsed.meta && parsed.meta.app === 'JagaSaku') ||
            Array.isArray(data.transactions) ||
            Array.isArray(data.wallets) ||
            Array.isArray(data.bills) ||
            Array.isArray(data.assets) ||
            Array.isArray(data.lifeEvents) ||
            Array.isArray(data.recurringRules) ||
            Array.isArray(data.expenseCycles) ||
            Array.isArray(data.budgets) ||
            Array.isArray(data.debts) ||
            Array.isArray(data.shoppingList) ||
            Array.isArray(data.challenges);

        if (!hasRecognizedData) {
            showToast('File JSON tidak dikenali sebagai format cadangan JagaSaku.', 'warning');
            return false;
        }

        pendingRestorePayload = {
            meta: parsed.meta || {},
            profile: (data.profile && typeof data.profile === 'object') ? data.profile : null,
            wallets: Array.isArray(data.wallets) ? data.wallets : [],
            transactions: Array.isArray(data.transactions) ? data.transactions : [],
            bills: Array.isArray(data.bills) ? data.bills : [],
            assets: Array.isArray(data.assets) ? data.assets : [],
            challenges: Array.isArray(data.challenges) ? data.challenges : [],
            shoppingList: Array.isArray(data.shoppingList) ? data.shoppingList : [],
            debts: Array.isArray(data.debts) ? data.debts : [],
            lifeEvents: Array.isArray(data.lifeEvents) ? data.lifeEvents : [],
            recurringRules: Array.isArray(data.recurringRules) ? data.recurringRules : [],
            expenseCycles: Array.isArray(data.expenseCycles) ? data.expenseCycles : [],
            priceComparisons: Array.isArray(data.priceComparisons) ? data.priceComparisons : [],
            budgets: Array.isArray(data.budgets) ? data.budgets : [],
            financialFreedom: (data.financialFreedom && typeof data.financialFreedom === 'object') ? data.financialFreedom : null,
            settings: (data.settings && typeof data.settings === 'object') ? data.settings : null,
            scanHistory: Array.isArray(data.scanHistory) ? data.scanHistory : [],
            voiceHistory: Array.isArray(data.voiceHistory) ? data.voiceHistory : [],
            theme: data.theme || null
        };

        const previewPanel = document.getElementById('restore-preview-panel');
        const fileNameEl = document.getElementById('restore-file-name');
        const metaInfoEl = document.getElementById('restore-meta-info');
        const previewStatsEl = document.getElementById('restore-preview-stats');

        if (fileNameEl) fileNameEl.textContent = fileName || 'JagaSaku_Backup.json';

        if (metaInfoEl) {
            let exportDateText = 'Tidak tercatat';
            if (pendingRestorePayload.meta.exportDate) {
                const parsedDt = new Date(pendingRestorePayload.meta.exportDate);
                if (!isNaN(parsedDt.getTime())) {
                    exportDateText = parsedDt.toLocaleString('id-ID', {
                        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                    });
                }
            }
            const kbSize = Math.max(1, Math.round((fileSize || cleaned.length) / 1024));
            metaInfoEl.innerHTML = `Tanggal Cadangan: <strong>${escapeHTML(exportDateText)}</strong> · Ukuran: <strong>${kbSize} KB</strong>`;
        }

        if (previewStatsEl) {
            previewStatsEl.innerHTML = renderBackupStatsChips(pendingRestorePayload);
        }

        if (previewPanel) previewPanel.style.display = 'block';
        showToast('File cadangan valid! Periksa ringkasan lalu tekan Terapkan Pemulihan Data.', 'success');
        return true;
    } catch (err) {
        console.error('Gagal membaca JSON restore:', err);
        showToast('File tidak valid atau rusak: ' + err.message, 'error');
        return false;
    }
}
window.processRestoreRawJsonText = processRestoreRawJsonText;

window.triggerRestoreFilePicker = function () {
    const fileInput = document.getElementById('restore-file-input');
    if (fileInput) fileInput.value = '';

    if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.openJsonFilePicker === 'function') {
        window.AndroidFileBridge.openJsonFilePicker();
        return;
    }
    if (fileInput) fileInput.click();
};

window.onAndroidJsonPicked = function (res) {
    if (!res || res.cancelled) return;
    if (!res.success) {
        showToast('Gagal membuka file JSON: ' + (res.error || 'Format tidak didukung'), 'error');
        return;
    }
    processRestoreRawJsonText(res.content || '', res.name || 'Backup.json', Number(res.size) || 0);
};

window.toggleRestorePasteBox = function () {
    const wrap = document.getElementById('restore-paste-wrap');
    if (!wrap) return;
    const isHidden = wrap.style.display === 'none' || !wrap.style.display;
    wrap.style.display = isHidden ? 'block' : 'none';
    if (isHidden) {
        const ta = document.getElementById('restore-paste-textarea');
        if (ta) ta.focus();
    }
};

window.parseRestoreFromPastedText = function () {
    const ta = document.getElementById('restore-paste-textarea');
    const raw = ta ? ta.value : '';
    const ok = processRestoreRawJsonText(raw, 'Teks_JSON_Manual.json', raw.length);
    if (ok) {
        const wrap = document.getElementById('restore-paste-wrap');
        if (wrap) wrap.style.display = 'none';
    }
};

/**
 * Baca dan validasi file cadangan JSON yang dipilih pengguna
 * @param {Event} e
 */
window.handleRestoreFile = function (e) {
    const inputEl = e && e.target;
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (evt) {
        processRestoreRawJsonText(evt.target.result, file.name, file.size);
        if (inputEl) inputEl.value = '';
    };

    reader.onerror = function () {
        if (inputEl) inputEl.value = '';
        showToast('Gagal membaca file dari penyimpanan perangkat.', 'error');
    };

    reader.readAsText(file);
};

/**
 * Terapkan data yang telah divalidasi ke state dan localStorage
 */
window.applyRestoreData = async function () {
    if (!pendingRestorePayload) {
        showToast('Pilih file cadangan terlebih dahulu.', 'warning');
        return;
    }

    const mode = document.querySelector('input[name="restore-mode"]:checked')?.value || 'replace';
    const confirmMsg = mode === 'replace'
        ? 'PERINGATAN: Tindakan ini akan menimpa seluruh data lokal saat ini dengan isi file cadangan. Lanjutkan?'
        : 'Gabungkan data cadangan ke data saat ini tanpa menghapus data baru. Lanjutkan?';

    const ok = await showAppConfirm({
        title: mode === 'replace' ? 'Timpa Seluruh Data?' : 'Gabungkan Data Cadangan?',
        message: confirmMsg,
        confirmText: mode === 'replace' ? 'Ya, Timpa Data' : 'Gabungkan Data',
        tone: mode === 'replace' ? 'danger' : 'azure',
        danger: mode === 'replace',
        icon: 'restore'
    });
    if (!ok) return;

    const p = pendingRestorePayload;

    if (mode === 'replace') {
        if (p.profile) state.profile = p.profile;
        state.wallets = (p.wallets && p.wallets.length > 0) ? p.wallets : [{ ...DEFAULT_WALLET }];
        state.transactions = p.transactions || [];
        state.bills = p.bills || [];
        state.assets = p.assets || [];
        state.challenges = p.challenges || [];
        state.shoppingList = p.shoppingList || [];
        state.debts = Array.isArray(p.debts) ? p.debts : [];
        state.lifeEvents = Array.isArray(p.lifeEvents) ? p.lifeEvents : [];
        state.recurringRules = Array.isArray(p.recurringRules) ? p.recurringRules : [];
        state.expenseCycles = Array.isArray(p.expenseCycles) ? p.expenseCycles : [];
        state.priceComparisons = Array.isArray(p.priceComparisons) ? p.priceComparisons : [];
        state.budgets = Array.isArray(p.budgets) ? p.budgets : [];
        if (p.financialFreedom) state.financialFreedom = p.financialFreedom;
        if (p.settings) state.settings = p.settings;
        scanHistory = p.scanHistory || [];
        voiceHistory = p.voiceHistory || [];
        if (p.theme && ['light', 'dark', 'system'].includes(p.theme)) {
            state.theme = p.theme;
            localStorage.setItem('cashflow_theme', p.theme);
        }
    } else {
        const mergeById = (currList, newList) => {
            const safeCurr = Array.isArray(currList) ? currList : [];
            const safeNew = Array.isArray(newList) ? newList : [];
            const existingIds = new Set(safeCurr.map(item => String(item.id)));
            const itemsToAdd = safeNew.filter(item => !existingIds.has(String(item.id)));
            return [...safeCurr, ...itemsToAdd];
        };

        if (p.wallets.length > 0) state.wallets = mergeById(state.wallets, p.wallets);
        if (!Array.isArray(state.wallets) || state.wallets.length === 0) state.wallets = [{ ...DEFAULT_WALLET }];
        state.transactions = mergeById(state.transactions, p.transactions);
        state.bills = mergeById(state.bills, p.bills);
        state.assets = mergeById(state.assets, p.assets);
        state.challenges = mergeById(state.challenges, p.challenges);
        state.shoppingList = mergeById(state.shoppingList, p.shoppingList);
        state.debts = mergeById(state.debts, p.debts);
        state.lifeEvents = mergeById(state.lifeEvents, p.lifeEvents);
        state.recurringRules = mergeById(state.recurringRules, p.recurringRules);
        state.expenseCycles = mergeById(state.expenseCycles, p.expenseCycles);
        state.priceComparisons = mergeById(state.priceComparisons, p.priceComparisons);
        state.budgets = mergeById(state.budgets, p.budgets);
        scanHistory = mergeById(scanHistory, p.scanHistory);
        voiceHistory = mergeById(voiceHistory, p.voiceHistory);
    }

    // Normalisasi tipe data angka konsisten
    const defaultWalletId = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default';
    state.transactions.forEach(tx => {
        tx.amount = Number(tx.amount) || 0;
        if (!tx.walletId) tx.walletId = defaultWalletId;
    });
    state.bills.forEach(b => {
        b.amount = Number(b.amount) || 0;
        b.dueDate = Math.max(1, Math.min(31, parseInt(b.dueDate, 10) || 1));
    });
    state.assets.forEach(a => { a.value = Number(a.value) || 0; });
    state.shoppingList.forEach(s => { s.estimatedPrice = Number(s.estimatedPrice) || 0; });
    state.debts.forEach(d => {
        d.amount = Number(d.amount) || 0;
        d.paidAmount = Number(d.paidAmount) || 0;
        if (!Array.isArray(d.payments)) d.payments = [];
    });
    state.lifeEvents.forEach(ev => {
        ev.targetAmount = Number(ev.targetAmount) || 0;
        ev.savedAmount = Number(ev.savedAmount) || 0;
    });
    state.recurringRules.forEach(r => {
        r.amount = Number(r.amount) || 0;
    });
    if (Array.isArray(state.expenseCycles)) {
        state.expenseCycles.forEach(c => {
            c.amount = Number(c.amount) || 0;
            c.duration = Math.max(1, Number(c.duration) || 1);
            if (!['days', 'weeks', 'months', 'years'].includes(c.unit)) c.unit = 'days';
            if (c.active === undefined) c.active = true;
        });
    }
    if (Array.isArray(state.budgets)) {
        state.budgets.forEach(b => {
            b.limitAmount = Math.max(0, Number(b.limitAmount) || 0);
            b.alertThreshold = Math.min(100, Math.max(10, Number(b.alertThreshold) || 80));
            b.category = String(b.category || '').trim();
        });
        state.budgets = state.budgets.filter(b => b.category);
    } else {
        state.budgets = [];
    }
    if (typeof normalizeAndMigrateState === 'function') {
        normalizeAndMigrateState();
    }

    try {
        localStorage.setItem('cashflow_scan_history', JSON.stringify(scanHistory));
        localStorage.setItem('cashflow_voice_history', JSON.stringify(voiceHistory));
        localStorage.removeItem('cashflow_goals');
    } catch (e) { }

    if (typeof initTheme === 'function') initTheme();
    saveData('Data berhasil dipulihkan dengan sukses!', 'success', true);
    if (typeof applyLanguage === 'function' && state.settings && state.settings.language) {
        applyLanguage(state.settings.language);
    }
    if (typeof updateCurrencyLabels === 'function') updateCurrencyLabels();
    if (typeof renderCategories === 'function') renderCategories();
    if (typeof renderRecurringHabits === 'function') renderRecurringHabits();
    renderScanHistory();
    renderVoiceHistory();
    if (typeof renderDebts === 'function') renderDebts();
    if (typeof renderLifeEvents === 'function') renderLifeEvents();
    if (typeof renderCalendarView === 'function') renderCalendarView();
    if (typeof renderFinancialFreedom === 'function') renderFinancialFreedom();
    if (typeof renderExpenseCalculator === 'function') renderExpenseCalculator();
    if (typeof renderBudgets === 'function') renderBudgets();
    if (typeof syncAllNativeReminders === 'function') syncAllNativeReminders();
    if (typeof syncShoppingReminders === 'function') syncShoppingReminders();
    fireConfetti();

    closeModal('backup-modal');
    pendingRestorePayload = null;
    const fileInput = document.getElementById('restore-file-input');
    if (fileInput) fileInput.value = '';
};

/**
 * Reset seluruh data ke kondisi awal / pabrik
 */
window.resetAllDataToDefault = async function () {
    const confirmation = await showAppPrompt({
        title: 'Reset Data Pabrik',
        message: 'PERINGATAN: Seluruh transaksi, dompet, tagihan, aset, dan riwayat akan dihapus permanen! Ketik RESET untuk mengonfirmasi.',
        placeholder: 'Ketik: RESET',
        confirmText: 'Reset Permanen',
        tone: 'danger',
        icon: 'delete_forever'
    });
    if (confirmation !== 'RESET') {
        showToast('Reset data dibatalkan.', 'info');
        return;
    }

    state.transactions = [];
    state.bills = [];
    state.assets = [];
    state.challenges = [];
    state.shoppingList = [];
    state.debts = [];
    state.lifeEvents = [];
    state.recurringRules = [];
    state.expenseCycles = [];
    state.priceComparisons = [];
    state.budgets = [];
    state.wallets = [
        { id: 'w_default', name: 'Dompet Utama', isDefault: true, color: '#6366F1', icon: 'wallet' }
    ];
    state.profile = {
        name: 'Pengguna',
        avatar: '',
        occupation: 'employee',
        paydayDate: 1,
        savingsTargetPct: 20
    };
    scanHistory = [];
    voiceHistory = [];

    try {
        localStorage.setItem('cashflow_scan_history', JSON.stringify([]));
        localStorage.setItem('cashflow_voice_history', JSON.stringify([]));
        localStorage.setItem('cashflow_debts', JSON.stringify([]));
        localStorage.setItem('cashflow_life_events', JSON.stringify([]));
        localStorage.setItem('cashflow_recurring', JSON.stringify([]));
        localStorage.setItem('cashflow_expense_cycles', JSON.stringify([]));
        localStorage.setItem('cashflow_price_comparisons', JSON.stringify([]));
        localStorage.setItem('cashflow_budgets', JSON.stringify([]));
        localStorage.setItem('cashflow_profile', JSON.stringify(state.profile));
        localStorage.removeItem('cashflow_goals');
    } catch (e) { }

    if (typeof JagaSakuStorage !== 'undefined' && typeof JagaSakuStorage.clearAll === 'function') {
        try { await JagaSakuStorage.clearAll(); } catch (e) {}
    }

    saveData('Seluruh data berhasil di-reset ke kondisi awal.', 'info', true);
    renderScanHistory();
    renderVoiceHistory();
    if (typeof renderDebts === 'function') renderDebts();
    if (typeof renderRecurringHabits === 'function') renderRecurringHabits();
    if (typeof renderBudgets === 'function') renderBudgets();
    closeModal('backup-modal');
};

// --- Auto-Backup Lokal Berkala (IndexedDB Snapshot + Capacitor Filesystem) ---
const AUTO_BACKUP_ENABLED_KEY = 'cashflow_auto_backup_enabled';
const AUTO_BACKUP_LAST_TS_KEY = 'cashflow_auto_backup_last_ts';
const AUTO_BACKUP_STATUS_KEY = 'cashflow_auto_backup_status';
const AUTO_BACKUP_SNAPSHOT_KEY = 'cashflow_auto_backup_snapshot';
const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
let autoBackupInFlight = false;
let autoBackupPromise = null;

window.isAutoBackupEnabled = function () {
    return localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) !== 'false';
};

window.updateAutoBackupStatusUI = function () {
    const enabled = window.isAutoBackupEnabled();
    const toggleEl = document.getElementById('auto-backup-toggle');
    if (toggleEl) toggleEl.checked = enabled;
    const settingsToggleEl = document.getElementById('settings-auto-backup-toggle');
    if (settingsToggleEl) settingsToggleEl.checked = enabled;

    const statusTextEl = document.getElementById('auto-backup-status-text');
    const settingsStatusEl = document.getElementById('settings-auto-backup-status');

    let statusRaw = null;
    try { statusRaw = JSON.parse(localStorage.getItem(AUTO_BACKUP_STATUS_KEY) || 'null'); } catch (e) {}
    const lastTs = Number(localStorage.getItem(AUTO_BACKUP_LAST_TS_KEY)) || (statusRaw && statusRaw.timestamp) || 0;

    let label = '';
    if (!enabled) {
        label = 'Auto-Backup harian sedang dinonaktifkan.';
    } else if (lastTs > 0) {
        const dtStr = new Date(lastTs).toLocaleString('id-ID', {
            day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        const loc = (statusRaw && statusRaw.location) ? statusRaw.location : 'Penyimpanan Lokal Aman';
        label = `Terakhir otomatis: ${dtStr} (${loc})`;
    } else {
        label = 'Aktif — snapshot aman disimpan otomatis setiap 24 jam ke penyimpanan lokal.';
    }

    if (statusTextEl) statusTextEl.textContent = label;
    if (settingsStatusEl) settingsStatusEl.textContent = label;
};

window.toggleAutoBackupSetting = function (enabled) {
    const val = enabled ? 'true' : 'false';
    try { localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, val); } catch (e) {}
    if (typeof JagaSakuStorage !== 'undefined' && typeof JagaSakuStorage.setItem === 'function') {
        JagaSakuStorage.setItem(AUTO_BACKUP_ENABLED_KEY, val);
    }
    window.updateAutoBackupStatusUI();
    showToast(enabled ? 'Auto-Backup lokal harian diaktifkan.' : 'Auto-Backup lokal harian dinonaktifkan.', 'info');
};

window.runAutoBackupNow = async function (manual = false) {
    if (autoBackupInFlight && autoBackupPromise) {
        const ongoing = await autoBackupPromise;
        if (manual && ongoing) {
            showToast(`Auto-Backup berhasil (${ongoing.location})!`, 'success');
        }
        return ongoing;
    }
    autoBackupInFlight = true;
    autoBackupPromise = (async () => {
        try {
            const payload = generateBackupPayload();
            const jsonStr = JSON.stringify(payload, null, 2);
            const nowTs = Date.now();
            let mode = 'indexeddb_snapshot';
            let location = 'JagaSakuDB Lokal';

            if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem &&
                typeof window.Capacitor.Plugins.Filesystem.writeFile === 'function') {
                try {
                    await window.Capacitor.Plugins.Filesystem.writeFile({
                        path: 'JagaSaku_AutoBackup_Latest.json',
                        data: jsonStr,
                        directory: 'DATA',
                        encoding: 'utf8'
                    });
                    mode = 'capacitor_data';
                    location = 'Data/JagaSaku_AutoBackup_Latest.json';
                } catch (fsErr) {
                    console.warn('Auto-backup Capacitor Filesystem fallback ke IndexedDB:', fsErr);
                }
            }

            const statusObj = {
                timestamp: nowTs,
                mode,
                location,
                sizeBytes: jsonStr.length,
                transactionsCount: (state.transactions || []).length,
                budgetsCount: (state.budgets || []).length
            };

            try {
                localStorage.setItem(AUTO_BACKUP_LAST_TS_KEY, String(nowTs));
                localStorage.setItem(AUTO_BACKUP_STATUS_KEY, JSON.stringify(statusObj));
            } catch (e) {}

            if (typeof JagaSakuStorage !== 'undefined' && typeof JagaSakuStorage.setItems === 'function') {
                await JagaSakuStorage.setItems({
                    [AUTO_BACKUP_SNAPSHOT_KEY]: jsonStr,
                    [AUTO_BACKUP_LAST_TS_KEY]: String(nowTs),
                    [AUTO_BACKUP_STATUS_KEY]: JSON.stringify(statusObj)
                });
            } else {
                try { localStorage.setItem(AUTO_BACKUP_SNAPSHOT_KEY, jsonStr); } catch (e) {}
            }

            window.updateAutoBackupStatusUI();
            if (manual) {
                showToast(`Auto-Backup berhasil (${location})!`, 'success');
            }
            return statusObj;
        } catch (err) {
            console.error('runAutoBackupNow error:', err);
            if (manual) showToast('Gagal menjalankan Auto-Backup: ' + err.message, 'error');
            return null;
        } finally {
            autoBackupInFlight = false;
            autoBackupPromise = null;
        }
    })();
    return autoBackupPromise;
};

window.maybeRunDailyAutoBackup = function () {
    if (!window.isAutoBackupEnabled()) return false;
    const lastTs = Number(localStorage.getItem(AUTO_BACKUP_LAST_TS_KEY)) || 0;
    const elapsed = Date.now() - lastTs;
    if (elapsed < AUTO_BACKUP_INTERVAL_MS) return false;

    const hasMeaningfulData = (state.transactions && state.transactions.length > 0) ||
        (state.bills && state.bills.length > 0) ||
        (state.assets && state.assets.length > 0) ||
        (state.budgets && state.budgets.length > 0) ||
        (state.debts && state.debts.length > 0) ||
        (state.wallets && state.wallets.length > 1);
    if (!hasMeaningfulData) return false;

    window.runAutoBackupNow(false);
    return true;
};

window.loadLatestAutoBackupPreview = async function () {
    let raw = null;
    if (typeof JagaSakuStorage !== 'undefined' && typeof JagaSakuStorage.getItem === 'function') {
        try { raw = await JagaSakuStorage.getItem(AUTO_BACKUP_SNAPSHOT_KEY); } catch (e) {}
    }
    if (!raw && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem &&
        typeof window.Capacitor.Plugins.Filesystem.readFile === 'function') {
        try {
            const res = await window.Capacitor.Plugins.Filesystem.readFile({
                path: 'JagaSaku_AutoBackup_Latest.json',
                directory: 'DATA',
                encoding: 'utf8'
            });
            if (res && res.data) raw = res.data;
        } catch (e) {}
    }
    if (!raw) {
        try { raw = localStorage.getItem(AUTO_BACKUP_SNAPSHOT_KEY); } catch (e) {}
    }
    if (!raw) {
        showToast('Belum ada snapshot Auto-Backup yang tersimpan. Tekan Jalankan Sekarang terlebih dahulu.', 'warning');
        return false;
    }
    return processRestoreRawJsonText(raw, 'JagaSaku_AutoBackup_Latest.json', raw.length);
};

function computeReportSummaryMetrics() {
    const txs = [...(state.transactions || [])].sort(compareTransactionsDesc);
    let totalIncome = 0;
    let totalExpense = 0;
    txs.forEach(t => {
        const amt = Number(t.amount) || 0;
        if (t.type === 'income') totalIncome += amt;
        else totalExpense += amt;
    });
    const balMap = (typeof computeWalletBalancesMap === 'function') ? computeWalletBalancesMap() : {};
    const totalWalletBalance = (state.wallets || []).reduce((acc, w) => acc + (balMap[w.id]?.balance || 0), 0);
    const totalAssets = (state.assets || []).reduce((acc, a) => acc + (Number(a.value) || 0), 0);
    const unpaidBills = (state.bills || []).filter(b => !b.paid);
    const unpaidBillsTotal = unpaidBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

    return {
        txs,
        balMap,
        totalIncome,
        totalExpense,
        netCashflow: totalIncome - totalExpense,
        totalWalletBalance,
        totalAssets,
        unpaidBillsCount: unpaidBills.length,
        unpaidBillsTotal
    };
}

/**
 * Bangun workbook Spreadsheet (.xls HTML Table) berdesain eksekutif, rapi & berwarna
 */
function buildSpreadsheetXlsHtml() {
    const m = computeReportSummaryMetrics();
    const curr = (typeof getActiveCurrency === 'function') ? getActiveCurrency() : { code: 'IDR', symbol: 'Rp' };
    const printDate = new Date().toLocaleString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const profileName = safeSheetText((state.profile && state.profile.name) ? state.profile.name : 'Pengguna JagaSaku');

    const walletRows = (state.wallets || []).map((w, idx) => {
        const wb = m.balMap[w.id] || { income: 0, expense: 0, balance: 0 };
        const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        return `<tr bgcolor="${bg}">
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 8px;">${idx + 1}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold; color:#072061;">${escapeHTML(safeSheetText(w.name))}</td>
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 8px;">${w.isDefault ? 'Dompet Utama' : 'Tambahan'}</td>
            <td style="text-align:right; border:1px solid #E2E8F0; padding:6px 10px; color:#059669; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(wb.income)}</td>
            <td style="text-align:right; border:1px solid #E2E8F0; padding:6px 10px; color:#DC2626; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(wb.expense)}</td>
            <td style="text-align:right; border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold; color:#072061; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(wb.balance)}</td>
        </tr>`;
    }).join('');

    const txRows = m.txs.map((t, idx) => {
        const wallet = (state.wallets || []).find(w => w.id === t.walletId);
        const walletName = wallet ? wallet.name : '-';
        const isInc = t.type === 'income';
        const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        const typeBg = isInc ? '#ECFDF5' : '#FEF2F2';
        const typeColor = isInc ? '#047857' : '#B91C1C';
        return `<tr bgcolor="${bg}">
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 8px;">${idx + 1}</td>
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 10px;">${escapeHTML(t.date || '-')}</td>
            <td bgcolor="${typeBg}" style="text-align:center; border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold; color:${typeColor};">${isInc ? 'Pemasukan' : 'Pengeluaran'}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold;">${escapeHTML(safeSheetText(t.category || '-'))}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px; color:#475569;">${escapeHTML(safeSheetText(t.note || '-'))}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px;">${escapeHTML(safeSheetText(walletName))}</td>
            <td style="text-align:right; border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold; color:${typeColor}; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(Number(t.amount) || 0)}</td>
        </tr>`;
    }).join('') || `<tr><td colspan="7" style="text-align:center; border:1px solid #E2E8F0; padding:10px; color:#64748B;">Belum ada riwayat transaksi.</td></tr>`;

    const billRows = (state.bills || []).map((b, idx) => {
        const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        const stBg = b.paid ? '#ECFDF5' : '#FFFBEB';
        const stColor = b.paid ? '#047857' : '#B45309';
        return `<tr bgcolor="${bg}">
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 8px;">${idx + 1}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold;">${escapeHTML(safeSheetText(b.name || '-'))}</td>
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 10px;">Tgl ${b.dueDate} / bln</td>
            <td style="text-align:right; border:1px solid #E2E8F0; padding:6px 10px; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(Number(b.amount) || 0)}</td>
            <td bgcolor="${stBg}" style="text-align:center; border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold; color:${stColor};">${b.paid ? 'Lunas' : 'Belum Lunas'}</td>
        </tr>`;
    }).join('') || `<tr><td colspan="5" style="text-align:center; border:1px solid #E2E8F0; padding:10px; color:#64748B;">Belum ada tagihan terdaftar.</td></tr>`;

    const assetRows = (state.assets || []).map((a, idx) => {
        const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        return `<tr bgcolor="${bg}">
            <td style="text-align:center; border:1px solid #E2E8F0; padding:6px 8px;">${idx + 1}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold;">${escapeHTML(safeSheetText(a.name || '-'))}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px;">${escapeHTML(safeSheetText(a.category || 'Umum'))}</td>
            <td style="border:1px solid #E2E8F0; padding:6px 10px; color:#475569;">${escapeHTML(safeSheetText(a.notes || '-'))}</td>
            <td style="text-align:right; border:1px solid #E2E8F0; padding:6px 10px; font-weight:bold; color:#072061; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(Number(a.value) || 0)}</td>
        </tr>`;
    }).join('') || `<tr><td colspan="5" style="text-align:center; border:1px solid #E2E8F0; padding:10px; color:#64748B;">Belum ada aset tercatat.</td></tr>`;

    return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head>
<meta charset="UTF-8">
<meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
<style>
  body { font-family: 'Calibri', 'Arial', sans-serif; color: #0F172A; font-size: 11pt; }
  table { border-collapse: collapse; width: 100%; }
</style>
</head>
<body>
<table>
  <tr>
    <td colspan="7" bgcolor="#072061" style="color:#FFFFFF; font-size:15pt; font-weight:bold; padding:14px 12px;">LAPORAN KEUANGAN PRIBADI &mdash; JAGASAKU</td>
  </tr>
  <tr>
    <td colspan="7" bgcolor="#E6ECFD" style="color:#072061; font-size:10pt; padding:8px 12px;">
      Pemilik: <strong>${escapeHTML(profileName)}</strong> &nbsp;|&nbsp; Tanggal Cetak: <strong>${escapeHTML(printDate)}</strong> &nbsp;|&nbsp; Mata Uang: <strong>${escapeHTML(curr.code)} (${escapeHTML(curr.symbol)})</strong>
    </td>
  </tr>
  <tr><td colspan="7" style="height:10px;"></td></tr>

  <!-- RINGKASAN EKSEKUTIF -->
  <tr>
    <td colspan="7" bgcolor="#1E3A8A" style="color:#FFFFFF; font-weight:bold; font-size:11pt; padding:8px 10px;">RINGKASAN EKSEKUTIF ARUS KAS</td>
  </tr>
  <tr bgcolor="#ECFDF5">
    <td colspan="3" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; color:#047857;">Total Pemasukan</td>
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#047857;">${escapeHTML(formatCurrency(m.totalIncome))}</td>
  </tr>
  <tr bgcolor="#FEF2F2">
    <td colspan="3" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; color:#B91C1C;">Total Pengeluaran</td>
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#B91C1C;">${escapeHTML(formatCurrency(m.totalExpense))}</td>
  </tr>
  <tr bgcolor="#F8FAFC">
    <td colspan="3" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; color:#072061;">Arus Kas Bersih (Surplus / Defisit)</td>
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:${m.netCashflow >= 0 ? '#047857' : '#B91C1C'};">${escapeHTML(formatCurrency(m.netCashflow))}</td>
  </tr>
  <tr bgcolor="#EFF6FF">
    <td colspan="3" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; color:#1D4ED8;">Total Saldo Seluruh Dompet</td>
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#1D4ED8;">${escapeHTML(formatCurrency(m.totalWalletBalance))}</td>
  </tr>
  <tr bgcolor="#FFFFFF">
    <td colspan="3" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold;">Total Nilai Portofolio Aset</td>
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right;">${escapeHTML(formatCurrency(m.totalAssets))}</td>
  </tr>
  <tr bgcolor="#FFFBEB">
    <td colspan="3" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; color:#B45309;">Tagihan Belum Lunas (${m.unpaidBillsCount})</td>
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#B45309;">${escapeHTML(formatCurrency(m.unpaidBillsTotal))}</td>
  </tr>
  <tr><td colspan="7" style="height:14px;"></td></tr>

  <!-- 1. RINGKASAN DOMPET -->
  <tr>
    <td colspan="6" bgcolor="#072061" style="color:#FFFFFF; font-weight:bold; padding:8px 10px;">1. RINGKASAN SALDO DOMPET</td>
  </tr>
  <tr bgcolor="#E6ECFD" style="color:#072061; font-weight:bold;">
    <th style="border:1px solid #CBD5E1; padding:7px 8px;">No</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Nama Dompet</th>
    <th style="border:1px solid #CBD5E1; padding:7px 8px;">Status</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:right;">Pemasukan</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:right;">Pengeluaran</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:right;">Saldo Akhir</th>
  </tr>
  ${walletRows}
  <tr bgcolor="#F1F5F9">
    <td colspan="5" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right;">TOTAL SALDO DOMPET</td>
    <td style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#072061; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(m.totalWalletBalance)}</td>
  </tr>
  <tr><td colspan="7" style="height:14px;"></td></tr>

  <!-- 2. RINCIAN TRANSAKSI -->
  <tr>
    <td colspan="7" bgcolor="#072061" style="color:#FFFFFF; font-weight:bold; padding:8px 10px;">2. RINCIAN RIWAYAT TRANSAKSI (${m.txs.length} Data)</td>
  </tr>
  <tr bgcolor="#E6ECFD" style="color:#072061; font-weight:bold;">
    <th style="border:1px solid #CBD5E1; padding:7px 8px;">No</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px;">Tanggal</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px;">Tipe</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Kategori</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Catatan</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Dompet</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:right;">Nominal (${escapeHTML(curr.code)})</th>
  </tr>
  ${txRows}
  <tr bgcolor="#ECFDF5">
    <td colspan="6" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#047857;">TOTAL PEMASUKAN</td>
    <td style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#047857; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(m.totalIncome)}</td>
  </tr>
  <tr bgcolor="#FEF2F2">
    <td colspan="6" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#B91C1C;">TOTAL PENGELUARAN</td>
    <td style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#B91C1C; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(m.totalExpense)}</td>
  </tr>
  <tr><td colspan="7" style="height:14px;"></td></tr>

  <!-- 3. TAGIHAN RUTIN -->
  <tr>
    <td colspan="5" bgcolor="#072061" style="color:#FFFFFF; font-weight:bold; padding:8px 10px;">3. DAFTAR TAGIHAN RUTIN</td>
  </tr>
  <tr bgcolor="#E6ECFD" style="color:#072061; font-weight:bold;">
    <th style="border:1px solid #CBD5E1; padding:7px 8px;">No</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Nama Tagihan</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px;">Jatuh Tempo</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:right;">Nominal</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px;">Status</th>
  </tr>
  ${billRows}
  <tr><td colspan="7" style="height:14px;"></td></tr>

  <!-- 4. PORTOFOLIO ASET -->
  <tr>
    <td colspan="5" bgcolor="#072061" style="color:#FFFFFF; font-weight:bold; padding:8px 10px;">4. PORTOFOLIO ASET &amp; INVESTASI</td>
  </tr>
  <tr bgcolor="#E6ECFD" style="color:#072061; font-weight:bold;">
    <th style="border:1px solid #CBD5E1; padding:7px 8px;">No</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Nama Aset</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Kategori</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:left;">Catatan</th>
    <th style="border:1px solid #CBD5E1; padding:7px 10px; text-align:right;">Nilai Saat Ini</th>
  </tr>
  ${assetRows}
  <tr bgcolor="#F1F5F9">
    <td colspan="4" style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right;">TOTAL NILAI ASET</td>
    <td style="border:1px solid #CBD5E1; padding:7px 10px; font-weight:bold; text-align:right; color:#072061; mso-number-format:'\\#\\,\\#\\#0';">${Math.round(m.totalAssets)}</td>
  </tr>
</table>
</body>
</html>`;
}
window.buildSpreadsheetXlsHtml = buildSpreadsheetXlsHtml;

function csvField(val) {
    const clean = safeSheetText(val).replace(/"/g, '""');
    return `"${clean}"`;
}

/**
 * Bangun laporan CSV terstruktur (UTF-8 BOM) tanpa ID mentah yang membingungkan
 */
function generateFormattedCSV() {
    const m = computeReportSummaryMetrics();
    const curr = (typeof getActiveCurrency === 'function') ? getActiveCurrency() : { code: 'IDR' };
    let csv = '\uFEFF';

    csv += 'LAPORAN KEUANGAN JAGASAKU\r\n';
    csv += `Tanggal Cetak,${csvField(new Date().toLocaleString('id-ID'))}\r\n`;
    csv += `Mata Uang,${csvField(curr.code)}\r\n\r\n`;

    csv += '=== RINGKASAN EKSEKUTIF ===\r\n';
    csv += 'Metrik,Nominal\r\n';
    csv += `Total Pemasukan,${Math.round(m.totalIncome)}\r\n`;
    csv += `Total Pengeluaran,${Math.round(m.totalExpense)}\r\n`;
    csv += `Arus Kas Bersih,${Math.round(m.netCashflow)}\r\n`;
    csv += `Total Saldo Dompet,${Math.round(m.totalWalletBalance)}\r\n`;
    csv += `Total Nilai Aset,${Math.round(m.totalAssets)}\r\n\r\n`;

    csv += '=== 1. RINGKASAN DOMPET ===\r\n';
    csv += 'No,Nama Dompet,Status,Pemasukan,Pengeluaran,Saldo Akhir\r\n';
    (state.wallets || []).forEach((w, idx) => {
        const wb = m.balMap[w.id] || { income: 0, expense: 0, balance: 0 };
        csv += `${idx + 1},${csvField(w.name)},${csvField(w.isDefault ? 'Utama' : 'Tambahan')},${Math.round(wb.income)},${Math.round(wb.expense)},${Math.round(wb.balance)}\r\n`;
    });

    csv += '\r\n=== 2. RINCIAN TRANSAKSI ===\r\n';
    csv += 'No,Tanggal,Tipe,Kategori,Catatan,Dompet,Nominal\r\n';
    m.txs.forEach((t, idx) => {
        const wallet = (state.wallets || []).find(w => w.id === t.walletId);
        const walletName = wallet ? wallet.name : '-';
        const tipeLabel = t.type === 'income' ? 'Pemasukan' : 'Pengeluaran';
        csv += `${idx + 1},${csvField(t.date || '-')},${csvField(tipeLabel)},${csvField(t.category || '-')},${csvField(t.note || '-')},${csvField(walletName)},${Math.round(Number(t.amount) || 0)}\r\n`;
    });

    csv += '\r\n=== 3. TAGIHAN RUTIN ===\r\n';
    csv += 'No,Nama Tagihan,Jatuh Tempo,Nominal,Status\r\n';
    (state.bills || []).forEach((b, idx) => {
        csv += `${idx + 1},${csvField(b.name || '-')},${csvField('Tanggal ' + b.dueDate)},${Math.round(Number(b.amount) || 0)},${csvField(b.paid ? 'Lunas' : 'Belum Lunas')}\r\n`;
    });

    csv += '\r\n=== 4. PORTOFOLIO ASET ===\r\n';
    csv += 'No,Nama Aset,Kategori,Catatan,Nilai Saat Ini\r\n';
    (state.assets || []).forEach((a, idx) => {
        csv += `${idx + 1},${csvField(a.name || '-')},${csvField(a.category || 'Umum')},${csvField(a.notes || '-')},${Math.round(Number(a.value) || 0)}\r\n`;
    });

    return csv;
}
window.generateFormattedCSV = generateFormattedCSV;

window.openExportReportModal = function () {
    const sumEl = document.getElementById('export-report-summary');
    if (sumEl) {
        const m = computeReportSummaryMetrics();
        const netColor = m.netCashflow >= 0 ? 'var(--success-color)' : 'var(--danger-color)';
        sumEl.innerHTML = `
            <div class="export-summary-grid">
                <div class="export-summary-item">
                    <span>Total Transaksi</span>
                    <strong>${m.txs.length} Catatan</strong>
                </div>
                <div class="export-summary-item">
                    <span>Saldo Dompet</span>
                    <strong>${escapeHTML(formatCurrency(m.totalWalletBalance))}</strong>
                </div>
                <div class="export-summary-item">
                    <span>Total Pemasukan</span>
                    <strong style="color:var(--success-color);">+${escapeHTML(formatCurrency(m.totalIncome))}</strong>
                </div>
                <div class="export-summary-item">
                    <span>Arus Kas Bersih</span>
                    <strong style="color:${netColor};">${escapeHTML(formatCurrency(m.netCashflow))}</strong>
                </div>
            </div>
        `;
    }
    const savedInfo = document.getElementById('export-last-saved-info');
    if (savedInfo) savedInfo.style.display = 'none';
    openModal('export-report-modal');
};

window.exportSpreadsheetXLS = function (action = 'download') {
    try {
        const htmlWorkbook = buildSpreadsheetXlsHtml();
        const dateStr = getLocalIsoDateString(new Date());
        const filename = `JagaSaku_Laporan_${dateStr}.xls`;
        const res = deliverExportFile({
            filename,
            mimeType: 'application/vnd.ms-excel;charset=utf-8;',
            content: htmlWorkbook,
            action,
            title: 'Bagikan Laporan Excel JagaSaku',
            feedbackTargetId: 'export-last-saved-info'
        });
        if (action === 'download') {
            showToast(res.mode === 'android_download'
                ? `Spreadsheet Excel disimpan ke ${res.location || 'Download/JagaSaku'}!`
                : 'Laporan Spreadsheet Excel (.xls) berhasil diunduh!', 'success');
        }
        return res;
    } catch (err) {
        console.error('exportSpreadsheetXLS error:', err);
        showToast('Gagal mengekspor spreadsheet: ' + err.message, 'error');
        return null;
    }
};

window.exportCSVReport = function (action = 'download') {
    try {
        const csvContent = generateFormattedCSV();
        const dateStr = getLocalIsoDateString(new Date());
        const filename = `JagaSaku_Report_${dateStr}.csv`;
        const res = deliverExportFile({
            filename,
            mimeType: 'text/csv;charset=utf-8;',
            content: csvContent,
            action,
            title: 'Bagikan Laporan CSV JagaSaku',
            feedbackTargetId: 'export-last-saved-info'
        });
        if (action === 'download') {
            showToast(res.mode === 'android_download'
                ? `Laporan CSV disimpan ke ${res.location || 'Download/JagaSaku'}!`
                : 'Laporan CSV rapi berhasil diunduh!', 'success');
        }
        return res;
    } catch (err) {
        console.error('exportCSVReport error:', err);
        showToast('Gagal mengekspor CSV: ' + err.message, 'error');
        return null;
    }
};

/**
 * Ekspor laporan ringkas CSV langsung (tetap kompatibel dengan pemanggilan lama)
 */
window.exportCSV = function () {
    return window.exportCSVReport('download');
};

// =====================================================================
//  SCAN STRUK — Enhanced Receipt Scanner with Tesseract.js OCR
//  Phase 2: Image pre-processing, multi-strategy parser, confidence
//  Phase 3: Items saved in transactions, detail bottom sheet
// =====================================================================

let scanHistory = JSON.parse(localStorage.getItem('cashflow_scan_history') || '[]');
let scanCurrentItems = [];
let scanRawText = '';
let scanConfidence = 0;
let scanDetectedBoxes = []; // Store interactive bounding boxes for Phase 4
let scanSelectedBoxIdx = -1;
let scanProcessedWidth = 0;
let scanProcessedHeight = 0;
let tesseractLoaded = false;
let scanLiveStream = null;
let scanLiveFlashOn = false;
let scanSelectedWalletId = '';
let scanDetectedTxType = 'expense';
let scanIgnoredDeductions = [];
let scanLastQuality = null;
let scanLiveMonitorTimer = null;

function getSelectedScanWalletId() {
    const valid = (id) => id && state.wallets.some(w => w.id === id);
    if (valid(scanSelectedWalletId)) return scanSelectedWalletId;
    const liveSel = document.getElementById('scan-live-wallet-select')?.value;
    if (valid(liveSel)) return liveSel;
    const pageSel = document.getElementById('scan-wallet-select')?.value;
    if (valid(pageSel)) return pageSel;
    const resSel = document.getElementById('scan-result-wallet-select')?.value;
    if (valid(resSel)) return resSel;
    return state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default';
}
window.getSelectedScanWalletId = getSelectedScanWalletId;

function syncScanLiveControls() {
    const incEl = document.getElementById('scan-type-income');
    const isIncome = incEl ? !!incEl.checked : (scanDetectedTxType === 'income');
    scanDetectedTxType = isIncome ? 'income' : 'expense';
    const expBtn = document.getElementById('scan-live-btn-expense');
    const incBtn = document.getElementById('scan-live-btn-income');
    const resExpBtn = document.getElementById('scan-res-btn-expense');
    const resIncBtn = document.getElementById('scan-res-btn-income');
    const badgeEl = document.getElementById('scan-detected-type-badge');
    const labelEl = document.getElementById('scan-live-wallet-label');
    const targetId = getSelectedScanWalletId();
    const targetWallet = state.wallets.find(w => w.id === targetId) || state.wallets[0];
    const walletName = targetWallet ? targetWallet.name : 'Dompet Utama';

    if (expBtn) expBtn.classList.toggle('active', !isIncome);
    if (incBtn) incBtn.classList.toggle('active', isIncome);
    if (resExpBtn) resExpBtn.classList.toggle('active', !isIncome);
    if (resIncBtn) resIncBtn.classList.toggle('active', isIncome);
    if (badgeEl) {
        badgeEl.textContent = isIncome
            ? '💰 Pemasukan · Siap Dicatat'
            : '💸 Pengeluaran · Siap Dicatat';
    }
    if (labelEl) labelEl.textContent = `${isIncome ? t('income') : t('expense')} · ${walletName}`;

    ['scan-live-wallet-select', 'scan-wallet-select', 'scan-result-wallet-select'].forEach(elId => {
        const sel = document.getElementById(elId);
        if (sel && sel.value !== targetId && Array.from(sel.options || []).some(o => o.value === targetId)) {
            sel.value = targetId;
        }
    });
}
window.syncScanLiveControls = syncScanLiveControls;

function syncScanWalletSelection(walletId) {
    if (walletId && state.wallets.some(w => w.id === walletId)) {
        scanSelectedWalletId = walletId;
    }
    syncScanLiveControls();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}
window.syncScanWalletSelection = syncScanWalletSelection;

function setScanLiveType(type) {
    const inc = document.getElementById('scan-type-income');
    const exp = document.getElementById('scan-type-expense');
    if (type === 'income' && inc) inc.checked = true;
    else if (exp) exp.checked = true;
    syncScanLiveControls();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}
window.setScanLiveType = setScanLiveType;

async function openLiveScanCamera() {
    const overlay = document.getElementById('scan-live-camera-overlay');
    const video = document.getElementById('scan-live-video');
    if (!overlay || !video) return;

    if (typeof populateWalletSelectors === 'function') populateWalletSelectors();
    syncScanLiveControls();
    scanLiveFlashOn = false;
    const flashIcon = document.getElementById('scan-live-flash-icon');
    const flashBtn = document.getElementById('scan-live-flash-btn');
    if (flashIcon) flashIcon.textContent = 'flash_off';
    if (flashBtn) flashBtn.classList.remove('active');

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        showToast('Kamera live tidak tersedia, gunakan Ambil Foto / Galeri.', 'info');
        return;
    }

    try {
        stopLiveScanCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1920 },
                height: { ideal: 1080 }
            },
            audio: false
        });
        scanLiveStream = stream;
        video.srcObject = stream;
        overlay.classList.add('active');
        if (typeof video.play === 'function') {
            video.play().catch(() => { });
        }
        // Deteksi dukungan lampu kilat/torch
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function' && flashBtn) {
            const caps = track.getCapabilities();
            flashBtn.style.visibility = caps && caps.torch ? 'visible' : 'hidden';
        }
        startLiveCameraQualityMonitor();
    } catch (err) {
        console.warn('Live camera unavailable or denied:', err);
        overlay.classList.remove('active');
        showToast('Izin kamera belum aktif. Anda dapat memilih foto dari galeri atau menekan Ambil Foto.', 'warning');
    }
}
window.openLiveScanCamera = openLiveScanCamera;

function stopLiveCameraQualityMonitor() {
    if (scanLiveMonitorTimer) {
        clearInterval(scanLiveMonitorTimer);
        scanLiveMonitorTimer = null;
    }
}

function startLiveCameraQualityMonitor() {
    stopLiveCameraQualityMonitor();
    const video = document.getElementById('scan-live-video');
    if (!video || typeof document === 'undefined') return;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 96;
    sampleCanvas.height = 128;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    const runCheck = () => {
        const overlay = document.getElementById('scan-live-camera-overlay');
        if (!overlay || !overlay.classList.contains('active')) {
            stopLiveCameraQualityMonitor();
            return;
        }
        if (!video.videoWidth || !video.videoHeight || !sampleCtx) return;

        sampleCtx.drawImage(video, 0, 0, sampleCanvas.width, sampleCanvas.height);
        const q = analyzeFrameQualityMetrics(sampleCtx, sampleCanvas.width, sampleCanvas.height);

        const lightPill = document.getElementById('scan-live-light-pill');
        const focusPill = document.getElementById('scan-live-focus-pill');
        const guideEl = document.getElementById('scan-live-guide');
        const hintEl = document.getElementById('scan-live-guide-hint');
        const flashBtn = document.getElementById('scan-live-flash-btn');

        const isDark = q.meanLuma < 68;
        const isGlare = q.glareRatio > 0.35;
        const isBlurry = q.variance < 48;

        if (lightPill) {
            lightPill.className = `scan-live-q-pill ${(isDark || isGlare) ? 'is-warn' : 'is-ok'}`;
            lightPill.textContent = isDark
                ? '💡 Kurang Cahaya (Nyalakan Flash)'
                : (isGlare ? '☀️ Terlalu Silau / Pantulan' : '💡 Cahaya Pas ✓');
        }
        if (focusPill) {
            focusPill.className = `scan-live-q-pill ${isBlurry ? 'is-warn' : 'is-ok'}`;
            focusPill.textContent = isBlurry ? '〰️ Tahan Stabil / Fokus' : '🎯 Fokus Tajam ✓';
        }
        if (flashBtn) {
            flashBtn.classList.toggle('suggest-flash', isDark && !scanLiveFlashOn);
        }
        if (guideEl) {
            guideEl.classList.toggle('is-ready', !isDark && !isGlare && !isBlurry);
            guideEl.classList.toggle('is-warn', isDark || isGlare || isBlurry);
        }
        if (hintEl) {
            hintEl.textContent = isDark
                ? 'Tambah cahaya atau nyalakan Flash agar angka jelas'
                : (isGlare ? 'Miringkan tipis struk agar tidak memantulkan cahaya'
                    : (isBlurry ? 'Tahan HP stabil 20–30 cm dari struk' : 'Posisi & cahaya bagus! Ketuk tombol foto'));
        }
    };

    runCheck();
    scanLiveMonitorTimer = setInterval(runCheck, 450);
}

function stopLiveScanCamera() {
    stopLiveCameraQualityMonitor();
    if (scanLiveStream) {
        try {
            scanLiveStream.getTracks().forEach(track => track.stop());
        } catch (e) { }
        scanLiveStream = null;
    }
    const video = document.getElementById('scan-live-video');
    if (video) {
        try { video.srcObject = null; } catch (e) { }
    }
    scanLiveFlashOn = false;
}
window.stopLiveScanCamera = stopLiveScanCamera;

function closeLiveScanCamera() {
    stopLiveScanCamera();
    const overlay = document.getElementById('scan-live-camera-overlay');
    if (overlay) overlay.classList.remove('active');
}
window.closeLiveScanCamera = closeLiveScanCamera;

async function toggleScanCameraFlash() {
    if (!scanLiveStream) return;
    const track = scanLiveStream.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    try {
        scanLiveFlashOn = !scanLiveFlashOn;
        await track.applyConstraints({ advanced: [{ torch: scanLiveFlashOn }] });
        const flashIcon = document.getElementById('scan-live-flash-icon');
        const flashBtn = document.getElementById('scan-live-flash-btn');
        if (flashIcon) flashIcon.textContent = scanLiveFlashOn ? 'flash_on' : 'flash_off';
        if (flashBtn) flashBtn.classList.toggle('active', scanLiveFlashOn);
    } catch (e) {
        scanLiveFlashOn = false;
        showToast('Lampu kilat tidak didukung di kamera ini.', 'info');
    }
}
window.toggleScanCameraFlash = toggleScanCameraFlash;

function openScanGalleryFromCamera() {
    closeLiveScanCamera();
    const fileInput = document.getElementById('scan-file-input');
    if (fileInput) fileInput.click();
}
window.openScanGalleryFromCamera = openScanGalleryFromCamera;

function openScanSystemCameraFallback() {
    closeLiveScanCamera();
    const camInput = document.getElementById('scan-camera-input');
    if (camInput) camInput.click();
}
window.openScanSystemCameraFallback = openScanSystemCameraFallback;

function captureLiveScanPhoto() {
    const video = document.getElementById('scan-live-video');
    if (!video || !video.videoWidth || !video.videoHeight) {
        showToast('Kamera belum siap, tunggu sebentar...', 'info');
        return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactMedium();
    closeLiveScanCamera();

    const img = document.getElementById('scan-preview-img');
    const placeholder = document.getElementById('scan-placeholder');
    const previewContainer = document.getElementById('scan-preview-container');
    if (img) img.src = dataUrl;
    if (placeholder) placeholder.style.display = 'none';
    if (previewContainer) previewContainer.style.display = 'block';
    processReceiptOCR(dataUrl);
}
window.captureLiveScanPhoto = captureLiveScanPhoto;

function initScanStruk() {
    if (typeof closeLiveScanCamera === 'function') {
        const overlay = document.getElementById('scan-live-camera-overlay');
        if (overlay && overlay.classList.contains('active')) {
            closeLiveScanCamera();
        }
    }
    if (typeof populateWalletSelectors === 'function') populateWalletSelectors();
    if (typeof syncScanLiveControls === 'function') syncScanLiveControls();
    renderScanHistory();
}

// ---- Load Tesseract.js lazily from local offline vendor bundle ----
function loadTesseract() {
    return new Promise((resolve, reject) => {
        if (window.Tesseract) { resolve(); return; }
        const script = document.createElement('script');
        script.src = './vendor/tesseract/tesseract.min.js';
        script.onload = () => { tesseractLoaded = true; resolve(); };
        script.onerror = () => reject(new Error('Gagal memuat OCR engine lokal'));
        document.head.appendChild(script);
    });
}

// ---- Bind scan buttons ----
document.addEventListener('DOMContentLoaded', () => {
    const cameraBtn = document.getElementById('scan-camera-btn');
    const uploadBtn = document.getElementById('scan-upload-btn');
    const fileInput = document.getElementById('scan-file-input');
    const cameraInput = document.getElementById('scan-camera-input');
    const removeBtn = document.getElementById('scan-remove-btn');
    const saveBtn = document.getElementById('scan-save-btn');
    const editBtn = document.getElementById('scan-edit-btn');
    const resetBtn = document.getElementById('scan-reset-btn');

    if (cameraBtn) cameraBtn.addEventListener('click', () => {
        if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
            openLiveScanCamera();
        } else if (cameraInput) {
            cameraInput.click();
        }
    });
    if (uploadBtn) uploadBtn.addEventListener('click', () => fileInput && fileInput.click());

    if (fileInput) fileInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) handleScanFile(f);
        e.target.value = '';
    });
    if (cameraInput) cameraInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) handleScanFile(f);
        e.target.value = '';
    });
    if (removeBtn) removeBtn.addEventListener('click', resetScan);
    if (saveBtn) saveBtn.addEventListener('click', saveScanAsTransaction);
    if (editBtn) editBtn.addEventListener('click', editScanManual);
    if (resetBtn) resetBtn.addEventListener('click', resetScan);
});

function readScanFileAsArrayBuffer(file) {
    if (!file) return Promise.resolve(new ArrayBuffer(0));
    if (typeof file.arrayBuffer === 'function') {
        return file.arrayBuffer();
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result || new ArrayBuffer(0));
        reader.onerror = () => reject(reader.error || new Error('Failed to read file bytes'));
        reader.readAsArrayBuffer(file);
    });
}

function uint8ToBase64Chunked(bytes) {
    let binary = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(binary);
}

async function decompressFlatePdfBytes(uint8Slice) {
    if (typeof DecompressionStream === 'function') {
        for (const fmt of ['deflate', 'deflate-raw']) {
            try {
                const ds = new DecompressionStream(fmt);
                const ab = await new Response(new Blob([uint8Slice]).stream().pipeThrough(ds)).arrayBuffer();
                return new Uint8Array(ab);
            } catch (e) {}
        }
    }
    try {
        if (typeof require === 'function') {
            const zlib = require('zlib');
            if (zlib && typeof zlib.inflateSync === 'function') {
                return new Uint8Array(zlib.inflateSync(Buffer.from(uint8Slice)));
            }
        }
    } catch (e) {}
    return null;
}

function bytesToLatin1String(bytes) {
    let out = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
        out += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return out;
}

function decodePdfLiteralString(rawLiteral) {
    let out = '';
    for (let i = 0; i < rawLiteral.length; i++) {
        const ch = rawLiteral[i];
        if (ch === '\\' && i + 1 < rawLiteral.length) {
            const nx = rawLiteral[i + 1];
            if (nx === 'n') { out += '\n'; i++; continue; }
            if (nx === 'r') { out += ' '; i++; continue; }
            if (nx === 't') { out += ' '; i++; continue; }
            if (nx === 'b' || nx === 'f') { i++; continue; }
            if (nx === '(' || nx === ')' || nx === '\\') { out += nx; i++; continue; }
            if (/[0-7]/.test(nx)) {
                const oct = rawLiteral.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
                out += String.fromCharCode(parseInt(oct, 8));
                i += oct.length;
                continue;
            }
            out += nx;
            i++;
        } else {
            out += ch;
        }
    }
    return out;
}

function decodePdfHexString(hexRaw, cmap) {
    const clean = String(hexRaw || '').replace(/[^0-9A-Fa-f]/g, '');
    if (!clean) return '';
    const padded = clean.length % 2 === 1 ? clean + '0' : clean;
    if (cmap && cmap.size > 0) {
        let mapped = '';
        let step = 2;
        for (const k of cmap.keys()) {
            if (k.length === 4) { step = 4; break; }
        }
        if (padded.length % step === 0) {
            let hit = 0;
            for (let i = 0; i < padded.length; i += step) {
                const code = padded.slice(i, i + step).toUpperCase();
                if (cmap.has(code)) {
                    mapped += cmap.get(code);
                    hit++;
                } else if (step === 2) {
                    const byteVal = parseInt(code, 16);
                    mapped += (byteVal >= 32 && byteVal <= 126) ? String.fromCharCode(byteVal) : '';
                }
            }
            if (hit > 0) return mapped;
        }
    }
    if (padded.startsWith('FEFF') && padded.length >= 8) {
        let u16 = '';
        for (let i = 4; i + 3 < padded.length; i += 4) {
            const cp = parseInt(padded.slice(i, i + 4), 16);
            if (cp >= 32) u16 += String.fromCharCode(cp);
        }
        return u16;
    }
    let ascii = '';
    for (let i = 0; i < padded.length; i += 2) {
        const b = parseInt(padded.slice(i, i + 2), 16);
        if (b >= 32 && b <= 126) ascii += String.fromCharCode(b);
    }
    return ascii;
}

function parsePdfToUnicodeMap(streamStr, cmap) {
    if (!streamStr || (!streamStr.includes('beginbfchar') && !streamStr.includes('beginbfrange'))) return;
    const bfcharBlocks = streamStr.matchAll(/beginbfchar([\s\S]*?)endbfchar/g);
    for (const blk of bfcharBlocks) {
        const pairs = blk[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
        for (const p of pairs) {
            const dst = p[2].match(/.{1,4}/g).map(h => String.fromCharCode(parseInt(h, 16))).join('');
            cmap.set(p[1].toUpperCase(), dst);
        }
    }
    const bfrangeBlocks = streamStr.matchAll(/beginbfrange([\s\S]*?)endbfrange/g);
    for (const blk of bfrangeBlocks) {
        const ranges = blk[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
        for (const r of ranges) {
            const start = parseInt(r[1], 16);
            const end = parseInt(r[2], 16);
            let dstCp = parseInt(r[3], 16);
            const hexWidth = r[1].length;
            if (end - start <= 256) {
                for (let code = start; code <= end; code++, dstCp++) {
                    cmap.set(code.toString(16).toUpperCase().padStart(hexWidth, '0'), String.fromCharCode(dstCp));
                }
            }
        }
    }
}

function extractTextOperatorsFromPdfContent(contentStr, cmap, pageHeight = 842) {
    const items = [];
    const btBlocks = contentStr.matchAll(/\bBT\b([\s\S]*?)\bET\b/g);
    for (const blk of btBlocks) {
        const body = blk[1];
        let x = 0;
        let y = 0;
        let leading = 14;
        let fontSize = 11;
        let i = 0;
        const len = body.length;
        const readParen = (startIdx) => {
            let depth = 1;
            let j = startIdx + 1;
            let buf = '';
            while (j < len && depth > 0) {
                const c = body[j];
                if (c === '\\' && j + 1 < len) {
                    buf += c + body[j + 1];
                    j += 2;
                    continue;
                }
                if (c === '(') depth++;
                else if (c === ')') {
                    depth--;
                    if (depth === 0) break;
                }
                buf += c;
                j++;
            }
            return { raw: buf, nextIdx: j + 1 };
        };

        const tokens = [];
        while (i < len) {
            const ch = body[i];
            if (/\s/.test(ch)) { i++; continue; }
            if (ch === '%') {
                const nl = body.indexOf('\n', i);
                i = nl === -1 ? len : nl + 1;
                continue;
            }
            if (ch === '(') {
                const p = readParen(i);
                tokens.push({ t: 'str', v: decodePdfLiteralString(p.raw) });
                i = p.nextIdx;
                continue;
            }
            if (ch === '<' && body[i + 1] !== '<') {
                const end = body.indexOf('>', i + 1);
                if (end !== -1) {
                    tokens.push({ t: 'str', v: decodePdfHexString(body.slice(i + 1, end), cmap) });
                    i = end + 1;
                    continue;
                }
            }
            if (ch === '[' || ch === ']') {
                tokens.push({ t: 'sym', v: ch });
                i++;
                continue;
            }
            const rest = body.slice(i);
            const m = rest.match(/^([^\s\[\]()<>\/%]+|\/[^\s\[\]()<>\/%]+)/);
            if (m) {
                const word = m[1];
                i += word.length;
                if (word === 'Tm' && tokens.length >= 6) {
                    const vals = tokens.splice(-6).map(tk => parseFloat(tk.v) || 0);
                    x = vals[4];
                    y = vals[5];
                } else if ((word === 'Td' || word === 'TD') && tokens.length >= 2) {
                    const vals = tokens.splice(-2).map(tk => parseFloat(tk.v) || 0);
                    x += vals[0];
                    y += vals[1];
                    if (word === 'TD' && vals[1] !== 0) leading = Math.abs(vals[1]);
                } else if (word === 'TL' && tokens.length >= 1) {
                    leading = Math.abs(parseFloat(tokens.pop().v) || 14);
                } else if (word === 'Tf' && tokens.length >= 2) {
                    const sz = Math.abs(parseFloat(tokens[tokens.length - 1].v) || 11);
                    if (sz >= 4 && sz <= 72) fontSize = sz;
                    tokens.splice(-2);
                } else if (word === 'T*') {
                    y -= leading;
                } else if (word === 'Tj' || word === '\'' || word === '"') {
                    if (word === '\'' || word === '"') y -= leading;
                    const last = tokens.pop();
                    if (word === '"' && tokens.length >= 2) tokens.splice(-2);
                    if (last && last.t === 'str' && last.v) {
                        items.push({ text: last.v, x, y, fontSize, pageHeight });
                        x += last.v.length * fontSize * 0.45;
                    }
                } else if (word === 'TJ') {
                    let depth = 0;
                    const collected = [];
                    while (tokens.length > 0) {
                        const tk = tokens.pop();
                        if (tk.t === 'sym' && tk.v === ']') { depth++; continue; }
                        if (tk.t === 'sym' && tk.v === '[') { if (depth <= 1) break; depth--; continue; }
                        collected.unshift(tk);
                    }
                    let joined = '';
                    for (const tk of collected) {
                        if (tk.t === 'str') joined += tk.v;
                        else if (!isNaN(parseFloat(tk.v)) && parseFloat(tk.v) < -180) joined += ' ';
                    }
                    if (joined.trim()) {
                        items.push({ text: joined, x, y, fontSize, pageHeight });
                        x += joined.length * fontSize * 0.45;
                    }
                } else {
                    tokens.push({ t: 'op', v: word });
                }
            } else {
                i++;
            }
        }
    }
    return items;
}

async function extractPdfDigitalDocument(arrayBuffer) {
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer || new ArrayBuffer(0));
    if (bytes.length < 8) return { text: '', words: [], lines: [], pageSize: { w: 595, h: 842 }, embeddedImages: [] };
    const latin = bytesToLatin1String(bytes);

    let pageW = 595;
    let pageH = 842;
    const mbMatch = latin.match(/\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*\]/);
    if (mbMatch) {
        const bw = Math.abs(parseFloat(mbMatch[3]) - parseFloat(mbMatch[1]));
        const bh = Math.abs(parseFloat(mbMatch[4]) - parseFloat(mbMatch[2]));
        if (bw >= 100 && bw <= 3000) pageW = bw;
        if (bh >= 100 && bh <= 4000) pageH = bh;
    }

    const decompressedTextStreams = [];
    const embeddedImages = [];
    const cmap = new Map();

    let searchIdx = 0;
    let pageStreamCount = 0;
    while (searchIdx < latin.length) {
        const stIdx = latin.indexOf('stream', searchIdx);
        if (stIdx === -1) break;
        const dictStart = Math.max(0, latin.lastIndexOf('<<', stIdx));
        const dictStr = latin.slice(dictStart, stIdx);

        let dataStart = stIdx + 6;
        if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
        else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;

        const endIdx = latin.indexOf('endstream', dataStart);
        if (endIdx === -1) break;
        let dataEnd = endIdx;
        if (bytes[dataEnd - 1] === 10 && bytes[dataEnd - 2] === 13) dataEnd -= 2;
        else if (bytes[dataEnd - 1] === 10 || bytes[dataEnd - 1] === 13) dataEnd -= 1;

        const streamSlice = bytes.subarray(dataStart, Math.max(dataStart, dataEnd));
        const isImage = /\/Subtype\s*\/Image/i.test(dictStr);
        const isDct = /\/DCTDecode/i.test(dictStr);
        const isFlate = /\/FlateDecode/i.test(dictStr);

        if (isImage && isDct && streamSlice.length >= 1024) {
            embeddedImages.push({
                mime: 'image/jpeg',
                size: streamSlice.length,
                dataUrl: 'data:image/jpeg;base64,' + uint8ToBase64Chunked(streamSlice)
            });
        } else if (!isImage && streamSlice.length > 0 && streamSlice.length < 4 * 1024 * 1024) {
            let decodedStr = '';
            if (isFlate) {
                const rawUnzipped = await decompressFlatePdfBytes(streamSlice);
                if (rawUnzipped) decodedStr = bytesToLatin1String(rawUnzipped);
            } else {
                decodedStr = latin.slice(dataStart, dataEnd);
            }
            if (decodedStr) {
                parsePdfToUnicodeMap(decodedStr, cmap);
                if (/\bBT\b[\s\S]*?\bET\b/.test(decodedStr)) {
                    decompressedTextStreams.push({ content: decodedStr, pageOffsetIdx: pageStreamCount });
                    pageStreamCount++;
                }
            }
        }
        searchIdx = endIdx + 9;
    }

    embeddedImages.sort((a, b) => b.size - a.size);

    const words = [];
    decompressedTextStreams.forEach((entry) => {
        const yPageBase = entry.pageOffsetIdx * pageH;
        const fragments = extractTextOperatorsFromPdfContent(entry.content, cmap, pageH);
        fragments.forEach(frag => {
            const topY = yPageBase + (pageH - frag.y);
            const parts = String(frag.text || '').split(/\s+/).filter(Boolean);
            let curX = Math.max(0, frag.x);
            parts.forEach(part => {
                const wEst = Math.max(8, part.length * (frag.fontSize || 11) * 0.52);
                const hEst = Math.max(10, (frag.fontSize || 11) * 1.1);
                words.push({
                    text: part,
                    confidence: 98,
                    bbox: {
                        x0: curX,
                        y0: Math.max(0, topY - hEst),
                        x1: curX + wEst,
                        y1: Math.max(4, topY + 2)
                    }
                });
                curX += wEst + 5;
            });
        });
    });

    const grouped = clusterWordsBySpatialCoordinates({ words, lines: [] });
    const lines = grouped.map(gl => ({
        text: gl.text,
        confidence: 98,
        bbox: gl.tokens[0]?.bbox || null,
        words: gl.tokens
    }));
    const fullText = lines.map(l => l.text).join('\n');

    return {
        text: fullText,
        words,
        lines,
        confidence: lines.length > 0 ? 98 : 0,
        pageSize: { w: pageW, h: Math.max(pageH, pageStreamCount * pageH) },
        pageCount: Math.max(1, pageStreamCount),
        embeddedImages
    };
}
window.extractPdfDigitalDocument = extractPdfDigitalDocument;

function renderSyntheticPdfPreviewCanvas(doc) {
    const outW = 1000;
    const rawW = doc?.pageSize?.w || 595;
    const rawH = Math.min(2600, doc?.pageSize?.h || 842);
    const scale = outW / rawW;
    const outH = Math.max(480, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';

    const scaledWords = (doc.words || []).map(w => ({
        ...w,
        bbox: w.bbox ? {
            x0: Math.round(w.bbox.x0 * scale),
            y0: Math.round(w.bbox.y0 * scale),
            x1: Math.round(w.bbox.x1 * scale),
            y1: Math.round(w.bbox.y1 * scale)
        } : null
    }));
    scaledWords.forEach(w => {
        if (!w.bbox || w.bbox.y1 > outH) return;
        const h = Math.max(12, Math.min(34, w.bbox.y1 - w.bbox.y0));
        ctx.font = `600 ${Math.round(h * 0.85)}px monospace`;
        ctx.fillText(w.text, w.bbox.x0, Math.max(18, w.bbox.y1 - 2));
    });

    scanProcessedWidth = outW;
    scanProcessedHeight = outH;
    scanDisplayPreviewUrl = canvas.toDataURL('image/png');
    return {
        previewUrl: scanDisplayPreviewUrl,
        scaledWords,
        scaledLines: clusterWordsBySpatialCoordinates({ words: scaledWords, lines: [] }).map(gl => ({
            text: gl.text,
            confidence: 98,
            bbox: gl.tokens[0]?.bbox || null,
            words: gl.tokens
        }))
    };
}

async function processReceiptPDF(fileOrBuffer) {
    const processing = document.getElementById('scan-processing');
    const result = document.getElementById('scan-result');
    const progressFill = document.getElementById('scan-progress-fill');
    const progressSub = document.getElementById('scan-processing-sub');
    const placeholder = document.getElementById('scan-placeholder');
    const previewContainer = document.getElementById('scan-preview-container');
    const previewImg = document.getElementById('scan-preview-img');

    if (placeholder) placeholder.style.display = 'none';
    if (previewContainer) previewContainer.style.display = 'block';
    if (processing) processing.style.display = 'block';
    if (result) result.style.display = 'none';
    if (progressFill) progressFill.style.width = '18%';
    if (progressSub) progressSub.textContent = 'Membaca struktur & teks dokumen PDF...';

    try {
        const ab = (fileOrBuffer instanceof ArrayBuffer || ArrayBuffer.isView(fileOrBuffer))
            ? (fileOrBuffer instanceof ArrayBuffer ? fileOrBuffer : fileOrBuffer.buffer)
            : await readScanFileAsArrayBuffer(fileOrBuffer);
        const bytes = new Uint8Array(ab);

        // Layer 1: Ekstraksi teks PDF digital + koordinat spasial + gambar tertanam
        const digitalDoc = await extractPdfDigitalDocument(bytes);
        const readableWords = (digitalDoc.words || []).filter(w => /[A-Za-z0-9]{2,}/.test(w.text)).length;
        const hasPrices = /\d{1,3}(?:[.,]\d{3})+|\d{4,7}/.test(digitalDoc.text || '');
        const digitalValid = digitalDoc.lines.length >= 2 && readableWords >= 4 && hasPrices;

        // Layer 2: Coba render halaman PDF asli menggunakan Android Native PdfRenderer bila tersedia
        let nativePage1 = null;
        if (window.AndroidFileBridge && typeof window.AndroidFileBridge.renderPdfPageToImage === 'function') {
            try {
                if (progressFill) progressFill.style.width = '38%';
                if (progressSub) progressSub.textContent = 'Merender halaman PDF resolusi tinggi...';
                const b64 = uint8ToBase64Chunked(bytes);
                const nativeRes = JSON.parse(window.AndroidFileBridge.renderPdfPageToImage(b64, 0, 1550) || '{}');
                if (nativeRes && nativeRes.success && nativeRes.imageData) {
                    nativePage1 = nativeRes;
                }
            } catch (nativeErr) {
                console.warn('Native PdfRenderer warning:', nativeErr);
            }
        }

        if (digitalValid) {
            let scaledWords = digitalDoc.words;
            let scaledLines = digitalDoc.lines;
            if (nativePage1) {
                const scaleX = (nativePage1.width || 1550) / (digitalDoc.pageSize?.w || 595);
                const singlePageH = (digitalDoc.pageSize?.h || 842) / Math.max(1, digitalDoc.pageCount || 1);
                const scaleY = (nativePage1.height || 2000) / Math.max(100, singlePageH);
                scaledWords = digitalDoc.words.map(w => ({
                    ...w,
                    bbox: w.bbox ? {
                        x0: Math.round(w.bbox.x0 * scaleX),
                        y0: Math.round(w.bbox.y0 * scaleY),
                        x1: Math.round(w.bbox.x1 * scaleX),
                        y1: Math.round(w.bbox.y1 * scaleY)
                    } : null
                }));
                scaledLines = digitalDoc.lines;
                scanProcessedWidth = nativePage1.width || 1550;
                scanProcessedHeight = nativePage1.height || 2000;
                scanDisplayPreviewUrl = nativePage1.imageData;
            } else {
                const rendered = renderSyntheticPdfPreviewCanvas(digitalDoc);
                scaledWords = rendered.scaledWords;
                scaledLines = rendered.scaledLines;
            }

            if (previewImg && scanDisplayPreviewUrl) previewImg.src = scanDisplayPreviewUrl;
            scanRawText = digitalDoc.text;
            scanConfidence = 98;
            scanLastQuality = { variance: 999, meanLuma: 255, glareRatio: 0, issues: [], severity: 'ok', isPdfDigital: true };
            if (progressFill) progressFill.style.width = '100%';
            if (progressSub) progressSub.textContent = 'Dokumen PDF terbaca akurat!';
            if (processing) processing.style.display = 'none';
            parseReceiptText(digitalDoc.text, 98, {
                text: digitalDoc.text,
                confidence: 98,
                words: scaledWords,
                lines: scaledLines
            });
            return;
        }

        // Layer 2 OCR fallback: Scanned PDF rendered natively via Android PdfRenderer
        if (nativePage1 && nativePage1.imageData) {
            if (previewImg) previewImg.src = nativePage1.imageData;
            await processReceiptOCR(nativePage1.imageData, { isPdfRender: true, skipQualityGate: true });
            if (scanDetectedTotal <= 0 && nativePage1.pageCount > 1 && window.AndroidFileBridge.renderPdfPageToImage) {
                const b64 = uint8ToBase64Chunked(bytes);
                const nativePage2 = JSON.parse(window.AndroidFileBridge.renderPdfPageToImage(b64, 1, 1550) || '{}');
                if (nativePage2 && nativePage2.success && nativePage2.imageData) {
                    if (previewImg) previewImg.src = nativePage2.imageData;
                    await processReceiptOCR(nativePage2.imageData, { isPdfRender: true, skipQualityGate: true });
                }
            }
            return;
        }

        // Layer 3 fallback: Embedded JPEG inside PDF on browser environments
        if (digitalDoc.embeddedImages && digitalDoc.embeddedImages.length > 0) {
            const imgUrl = digitalDoc.embeddedImages[0].dataUrl;
            if (previewImg) previewImg.src = imgUrl;
            await processReceiptOCR(imgUrl, { isPdfRender: true, skipQualityGate: true });
            return;
        }

        if (processing) processing.style.display = 'none';
        showToast('Teks di dalam PDF tidak terbaca (mungkin terenkripsi atau berupa gambar non-JPEG di browser).', 'warning');
    } catch (err) {
        console.error('PDF OCR Error:', err);
        if (processing) processing.style.display = 'none';
        showToast('Gagal memproses file PDF: ' + (err.message || err), 'error');
    }
}
window.processReceiptPDF = processReceiptPDF;

function handleScanFile(file) {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (isPdf) {
        processReceiptPDF(file);
        return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = document.getElementById('scan-preview-img');
        const placeholder = document.getElementById('scan-placeholder');
        const previewContainer = document.getElementById('scan-preview-container');
        if (img) img.src = e.target.result;
        if (placeholder) placeholder.style.display = 'none';
        if (previewContainer) previewContainer.style.display = 'block';
        processReceiptOCR(e.target.result, { isFileUpload: true, fileName: file.name || '' });
    };
    reader.readAsDataURL(file);
}

// ============================================================
// IMAGE PRE-PROCESSING — Adaptive PaddleOCR-Inspired Pipeline
// Phase 1: Laplacian Blur Assessment, CLAHE Contrast Adaptation,
// Auto-Deskew Rotation, and Unsharp Mask Sharpening
// ============================================================

/**
 * Assess image blurriness using Laplacian operator variance
 * Returns a blur score and recommendation
 */
function analyzeFrameQualityMetrics(ctx, width, height) {
    const sampleW = Math.min(width, 280);
    const sampleH = Math.min(height, 280);
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleW;
    sampleCanvas.height = sampleH;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    sampleCtx.drawImage(ctx.canvas, 0, 0, sampleW, sampleH);

    const imgData = sampleCtx.getImageData(0, 0, sampleW, sampleH);
    const d = imgData.data;

    const totalPx = sampleW * sampleH;
    const gray = new Float32Array(totalPx);
    let lumaSum = 0;
    let glareCount = 0;
    let darkCount = 0;
    let borderSum = 0;
    let borderCnt = 0;

    for (let y = 0; y < sampleH; y++) {
        for (let x = 0; x < sampleW; x++) {
            const j = y * sampleW + x;
            const i = j * 4;
            const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            gray[j] = luma;
            lumaSum += luma;
            if (luma >= 246) glareCount++;
            if (luma <= 55) darkCount++;
            if (x < 6 || x >= sampleW - 6 || y < 6 || y >= sampleH - 6) {
                borderSum += luma;
                borderCnt++;
            }
        }
    }

    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < sampleH - 1; y++) {
        const row = y * sampleW;
        for (let x = 1; x < sampleW - 1; x++) {
            const idx = row + x;
            const lap = gray[idx - sampleW] + gray[idx + sampleW] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
            sum += lap;
            sumSq += lap * lap;
            count++;
        }
    }

    const mean = sum / (count || 1);
    const variance = Math.round((sumSq / (count || 1)) - (mean * mean));
    const meanLuma = Math.round(lumaSum / (totalPx || 1));
    const borderLuma = Math.round(borderSum / (borderCnt || 1));
    const glareRatio = +(glareCount / (totalPx || 1)).toFixed(2);
    const darkRatio = +(darkCount / (totalPx || 1)).toFixed(2);
    const isDarkModeUi = meanLuma < 118 && (darkRatio >= 0.42 || borderLuma < 112) && variance >= 42;

    const issues = [];
    if (variance < 60 && !isDarkModeUi) issues.push('blur');
    if (meanLuma < 65 && !isDarkModeUi) issues.push('dark');
    if ((glareRatio > 0.35 || meanLuma > 232) && borderLuma < 238) issues.push('glare');

    let severity = 'ok';
    if (!isDarkModeUi && (variance < 35 || meanLuma < 45 || (glareRatio > 0.65 && borderLuma < 238))) {
        severity = 'critical';
    } else if (issues.length > 0) {
        severity = 'warn';
    }

    return {
        variance,
        isBlurry: variance < 60,
        meanLuma,
        borderLuma,
        glareRatio,
        darkRatio,
        isDarkModeUi,
        issues,
        severity
    };
}

/**
 * Estimate skew angle using horizontal projection profile variance
 * and rotate image to align text horizontally (Auto-Deskew)
 */
function autoDeskewImage(canvas, ctx) {
    const sampleW = 320;
    const sampleH = Math.round((canvas.height / canvas.width) * sampleW);
    if (sampleH <= 0) return 0;

    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = sampleW;
    smallCanvas.height = sampleH;
    const sCtx = smallCanvas.getContext('2d');
    sCtx.fillStyle = '#FFFFFF';
    sCtx.fillRect(0, 0, sampleW, sampleH);
    sCtx.drawImage(canvas, 0, 0, sampleW, sampleH);

    const imgData = sCtx.getImageData(0, 0, sampleW, sampleH);
    const d = imgData.data;

    // Ukur tingkat kemiringan dari piksel teks gelap relatif (< 185) yang dinormalisasi per baris
    const evalVarianceAtAngle = (angleDeg) => {
        const rad = (angleDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const halfW = sampleW / 2;
        const halfH = sampleH / 2;

        const proj = [];
        for (let y = 10; y < sampleH - 10; y += 2) {
            let rowSum = 0;
            let rowHits = 0;
            for (let x = 10; x < sampleW - 10; x += 3) {
                const rx = Math.round((x - halfW) * cos - (y - halfH) * sin + halfW);
                const ry = Math.round((x - halfW) * sin + (y - halfH) * cos + halfH);
                if (rx >= 0 && rx < sampleW && ry >= 0 && ry < sampleH) {
                    const idx = (ry * sampleW + rx) * 4;
                    const luma = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
                    if (luma < 185) rowSum += (185 - luma);
                    rowHits++;
                }
            }
            if (rowHits > 10) proj.push(rowSum / rowHits);
        }
        if (proj.length === 0) return 0;
        let pSum = 0, pSumSq = 0;
        for (let i = 0; i < proj.length; i++) {
            pSum += proj[i];
            pSumSq += proj[i] * proj[i];
        }
        const mean = pSum / proj.length;
        return (pSumSq / proj.length) - (mean * mean);
    };

    const zeroVariance = evalVarianceAtAngle(0);
    let bestAngle = 0;
    let maxVariance = zeroVariance;

    for (let angle = -8; angle <= 8; angle += 1.0) {
        if (Math.abs(angle) < 0.5) continue;
        const variance = evalVarianceAtAngle(angle);
        if (variance > maxVariance * 1.12 && variance > maxVariance) {
            maxVariance = variance;
            bestAngle = angle;
        }
    }

    // Putar kanvas jika kemiringan nyata terdeteksi (>= 1.5 derajat) dengan latar putih bersih (bukan clearRect hitam!)
    if (Math.abs(bestAngle) >= 1.5) {
        const copy = document.createElement('canvas');
        copy.width = canvas.width;
        copy.height = canvas.height;
        const cCtx = copy.getContext('2d');
        cCtx.fillStyle = '#FFFFFF';
        cCtx.fillRect(0, 0, copy.width, copy.height);
        cCtx.drawImage(canvas, 0, 0);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((-bestAngle * Math.PI) / 180);
        ctx.drawImage(copy, -canvas.width / 2, -canvas.height / 2);
        ctx.restore();
    }

    return bestAngle;
}

/**
 * Lightweight 3x3 Unsharp Masking on grayscale RGBA buffer to sharpen thermal receipt digits
 */
function applyUnsharpMask(data, width, height, amount = 0.55) {
    const src = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
        src[j] = data[i];
    }
    for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
            const idx = row + x;
            const blur = (
                src[idx - width - 1] + src[idx - width] + src[idx - width + 1] +
                src[idx - 1] + src[idx] + src[idx + 1] +
                src[idx + width - 1] + src[idx + width] + src[idx + width + 1]
            ) / 9;
            const sharp = Math.max(0, Math.min(255, Math.round(src[idx] + amount * (src[idx] - blur))));
            const p = idx * 4;
            data[p] = data[p + 1] = data[p + 2] = sharp;
        }
    }
}

/**
 * Soft illumination normalization (Shadow-free white paper leveling)
 * Menghilangkan bayangan meja/lipatan tanpa membuat foto menjadi hitam pekat.
 */
function normalizeReceiptLighting(data, width, height) {
    const grid = 16;
    const cellW = Math.max(8, Math.ceil(width / grid));
    const cellH = Math.max(8, Math.ceil(height / grid));
    const cols = Math.ceil(width / cellW);
    const rows = Math.ceil(height / cellH);
    const bgGrid = new Float32Array(cols * rows);

    for (let r = 0; r < rows; r++) {
        const y0 = r * cellH;
        const y1 = Math.min(height, y0 + cellH);
        for (let c = 0; c < cols; c++) {
            const x0 = c * cellW;
            const x1 = Math.min(width, x0 + cellW);
            let maxVal = 120;
            for (let y = y0; y < y1; y += 2) {
                const rowOff = y * width * 4;
                for (let x = x0; x < x1; x += 2) {
                    const v = data[rowOff + x * 4];
                    if (v > maxVal) maxVal = v;
                }
            }
            bgGrid[r * cols + c] = maxVal;
        }
    }

    for (let y = 0; y < height; y++) {
        const gy = (y / cellH) - 0.5;
        const r0 = Math.max(0, Math.min(rows - 1, Math.floor(gy)));
        const r1 = Math.max(0, Math.min(rows - 1, r0 + 1));
        const fy = Math.max(0, Math.min(1, gy - r0));
        const rowOff = y * width * 4;

        for (let x = 0; x < width; x++) {
            const gx = (x / cellW) - 0.5;
            const c0 = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
            const c1 = Math.max(0, Math.min(cols - 1, c0 + 1));
            const fx = Math.max(0, Math.min(1, gx - c0));

            const b00 = bgGrid[r0 * cols + c0];
            const b10 = bgGrid[r0 * cols + c1];
            const b01 = bgGrid[r1 * cols + c0];
            const b11 = bgGrid[r1 * cols + c1];
            const bg = Math.max(85, (b00 * (1 - fx) + b10 * fx) * (1 - fy) + (b01 * (1 - fx) + b11 * fx) * fy);

            const p = rowOff + x * 4;
            const ratio = data[p] / bg;
            const norm = ratio >= 0.92 ? 245 : Math.max(0, Math.min(245, Math.round(ratio * 245)));
            data[p] = data[p + 1] = data[p + 2] = norm;
        }
    }
}

function applyAdaptivePaperInkStretch(data, width, height, strongMode = false) {
    const hist = new Uint32Array(256);
    const step = Math.max(1, Math.floor((width * height) / 45000));
    let sampled = 0;
    for (let p = 0; p < data.length; p += 4 * step) {
        hist[data[p]]++;
        sampled++;
    }
    const lowTarget = Math.max(1, Math.floor(sampled * 0.008));
    const highTarget = Math.max(1, Math.floor(sampled * 0.65));

    let acc = 0, blackPt = 20, whitePt = 235;
    for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= lowTarget) { blackPt = i; break; }
    }
    acc = 0;
    for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= highTarget) { whitePt = i; break; }
    }
    blackPt = Math.min(blackPt, 145);
    whitePt = Math.max(whitePt, 215);
    if (whitePt - blackPt < 45) {
        blackPt = Math.max(0, whitePt - 70);
    }

    const span = Math.max(1, whitePt - blackPt);
    for (let p = 0; p < data.length; p += 4) {
        let v = ((data[p] - blackPt) / span) * 255;
        if (v >= (strongMode ? 205 : 225)) v = 255;
        else if (strongMode && v < 110) v = Math.max(0, v * 0.55);
        v = Math.max(0, Math.min(255, Math.round(v)));
        data[p] = data[p + 1] = data[p + 2] = v;
    }
}

let scanDisplayPreviewUrl = '';
let scanDetectedTotal = 0;

function normalizeBannerAwareScreenshot(data, width, height, colorRgba, pad) {
    const bandH = 24;
    for (let y0 = pad; y0 < height - pad; y0 += bandH) {
        const y1 = Math.min(height - pad, y0 + bandH);
        let darkOrSatPx = 0;
        let brightPx = 0;
        let totalBandPx = 0;
        for (let y = y0; y < y1; y += 2) {
            const rowOff = y * width * 4;
            for (let x = pad; x < width - pad; x += 3) {
                const p = rowOff + x * 4;
                const r = colorRgba[p];
                const g = colorRgba[p + 1];
                const b = colorRgba[p + 2];
                const luma = data[p];
                const sat = Math.max(r, g, b) - Math.min(r, g, b);
                if (luma < 150 || (sat > 42 && luma < 205)) darkOrSatPx++;
                else if (luma > 218) brightPx++;
                totalBandPx++;
            }
        }
        // Banner/header berwarna gelap atau jenuh dengan teks putih di dalamnya
        const isDarkOrColoredBanner = totalBandPx > 0 && (darkOrSatPx / totalBandPx) >= 0.45 && (brightPx / totalBandPx) >= 0.02;
        if (isDarkOrColoredBanner) {
            for (let y = y0; y < y1; y++) {
                const rowOff = y * width * 4;
                for (let x = pad; x < width - pad; x++) {
                    const p = rowOff + x * 4;
                    const inv = 255 - data[p];
                    data[p] = data[p + 1] = data[p + 2] = inv;
                }
            }
        }
    }
}

/**
 * Enhanced Image Pre-processing for OCR (>80% Thermal Receipt & Digital Screenshot Readability)
 * Pipeline: White-Backed Upscale -> Quality & Polarity Check -> White-Backed Deskew -> 24px White Padding -> Natural Preview -> Dual Passes
 */
function preprocessImage(imageData) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });

            let w = img.width;
            let h = img.height;
            const maxW = 1650;
            const maxH = 2800;
            if (w > maxW || h > maxH) {
                const scale = Math.min(maxW / w, maxH / h);
                w = Math.round(w * scale);
                h = Math.round(h * scale);
            } else if (w > 0 && w < 1300) {
                const upScale = Math.min(2.2, 1380 / w);
                w = Math.round(w * upScale);
                h = Math.round(h * upScale);
            }
            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);

            const quality = analyzeFrameQualityMetrics(ctx, w, h);
            let skewAngle = 0;
            if (typeof autoDeskewImage === 'function') {
                skewAngle = autoDeskewImage(canvas, ctx) || 0;
            }
            quality.skewAngle = skewAngle;

            // Quiet white border 24px agar teks di tepi struk/screenshot terbaca utuh tanpa terpotong
            const pad = 24;
            const paddedCanvas = document.createElement('canvas');
            paddedCanvas.width = canvas.width + pad * 2;
            paddedCanvas.height = canvas.height + pad * 2;
            const pCtx = paddedCanvas.getContext('2d', { willReadFrequently: true });
            pCtx.fillStyle = '#FFFFFF';
            pCtx.fillRect(0, 0, paddedCanvas.width, paddedCanvas.height);
            pCtx.drawImage(canvas, pad, pad);

            const pw = paddedCanvas.width;
            const ph = paddedCanvas.height;

            // Simpan pratinjau penuh berwarna alami dengan dimensi 1:1 tepat untuk overlay tap-to-correct
            scanProcessedWidth = pw;
            scanProcessedHeight = ph;
            scanDisplayPreviewUrl = paddedCanvas.toDataURL('image/jpeg', 0.92);

            const baseImgData = pCtx.getImageData(0, 0, pw, ph);
            const grayCopy = new Uint8ClampedArray(baseImgData.data.length);
            const invertedCopy = quality.isDarkModeUi ? new Uint8ClampedArray(baseImgData.data.length) : null;
            const bd = baseImgData.data;
            for (let y = 0; y < ph; y++) {
                const rowOff = y * pw * 4;
                const insideInner = y >= pad && y < ph - pad;
                for (let x = 0; x < pw; x++) {
                    const i = rowOff + x * 4;
                    const alpha = bd[i + 3] / 255;
                    const r = bd[i] * alpha + 255 * (1 - alpha);
                    const g = bd[i + 1] * alpha + 255 * (1 - alpha);
                    const b = bd[i + 2] * alpha + 255 * (1 - alpha);
                    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
                    grayCopy[i] = grayCopy[i + 1] = grayCopy[i + 2] = gray;
                    grayCopy[i + 3] = 255;
                    if (invertedCopy) {
                        const invVal = (insideInner && x >= pad && x < pw - pad) ? (255 - gray) : 255;
                        invertedCopy[i] = invertedCopy[i + 1] = invertedCopy[i + 2] = invVal;
                        invertedCopy[i + 3] = 255;
                    }
                }
            }

            const p1Data = pCtx.createImageData(pw, ph);
            const p2Data = pCtx.createImageData(pw, ph);

            if (quality.isDarkModeUi && invertedCopy) {
                // Dark-Mode Screenshot: Pass 1 inversi polaritas + stretch adaptif lembut; Pass 2 inversi murni kontras tajam
                p1Data.data.set(invertedCopy);
                normalizeReceiptLighting(p1Data.data, pw, ph);
                applyAdaptivePaperInkStretch(p1Data.data, pw, ph, false);
                applyUnsharpMask(p1Data.data, pw, ph, 0.45);

                p2Data.data.set(invertedCopy);
                applyAdaptivePaperInkStretch(p2Data.data, pw, ph, true);
                applyUnsharpMask(p2Data.data, pw, ph, 0.65);
            } else {
                const isCrispDigital = Math.abs(skewAngle) < 0.5 && quality.variance >= 85;
                // Pass 1: Smooth Local Illumination Leveling + Gentle Paper-Ink Stretch + Unsharp
                p1Data.data.set(grayCopy);
                normalizeReceiptLighting(p1Data.data, pw, ph);
                applyAdaptivePaperInkStretch(p1Data.data, pw, ph, false);
                applyUnsharpMask(p1Data.data, pw, ph, 0.5);

                // Pass 2: Banner-aware digital normalization for UI screenshots, or Crisp Thermal Stretch for paper
                p2Data.data.set(grayCopy);
                if (isCrispDigital) {
                    normalizeBannerAwareScreenshot(p2Data.data, pw, ph, bd, pad);
                    applyAdaptivePaperInkStretch(p2Data.data, pw, ph, false);
                    applyUnsharpMask(p2Data.data, pw, ph, 0.55);
                } else {
                    normalizeReceiptLighting(p2Data.data, pw, ph);
                    applyAdaptivePaperInkStretch(p2Data.data, pw, ph, true);
                    applyUnsharpMask(p2Data.data, pw, ph, 0.8);
                }
            }

            pCtx.putImageData(p1Data, 0, 0);
            const primaryImageData = paddedCanvas.toDataURL('image/png');
            pCtx.putImageData(p2Data, 0, 0);
            const fallbackImageData = paddedCanvas.toDataURL('image/png');

            resolve({
                primaryImageData,
                fallbackImageData,
                quality,
                width: pw,
                height: ph
            });
        };
        img.src = imageData;
    });
}

// ============================================================
// OCR PROCESSING (Dual-Pass Worker + Main-Thread Fallback)
// ============================================================

/**
 * Execute OCR using a dedicated Web Worker to prevent UI lockup
 * with automated graceful fallback to main thread if Web Worker fails.
 */
function runOCRInWorker(imageOrBundle, onProgress) {
    const primary = typeof imageOrBundle === 'string' ? imageOrBundle : imageOrBundle?.primaryImageData;
    const fallback = typeof imageOrBundle === 'string' ? imageOrBundle : (imageOrBundle?.fallbackImageData || primary);

    return new Promise((resolve, reject) => {
        try {
            const worker = new Worker('ocr-worker.js');

            worker.onmessage = function (e) {
                const { type, payload, progress, message, error } = e.data;
                if (type === 'PROGRESS' || type === 'STATUS') {
                    if (onProgress) onProgress(progress || 0, message || '');
                } else if (type === 'SUCCESS') {
                    worker.terminate();
                    resolve(payload);
                } else if (type === 'ERROR') {
                    worker.terminate();
                    reject(new Error(error || 'Worker execution error'));
                }
            };

            worker.onerror = function (err) {
                worker.terminate();
                reject(err);
            };

            worker.postMessage({
                type: 'PROCESS_OCR',
                imageData: primary,
                fallbackImageData: fallback
            });

        } catch (workerErr) {
            reject(workerErr);
        }
    });
}

function extractTesseractTokens(data) {
    const words = [];
    const lines = [];
    if (!data) return { words, lines };

    if (Array.isArray(data.blocks) && data.blocks.length > 0) {
        data.blocks.forEach((block) => {
            (block.paragraphs || []).forEach((para) => {
                (para.lines || []).forEach((line) => {
                    const lineBbox = line.bbox ? {
                        x0: line.bbox.x0, y0: line.bbox.y0, x1: line.bbox.x1, y1: line.bbox.y1
                    } : null;
                    const lineWords = [];
                    (line.words || []).forEach((w) => {
                        const mappedWord = {
                            text: w.text || '',
                            confidence: Math.round(w.confidence || 0),
                            bbox: w.bbox ? { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 } : null
                        };
                        if (mappedWord.text.trim()) {
                            words.push(mappedWord);
                            lineWords.push(mappedWord);
                        }
                    });
                    const lineText = (line.text || lineWords.map((w) => w.text).join(' ')).trim();
                    if (lineText) {
                        lines.push({
                            text: lineText,
                            confidence: Math.round(line.confidence || 0),
                            bbox: lineBbox,
                            words: lineWords
                        });
                    }
                });
            });
        });
    }

    if (words.length === 0 && Array.isArray(data.words) && data.words.length > 0) {
        data.words.forEach((w) => {
            if (w && w.text && w.text.trim()) {
                words.push({
                    text: w.text,
                    confidence: Math.round(w.confidence || 0),
                    bbox: w.bbox ? { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 } : null
                });
            }
        });
    }
    if (lines.length === 0 && Array.isArray(data.lines) && data.lines.length > 0) {
        data.lines.forEach((l) => {
            if (l && l.text && l.text.trim()) {
                lines.push({
                    text: l.text.trim(),
                    confidence: Math.round(l.confidence || 0),
                    bbox: l.bbox ? { x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 } : null,
                    words: Array.isArray(l.words) ? l.words : []
                });
            }
        });
    }

    return { words, lines };
}

function scoreMainThreadOcrPass(data, tokens) {
    const conf = Math.round(data?.confidence || 0);
    const txt = String(data?.text || '');
    const hasReceiptCue = /\b(?:total|subtotal|bayar|tunai|kembali|belanja|grand|nominal|transfer|diterima|transaksi|dana\s*masuk|gaji)\b/i.test(txt) ? 10 : 0;
    const priceCount = (txt.match(/\d{1,3}(?:[.,]\d{3})+/g) || []).length;
    return conf + hasReceiptCue + Math.min(12, priceCount * 2) + Math.min(8, tokens.lines.length);
}

/**
 * Fallback OCR on main thread with Dual-Pass (Tesseract.js Offline Bundle)
 */
async function runOCROnMainThread(imageOrBundle, onProgress) {
    await loadTesseract();
    if (onProgress) onProgress(20, 'Menginisialisasi OCR engine lokal (fallback)...');

    const primary = typeof imageOrBundle === 'string' ? imageOrBundle : imageOrBundle?.primaryImageData;
    const fallback = typeof imageOrBundle === 'string' ? imageOrBundle : (imageOrBundle?.fallbackImageData || primary);

    const baseUrl = new URL('./vendor/tesseract/', window.location.href).href;
    let currentPass = 1;
    const worker = await Tesseract.createWorker('ind+eng', 1, {
        workerPath: baseUrl + 'worker.min.js',
        corePath: baseUrl.replace(/\/$/, ''),
        langPath: baseUrl + 'lang',
        gzip: false,
        logger: (m) => {
            if (m.status === 'recognizing text') {
                const raw = Math.round((m.progress || 0) * 100);
                const pct = currentPass === 1 ? Math.round(raw * 0.7) + 20 : Math.min(98, 70 + Math.round(raw * 0.28));
                if (onProgress) {
                    onProgress(pct, currentPass === 1 ? `Mengenali teks... ${pct}%` : `Menajamkan bacaan (Pass 2)... ${pct}%`);
                }
            }
        }
    });

    await worker.setParameters({
        tessedit_pageseg_mode: '4',
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
        tessedit_do_invert: '0'
    });

    const res1 = await worker.recognize(primary);
    let bestData = res1.data;
    let bestTokens = extractTesseractTokens(bestData);
    let bestScore = scoreMainThreadOcrPass(bestData, bestTokens);
    let passUsed = 1;

    const pass1Conf = Math.round(bestData?.confidence || 0);
    const pass1HasTotalCue = /\b(?:grand\s*total|t[o0]t[a4]l|subtotal|bayar|tunai|kembali|belanja|take\s*home|gaji\s*bersih|nominal|jumlah\s*(?:transfer|diterima)|dana\s*(?:masuk|diterima)|transaksi\s*berhasil)\b/i.test(String(bestData?.text || ''));
    if (pass1Conf < 80 || bestTokens.words.length < 8 || bestTokens.lines.length < 4 || !pass1HasTotalCue) {
        currentPass = 2;
        if (onProgress) onProgress(72, 'Mencoba Pass 2 kontras adaptif...');
        await worker.setParameters({
            tessedit_pageseg_mode: '6',
            preserve_interword_spaces: '1',
            user_defined_dpi: '300',
            tessedit_do_invert: '0'
        });
        const res2 = await worker.recognize(fallback);
        const tokens2 = extractTesseractTokens(res2.data);
        const score2 = scoreMainThreadOcrPass(res2.data, tokens2);
        if (score2 > bestScore) {
            bestData = res2.data;
            bestTokens = tokens2;
            bestScore = score2;
            passUsed = 2;
        }
    }

    await worker.terminate();

    return {
        text: bestData?.text || '',
        confidence: Math.round(bestData?.confidence || 0),
        words: bestTokens.words,
        lines: bestTokens.lines,
        passUsed
    };
}

async function processReceiptOCR(imageData, opts = {}) {
    const processing = document.getElementById('scan-processing');
    const result = document.getElementById('scan-result');
    const progressFill = document.getElementById('scan-progress-fill');
    const progressSub = document.getElementById('scan-processing-sub');

    if (processing) processing.style.display = 'block';
    if (result) result.style.display = 'none';

    try {
        // Step 1: Pre-process image for OCR while keeping preview photo natural & checking blur/light
        if (progressSub) progressSub.textContent = 'Menyiapkan gambar & mengecek kejernihan dokumen...';
        if (progressFill) progressFill.style.width = '15%';
        const preprocessed = await preprocessImage(imageData);
        scanLastQuality = preprocessed.quality || null;

        // Keep user preview natural full-color (only aligned 1:1 for overlay coordinates)
        const previewImg = document.getElementById('scan-preview-img');
        if (previewImg && scanDisplayPreviewUrl) previewImg.src = scanDisplayPreviewUrl;

        // Preventive Gate: Konfirmasi pengguna bila foto kamera sangat buram / gelap / silau (abaikan untuk PDF/screenshot Dark Mode)
        if (!opts.skipQualityGate && !opts.isPdfRender && scanLastQuality && scanLastQuality.severity === 'critical' && !scanLastQuality.isDarkModeUi && typeof showAppConfirm === 'function') {
            const reasons = [];
            if (scanLastQuality.issues.includes('blur')) reasons.push('foto buram / goyang');
            if (scanLastQuality.issues.includes('dark')) reasons.push('pencahayaan terlalu gelap');
            if (scanLastQuality.issues.includes('glare')) reasons.push('pantulan cahaya/silau berlebihan');
            const proceed = await showAppConfirm({
                title: 'Kualitas Foto Kurang Optimal',
                message: `Terdeteksi ${reasons.join(' & ')}. Hal ini dapat menurunkan akurasi pembacaan struk. Disarankan ambil foto ulang dengan cahaya merata dan posisi tegak lurus.`,
                confirmText: 'Tetap Proses',
                cancelText: 'Foto Ulang',
                tone: 'warning',
                icon: 'photo_camera'
            });
            if (!proceed) {
                if (processing) processing.style.display = 'none';
                resetScan();
                showToast('Silakan ambil ulang foto struk di tempat terang agar hasil maksimal.', 'info');
                return;
            }
        }

        // Step 2 & 3: Dual-Pass OCR via Dedicated Background Worker with main-thread fallback
        let ocrResult = null;
        try {
            if (progressSub) progressSub.textContent = 'Menjalankan OCR Dual-Pass lokal...';
            if (progressFill) progressFill.style.width = '25%';

            ocrResult = await runOCRInWorker(preprocessed, (pct, msg) => {
                if (progressFill && pct) progressFill.style.width = Math.min(95, pct) + '%';
                if (progressSub && msg) progressSub.textContent = msg;
            });
        } catch (workerErr) {
            console.warn('Web Worker OCR gagal/tidak didukung, beralih ke fallback main thread:', workerErr);
            ocrResult = await runOCROnMainThread(preprocessed, (pct, msg) => {
                if (progressFill && pct) progressFill.style.width = Math.min(95, pct) + '%';
                if (progressSub && msg) progressSub.textContent = msg;
            });
        }

        // Store raw text and confidence
        scanRawText = ocrResult.text;
        scanConfidence = Math.round(ocrResult.confidence || 0);

        if (progressFill) progressFill.style.width = '100%';
        if (progressSub) progressSub.textContent = 'Selesai!';

        await new Promise((resolveDone) => {
            setTimeout(() => {
                if (processing) processing.style.display = 'none';
                parseReceiptText(ocrResult.text, ocrResult.confidence, ocrResult);
                resolveDone();
            }, opts.isPdfRender ? 60 : 280);
        });

    } catch (err) {
        console.error('OCR Error:', err);
        if (processing) processing.style.display = 'none';
        showToast('Gagal memproses struk: ' + err.message, 'error');
    }
}

// ============================================================
// SPATIAL CLUSTERING PARSER (PaddleOCR Phase 2)
// Groups tokens by horizontal alignment (Y-coordinate proximity)
// and applies Indonesian Rupiah character disambiguation
// ============================================================

/**
 * Disambiguate common OCR misreads on Indonesian receipt numbers:
 * Converts 'O'/'D' -> '0', 'l'/'I'/'|' -> '1', 'S'/'s' -> '5', 'B' -> '8'
 * when found within currency or price number contexts.
 */
function disambiguateRupiahNumber(str) {
    if (!str) return '';
    let s = String(str).trim();
    s = s.replace(/^(?:[RF]?p\.?|IDR)\s*/i, '');
    s = s.replace(/^(?:grand\s*total|sub[\s-]*total|total\s*(?:belanja|bayar|pembayaran|dibayar|tagihan|transaksi|harga|keseluruhan|akhir|netto?|due|amount)?|jumlah\s*(?:bayar|dibayar|pembayaran|tagihan|harga|belanja)?|total|bayar|dibayar|tunai|cash|kembali|kembalian|diskon|potongan|hemat|harga\s*jual|nominal|tagihan|amount\s*due|balance\s*due)\s*[:=.\-\s]*/i, '');
    if (/\d/.test(s) && /^[\dODISBoli|.,\s]+$/i.test(s.trim())) {
        s = s.replace(/[oOD]/g, '0');
        s = s.replace(/[Ili|]/g, '1');
        s = s.replace(/[Ss]/g, '5');
        s = s.replace(/[B]/g, '8');
    }
    return s.trim();
}

/**
 * Cluster OCR words or lines by spatial vertical coordinate (Y-axis proximity)
 * Tolerance ketat agar 2 baris item berdekatan tidak tergabung, namun label-nominal sejajar tetap menyatu.
 */
function clusterWordsBySpatialCoordinates(ocrData) {
    if (!ocrData) return [];

    let items = [];
    if (Array.isArray(ocrData.words) && ocrData.words.length > 0) {
        items = ocrData.words.map(w => ({
            text: w.text || '',
            bbox: w.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 },
            confidence: w.confidence || 0,
            centerY: w.bbox ? (w.bbox.y0 + w.bbox.y1) / 2 : 0,
            height: w.bbox ? Math.abs(w.bbox.y1 - w.bbox.y0) : 0,
            x: w.bbox ? w.bbox.x0 : 0
        })).filter(w => w.text.trim().length > 0);
    } else if (Array.isArray(ocrData.lines) && ocrData.lines.length > 0) {
        items = ocrData.lines.map(l => ({
            text: l.text || '',
            bbox: l.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 },
            confidence: l.confidence || 0,
            centerY: l.bbox ? (l.bbox.y0 + l.bbox.y1) / 2 : 0,
            height: l.bbox ? Math.abs(l.bbox.y1 - l.bbox.y0) : 0,
            x: l.bbox ? l.bbox.x0 : 0
        })).filter(l => l.text.trim().length > 0);
    }

    if (items.length === 0) return [];

    const validHeights = items.map(it => it.height).filter(h => h > 5).sort((a, b) => a - b);
    const medianHeight = validHeights.length > 0
        ? validHeights[Math.floor(validHeights.length / 2)]
        : 20;
    const yTolerance = Math.max(10, Math.min(28, Math.round(medianHeight * 0.58)));

    items.sort((a, b) => a.centerY - b.centerY || a.x - b.x);

    const clusteredLines = [];
    let currentCluster = [];
    let sumY = 0;

    for (const item of items) {
        if (currentCluster.length === 0) {
            currentCluster.push(item);
            sumY = item.centerY;
        } else {
            const avgY = sumY / currentCluster.length;
            if (Math.abs(item.centerY - avgY) <= yTolerance) {
                currentCluster.push(item);
                sumY += item.centerY;
            } else {
                currentCluster.sort((a, b) => a.x - b.x);
                clusteredLines.push({
                    text: currentCluster.map(c => c.text).join(' '),
                    tokens: currentCluster,
                    y: avgY
                });
                currentCluster = [item];
                sumY = item.centerY;
            }
        }
    }

    if (currentCluster.length > 0) {
        currentCluster.sort((a, b) => a.x - b.x);
        clusteredLines.push({
            text: currentCluster.map(c => c.text).join(' '),
            tokens: currentCluster,
            y: sumY / currentCluster.length
        });
    }

    return clusteredLines;
}

function stripTrailingReceiptFlags(line) {
    return String(line || '')
        .replace(/\s+(?:[ABNT]|[*#]+|\([A-Z]\))\s*$/i, '')
        .trim();
}

function stripInlineDateTimeTokens(line) {
    return String(line || '')
        .replace(/\b\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}\b/g, ' ')
        .replace(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g, ' ')
        .replace(/\b\d{1,2}\s+(?:jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|may|jun(?:i)?|jul(?:i)?|agu(?:stus)?|aug(?:ust)?|sep(?:tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?)\s+\d{2,4}\b/gi, ' ')
        .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:wib|wita|wit|am|pm)?\b/gi, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

function normalizeOcrKeywordText(line) {
    // Pulihkan substitusi huruf/angka OCR di dalam kata alfabetis agar filter kop/footnote/total tahan salah baca
    return String(line || '')
        .replace(/\bp\.?\s*p\.?\s*n\.?\b/gi, 'ppn')
        .replace(/\bd\.?\s*p\.?\s*p\.?\b/gi, 'dpp')
        .replace(/\bpo\s*[i1l]nt\b/gi, 'point')
        .replace(/\b[A-Za-z0-9]{3,}\b/g, (tok) => {
            if (!/[A-Za-z]{2,}/.test(tok)) return tok;
            return tok.replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/4/g, 'A').replace(/8/g, 'B');
        })
        .replace(/\b(?:tutal|totai)\b/gi, 'total');
}

function isClosingFootnoteLine(line) {
    const s = normalizeOcrKeywordText(String(line || '').trim());
    if (!s) return false;
    return /\b(?:terima\s*kasih|thank\s*you|thanks|selamat\s*(?:berbelanja|datang|menikmati)|atas\s*kunjungan|kritik\s*(?:&|dan)?\s*saran|layanan\s*konsumen|customer\s*(?:care|service)|sms\s*center|call\s*center|hotline|barang\s*(?:yang\s*)?sudah\s*dibeli|tidak\s*dapat\s*ditukar|dikembalikan|garansi|simpan\s*struk|poin\s*anda|saldo\s*poin|tukar\s*poin|perolehan\s*poin|follow\s+(?:us|ig|kami)|pw\s*wifi|password\s*wifi|wifi\s*:|ssid|unduh\s*aplikasi|download\s*app|harga\s*(?:sudah\s*)?termasuk\s*ppn|powered\s*by|printed\s*(?:by|at)|reprint|duplicate|min(?:imal)?\s*belanja|syarat\s*(?:&|dan)?\s*ketentuan|kupon\s*undian)\b/i.test(s);
}

const OCR_STAFF_DOC_ID_REGEX = /\b(?:kasir|cashier|operator|op\.?|opr\.?|ksr\.?|csh\.?|usr\.?|clerk|spv|karyawan|pegawai|staff|pramusaji|waiter|pelayan|id\s*(?:kasir|ksr|opr|op|kry|karyawan|pegawai|member|mbr|trx|order|bon|nota|struk|toko|pelanggan|cust|pel)?|nik|uid|member\s*(?:id|no|card)?|mbr\.?|pelanggan|customer|cust|meja|table|antrian|queue|terminal|station|shift|reg\s*[:#]|pos\s*(?:id|no|#)|plat|no\.?\s*pol|no\.?\s*(?:id|kasir|struk|nota|bon|faktur|inv|invoice|trx|ref|reff|order|rekening|rek|kartu|trans|karcis)|struk\s*[:#]|bon\s*[:#]|nota\s*[:#]|invoice|faktur|receipt\s*#|approval|appr|batch|trace|aid|tvr|tsi|mid\s*:|tid\s*:|rrn|stan|edc|card\s*no)\b|\b\d{3,8}\s*\/\s*[A-Za-z][A-Za-z0-9\s/]*$/i;

const OCR_EXPLICIT_NET_TOTAL_REGEX = /\b(?:grand\s*total|net\s*total|total\s*net(?:to)?|sub[\s-]*total|total\s*(?:belanja|bayar|pembayaran|dibayar|tagihan|transaksi|keseluruhan|akhir|yang\s*harus\s*dibayar|due|amount|penghasilan|gaji|diterima|transfer|pencairan|pembelian|incl(?:ude)?\s*(?:ppn|pajak|tax))|jumlah\s*(?:bayar|dibayar|pembayaran|tagihan|belanja|transfer|diterima|dana|top\s*up)|nominal(?:\s*(?:transfer|transaksi|bayar|tagihan|top\s*up))?|nilai\s*transaksi|dana\s*(?:masuk|diterima)|uang\s*(?:masuk|diterima)|take\s*home\s*pay|gaji\s*bersih|penghasilan\s*bersih|amount\s*due|balance\s*due|bill\s*total|ttl\s*(?:blj|belanja|bayar))\b/i;

function classifyNonExpenseLine(line) {
    const raw = String(line || '').trim();
    if (!raw) return { kind: 'noise', label: raw, amount: 0 };
    const s = normalizeOcrKeywordText(raw);

    const extractAmt = () => {
        const cleaned = stripInlineDateTimeTokens(stripTrailingReceiptFlags(raw));
        const m = cleaned.match(/(?:[RF]?p\.?|IDR)?\s*([0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})+(?:[.,]\d{1,2})?|[0-9]{3,7})\s*\)?\s*$/i);
        if (!m) return 0;
        const tok = disambiguateRupiahNumber(m[1]);
        const val = parseIndonesianNumber(tok);
        return (val >= 100 && val < 100000000) ? val : 0;
    };

    if (/(?:=\s*){2,}|[*_~#]{3,}/.test(raw)) {
        return { kind: 'noise', label: raw, amount: 0 };
    }

    if (/\b(?:harga\s*jual|total\s*harga\s*jual|nilai\s*jual)\b/i.test(s)) {
        return { kind: 'harga_jual', label: raw, amount: extractAmt() };
    }

    if (/\b(?:sisa\s*saldo|saldo\s*(?:akhir|sekarang|tersedia|awal|sebelum|sesudah|rekening|anda)|limit\s*tersisa|sisa\s*limit)\b/i.test(s)) {
        return { kind: 'saldo', label: raw, amount: extractAmt() };
    }

    if (/\b(?:diskon|disc\.?|pot\.?|potongan|voucher|vcr|kupon|anda\s*(?:ber)?hemat|total\s*hemat|hemat|promo(?:si)?|cashback|subsidi|rebate|shop\.?\s*point|poin|point|pts|redeem|tukar\s*poin|stamps?)\b/i.test(s)
        || /(?:^|\s)-\s*(?:[RF]?p\.?|IDR)?\s*\d{1,3}(?:[.,]\d{3})+\s*$/i.test(raw)
        || /\(\s*-?\s*(?:[RF]?p\.?|IDR)?\s*\d{1,3}(?:[.,]\d{3})+\s*\)\s*$/i.test(raw)) {
        const isVoucher = /\b(?:voucher|vcr|kupon)\b/i.test(s);
        return { kind: isVoucher ? 'voucher' : 'diskon', label: raw, amount: extractAmt() };
    }

    if (/\b(?:parkir|parking|karcis\s*parkir|kupon\s*parkir|gratis\s*parkir|free\s*parkir|voucher\s*parkir|biaya\s*parkir|tarif\s*parkir|tiket\s*parkir)\b/i.test(s)) {
        return { kind: 'parkir', label: raw, amount: extractAmt() };
    }

    if (!OCR_EXPLICIT_NET_TOTAL_REGEX.test(s)
        && /\b(?:ppn|dpp|dppx|dasar\s*pengenaan(?:\s*pajak)?|pb1|pajak|tax|service(?:\s*charge)?|non\s*bkp|bkp)\b/i.test(s)) {
        return { kind: 'pajak', label: raw, amount: extractAmt() };
    }

    if (/\b(?:kembali|kembalian|uang\s*kembali|sisa\s*kembali|change)\b/i.test(s)) {
        return { kind: 'kembalian', label: raw, amount: extractAmt() };
    }

    if (!OCR_EXPLICIT_NET_TOTAL_REGEX.test(s) && (
        /\b(?:uang\s*tunai|tunai|bayar\s*(?:tunai|cash|qris|debit|kredit)|pembayaran(?:\s*(?:tunai|cash|qris|debit|kredit))?)\b/i.test(s)
        || /^(?:bayar|dibayar|cash|payment|qris|debit|kredit|credit|gopay|ovo|dana|shopeepay|linkaja)\b/i.test(s)
        || /\b(?:qris|gopay|ovo|dana|shopeepay|linkaja|debit|credit)\s*[:=.\-\s]+(?:[RF]?p\.?|IDR)?\s*[\dODISB.,]+\s*$/i.test(s)
    )) {
        return { kind: 'pembayaran', label: raw, amount: extractAmt() };
    }

    if (OCR_STAFF_DOC_ID_REGEX.test(s) || /^(?:no\.?|kode|id|ref|reff|trx|trace|appr|batch|mid|tid|member|mbr)\b/i.test(s)) {
        return { kind: 'id', label: raw, amount: 0 };
    }

    return null;
}
window.classifyNonExpenseLine = classifyNonExpenseLine;

function isReceiptHeaderOrFooterNoise(line) {
    const raw = String(line || '').trim();
    if (!raw) return true;
    if (/^[=\-*_.~+#]{3,}$/.test(raw)) return true;

    const s = normalizeOcrKeywordText(raw);

    const headerEntityRegex = /\b(?:pt\.?|cv\.?|tbk\.?|ud\.?|pd\.?|alamat|jl\.?|jln\.?|jalan|gang|gg\.?|blok|kav\.?|ruko|komp\.?|komplek|kel\.?|kec\.?|kab\.?|kota|prov\.?|kode\s*pos|cabang|cab\.?|gerai|outlet|branch|minimarket|supermarket|indomaret|alfamart|alfamidi|superindo|hypermart|lawson|circle\s*k|familymart|lantai|lt\.?\s*\d+|km\.?\s*\d+|rt\.?\s*\d+|rw\.?\s*\d+|telp|tlp|phone|fax|whatsapp|wa\.?\s*:|hp\.?\s*:|npwp|pkp|nib|siup|instagram|ig\s*:|fb\s*:|facebook|tiktok|email|www\.|https?:)\b/i;
    const cityAddressLineRegex = /\b(?:jakarta|bandung|surabaya|medan|semarang|yogyakarta|jogja|bekasi|tangerang|depok|bogor|malang|makassar|palembang|denpasar|bali|sidoarjo|surakarta|batam)\b.*\b(?:selatan|utara|barat|timur|pusat|raya|[1-9]\d{4})\b|\b(?:jakarta|bandung|surabaya|bekasi|tangerang|depok|bogor)\s+[1-9]\d{4}\s*$/i;
    const hotlineOrPhoneRegex = /\b(?:1500\d{3}|140\d{2}|08\d{7,}|02[1-9]\d{6,}|03[1-9]\d{6,})\b/;

    if (
        headerEntityRegex.test(s) ||
        cityAddressLineRegex.test(s) ||
        OCR_STAFF_DOC_ID_REGEX.test(s) ||
        isClosingFootnoteLine(s) ||
        hotlineOrPhoneRegex.test(raw)
    ) {
        return true;
    }

    if (/^(?:tgl|tanggal|date|waktu|time|jam)\b/i.test(s)) {
        return true;
    }
    const withoutDateTime = stripInlineDateTimeTokens(raw)
        .replace(/^(?:tgl|tanggal|date|waktu|time|jam|hari)\s*[:.\-\/]*/i, '')
        .trim();
    if (!withoutDateTime || /^[\W\d]+$/.test(withoutDateTime)) {
        return true;
    }

    return false;
}

function isContextualNonPrice(line, matchIndex) {
    const prefix = String(line || '').slice(Math.max(0, matchIndex - 24), matchIndex).toLowerCase();
    return /\b(?:no\.?|nomor|km|rt|rw|lt|lantai|blok|kav|pos|kode\s*pos|id|nik|nip|npwp|telp|tlp|hp|wa|fax|ext|trx|bon|nota|struk|ref|reff|inv|batch|trace|appr|table|meja|shift|op|opr|ksr|csh|usr|reg|pos|kasir|karyawan|tgl|tanggal|jam|poin|point|pts|member|mbr|karcis|parkir)\s*[:.#\-\/]*\s*$/.test(prefix);
}

function detectReceiptTransactionType(lines, strategy) {
    const normalizedText = lines.map(l => normalizeOcrKeywordText(l)).join(' ').toLowerCase();
    let incomeScore = 0;
    let expenseScore = 0;

    if (strategy === 'payslip') incomeScore += 4;
    if (/\b(?:slip\s*gaji|pay\s*slip|take\s*home\s*pay|gaji\s*bersih|total\s*penghasilan|penghasilan\s*bersih)\b/i.test(normalizedText)) incomeScore += 4;
    if (/\b(?:transfer\s*masuk|dana\s*masuk|saldo\s*masuk|uang\s*masuk|terima\s*dana|menerima\s*(?:dana|saldo|transfer)|anda\s*menerima|kredit\s*rekening|penerimaan\s*kas|pencairan\s*(?:dana|saldo)|pembayaran\s*diterima|dana\s*diterima|uang\s*diterima|jumlah\s*diterima|total\s*diterima|refund\s*(?:diterima|berhasil)|cashback\s*diterima|komisi\s*(?:diterima|cair)|settlement\s*berhasil)\b/i.test(normalizedText)) incomeScore += 5;
    if (/\b(?:gaji\s*pokok|tunjangan|insentif|honorarium|komisi\s*diterima|pendapatan\s*usaha|top\s*up\s*(?:saldo\s*)?berhasil|ke\s*rekening\s*anda)\b/i.test(normalizedText)) incomeScore += 3;
    if (/(?:^|\s)\+\s*(?:rp|idr)\s*\d/i.test(normalizedText)) incomeScore += 2;

    if (/\b(?:total\s*belanja|struk\s*belanja|indomaret|alfamart|alfamidi|superindo|hypermart|lawson|minimarket|supermarket|pesanan\s*selesai)\b/i.test(normalizedText)) expenseScore += 4;
    if (/\b(?:tunai|kembali|kembalian|total\s*bayar|grand\s*total|tagihan|invoice|faktur|qris|debit|pembelian|kasir|ppn|pb1|service\s*charge|harga\s*jual|sumber\s*dana|merchant|kirim\s*uang|rekening\s*tujuan)\b/i.test(normalizedText)) expenseScore += 2;
    if (/\b(?:transfer|pembayaran|transaksi|bayar|qris|kirim\s*uang)\s*berhasil\b/i.test(normalizedText)
        && /\b(?:penerima|tujuan|merchant|sumber\s*dana|biaya\s*admin|total\s*(?:bayar|pembayaran|transaksi)|rekening\s*tujuan)\b/i.test(normalizedText)
        && !/\b(?:masuk|diterima|pencairan|top\s*up|menerima)\b/i.test(normalizedText)) {
        expenseScore += 4;
    }

    const type = (incomeScore >= 3 && incomeScore > expenseScore) ? 'income' : 'expense';
    return { type, incomeScore, expenseScore };
}
window.detectReceiptTransactionType = detectReceiptTransactionType;

function recordIgnoredDeduction(classified) {
    if (!classified) return;
    const key = `${classified.kind}|${classified.amount}|${classified.label.slice(0, 28)}`;
    if (!scanIgnoredDeductions.some(x => x._key === key)) {
        scanIgnoredDeductions.push({
            _key: key,
            kind: classified.kind,
            label: classified.label,
            amount: classified.amount || 0
        });
    }
}

function parseReceiptText(text, ocrConfidence, ocrData, opts = {}) {
    const rawLines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
    scanCurrentItems = [];
    scanDetectedTotal = 0;
    scanIgnoredDeductions = [];
    let total = 0;

    const spatialLines = clusterWordsBySpatialCoordinates(ocrData);
    const lineStrings = spatialLines.length > 0 ? spatialLines.map(s => s.text) : rawLines;

    const segmented = segmentReceiptRegions(lineStrings);
    const strategy = detectReceiptStrategy(lineStrings);
    const detectedTypeInfo = detectReceiptTransactionType(lineStrings, strategy);

    const txTypeRadio = (typeof document !== 'undefined' && document.querySelector)
        ? document.querySelector('input[name="scan-type"]:checked')
        : null;
    let txType = txTypeRadio ? txTypeRadio.value : 'expense';

    if (opts.autoDetectType !== false) {
        if (detectedTypeInfo.type === 'income' || detectedTypeInfo.expenseScore >= 2) {
            txType = detectedTypeInfo.type;
            scanDetectedTxType = txType;
            if (typeof document !== 'undefined' && typeof setScanLiveType === 'function') {
                const incEl = document.getElementById('scan-type-income');
                const expEl = document.getElementById('scan-type-expense');
                if (incEl && expEl) {
                    incEl.checked = (txType === 'income');
                    expEl.checked = (txType !== 'income');
                    syncScanLiveControls();
                }
            }
        } else {
            scanDetectedTxType = txType;
        }
    }

    const candidateItemLines = segmented.bodyLines;
    if (candidateItemLines.length > 0) {
        if (strategy === 'payslip') {
            parsePayslipReceipt(candidateItemLines, txType);
        } else {
            parseMinimarketReceipt(candidateItemLines, txType);
            if (scanCurrentItems.length === 0) {
                parseGenericReceipt(candidateItemLines, txType);
            }
        }
    }

    // Kumpulkan catatan potongan/pajak/pembayaran dari zona footer juga agar infonya tampil transparan namun tetap di luar item
    segmented.footerLines.forEach(fl => {
        const cls = classifyNonExpenseLine(fl);
        if (cls && cls.kind !== 'noise') {
            recordIgnoredDeduction(cls);
        }
    });

    // Ekstraksi total HANYA dari zona Body + Footer Ringkasan (tidak pernah dari Kop Struk atau Closing Footnote)
    const totalCandidateLines = (segmented.bodyLines.length > 0 || segmented.footerLines.length > 0)
        ? [...segmented.bodyLines, ...segmented.footerLines]
        : lineStrings.filter(l => !isReceiptHeaderOrFooterNoise(l));

    const explicitTotal = findExplicitTotal(totalCandidateLines, strategy, ocrData);
    total = explicitTotal;

    if (total === 0 && scanCurrentItems.length > 0) {
        const sumItems = scanCurrentItems.reduce((acc, it) => acc + (it.amount || 0), 0);
        if (sumItems > 0) total = sumItems;
    }

    if (total === 0) {
        let maxFound = 0;
        const searchPool = segmented.footerLines.length > 0
            ? [...segmented.bodyLines, ...segmented.footerLines]
            : segmented.bodyLines;
        searchPool.forEach(line => {
            if (isReceiptHeaderOrFooterNoise(line)) return;
            const normLine = normalizeOcrKeywordText(line);
            if (/^(?:bayar|tunai|cash|debit|kredit|credit|kembali|kembalian|change|anda\s*hemat|hemat|diskon|potongan|voucher|kupon|parkir|poin|total\s*(?:item|qty|barang|pcs|diskon|potongan|voucher|hemat|ppn))\b/i.test(normLine)) return;
            const cls = classifyNonExpenseLine(line);
            if (cls) return;

            const cleanedLine = stripInlineDateTimeTokens(stripTrailingReceiptFlags(line));
            const regex = /(?:(?:[RF]?p\.?|IDR)\s*)?([0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})*(?:[.,][0-9]{1,2})?|[0-9]{4,7})/gi;
            let match;
            while ((match = regex.exec(cleanedLine)) !== null) {
                if (isContextualNonPrice(cleanedLine, match.index)) continue;
                const rawNumToken = disambiguateRupiahNumber(match[0]);
                const num = parseIndonesianNumber(rawNumToken);
                if (num > maxFound && num >= 500 && !isLikelyNotPrice(num, rawNumToken, cleanedLine)) {
                    maxFound = num;
                }
            }
        });
        total = maxFound;
    }

    scanDetectedTotal = total > 0 ? total : 0;

    // Peta Y-coordinate untuk memblokir bounding box pada zona Kop Struk & Closing Footnote
    let headerMaxY = -Infinity;
    let footnoteMinY = Infinity;
    if (spatialLines.length > 0) {
        const headerSet = new Set(segmented.headerLines);
        const closingSet = new Set(segmented.closingFootnoteLines);
        spatialLines.forEach((sl) => {
            if (headerSet.has(sl.text)) {
                headerMaxY = Math.max(headerMaxY, sl.y);
            }
            if (closingSet.has(sl.text)) {
                footnoteMinY = Math.min(footnoteMinY, sl.y);
            }
        });
    }
    const blockedLineSet = new Set([...segmented.headerLines, ...segmented.closingFootnoteLines]);

    scanDetectedBoxes = [];
    if (ocrData) {
        const extracted = (Array.isArray(ocrData.words) && ocrData.words.length > 0) || (Array.isArray(ocrData.lines) && ocrData.lines.length > 0)
            ? { words: ocrData.words || [], lines: ocrData.lines || [] }
            : extractTesseractTokens(ocrData);

        let rawTokens = extracted.words.length > 0 ? extracted.words : extracted.lines;
        if (rawTokens.length === 0 && ocrData.lines) rawTokens = ocrData.lines;

        rawTokens.forEach(t => {
            if (!t.bbox) return;
            const centerY = (t.bbox.y0 + t.bbox.y1) / 2;
            if (headerMaxY > -Infinity && centerY <= headerMaxY + 2) return;
            if (footnoteMinY < Infinity && centerY >= footnoteMinY - 2) return;

            if (spatialLines.length > 0) {
                const ownerLine = spatialLines.find(sl => Math.abs(sl.y - centerY) <= 14);
                if (ownerLine && (blockedLineSet.has(ownerLine.text) || isReceiptHeaderOrFooterNoise(ownerLine.text) || classifyNonExpenseLine(ownerLine.text))) {
                    return;
                }
            }

            const tokenText = (t.text || '').trim();
            if (/[a-zA-Z]{2,}/.test(tokenText) && !/^(?:Rp|rp|IDR)/i.test(tokenText)) return;
            if (/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(tokenText)) return;
            if (/^\d{1,2}:\d{2}/.test(tokenText)) return;
            if (/[/\\]/.test(tokenText)) return;

            const cleaned = disambiguateRupiahNumber(tokenText);
            const val = parseIndonesianNumber(cleaned);
            if (val >= 500 && !isLikelyNotPrice(val, cleaned, tokenText)) {
                scanDetectedBoxes.push({
                    text: tokenText,
                    amount: val,
                    bbox: t.bbox,
                    isTotal: (total > 0 && Math.abs(val - total) < 1)
                });
            }
        });

        if (total > 0 && !scanDetectedBoxes.some(b => b.isTotal)) {
            let bestDiff = Infinity;
            let bestBox = null;
            for (const b of scanDetectedBoxes) {
                const diff = Math.abs(b.amount - total);
                if (diff < bestDiff && diff < 5) {
                    bestDiff = diff;
                    bestBox = b;
                }
            }
            if (bestBox) bestBox.isTotal = true;
        }
    }

    if (total < 0) total = 0;
    scanDetectedTotal = total;

    renderScanResult(total, ocrConfidence);
    renderVisualBoundingBoxes();
}
window.parseReceiptText = parseReceiptText;

/**
 * Segmentasi Dokumen Struk Belanja menjadi 4 Zona Ketat:
 * headerLines (Kop), bodyLines (Daftar Item), footerLines (Ringkasan/Bayar), closingFootnoteLines (Promo/Penutup)
 */
function segmentReceiptRegions(lines) {
    const headerLines = [];
    const bodyLines = [];
    const footerLines = [];
    const closingFootnoteLines = [];

    const footerKeywords = /^(?:sub[\s-]*total|grand\s*total|net\s*total|total\s*net(?:to)?|total\s*(?:belanja|bayar|pembayaran|dibayar|tagihan|transaksi|harga|keseluruhan|akhir|yang\s*harus\s*dibayar|due|amount|item|qty|barang|pcs|produk|penghasilan|gaji|diskon|potongan|hemat|voucher)?|jumlah\s*(?:bayar|dibayar|pembayaran|tagihan|harga|belanja)|harga\s*jual|bayar|dibayar|tunai|cash|debit|kredit|qris|kembali|kembalian|change|anda\s*hemat|dpp|ppn|pb1|pajak|tax|service(?:\s*charge)?|ongkir|biaya\s*layanan)\b/i;
    const strongPaymentOrChangeEnd = /^(?:kembali|kembalian|change|anda\s*hemat)\b/i;
    const separatorPattern = /^[=\-*_.~+#\s]{3,}$/;
    const bodyProductHint = /(?:^\d+\s*(?:pcs|box|klg|kg|gr|sak|btl|bks|cup|porsi)?\s*[xX×@]\s*.+\d{3,}|^.+?\s+\d+(?:[.,]\d+)?\s*(?:kg|pcs|box|klg|gr|sak|btl|bks|pak|l)?\s*[xX×@]\s*[\d.,]+|^.+?\s+(?:[RF]?p\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:\s*[ABNT*#()]+)?$)/i;
    const twoLineQtyHint = /^\s*\d+(?:[.,]\d+)?\s*(?:kg|pcs|box|klg|gr|sak|btl|bks|bungkus|pak|liter|l|cup|porsi)?\s*[xX×@]\s*(?:@?\s*Rp\.?\s*)?[\d.,]+/i;

    let inBody = false;
    let inFooter = false;
    let inClosingFootnote = false;
    let sawChangeLine = false;

    for (let i = 0; i < lines.length; i++) {
        const line = String(lines[i] || '').trim();
        if (!line) continue;

        if (inClosingFootnote) {
            closingFootnoteLines.push(line);
            continue;
        }

        // Kalimat penutup / promo / call center langsung mengunci zona closingFootnoteLines
        if (isClosingFootnoteLine(line)) {
            if (inBody || inFooter || i >= 3) {
                inClosingFootnote = true;
                closingFootnoteLines.push(line);
            } else {
                headerLines.push(line);
            }
            continue;
        }

        if (!inFooter && footerKeywords.test(normalizeOcrKeywordText(line))) {
            inFooter = true;
            footerLines.push(line);
            if (strongPaymentOrChangeEnd.test(line)) sawChangeLine = true;
            continue;
        }

        if (inFooter) {
            // Setelah baris KEMBALI dan melewati garis pemisah atau baris non-pembayaran -> masuk footnote penutup
            if (separatorPattern.test(line)) {
                if (sawChangeLine) {
                    inClosingFootnote = true;
                    closingFootnoteLines.push(line);
                }
                continue;
            }
            if (sawChangeLine && !footerKeywords.test(normalizeOcrKeywordText(line)) && !/(?:ppn|dpp|hemat|diskon|voucher|kupon|point|poin|npwp|qris|debit|kredit|tunai|bayar|total|grand)/i.test(normalizeOcrKeywordText(line))) {
                inClosingFootnote = true;
                closingFootnoteLines.push(line);
                continue;
            }
            if (strongPaymentOrChangeEnd.test(line)) sawChangeLine = true;
            footerLines.push(line);
            continue;
        }

        if (separatorPattern.test(line)) {
            if (!inBody) {
                inBody = true;
            } else if (bodyLines.length > 0) {
                const lookAhead = (i + 1 < lines.length) ? normalizeOcrKeywordText(String(lines[i + 1] || '').trim()) : '';
                if (footerKeywords.test(lookAhead) || isClosingFootnoteLine(lookAhead)) {
                    inFooter = true;
                }
            }
            continue;
        }

        if (isReceiptHeaderOrFooterNoise(line)) {
            if (!inBody) headerLines.push(line);
            continue;
        }

        if (!inBody) {
            const nextLine = (i + 1 < lines.length) ? String(lines[i + 1] || '').trim() : '';
            const barePriceMatch = line.match(/\s+([1-9][0-9]{2,5})\s*$/);
            const hasCleanBarePrice = barePriceMatch && (parseInt(barePriceMatch[1], 10) >= 500) && (parseInt(barePriceMatch[1], 10) % 100 === 0);

            if (bodyProductHint.test(line) || twoLineQtyHint.test(nextLine) || hasCleanBarePrice) {
                inBody = true;
                bodyLines.push(line);
                continue;
            }

            // Tetap tahan baris kop non-harga (nama toko, cabang, tagline atas) selama i < 10
            if (i < 10) {
                headerLines.push(line);
                continue;
            }
            inBody = true;
            bodyLines.push(line);
        } else {
            bodyLines.push(line);
        }
    }

    return { headerLines, bodyLines, footerLines, closingFootnoteLines };
}

/**
 * Detect which parsing strategy to use based on content keywords
 */
function detectReceiptStrategy(lines) {
    const fullText = lines.join(' ').toLowerCase();

    if (/indomaret|alfamart|alfamidi|lawson|circle\s*k|familymart|yomart|superindo|hypermart|lottemart|grosir|minimarket|mart\b/i.test(fullText)) {
        return 'minimarket';
    }
    if (/slip\s*gaji|pay\s*slip|gaji\s*pokok|tunjangan|take\s*home|penghasilan|pph\s*21|bpjs\s*ketenagakerjaan/i.test(fullText)) {
        return 'payslip';
    }
    let qtyPatternCount = 0;
    lines.forEach(l => {
        if (/\d+\s*(?:kg|pcs|box|klg|gr|sak|btl|cup|porsi)?\s*[xX×@]\s*[\d.,]+/i.test(l)) qtyPatternCount++;
    });
    if (qtyPatternCount >= 1) return 'minimarket';

    return 'generic';
}

/**
 * Parse minimarket/retail/cafe/wholesale receipt format per item
 */
function parseMinimarketReceipt(lines, txType) {
    const METADATA_BLOCKLIST = /\b(?:struk|nota|kasir|cashier|karyawan|pegawai|operator|op|opr|ksr|csh|usr|clerk|spv|member|mbr|receipt|thank|terima\s*kasih|selamat|total|subtotal|sub[\s-]*total|grand\s*total|bayar|dibayar|pembayaran|payment|uang\s*tunai|tunai|cash|kembali|kembalian|uang\s*kembali|pajak|ppn|pb1|service\s*charge|diskon|disc|potongan|promo|promosi|voucher|vcr|kupon|cashback|subsidi|rebate|parkir|parking|karcis|change|debit|credit|kredit|qris|gopay|ovo|dana|shopeepay|linkaja|harga\s*jual|nilai\s*jual|anda\s*(?:ber)?hemat|total\s*hemat|hemat|dpp|dppx|dasar\s*pengenaan|bkp|non\s*bkp|tax|layanan|konsumen|telp|tlp|npwp|jl\.?|jln\.?|jalan|alamat|km\.?\s*\d|rt\.?\s*\d|rw\.?\s*\d|kode\s*pos|approval|appr|trace|batch|mid|tid|faktur|invoice|no\.?\s*(?:bon|nota|struk|ref|trx|id|pol)|shop\.?\s*point|poin|point|pts|redeem|stamp[s]?|sisa\s*saldo|saldo\s*(?:akhir|sekarang|tersedia|awal)|limit\s*tersisa|nominal|jumlah\s*(?:transfer|diterima)|nilai\s*transaksi|dana\s*(?:masuk|diterima)|biaya\s*admin)\b/i;

    const qtyLinePattern = /^([\d.,]+)\s*(kg|pcs|box|klg|gr|sak|btl|bks|bungkus|pak|liter|l|cup|porsi|gls|unit)?\s*(?:[xX×]|@)\s*@?\s*(?:[RF]?p\.?\s*)?([\d.,]+)\s*(?:=?\s*(?:[RF]?p\.?\s*)?([\d.,]+))?$/i;
    const qtyUnitPriceNoX = /^([\d.,]+)\s*(kg|pcs|box|klg|gr|sak|btl|bks|bungkus|pak|liter|l|cup|porsi|gls)\s+([\d.,]+)\s+(?:[RF]?p\.?\s*)?([\d.,]+)$/i;

    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i].trim();
        if (!raw || raw.length < 2) continue;
        if (isReceiptHeaderOrFooterNoise(raw)) continue;

        const nonExpense = classifyNonExpenseLine(raw);
        if (nonExpense) {
            recordIgnoredDeduction(nonExpense);
            continue;
        }

        const line = stripInlineDateTimeTokens(stripTrailingReceiptFlags(raw));
        if (!line || line.length < 2) continue;
        const normLine = normalizeOcrKeywordText(line);
        if (METADATA_BLOCKLIST.test(normLine) && !/\d+\s*[xX×@]\s*\d+/.test(line)) continue;
        if (/^[\d\s.,\-\/\:]+$/.test(line) && !qtyLinePattern.test(line)) continue;

        if (i + 1 < lines.length) {
            const nextClean = stripInlineDateTimeTokens(stripTrailingReceiptFlags(lines[i + 1]));
            const qtyNextMatch = nextClean.match(qtyLinePattern) || nextClean.match(qtyUnitPriceNoX);
            if (qtyNextMatch && !METADATA_BLOCKLIST.test(normLine)) {
                const name = cleanItemName(line);
                const qty = parseIndonesianNumber(qtyNextMatch[1]) || 1;
                const unit = (qtyNextMatch[2] || 'Pcs').trim();
                const unitPrice = parseIndonesianNumber(disambiguateRupiahNumber(qtyNextMatch[3]));
                const rawSub = qtyNextMatch[4] ? parseIndonesianNumber(disambiguateRupiahNumber(qtyNextMatch[4])) : 0;
                const subtotal = rawSub > 0 ? rawSub : (qty * unitPrice);

                if (name && /[a-zA-Z]{2,}/.test(name) && subtotal >= 100 && !isLikelyNotPrice(subtotal, String(subtotal), nextClean)) {
                    scanCurrentItems.push({
                        name,
                        qty,
                        unit,
                        unitPrice: unitPrice > 0 ? unitPrice : Math.round(subtotal / qty),
                        amount: subtotal,
                        confidence: 'high'
                    });
                    i++;
                    continue;
                }
            }
        }

        const prefixQtyMatch = line.match(/^(\d{1,3})\s*(kg|pcs|box|klg|gr|sak|btl|bks|bungkus|pak|liter|l|cup|porsi|gls)?\s*(?:[xX×]|@)?\s+([a-zA-Z].+?)\s+(?:@?\s*(?:[RF]?p\.?\s*)?([0-9ODISB.,]{3,})\s+)?(?:[RF]?p\.?\s*)?([0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})*(?:[.,]\d{1,2})?|[0-9]{3,})$/i);
        if (prefixQtyMatch) {
            const qty = parseInt(prefixQtyMatch[1], 10);
            const unit = (prefixQtyMatch[2] || 'Pcs').trim();
            const name = cleanItemName(prefixQtyMatch[3]);
            const optUnit = prefixQtyMatch[4] ? parseIndonesianNumber(disambiguateRupiahNumber(prefixQtyMatch[4])) : 0;
            const amtToken = disambiguateRupiahNumber(prefixQtyMatch[5]);
            const amount = parseIndonesianNumber(amtToken);
            if (qty >= 1 && qty <= 200 && name && !METADATA_BLOCKLIST.test(normalizeOcrKeywordText(name)) && amount >= 200 && !isLikelyNotPrice(amount, amtToken, line)) {
                scanCurrentItems.push({
                    name,
                    qty,
                    unit,
                    unitPrice: optUnit > 0 ? optUnit : Math.round(amount / qty),
                    amount,
                    confidence: 'high'
                });
                continue;
            }
        }

        const singleQtyMatch = line.match(/^(.+?)\s+([\d.,]+)\s*(kg|pcs|box|klg|gr|sak|btl|bks|bungkus|pak|liter|l|cup|porsi|gls)?\s*(?:[xX×]|@)\s*@?\s*(?:[RF]?p\.?\s*)?([\d.,]+)(?:\s+(?:[RF]?p\.?\s*)?([\d.,]+))?$/i);
        if (singleQtyMatch) {
            const name = cleanItemName(singleQtyMatch[1]);
            const qty = parseIndonesianNumber(singleQtyMatch[2]) || 1;
            const unit = (singleQtyMatch[3] || 'Pcs').trim();
            const unitPrice = parseIndonesianNumber(disambiguateRupiahNumber(singleQtyMatch[4]));
            const amount = singleQtyMatch[5] ? parseIndonesianNumber(disambiguateRupiahNumber(singleQtyMatch[5])) : Math.round(qty * unitPrice);
            if (name && /[a-zA-Z]{2,}/.test(name) && amount >= 100 && !METADATA_BLOCKLIST.test(normalizeOcrKeywordText(name))) {
                scanCurrentItems.push({
                    name,
                    qty,
                    unit,
                    unitPrice: unitPrice > 0 ? unitPrice : Math.round(amount / qty),
                    amount,
                    confidence: 'high'
                });
                continue;
            }
        }

        const qtyNoXMatch = line.match(/^(.+?)\s+(\d{1,3})\s+([\d.,]{3,})\s+([\d.,]{3,})$/);
        if (qtyNoXMatch) {
            const name = cleanItemName(qtyNoXMatch[1]);
            const qty = parseInt(qtyNoXMatch[2], 10);
            const unitPrice = parseIndonesianNumber(disambiguateRupiahNumber(qtyNoXMatch[3]));
            const subtotalToken = disambiguateRupiahNumber(qtyNoXMatch[4]);
            const subtotal = parseIndonesianNumber(subtotalToken);
            if (name && /[a-zA-Z]{2,}/.test(name) && subtotal >= 200 && qty > 0 && qty <= 500 && !METADATA_BLOCKLIST.test(normalizeOcrKeywordText(name)) && !isLikelyNotPrice(subtotal, subtotalToken, line)) {
                scanCurrentItems.push({
                    name,
                    qty,
                    unit: 'Pcs',
                    unitPrice: unitPrice > 0 ? unitPrice : Math.round(subtotal / qty),
                    amount: subtotal,
                    confidence: 'high'
                });
                continue;
            }
        }

        const priceRightMatch = line.match(/^(.+?)\s+((?:[RF]?p\.?\s*)?[0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})+(?:[.,][0-9]{1,2})?|(?:[RF]?p\.?\s*)[0-9ODISB]{3,}|[1-9][0-9]{2,5})$/i);
        if (priceRightMatch) {
            const rawName = priceRightMatch[1];
            const name = cleanItemName(rawName);
            const rawPricePart = priceRightMatch[2];
            const cleanedPriceStr = disambiguateRupiahNumber(rawPricePart);
            const amount = parseIndonesianNumber(cleanedPriceStr);
            const hasExplicitFmt = /[RF]?p|[.,]\d{3}/i.test(rawPricePart);
            const isRoundBarePrice = !hasExplicitFmt && amount >= 500 && amount % 50 === 0;
            const matchPos = line.lastIndexOf(rawPricePart);
            if (name && name.length >= 2 && /[a-zA-Z]{2,}/.test(name)
                && !METADATA_BLOCKLIST.test(normalizeOcrKeywordText(name))
                && !isContextualNonPrice(line, matchPos)
                && (hasExplicitFmt || isRoundBarePrice)
                && amount >= 200
                && !isLikelyNotPrice(amount, cleanedPriceStr, line)) {
                scanCurrentItems.push({
                    name,
                    qty: 1,
                    unit: 'Pcs',
                    unitPrice: amount,
                    amount,
                    confidence: /[RF]?p|[.,]\d{3}/i.test(rawPricePart) ? 'high' : 'medium'
                });
            }
        }
    }
}

/**
 * Parse payslip/salary slip format
 */
function parsePayslipReceipt(lines, txType) {
    const deductionPattern = /(?:potongan|pph|bpjs|asuransi|denda|pajak|pinjaman|cicilan|iuran)/i;
    const totalPattern = /(?:total|jumlah|grand\s*total|take\s*home|bersih|netto|total\s*penghasilan|total\s*gaji|penghasilan\s*bersih)/i;
    const ignorePattern = /^(?:nama|jabatan|nik|npwp|tanggal|periode|no\.|id\s|dept|departemen|divisi|slip|bukti|pt\.|cv\.|nomor|penerima|hrd|admin|informasi|karyawan|rincian)/i;
    const headerPattern = /^(?:rincian\s*penghasilan|rincian\s*gaji|rincian\s*potongan|komponen\s*gaji|slip\s*gaji)/i;

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const line = lines[lineIdx];
        const trimmed = line.trim();
        if (!trimmed || trimmed.length < 3) continue;
        if (isReceiptHeaderOrFooterNoise(trimmed)) continue;
        if (ignorePattern.test(trimmed) && !/[\d.,]{4,}/.test(trimmed)) continue;
        if (headerPattern.test(trimmed) && !/[\d.,]{4,}/.test(trimmed)) continue;
        if (totalPattern.test(normalizeOcrKeywordText(trimmed))) continue;

        let processed = trimmed.replace(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g, '');
        processed = processed.replace(/\b\d{1,2}\s+(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+\d{4}\b/gi, '');

        const priceMatch = processed.match(/((?:Rp\.?|rp\.?|IDR\s*)?\s*[\d]{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?)\s*$/);
        if (priceMatch) {
            const amount = parseIndonesianNumber(priceMatch[1]);
            if (amount >= 1000) {
                let name = processed.replace(priceMatch[0], '').trim();
                name = name.replace(/^[:\-*()=|]+|[:\-*()=|]+$/g, '').trim();
                if (!name || /^[\d\s.,\-:]+$/.test(name)) name = 'Komponen Gaji';

                const isDeduction = deductionPattern.test(name);
                scanCurrentItems.push({
                    name: name,
                    qty: 1,
                    unit: 'Bln',
                    unitPrice: amount,
                    amount: isDeduction ? -amount : amount,
                    confidence: /Rp/i.test(priceMatch[1]) ? 'high' : 'medium'
                });
            }
        }
    }
}

/**
 * Parse generic receipt format (improved from original)
 */
function parseGenericReceipt(lines, txType) {
    const totalPattern = /\b(?:grand\s*total|net\s*total|sub[\s-]*total|total|jumlah|bayar|dibayar|pembayaran|payment|uang\s*tunai|tunai|cash|kembalian|kembali|change|take\s*home|bersih|netto|penghasilan|pajak|ppn|pb1|dpp|dppx|dasar\s*pengenaan|bkp|non\s*bkp|service\s*charge|harga\s*jual|nilai\s*jual|diskon|potongan|anda\s*(?:ber)?hemat|total\s*hemat|hemat|voucher|kupon|promo|cashback|parkir|qris|gopay|ovo|dana|shopeepay|linkaja|shop\.?\s*point|poin|point|stamps?|sisa\s*saldo|saldo\s*(?:akhir|sekarang|tersedia|awal)|limit\s*tersisa|nominal|nilai\s*transaksi|dana\s*(?:masuk|diterima)|biaya\s*admin)\b/i;

    for (const rawLine of lines) {
        const trimmed = stripTrailingReceiptFlags(rawLine.trim());
        if (!trimmed || trimmed.length < 3) continue;
        if (isReceiptHeaderOrFooterNoise(trimmed)) continue;

        const nonExpense = classifyNonExpenseLine(trimmed);
        if (nonExpense) {
            recordIgnoredDeduction(nonExpense);
            continue;
        }
        if (totalPattern.test(normalizeOcrKeywordText(trimmed))) continue;

        const processed = stripInlineDateTimeTokens(trimmed);
        if (!processed) continue;

        const rpMatches = processed.match(/(?:[RF]?p\.?|IDR)\s*[0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})*(?:[.,][0-9]{1,2})?|(?:[RF]?p\.?|IDR)\s*[0-9ODISB]{3,}/gi);
        if (rpMatches && rpMatches.length > 0) {
            const lastToken = rpMatches[rpMatches.length - 1];
            const matchIdx = processed.lastIndexOf(lastToken);
            const priceStr = disambiguateRupiahNumber(lastToken);
            const amount = parseIndonesianNumber(priceStr);
            if (amount >= 100 && !isContextualNonPrice(processed, matchIdx) && !isLikelyNotPrice(amount, priceStr, processed)) {
                let name = processed;
                rpMatches.forEach(m => { name = name.replace(m, ''); });
                name = cleanItemName(name);
                if (name && /[a-zA-Z]{2,}/.test(name)) {
                    scanCurrentItems.push({
                        name,
                        qty: 1,
                        unit: 'Pcs',
                        unitPrice: amount,
                        amount,
                        confidence: 'high'
                    });
                    continue;
                }
            }
        }

        const dotNumMatch = processed.match(/^(.+?)\s+(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/);
        if (dotNumMatch) {
            const rawNum = dotNumMatch[2];
            const matchIdx = processed.lastIndexOf(rawNum);
            const amount = parseIndonesianNumber(rawNum);
            const name = cleanItemName(dotNumMatch[1]);
            if (name && /[a-zA-Z]{2,}/.test(name) && amount >= 200 && !isContextualNonPrice(processed, matchIdx) && !isLikelyNotPrice(amount, rawNum, processed)) {
                scanCurrentItems.push({
                    name,
                    qty: 1,
                    unit: 'Pcs',
                    unitPrice: amount,
                    amount,
                    confidence: 'medium'
                });
            }
        }
    }
}

// ============================================================
// PARSER HELPERS
// ============================================================

function parseIndonesianNumber(str) {
    if (!str) return 0;
    let clean = String(str).replace(/^(?:[RF]?p\.?|IDR)\s*/i, '').trim();
    clean = clean.replace(/[,.]00$/, '');

    if (clean.includes('.') && clean.includes(',')) {
        const lastDot = clean.lastIndexOf('.');
        const lastComma = clean.lastIndexOf(',');
        if (lastComma > lastDot) {
            clean = clean.replace(/\./g, '').replace(',', '.');
        } else {
            clean = clean.replace(/,/g, '');
        }
    } else if (clean.includes(',')) {
        if (/,[\d]{3}(?:,|$)/.test(clean)) {
            clean = clean.replace(/,/g, '');
        } else {
            clean = clean.replace(',', '.');
        }
    } else if (clean.includes('.')) {
        if (/\.[\d]{3}(?:\.|$)/.test(clean)) {
            clean = clean.replace(/\./g, '');
        }
    }

    clean = clean.replace(/[^0-9.-]/g, '');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
}

function cleanItemName(name) {
    if (!name) return '';
    return name
        .replace(/^[\s:\-*()=|#@.;,]+/, '')
        .replace(/[\s:\-*()=|#@.;,]+$/, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/^\d+\.\s*/, '')
        .replace(/^\d{8,14}\s+/, '')
        .trim();
}

/**
 * Saring angka non-harga: ID berawalan nol (00412), tahun (1900-2100 tanpa titik ribuan),
 * nomor HP/rekening/barcode (>=9 digit mentah), kode pos/tanggal.
 */
function isLikelyNotPrice(amount, rawToken = '', lineContext = '') {
    const raw = String(rawToken || '').replace(/^(?:[RF]?p\.?|IDR)\s*/i, '').trim();
    const hasExplicitFmt = /[.,]/.test(raw) || /\b(?:rp|idr)\b/i.test(String(rawToken || ''));
    if (/^0\d{2,}$/.test(raw)) return true;
    if (!hasExplicitFmt && /^(?:1500\d{3}|140\d{2}|08\d{7,}|02[1-9]\d{6,}|03[1-9]\d{6,})$/.test(raw)) return true;
    if (amount >= 1900 && amount <= 2100 && !/[.,]/.test(raw)) return true;
    if (/^(?:19|20)\d{6}$/.test(raw) || /^\d{2}(?:0[1-9]|1[0-2])(?:19|20)\d{2}$/.test(raw)) return true;
    // Angka polos 5 digit non-kelipatan 50 (contoh kode pos 12730, 16915, 17113) bukan harga Rupiah
    if (!hasExplicitFmt && /^\d{5}$/.test(raw) && amount % 50 !== 0) return true;
    if (amount >= 100000000 && !/[.,]/.test(raw)) return true;
    if (amount >= 1000000000) return true;
    if (lineContext && raw) {
        const idx = lineContext.indexOf(raw);
        if (idx > 0 && isContextualNonPrice(lineContext, idx)) return true;
    }
    return false;
}

/**
 * Ekstraksi Total Belanja multi-sinonim + relasi matematis struk Indonesia
 */
function findExplicitTotal(lines, strategy, ocrData) {
    let bestScore = 0;
    let bestTotal = 0;
    let priority2Total = 0;
    let tunai = 0;
    let kembali = -1;

    const updateBestTotal = (score, val) => {
        if (val >= 500 && score >= bestScore) {
            bestScore = score;
            bestTotal = val;
        }
    };

    const numGroup = '((?:(?:[RF]?p\\.?|IDR)\\s*)?[0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})*(?:[.,][0-9]{1,2})?|(?:(?:[RF]?p\\.?|IDR)\\s*)[0-9ODISB]{3,}|[1-9][0-9]{3,7})';
    const midPunct = '(?:\\s*\\([^)]{1,14}\\))?\\s*[:=.\\-\\s]*(?:(?:[RF]?p\\.?|IDR)\\s*)?';

    const strongTotalRegex = new RegExp(`(?:^|\\b)(?:grand\\s*total|net\\s*total|total\\s*net(?:to)?|total\\s*(?:belanja|bayar|pembayaran|dibayar|tagihan|transaksi|keseluruhan|akhir|yang\\s*harus\\s*dibayar|transfer|diterima|pencairan|pembelian|penghasilan|gaji|incl(?:ude)?\\s*(?:ppn|pajak|tax))|jumlah\\s*(?:bayar|dibayar|pembayaran|tagihan|belanja|transfer|diterima|dana|top\\s*up)|nominal(?:\\s*(?:transfer|transaksi|bayar|tagihan|top\\s*up))?|nilai\\s*transaksi|dana\\s*(?:masuk|diterima)|uang\\s*(?:masuk|diterima)|(?:yang\\s*harus\\s*)?dibayar|amount\\s*due|balance\\s*due|bill\\s*total|take\\s*home\\s*pay|gaji\\s*bersih|penghasilan\\s*bersih|ttl\\s*(?:blj|belanja|bayar))${midPunct}${numGroup}`, 'i');
    const medTotalRegex = new RegExp(`(?:^|\\b)(?:total\\s*(?:harga(?!\\s*jual)|\\+\\s*(?:ppn|tax)|due|amount)?|total)${midPunct}${numGroup}`, 'i');
    const subtotalPattern = new RegExp(`(?:^|\\b)(?:sub[\\s-]*total|total\\s*(?:pesanan|order|menu))${midPunct}${numGroup}`, 'i');
    const paymentPattern = new RegExp(`(?:^|\\b)(?:uang\\s*tunai|bayar(?:\\s*tunai)?|tunai|cash|debit|credit|kredit|qris|ovo|gopay|dana|shopeepay|linkaja)${midPunct}${numGroup}`, 'i');
    const changePattern = new RegExp(`(?:^|\\b)(?:uang\\s*kembali|kembali|kembalian|change)${midPunct}${numGroup}`, 'i');
    const totalKeywordOnlyPattern = /^(?:grand\s*total|net\s*total|total\s*net(?:to)?|total\s*(?:belanja|bayar|pembayaran|dibayar|tagihan|transaksi|keseluruhan|akhir|due|amount|penghasilan|gaji|transfer|diterima|pencairan)?|jumlah\s*(?:bayar|dibayar|pembayaran|tagihan|transfer|diterima|dana)|nominal(?:\s*(?:transfer|transaksi))?|nilai\s*transaksi|dana\s*(?:masuk|diterima)|amount\s*due|balance\s*due|take\s*home\s*pay|gaji\s*bersih|total)\s*(?:\([^)]{1,14}\))?\s*[:=.\-]*(?:\s*(?:[RF]?p\.?|IDR)\.?\s*)?$/i;
    const nonTotalPhraseRegex = /\b(?:kembali|kembalian|uang\s*kembali|change|anda\s*(?:ber)?hemat|total\s*hemat|hemat|harga\s*jual|nilai\s*jual|dpp|dppx|dasar\s*pengenaan|ppn|pb1|pajak|tax|bkp|non\s*bkp|service(?:\s*charge)?|uang\s*tunai|tunai|cash|qris|gopay|ovo|dana|shopeepay|linkaja|sisa\s*saldo|saldo\s*(?:akhir|sekarang|tersedia|awal)|limit\s*tersisa|biaya\s*(?:admin|layanan)|total\s*(?:harga\s*jual|dpp|ppn|pb1|pajak|diskon|disc|potongan|voucher|vcr|kupon|cashback|hemat|poin|point|item|qty|barang|pcs|produk|kuantitas|berat|menu)|diskon|potongan|voucher|kupon|cashback|shop\.?\s*point|poin|point|parkir)\b/i;

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const raw = lines[lineIdx];
        const cleanRaw = stripInlineDateTimeTokens(stripTrailingReceiptFlags(raw));
        if (!cleanRaw || isReceiptHeaderOrFooterNoise(cleanRaw)) continue;

        const trimmed = normalizeOcrKeywordText(cleanRaw);
        const sanitizedTotalLine = trimmed
            .replace(/\b(?:total|jml|jumlah)\s*(?:item|qty|barang|pcs|produk|kuantitas|berat|menu)\s*[:=.\-\s]*\d+(?:[.,]\d+)?\b/gi, '')
            .trim();

        const mPay = !OCR_EXPLICIT_NET_TOTAL_REGEX.test(trimmed) ? trimmed.match(paymentPattern) : null;
        if (mPay) {
            const rStr = disambiguateRupiahNumber(mPay[1]);
            const val = parseIndonesianNumber(rStr);
            if (val >= 500 && !isLikelyNotPrice(val, rStr, trimmed)) tunai = val;
        }

        const mKembali = trimmed.match(changePattern);
        if (mKembali) {
            const rStr = disambiguateRupiahNumber(mKembali[1]);
            const val = parseIndonesianNumber(rStr);
            if (val >= 0 && !isLikelyNotPrice(val, rStr, trimmed)) kembali = val;
        }

        const mSub = sanitizedTotalLine.match(subtotalPattern);
        if (mSub && !/\b(?:grand\s*total|net\s*total|total\s*(?:belanja|bayar|tagihan|akhir))\b/i.test(sanitizedTotalLine)) {
            const rStr = disambiguateRupiahNumber(mSub[1]);
            const val = parseIndonesianNumber(rStr);
            if (val >= 500 && !isLikelyNotPrice(val, rStr, sanitizedTotalLine)) {
                priority2Total = val;
                updateBestTotal(50, val);
            }
        }

        const totalCheckLine = sanitizedTotalLine
            .replace(/\(\s*incl(?:ude)?\.?\s*(?:ppn|pajak|tax)\s*\)|\bincl(?:ude)?\.?\s*(?:ppn|pajak|tax)\b|\btermasuk\s*(?:ppn|pajak|tax)\b/gi, '')
            .trim();
        const startsWithPaymentVerb = /^(?:bayar|dibayar|pembayaran|payment)\b/i.test(totalCheckLine);

        if (sanitizedTotalLine && totalCheckLine && !startsWithPaymentVerb && !nonTotalPhraseRegex.test(totalCheckLine)) {
            const mStrong = sanitizedTotalLine.match(strongTotalRegex);
            const mMed = mStrong || sanitizedTotalLine.match(medTotalRegex);
            if (mMed) {
                const rStr = disambiguateRupiahNumber(mMed[1]);
                const val = parseIndonesianNumber(rStr);
                if (val >= 500 && !isLikelyNotPrice(val, rStr, sanitizedTotalLine)) {
                    updateBestTotal(mStrong ? 100 : 75, val);
                }
            } else if (totalKeywordOnlyPattern.test(totalCheckLine)) {
                for (let k = lineIdx + 1; k <= Math.min(lineIdx + 2, lines.length - 1); k++) {
                    const nextCandidate = stripInlineDateTimeTokens(stripTrailingReceiptFlags(lines[k]));
                    if (!nextCandidate || nonTotalPhraseRegex.test(normalizeOcrKeywordText(nextCandidate))) continue;
                    const mNum = nextCandidate.match(/(?:(?:[RF]?p\.?|IDR)\s*)?([0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})*(?:[.,][0-9]{1,2})?|[0-9ODISB]{3,})/i);
                    if (mNum) {
                        const rStr = disambiguateRupiahNumber(mNum[0]);
                        const val = parseIndonesianNumber(rStr);
                        if (val >= 500 && !isLikelyNotPrice(val, rStr, nextCandidate)) {
                            const score = /\b(?:grand|belanja|bayar|tagihan|net|take\s*home|gaji\s*bersih|nominal|transfer|diterima|pencairan|dana)\b/i.test(totalCheckLine) ? 100 : 75;
                            updateBestTotal(score, val);
                            break;
                        }
                    }
                }
            } else if (/^[+\-]?\s*(?:[RF]?p\.?|IDR)\s*[0-9ODISB]{1,3}(?:[.,][0-9ODISB]{3})+(?:[.,]\d{1,2})?\s*$/i.test(sanitizedTotalLine)) {
                const standaloneStr = disambiguateRupiahNumber(sanitizedTotalLine);
                const val = parseIndonesianNumber(standaloneStr);
                if (val >= 500 && !isLikelyNotPrice(val, standaloneStr, sanitizedTotalLine) && bestScore < 68) {
                    updateBestTotal(68, val);
                }
            }
        }
    }

    let tunaiDerived = 0;
    if (tunai > 0 && kembali >= 0 && tunai > kembali) {
        tunaiDerived = tunai - kembali;
    }
    const mathDerivedTotal = tunaiDerived >= 500 ? tunaiDerived : 0;

    const sumItems = scanCurrentItems.reduce((acc, it) => acc + (it.amount || 0), 0);

    if (bestScore >= 75 && mathDerivedTotal > 0 && Math.abs(bestTotal - mathDerivedTotal) < 5) {
        return bestTotal;
    }

    if (bestScore < 75 && ocrData) {
        const allTokens = (Array.isArray(ocrData.words) && ocrData.words.length > 0) ? ocrData.words : (ocrData.lines || []);
        const totalTokens = allTokens.filter(t => {
            const nt = normalizeOcrKeywordText(t.text || '');
            return nt && /\b(?:total|grand|tagihan|bayar|netto|nominal|diterima|pencairan)\b/i.test(nt) && !/kembali|hemat|harga\s*jual|ppn|dpp|tunai|saldo|admin|item|qty|barang|diskon|potongan|voucher|parkir/i.test(nt);
        });

        for (const tToken of totalTokens) {
            if (!tToken.bbox) continue;
            const tCenterY = (tToken.bbox.y0 + tToken.bbox.y1) / 2;
            const tHeight = Math.max(14, Math.abs(tToken.bbox.y1 - tToken.bbox.y0));

            const candidates = allTokens.filter(other => {
                if (!other.bbox || other === tToken) return false;
                if (other.bbox.x0 < tToken.bbox.x0) return false;
                const oCenterY = (other.bbox.y0 + other.bbox.y1) / 2;
                return Math.abs(oCenterY - tCenterY) <= (tHeight * 1.15);
            });

            for (const cand of candidates) {
                const cleaned = disambiguateRupiahNumber(cand.text);
                const amount = parseIndonesianNumber(cleaned);
                if (amount >= 500 && !isLikelyNotPrice(amount, cleaned, cand.text)) {
                    if (mathDerivedTotal > 0 && Math.abs(amount - mathDerivedTotal) < 5) {
                        return amount;
                    }
                    updateBestTotal(72, amount);
                }
            }
        }
    }

    if (bestScore >= 70 && tunai > 0 && kembali > 0 && bestTotal > tunai && tunaiDerived >= 500) {
        return tunaiDerived;
    }

    if (bestScore >= 65) return bestTotal;
    if (tunaiDerived >= 500) return tunaiDerived;
    if (priority2Total > 0) return priority2Total;
    if (sumItems > 0) return sumItems;

    return 0;
}

// ============================================================
// SCAN RESULT RENDERING (Enhanced)
// ============================================================

function renderScanResult(total, ocrConfidence) {
    const resultEl = document.getElementById('scan-result');
    const itemsEl = document.getElementById('scan-result-items');
    const totalEl = document.getElementById('scan-total-value');
    const confidenceBadge = document.getElementById('scan-confidence-badge');
    const rawTextEl = document.getElementById('scan-raw-text');
    const ignoredInfoEl = document.getElementById('scan-ignored-info');
    const guardAlertEl = document.getElementById('scan-guard-alert');

    if (typeof syncScanLiveControls === 'function') syncScanLiveControls();

    if (confidenceBadge) {
        const conf = ocrConfidence || scanConfidence;
        let level = 'low', label = 'Rendah';
        if (conf >= 75) { level = 'high'; label = `${conf}% Akurat`; }
        else if (conf >= 50) { level = 'medium'; label = `${conf}% Cukup`; }
        else { label = `${conf}% Rendah`; }
        confidenceBadge.className = `scan-confidence-badge ${level}`;
        confidenceBadge.textContent = label;
    }

    if (ignoredInfoEl) {
        if (scanIgnoredDeductions.length > 0) {
            const tags = scanIgnoredDeductions.slice(0, 6).map(d => {
                if (d.kind === 'diskon') return d.amount > 0 ? `Diskon/Hemat -${formatCurrency(d.amount)}` : 'Diskon/Hemat';
                if (d.kind === 'voucher') return d.amount > 0 ? `Voucher -${formatCurrency(d.amount)}` : 'Voucher';
                if (d.kind === 'parkir') return d.amount > 0 ? `Parkir (${formatCurrency(d.amount)})` : 'Info Parkir';
                if (d.kind === 'pajak') return d.amount > 0 ? `PPN/DPP (${formatCurrency(d.amount)})` : 'PPN/DPP';
                if (d.kind === 'harga_jual') return d.amount > 0 ? `Harga Jual (${formatCurrency(d.amount)})` : 'Harga Jual';
                if (d.kind === 'pembayaran') return d.amount > 0 ? `Tunai/Bayar (${formatCurrency(d.amount)})` : 'Tunai/Bayar';
                if (d.kind === 'kembalian') return d.amount > 0 ? `Kembalian (${formatCurrency(d.amount)})` : 'Kembalian';
                if (d.kind === 'saldo') return d.amount > 0 ? `Sisa Saldo (${formatCurrency(d.amount)})` : 'Sisa Saldo';
                return 'ID/Metadata Struk';
            });
            const uniqueTags = Array.from(new Set(tags));
            ignoredInfoEl.textContent = `ℹ️ Disaring otomatis (bukan pengeluaran): ${uniqueTags.join(' · ')}`;
            ignoredInfoEl.style.display = 'block';
        } else {
            ignoredInfoEl.style.display = 'none';
            ignoredInfoEl.textContent = '';
        }
    }

    if (guardAlertEl) {
        const confVal = ocrConfidence || scanConfidence || 0;
        const itemsSum = scanCurrentItems.reduce((s, it) => s + (it.amount || 0), 0);
        const discountSum = scanIgnoredDeductions
            .filter(d => d.kind === 'diskon' || d.kind === 'voucher')
            .reduce((s, d) => s + (d.amount || 0), 0);
        const tol = Math.max(5000, total * 0.18);
        const hasSumMismatch = scanCurrentItems.length >= 2 && itemsSum > 0 && total > 0
            && Math.abs(itemsSum - total) > tol && Math.abs((itemsSum - discountSum) - total) > tol;
        const hasLowConf = confVal > 0 && confVal < 75;
        const hasQualityIssue = Boolean(scanLastQuality && scanLastQuality.issues && scanLastQuality.issues.length > 0);

        const alerts = [];
        if (hasLowConf || hasQualityIssue) {
            alerts.push('Akurasi foto perlu dicek — pastikan cahaya terang & tidak buram.');
        }
        if (hasSumMismatch) {
            alerts.push(`Selisih rincian (${formatCurrency(itemsSum)}) vs Total (${formatCurrency(total)}) cukup besar — ketuk nominal di foto struk atau Edit Manual.`);
        }
        if (alerts.length > 0) {
            guardAlertEl.textContent = `⚠️ Pencegahan: ${alerts.join(' ')}`;
            guardAlertEl.style.display = 'block';
        } else {
            guardAlertEl.style.display = 'none';
            guardAlertEl.textContent = '';
        }
    }

    if (rawTextEl) {
        rawTextEl.textContent = scanRawText;
        rawTextEl.style.display = 'none';
    }

    if (itemsEl) {
        if (scanCurrentItems.length > 0) {
            itemsEl.innerHTML = scanCurrentItems.map((item, i) => `
            <div class="scan-item-card">
                <div class="scan-item-row">
                    <span class="scan-item-confidence ${item.confidence || 'medium'}" title="Keyakinan: ${item.confidence || 'medium'}"></span>
                    <input type="text" class="scan-item-name-input" value="${escapeHTML(item.name)}"
                           data-index="${i}" onchange="updateScanItemName(this)" placeholder="Nama item">
                    <input type="tel" class="scan-item-amount currency-input" value="${formatNumberWithDots(Math.abs(item.amount))}"
                           data-index="${i}" onchange="updateScanItem(this)" inputmode="numeric" pattern="[0-9.]*" autocomplete="off">
                    <button type="button" class="scan-item-delete" onclick="deleteScanItem(${i})" aria-label="Hapus item">
                        <span class="material-symbols-outlined">close</span>
                    </button>
                </div>
                ${(item.qty > 1 || (item.unitPrice && Math.abs(item.unitPrice) !== Math.abs(item.amount))) ? `
                    <div class="scan-item-submeta">
                        <span class="scan-item-qty-tag">${item.qty} ${escapeHTML(item.unit || 'Pcs')} × ${formatCurrency(item.unitPrice || Math.round(Math.abs(item.amount) / item.qty))}</span>
                    </div>
                ` : ''}
            </div>
        `).join('');
        } else if (total > 0) {
            const typeWord = scanDetectedTxType === 'income' ? 'pemasukan' : 'belanja';
            itemsEl.innerHTML = `<div style="padding:10px 12px; border-radius:12px; background:var(--primary-light); color:var(--text-primary); font-size:0.78rem; font-weight:600;">Total ${typeWord} <strong>${formatCurrency(total)}</strong> terdeteksi. Anda dapat langsung menyimpan atau ketuk Edit Manual untuk menambah rincian item.</div>`;
        } else {
            itemsEl.innerHTML = '';
        }
    }

    if (totalEl) totalEl.textContent = formatCurrency(total);
    if (resultEl) resultEl.style.display = 'block';
}

/**
 * Render visual bounding boxes overlay on top of the receipt image (PaddleOCR Phase 4)
 * Allows user to tap on detected price boxes to instantly correct the total amount.
 */
function renderVisualBoundingBoxes() {
    const img = document.getElementById('scan-preview-img');
    const canvas = document.getElementById('scan-overlay-canvas');
    const hint = document.getElementById('scan-overlay-hint');
    if (!img || !canvas || scanDetectedBoxes.length === 0) {
        if (canvas && typeof canvas.getContext === 'function') {
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        if (hint) hint.style.display = 'none';
        return;
    }

    if (hint) hint.style.display = 'block';

    const drawBoxes = () => {
        const displayW = img.clientWidth;
        const displayH = img.clientHeight;
        const naturalW = scanProcessedWidth || img.naturalWidth || displayW;
        const naturalH = scanProcessedHeight || img.naturalHeight || displayH;

        if (displayW === 0 || displayH === 0) return;

        // Sync canvas coordinates with rendered image element (exact 1:1 overlay)
        canvas.width = displayW;
        canvas.height = displayH;
        canvas.style.width = displayW + 'px';
        canvas.style.height = displayH + 'px';
        canvas.style.left = '0px';
        canvas.style.top = '0px';

        const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        if (!ctx) return;
        ctx.clearRect(0, 0, displayW, displayH);

        const scaleX = displayW / naturalW;
        const scaleY = displayH / naturalH;

        scanDetectedBoxes.forEach((box) => {
            if (!box.bbox) return;
            const x = Math.round(box.bbox.x0 * scaleX);
            const y = Math.round(box.bbox.y0 * scaleY);
            const w = Math.max(16, Math.round((box.bbox.x1 - box.bbox.x0) * scaleX));
            const h = Math.max(12, Math.round((box.bbox.y1 - box.bbox.y0) * scaleY));

            // Highlight selected / detected total in Emerald green, others in Cyan
            const isTotal = box.isTotal;
            ctx.save();
            ctx.lineWidth = isTotal ? 2.5 : 1.5;
            ctx.strokeStyle = isTotal ? '#10B981' : 'rgba(56, 189, 248, 0.75)';
            ctx.fillStyle = isTotal ? 'rgba(16, 185, 129, 0.22)' : 'rgba(56, 189, 248, 0.1)';

            // Draw rounded rectangle
            const r = 4;
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Label tag on top of box for identified Total
            if (isTotal) {
                ctx.fillStyle = '#10B981';
                ctx.font = 'bold 11px Plus Jakarta Sans, sans-serif';
                const tagText = 'TOTAL: ' + formatCurrency(box.amount);
                const tagW = ctx.measureText(tagText).width + 10;
                ctx.fillRect(x, Math.max(0, y - 18), tagW, 16);
                ctx.fillStyle = '#FFFFFF';
                ctx.fillText(tagText, x + 5, Math.max(12, y - 6));
            }
            ctx.restore();
        });
    };

    if (img.complete && img.clientWidth > 0) {
        drawBoxes();
    } else {
        img.onload = drawBoxes;
    }

    // Attach tap-to-correct event
    canvas.onclick = handleOverlayCanvasClick;
}

/**
 * Handle user tapping on canvas bounding box to select another number as Total
 */
function handleOverlayCanvasClick(e) {
    const canvas = document.getElementById('scan-overlay-canvas');
    const img = document.getElementById('scan-preview-img');
    if (!canvas || !img || scanDetectedBoxes.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const naturalW = scanProcessedWidth || img.naturalWidth || canvas.width;
    const naturalH = scanProcessedHeight || img.naturalHeight || canvas.height;
    const scaleX = canvas.width / naturalW;
    const scaleY = canvas.height / naturalH;

    // Find clicked box
    let clickedBox = null;
    for (let i = 0; i < scanDetectedBoxes.length; i++) {
        const b = scanDetectedBoxes[i];
        if (!b.bbox) continue;
        const bx = b.bbox.x0 * scaleX;
        const by = b.bbox.y0 * scaleY;
        const bw = (b.bbox.x1 - b.bbox.x0) * scaleX;
        const bh = (b.bbox.y1 - b.bbox.y0) * scaleY;

        // Toleransi klik 8px padding
        if (clickX >= bx - 8 && clickX <= bx + bw + 8 && clickY >= by - 8 && clickY <= by + bh + 8) {
            clickedBox = b;
            break;
        }
    }

    if (clickedBox && clickedBox.amount > 0) {
        scanDetectedBoxes.forEach(b => { b.isTotal = (b === clickedBox); });
        scanDetectedTotal = clickedBox.amount;
        const totalEl = document.getElementById('scan-total-value');
        if (totalEl) totalEl.textContent = formatCurrency(clickedBox.amount);
        renderVisualBoundingBoxes();
        showToast(`Total disesuaikan ke ${formatCurrency(clickedBox.amount)}`, 'success');
    }
}

/**
 * Toggle raw OCR text visibility
 */
function toggleRawOCR() {
    const rawEl = document.getElementById('scan-raw-text');
    const toggleBtn = document.getElementById('scan-raw-toggle');
    if (!rawEl) return;
    const isVisible = rawEl.style.display !== 'none';
    rawEl.style.display = isVisible ? 'none' : 'block';
    if (toggleBtn) {
        toggleBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size:16px;">code</span> ${isVisible ? 'Lihat' : 'Sembunyikan'} Teks Mentah OCR`;
    }
}

window.toggleRawOCR = toggleRawOCR;

function updateScanItem(input) {
    const idx = parseInt(input.dataset.index);
    if (scanCurrentItems[idx]) {
        scanCurrentItems[idx].amount = parseFormattedInput(input.value);
        recalcScanTotal();
    }
}

function updateScanItemName(input) {
    const idx = parseInt(input.dataset.index);
    if (scanCurrentItems[idx]) {
        scanCurrentItems[idx].name = input.value.trim() || 'Item';
    }
}

window.updateScanItemName = updateScanItemName;

function deleteScanItem(idx) {
    if (scanCurrentItems[idx]) {
        scanCurrentItems.splice(idx, 1);
        const total = scanCurrentItems.reduce((s, i) => s + Math.abs(i.amount), 0);
        scanDetectedTotal = total;
        renderScanResult(total, scanConfidence);
    }
}

window.deleteScanItem = deleteScanItem;

function recalcScanTotal() {
    const total = scanCurrentItems.reduce((s, i) => s + Math.abs(i.amount), 0);
    scanDetectedTotal = total;
    const totalEl = document.getElementById('scan-total-value');
    if (totalEl) totalEl.textContent = formatCurrency(total);
}

// ============================================================
// SAVE SCAN TRANSACTION (Phase 3 + Phase 6 Total Sync)
// ============================================================

function saveScanAsTransaction() {
    const itemsSum = scanCurrentItems.reduce((s, i) => s + Math.abs(i.amount), 0);
    const total = scanDetectedTotal > 0 ? scanDetectedTotal : itemsSum;
    if (total <= 0) {
        showToast('Masukkan nominal yang valid', 'warning');
        return;
    }

    const txTypeRadio = document.querySelector('input[name="scan-type"]:checked');
    const txType = txTypeRadio ? txTypeRadio.value : 'expense';
    const category = scanCurrentItems.length === 1 ? scanCurrentItems[0].name : (txType === 'income' ? 'Pemasukan (Scan)' : 'Belanja (Scan Struk)');
    const scanNote = (document.getElementById('scan-note')?.value || '').trim();

    const targetWalletId = typeof getSelectedScanWalletId === 'function'
        ? getSelectedScanWalletId()
        : (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id);

    if (txType === 'expense') {
        const currentBal = getWalletBalance(targetWalletId).balance;
        if (total > currentBal) {
            const wName = state.wallets.find(w => w.id === targetWalletId)?.name || 'Dompet';
            showToast(`Simpan struk ditolak: Saldo "${wName}" tidak mencukupi! Sisa: ${formatCurrency(currentBal)}, Total: ${formatCurrency(total)}.`, 'danger');
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
            return;
        }
    }

    const formattedItems = scanCurrentItems.length > 0
        ? scanCurrentItems.map(i => ({
            name: i.name,
            qty: i.qty || 1,
            unit: i.unit || 'Pcs',
            unitPrice: i.unitPrice || Math.abs(i.amount),
            amount: Math.abs(i.amount)
        }))
        : [{
            name: category,
            qty: 1,
            unit: 'Paket',
            unitPrice: total,
            amount: total
        }];

    const tx = {
        id: Date.now().toString(),
        type: txType,
        amount: total,
        category: category,
        note: scanNote,
        date: new Date().toISOString().split('T')[0],
        source: 'scan',
        walletId: targetWalletId,
        items: formattedItems,
        createdAt: new Date().toISOString()
    };

    state.transactions.push(tx);
    saveData(`Struk berhasil disimpan sebagai ${txType === 'income' ? 'pemasukan' : 'pengeluaran'}!`, 'success');
    if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(tx);

    scanHistory.unshift({
        id: tx.id,
        date: new Date().toISOString(),
        items: formattedItems,
        total: total,
        type: txType,
        walletId: targetWalletId,
        note: scanNote
    });
    if (scanHistory.length > 20) scanHistory.pop();
    localStorage.setItem('cashflow_scan_history', JSON.stringify(scanHistory));

    renderScanHistory();
    resetScan();
}

function editScanManual() {
    const itemsSum = scanCurrentItems.reduce((s, i) => s + Math.abs(i.amount), 0);
    const total = scanDetectedTotal > 0 ? scanDetectedTotal : itemsSum;
    const txTypeRadio = document.querySelector('input[name="scan-type"]:checked');
    const txType = txTypeRadio ? txTypeRadio.value : 'expense';
    const scanNote = (document.getElementById('scan-note')?.value || '').trim();
    const targetWalletId = typeof getSelectedScanWalletId === 'function'
        ? getSelectedScanWalletId()
        : (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id);

    if (typeof populateWalletSelectors === 'function') populateWalletSelectors();
    if (txType === 'income') {
        document.getElementById('type-income').checked = true;
    } else {
        document.getElementById('type-expense').checked = true;
    }
    updateCategoryChips(txType);
    document.getElementById('amount').value = total > 0 ? formatNumberWithDots(total) : '';
    document.getElementById('category').value = txType === 'income' ? 'Pemasukan (Scan)' : 'Belanja (Scan Struk)';
    document.getElementById('date').value = new Date().toISOString().split('T')[0];
    const txNoteEl = document.getElementById('tx-note');
    if (txNoteEl) txNoteEl.value = scanNote;
    const txWalletEl = document.getElementById('tx-wallet');
    if (txWalletEl && targetWalletId) txWalletEl.value = targetWalletId;
    openModal('transaction-modal');
    resetScan();
}

window.getScanState = () => ({
    total: scanDetectedTotal,
    items: scanCurrentItems,
    rawText: scanRawText,
    confidence: scanConfidence,
    previewSrc: scanDisplayPreviewUrl,
    txType: scanDetectedTxType,
    ignoredDeductions: scanIgnoredDeductions
});
window.isReceiptHeaderOrFooterNoise = isReceiptHeaderOrFooterNoise;
window.saveScanAsTransaction = saveScanAsTransaction;

function resetScan() {
    if (typeof closeLiveScanCamera === 'function') closeLiveScanCamera();
    const placeholder = document.getElementById('scan-placeholder');
    const previewContainer = document.getElementById('scan-preview-container');
    const processing = document.getElementById('scan-processing');
    const result = document.getElementById('scan-result');
    const fileInput = document.getElementById('scan-file-input');
    const cameraInput = document.getElementById('scan-camera-input');
    const progressFill = document.getElementById('scan-progress-fill');
    const rawText = document.getElementById('scan-raw-text');
    const overlayCanvas = document.getElementById('scan-overlay-canvas');
    const overlayHint = document.getElementById('scan-overlay-hint');

    if (placeholder) placeholder.style.display = 'flex';
    if (previewContainer) previewContainer.style.display = 'none';
    if (processing) processing.style.display = 'none';
    if (result) result.style.display = 'none';
    if (fileInput) fileInput.value = '';
    if (cameraInput) cameraInput.value = '';
    if (progressFill) progressFill.style.width = '0%';
    if (rawText) rawText.style.display = 'none';
    const scanNoteEl = document.getElementById('scan-note');
    if (scanNoteEl) scanNoteEl.value = '';
    if (overlayHint) overlayHint.style.display = 'none';
    if (overlayCanvas && typeof overlayCanvas.getContext === 'function') {
        const ctx = overlayCanvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    }
    scanCurrentItems = [];
    scanRawText = '';
    scanConfidence = 0;
    scanDetectedTotal = 0;
    scanDisplayPreviewUrl = '';
    scanDetectedBoxes = [];
    scanIgnoredDeductions = [];
    scanLastQuality = null;
    const ignoredInfoEl = document.getElementById('scan-ignored-info');
    if (ignoredInfoEl) {
        ignoredInfoEl.style.display = 'none';
        ignoredInfoEl.textContent = '';
    }
    const guardAlertEl = document.getElementById('scan-guard-alert');
    if (guardAlertEl) {
        guardAlertEl.style.display = 'none';
        guardAlertEl.textContent = '';
    }
}

// ============================================================
// SCAN HISTORY (Phase 3: clickable with detail bottom sheet)
// ============================================================

let scanDetailCurrentIdx = -1; // Track which scan is currently open in detail modal

function renderScanHistory() {
    const list = document.getElementById('scan-history-list');
    const clearBtn = document.getElementById('clear-scan-history-btn');
    if (!list) return;

    // Toggle the "Hapus Semua" button visibility
    if (clearBtn) clearBtn.style.display = scanHistory.length > 0 ? 'inline-flex' : 'none';

    if (!scanHistory.length) {
        list.innerHTML = emptyState(
            'photo_camera',
            'Belum Ada Struk Tersimpan',
            'Pindai struk fisik dengan kamera untuk ekstraksi otomatis OCR AI.',
            '<button type="button" class="launchpad-btn" onclick="document.getElementById(\'scan-camera-btn\')?.click()"><span class="material-symbols-outlined">photo_camera</span> Pindai Struk</button>'
        );
        return;
    }

    list.innerHTML = scanHistory.map((entry, idx) => {
        const d = new Date(entry.date);
        const dateStr = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
        const timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const typeClass = entry.type === 'income' ? 'income' : 'expense';
        return `
        <div class="scan-history-card glass-card" style="cursor:pointer; position:relative;">
            <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0;" onclick="openScanDetail(${idx})">
                <div class="scan-history-icon ${typeClass}">
                    <span class="material-symbols-outlined">receipt_long</span>
                </div>
                <div class="scan-history-info">
                    <span class="scan-history-title">${entry.items.length} item${entry.note ? ` · ${escapeHTML(entry.note)}` : ''}</span>
                    <span class="scan-history-date">${dateStr} · ${timeStr}</span>
                </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
                <span class="scan-history-amount ${typeClass}" onclick="openScanDetail(${idx})">${formatCurrency(entry.total)}</span>
                <button class="tx-delete-btn" onclick="event.stopPropagation(); deleteScanHistoryItem(${idx})" aria-label="Hapus riwayat scan" style="flex-shrink:0;">
                    <span class="material-symbols-outlined">delete</span>
                </button>
            </div>
        </div>`;
    }).join('');
}

/**
 * Open scan detail bottom sheet
 */
function openScanDetail(idx) {
    const entry = scanHistory[idx];
    if (!entry) return;

    scanDetailCurrentIdx = idx; // Store for delete button

    const d = new Date(entry.date);
    const dateStr = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const typeLabel = entry.type === 'income' ? 'Pemasukan' : 'Pengeluaran';

    const metaEl = document.getElementById('scan-detail-meta');
    const itemsEl = document.getElementById('scan-detail-items');
    const totalEl = document.getElementById('scan-detail-total');

    if (metaEl) {
        metaEl.innerHTML = `
            <span class="material-symbols-outlined" style="font-size:16px; color:var(--text-muted);">calendar_today</span>
            ${dateStr} · ${timeStr}
            <span style="margin-left:auto; font-weight:600; color:${entry.type === 'income' ? 'var(--success-color)' : 'var(--danger-color)'};">${typeLabel}</span>
        `;
    }

    if (itemsEl) {
        itemsEl.innerHTML = (entry.items || []).map(item => `
            <div class="scan-detail-item-row">
                <div class="scan-detail-item-main">
                    <div class="scan-detail-item-name">${item.name}</div>
                    ${(item.qty > 1 || (item.unitPrice && Math.abs(item.unitPrice) !== Math.abs(item.amount))) ? `
                        <div class="scan-detail-item-meta">${item.qty} ${escapeHTML(item.unit || 'Pcs')} × ${formatCurrency(item.unitPrice || Math.round(Math.abs(item.amount) / item.qty))}</div>
                    ` : ''}
                </div>
                <span class="scan-detail-item-amount">${formatCurrency(Math.abs(item.amount))}</span>
            </div>
        `).join('') || '<p style="color:var(--text-muted); text-align:center; padding:16px;">Detail item tidak tersedia</p>';
    }

    if (totalEl) {
        totalEl.innerHTML = `<span>Total</span><span>${formatCurrency(entry.total)}</span>`;
    }

    openModal('scan-detail-modal');
}

window.openScanDetail = openScanDetail;

/**
 * Delete a single scan history entry by index
 */
window.deleteScanHistoryItem = async function (idx) {
    if (idx < 0 || idx >= scanHistory.length) return;

    const entry = scanHistory[idx];
    const name = (entry && (entry.merchant || entry.name)) || 'riwayat scan ini';
    const ok = await showAppConfirm({
        title: 'Hapus Riwayat Struk',
        message: `Hapus ${name}? Transaksi terkait juga akan dihapus.`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;

    // Also delete the associated transaction if it exists
    if (entry && entry.id) {
        state.transactions = state.transactions.filter(tx => tx.id !== entry.id);
    }

    scanHistory.splice(idx, 1);
    localStorage.setItem('cashflow_scan_history', JSON.stringify(scanHistory));
    renderScanHistory();

    if (entry && entry.id) {
        saveData('Riwayat scan dan transaksi terkait berhasil dihapus.', 'info');
    } else {
        showToast('Riwayat scan berhasil dihapus.', 'info');
    }
}

/**
 * Delete scan history entry from the detail modal
 */
window.deleteScanHistoryFromDetail = function () {
    if (scanDetailCurrentIdx < 0 || scanDetailCurrentIdx >= scanHistory.length) return;

    closeModal('scan-detail-modal');

    // Small delay so modal closes smoothly first
    setTimeout(() => {
        window.deleteScanHistoryItem(scanDetailCurrentIdx);
        scanDetailCurrentIdx = -1;
    }, 200);
}

/**
 * Clear all scan history
 */
window.clearAllScanHistory = async function () {
    if (scanHistory.length === 0) {
        showToast('Tidak ada riwayat scan untuk dihapus.', 'info');
        return;
    }

    const count = scanHistory.length;
    const ok = await showAppConfirm({
        title: 'Bersihkan Riwayat Scan',
        message: `Yakin ingin menghapus semua ${count} riwayat scan? Transaksi terkait juga akan ikut dihapus.`,
        confirmText: 'Hapus Semua',
        tone: 'danger',
        icon: 'delete_sweep'
    });
    if (!ok) return;

    // Delete associated transactions too
    const scanIds = scanHistory.map(e => e.id).filter(Boolean);
    if (scanIds.length > 0) {
        state.transactions = state.transactions.filter(tx => !scanIds.includes(tx.id));
    }

    scanHistory = [];
    localStorage.setItem('cashflow_scan_history', JSON.stringify(scanHistory));
    renderScanHistory();
    saveData(`${count} riwayat scan berhasil dihapus semua.`, 'info');
}


// ============================================================
// EXPANDABLE TRANSACTION ITEMS (Phase 3)
// ============================================================

/**
 * Toggle item detail expansion on a transaction card
 */
function toggleTxDetail(txId) {
    const detailEl = document.getElementById(`tx-detail-${txId}`);
    const btnEl = document.getElementById(`tx-expand-${txId}`);
    if (!detailEl) return;

    const isVisible = detailEl.classList.contains('visible');
    detailEl.classList.toggle('visible');
    if (btnEl) btnEl.classList.toggle('expanded');
}

window.toggleTxDetail = toggleTxDetail;


