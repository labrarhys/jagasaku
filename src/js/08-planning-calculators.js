// ==========================================================================
// CUSTOM INPUT TRANSACTION REMINDER MODULE (IMP-2026-11-JS-013)
// ==========================================================================
const TX_REMINDER_ID_BASE = 70000;
const TX_REMINDER_ID_MAX = 70099;
let tempTxReminderDraft = null;
let webReminderCheckInterval = null;
let lastWebReminderMinuteKey = '';

function getDefaultTxReminderConfig() {
    return {
        enabled: false,
        times: ['20:00'],
        days: [1, 2, 3, 4, 5, 6, 7], // 1=Sen .. 7=Min
        focusType: 'both',           // 'both' | 'expense' | 'income'
        customTitle: 'Waktunya Catat Keuangan!',
        customMessage: 'Yuk luangkan 10 detik untuk mencatat pemasukan & pengeluaran hari ini di JagaSaku.'
    };
}

function getTxReminderConfig() {
    if (!state.settings) state.settings = {};
    const raw = state.settings.txReminders;
    const def = getDefaultTxReminderConfig();
    if (!raw || typeof raw !== 'object') {
        state.settings.txReminders = def;
        return state.settings.txReminders;
    }
    return {
        enabled: !!raw.enabled,
        times: Array.isArray(raw.times) && raw.times.length > 0 ? [...raw.times] : [...def.times],
        days: Array.isArray(raw.days) && raw.days.length > 0 ? [...raw.days] : [...def.days],
        focusType: ['both', 'expense', 'income'].includes(raw.focusType) ? raw.focusType : 'both',
        customTitle: (raw.customTitle && String(raw.customTitle).trim()) ? String(raw.customTitle).trim() : def.customTitle,
        customMessage: (raw.customMessage && String(raw.customMessage).trim()) ? String(raw.customMessage).trim() : def.customMessage
    };
}
window.getTxReminderConfig = getTxReminderConfig;

function mapUiDayToCapacitorWeekday(uiDay) {
    // UI: 1=Senin..6=Sabtu, 7=Minggu
    // Capacitor Weekday: 1=Sunday, 2=Monday..7=Saturday
    return uiDay === 7 ? 1 : uiDay + 1;
}
window.mapUiDayToCapacitorWeekday = mapUiDayToCapacitorWeekday;

function buildTxReminderNotificationsPayload(config) {
    if (!config || !config.enabled) return [];
    const times = Array.isArray(config.times) ? config.times : [];
    const days = Array.isArray(config.days) ? config.days : [];
    const focusType = config.focusType || 'both';
    const focusText = focusType === 'income'
        ? 'Catat pemasukan hari ini'
        : (focusType === 'expense' ? 'Catat pengeluaran hari ini' : 'Catat pemasukan & pengeluaran hari ini');
    const title = (config.customTitle && config.customTitle.trim()) || 'Waktunya Catat Keuangan!';
    const body = (config.customMessage && config.customMessage.trim()) || `${focusText} di JagaSaku.`;

    const notifications = [];
    let idx = 0;

    times.forEach((timeStr) => {
        const match = String(timeStr).match(/^(\d{1,2}):(\d{2})$/);
        if (!match) return;
        const hour = Math.min(23, Math.max(0, parseInt(match[1], 10)));
        const minute = Math.min(59, Math.max(0, parseInt(match[2], 10)));

        days.forEach((uiDay) => {
            if (TX_REMINDER_ID_BASE + idx > TX_REMINDER_ID_MAX) return;
            notifications.push({
                id: TX_REMINDER_ID_BASE + idx,
                title,
                body,
                channelId: 'tx-input-reminders',
                smallIcon: 'ic_stat_icon',
                extra: {
                    action: 'open_tx_modal',
                    focusType
                },
                schedule: {
                    on: {
                        weekday: mapUiDayToCapacitorWeekday(uiDay),
                        hour,
                        minute
                    },
                    repeats: true,
                    allowWhileIdle: true
                }
            });
            idx++;
        });
    });

    return notifications;
}
window.buildTxReminderNotificationsPayload = buildTxReminderNotificationsPayload;

async function syncTxReminderNotifications(options = {}) {
    const config = getTxReminderConfig();
    const notifications = buildTxReminderNotificationsPayload(config);

    // 1. Native Android via Capacitor LocalNotifications
    if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
        try {
            const { LocalNotifications } = window.Capacitor.Plugins;
            // Cancel existing custom tx reminder IDs (70000-70099)
            const cancelList = [];
            for (let id = TX_REMINDER_ID_BASE; id <= TX_REMINDER_ID_MAX; id++) {
                cancelList.push({ id });
            }
            try {
                await LocalNotifications.cancel({ notifications: cancelList });
            } catch (cErr) { }

            if (config.enabled && notifications.length > 0 && window.__appBootCompleted !== false) {
                const perm = await LocalNotifications.checkPermissions();
                if (perm.display !== 'granted') {
                    await LocalNotifications.requestPermissions();
                }
                if (options && options.promptExactAlarm && typeof LocalNotifications.checkExactNotificationSetting === 'function') {
                    try {
                        const exactStatus = await LocalNotifications.checkExactNotificationSetting();
                        if (exactStatus && exactStatus.exact_alarm && exactStatus.exact_alarm !== 'granted' && typeof LocalNotifications.changeExactNotificationSetting === 'function') {
                            if (typeof showToast === 'function') {
                                showToast('Aktifkan izin "Alarm & pengingat" agar jadwal pengingat berbunyi tepat waktu.', 'info');
                            }
                            await LocalNotifications.changeExactNotificationSetting();
                        }
                    } catch (exactErr) {
                        console.warn('Exact alarm setting check info:', exactErr);
                    }
                }
                await LocalNotifications.schedule({ notifications });
            }
        } catch (err) {
            console.warn('syncTxReminderNotifications error:', err);
        }
    }

    // 2. Foreground / PWA fallback checker
    startWebTxReminderLoop();
    return notifications;
}
window.syncTxReminderNotifications = syncTxReminderNotifications;

function startWebTxReminderLoop() {
    if (webReminderCheckInterval) {
        clearInterval(webReminderCheckInterval);
        webReminderCheckInterval = null;
    }
    const cfg = getTxReminderConfig();
    if (!cfg.enabled || typeof window === 'undefined') return;
    // Only run JS polling fallback if native LocalNotifications isn't active
    const hasNative = window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications');
    if (hasNative) return;

    webReminderCheckInterval = setInterval(() => {
        const currentCfg = getTxReminderConfig();
        if (!currentCfg.enabled) return;
        const now = new Date();
        const uiDay = now.getDay() === 0 ? 7 : now.getDay();
        if (!currentCfg.days.includes(uiDay)) return;

        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const minKey = `${now.toISOString().split('T')[0]}_${hhmm}`;
        if (lastWebReminderMinuteKey === minKey) return;

        if (currentCfg.times.includes(hhmm)) {
            lastWebReminderMinuteKey = minKey;
            if ('Notification' in window && Notification.permission === 'granted') {
                try {
                    new Notification(currentCfg.customTitle, { body: currentCfg.customMessage });
                } catch (e) { }
            }
            if (typeof showToast === 'function') {
                showToast(`⏰ ${currentCfg.customTitle}`, 'info');
            }
        }
    }, 20000);
}

window.syncTxReminderFocusUI = function () {
    const selectedEl = document.querySelector('input[name="tx-rem-focus"]:checked');
    const selectedVal = selectedEl ? selectedEl.value : 'both';
    document.querySelectorAll('.rem-focus-option').forEach(opt => {
        const input = opt.querySelector('input[name="tx-rem-focus"]');
        const isSel = input ? input.value === selectedVal : opt.getAttribute('data-focus') === selectedVal;
        opt.classList.toggle('is-selected', isSel);
    });
    if (tempTxReminderDraft) {
        tempTxReminderDraft.focusType = selectedVal;
    }
};

function syncTxReminderMasterUI(isEnabled) {
    const chk = document.getElementById('tx-rem-enabled');
    const sw = document.getElementById('tx-rem-enabled-switch');
    const box = document.getElementById('tx-rem-master-box');
    const pill = document.getElementById('tx-rem-status-pill');
    if (chk) chk.checked = !!isEnabled;
    if (sw) sw.classList.toggle('active', !!isEnabled);
    if (box) box.classList.toggle('is-enabled', !!isEnabled);
    if (pill) {
        pill.textContent = isEnabled ? 'Aktif' : 'Nonaktif';
        pill.classList.toggle('is-on', !!isEnabled);
    }
}

window.openTxReminderModal = function () {
    const cfg = getTxReminderConfig();
    tempTxReminderDraft = {
        enabled: cfg.enabled,
        times: [...cfg.times],
        days: [...cfg.days],
        focusType: cfg.focusType,
        customTitle: cfg.customTitle,
        customMessage: cfg.customMessage
    };

    syncTxReminderMasterUI(tempTxReminderDraft.enabled);

    const radio = document.querySelector(`input[name="tx-rem-focus"][value="${tempTxReminderDraft.focusType}"]`);
    if (radio) radio.checked = true;
    syncTxReminderFocusUI();

    const titleEl = document.getElementById('tx-rem-title');
    if (titleEl) titleEl.value = tempTxReminderDraft.customTitle;

    const msgEl = document.getElementById('tx-rem-message');
    if (msgEl) msgEl.value = tempTxReminderDraft.customMessage;

    renderTxReminderTimes();
    renderTxReminderDays();
    openModal('tx-reminder-modal');
};

window.toggleTxReminderEnabled = function () {
    if (!tempTxReminderDraft) tempTxReminderDraft = getTxReminderConfig();
    tempTxReminderDraft.enabled = !tempTxReminderDraft.enabled;
    syncTxReminderMasterUI(tempTxReminderDraft.enabled);
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function renderTxReminderTimes() {
    const list = document.getElementById('tx-rem-times-list');
    const countEl = document.getElementById('tx-rem-time-count');
    if (!tempTxReminderDraft) return;

    tempTxReminderDraft.times.sort();
    if (countEl) countEl.textContent = `${tempTxReminderDraft.times.length} jadwal`;
    if (!list) return;

    if (tempTxReminderDraft.times.length === 0) {
        list.innerHTML = `<span style="font-size:0.76rem; color:var(--text-secondary);">Belum ada jam pengingat. Tambahkan jam di bawah.</span>`;
        return;
    }

    list.innerHTML = tempTxReminderDraft.times.map((t, idx) => `
        <span class="rem-time-pill">
            <span class="material-symbols-outlined" style="font-size:15px;">schedule</span>
            <span>${escapeHTML(t)}</span>
            <button type="button" class="rem-time-del" onclick="removeTxReminderTime(${idx})" aria-label="Hapus jam ${escapeHTML(t)}">✕</button>
        </span>
    `).join('');
}

window.addTxReminderTime = function (presetTime) {
    if (!tempTxReminderDraft) tempTxReminderDraft = getTxReminderConfig();
    const input = document.getElementById('tx-rem-new-time');
    const timeVal = (typeof presetTime === 'string' && presetTime) ? presetTime : (input ? input.value : '');
    if (!timeVal || !/^\d{1,2}:\d{2}$/.test(timeVal)) {
        if (typeof showToast === 'function') showToast('Pilih jam pengingat yang valid', 'warning');
        return;
    }
    const [hh, mm] = timeVal.split(':');
    const normalized = `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`;

    if (tempTxReminderDraft.times.includes(normalized)) {
        if (typeof showToast === 'function') showToast(`Jam ${normalized} sudah ada dalam daftar`, 'info');
        return;
    }
    if (tempTxReminderDraft.times.length >= 10) {
        if (typeof showToast === 'function') showToast('Maksimal 10 jadwal pengingat per hari', 'warning');
        return;
    }

    tempTxReminderDraft.times.push(normalized);
    renderTxReminderTimes();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.removeTxReminderTime = function (idx) {
    if (!tempTxReminderDraft) return;
    tempTxReminderDraft.times.splice(idx, 1);
    renderTxReminderTimes();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function renderTxReminderDays() {
    if (!tempTxReminderDraft) return;
    const chips = document.querySelectorAll('#tx-rem-days-row .rem-day-chip');
    chips.forEach(chip => {
        const dayNum = parseInt(chip.getAttribute('data-day'), 10);
        chip.classList.toggle('active', tempTxReminderDraft.days.includes(dayNum));
    });
    const sorted = [...tempTxReminderDraft.days].sort((a, b) => a - b).join(',');
    const allBtn = document.getElementById('tx-rem-preset-all');
    const wdBtn = document.getElementById('tx-rem-preset-weekdays');
    if (allBtn) allBtn.classList.toggle('active', sorted === '1,2,3,4,5,6,7');
    if (wdBtn) wdBtn.classList.toggle('active', sorted === '1,2,3,4,5');
}

window.toggleTxReminderDay = function (dayNum) {
    if (!tempTxReminderDraft) tempTxReminderDraft = getTxReminderConfig();
    const i = tempTxReminderDraft.days.indexOf(dayNum);
    if (i >= 0) {
        if (tempTxReminderDraft.days.length <= 1) {
            if (typeof showToast === 'function') showToast('Minimal pilih 1 hari aktif', 'warning');
            return;
        }
        tempTxReminderDraft.days.splice(i, 1);
    } else {
        tempTxReminderDraft.days.push(dayNum);
    }
    tempTxReminderDraft.days.sort((a, b) => a - b);
    renderTxReminderDays();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.setTxReminderDayPreset = function (preset) {
    if (!tempTxReminderDraft) tempTxReminderDraft = getTxReminderConfig();
    tempTxReminderDraft.days = preset === 'weekdays' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7];
    renderTxReminderDays();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.testTxReminderNow = async function () {
    const titleEl = document.getElementById('tx-rem-title');
    const msgEl = document.getElementById('tx-rem-message');
    const focusEl = document.querySelector('input[name="tx-rem-focus"]:checked');
    const title = (titleEl && titleEl.value.trim()) || 'Waktunya Catat Keuangan!';
    const body = (msgEl && msgEl.value.trim()) || 'Catat pemasukan & pengeluaran hari ini di JagaSaku.';
    const focusType = (focusEl && focusEl.value) || 'both';

    if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
        try {
            const { LocalNotifications } = window.Capacitor.Plugins;
            const perm = await LocalNotifications.checkPermissions();
            if (perm.display !== 'granted') {
                await LocalNotifications.requestPermissions();
            }
            await LocalNotifications.schedule({
                notifications: [{
                    id: 70999,
                    title,
                    body,
                    channelId: 'tx-input-reminders',
                    smallIcon: 'ic_stat_icon',
                    extra: { action: 'open_tx_modal', focusType },
                    schedule: { at: new Date(Date.now() + 800) }
                }]
            });
            showToast('Notifikasi uji coba dikirim! Periksa bilah notifikasi HP Anda.', 'success');
            return;
        } catch (err) {
            console.warn('Test notification native error:', err);
        }
    }

    if ('Notification' in window) {
        if (Notification.permission === 'default') {
            await Notification.requestPermission();
        }
        if (Notification.permission === 'granted') {
            new Notification(title, { body });
            showToast('Notifikasi uji coba dikirim!', 'success');
            return;
        }
    }
    showToast(`⏰ Uji Coba: ${title} — ${body}`, 'info');
};

function initTxReminderFormListener() {
    const form = document.getElementById('tx-reminder-form');
    if (!form || typeof form.addEventListener !== 'function') return;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!tempTxReminderDraft) tempTxReminderDraft = getTxReminderConfig();

        if (tempTxReminderDraft.enabled && tempTxReminderDraft.times.length === 0) {
            showToast('Tambahkan minimal 1 jam pengingat terlebih dahulu!', 'warning');
            return;
        }
        if (tempTxReminderDraft.days.length === 0) {
            tempTxReminderDraft.days = [1, 2, 3, 4, 5, 6, 7];
        }

        const focusEl = document.querySelector('input[name="tx-rem-focus"]:checked');
        const titleEl = document.getElementById('tx-rem-title');
        const msgEl = document.getElementById('tx-rem-message');

        const finalCfg = {
            enabled: !!tempTxReminderDraft.enabled,
            times: [...tempTxReminderDraft.times],
            days: [...tempTxReminderDraft.days],
            focusType: (focusEl && focusEl.value) || 'both',
            customTitle: (titleEl && titleEl.value.trim()) || 'Waktunya Catat Keuangan!',
            customMessage: (msgEl && msgEl.value.trim()) || 'Yuk luangkan 10 detik untuk mencatat pemasukan & pengeluaran hari ini di JagaSaku.'
        };

        if (!state.settings) state.settings = {};
        state.settings.txReminders = finalCfg;
        saveSettings();

        await syncTxReminderNotifications({ promptExactAlarm: true });
        if (typeof renderSettingsView === 'function') renderSettingsView();
        closeModal('tx-reminder-modal');

        if (finalCfg.enabled) {
            showToast(`Pengingat aktif (${finalCfg.times.length} jadwal tersimpan)!`, 'success');
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationSuccess();
        } else {
            showToast('Pengingat catat transaksi dinonaktifkan.', 'info');
        }
    });
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initTxReminderFormListener();
            startWebTxReminderLoop();
            initLifeEventFormListeners();
        });
    } else {
        initTxReminderFormListener();
        startWebTxReminderLoop();
        initLifeEventFormListeners();
    }
}

// ==========================================================================
// 1. FINANSIAL KALENDER MODULE (#view-calendar)
// ==========================================================================
const calInitDate = new Date();
let calendarViewYear = calInitDate.getFullYear();
let calendarViewMonth = calInitDate.getMonth();
let calendarSelectedDay = calInitDate.getDate();
let calendarFilter = 'all';

function isBillLinkedTransaction(tx) {
    if (!tx) return false;
    const cat = String(tx.category || '').toLowerCase();
    const note = String(tx.note || '').toLowerCase();
    const text = `${cat} ${note}`;
    if (/tagihan|listrik|pln|air|pdam|internet|wifi|indihome|biznet|bpjs|cicilan|angsuran|kpr|sewa|asuransi|bill/.test(text)) {
        return true;
    }
    if (Array.isArray(state.bills)) {
        return state.bills.some(b => {
            const bName = String(b.name || '').trim().toLowerCase();
            return bName.length >= 3 && text.includes(bName);
        });
    }
    return false;
}
window.isBillLinkedTransaction = isBillLinkedTransaction;

function getSelectedCalendarIsoDate() {
    const maxD = new Date(calendarViewYear, calendarViewMonth + 1, 0).getDate();
    const safeDay = Math.max(1, Math.min(calendarSelectedDay || 1, maxD));
    return `${calendarViewYear}-${String(calendarViewMonth + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function buildCalendarEventsMap(year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const byDay = {};
    const addEvent = (day, ev) => {
        if (day < 1 || day > daysInMonth) return;
        if (!byDay[day]) byDay[day] = [];
        byDay[day].push(ev);
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayYear = today.getFullYear();
    const todayMonth = today.getMonth();
    const targetMonthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const currentMonthKey = `${todayYear}-${String(todayMonth + 1).padStart(2, '0')}`;
    const isPastMonth = year < todayYear || (year === todayYear && month < todayMonth);

    let totalIncome = 0;
    let totalOutAndBills = 0;
    let dueAgendaCount = 0;

    // 1. Tagihan Bulanan (proyeksi otomatis ke tanggal jatuh tempo setiap bulan)
    (state.bills || []).forEach(bill => {
        const dueDay = Math.max(1, Math.min(parseInt(bill.dueDate, 10) || 1, daysInMonth));
        const isCurrentMonth = targetMonthKey === currentMonthKey;
        const isPaid = !!(bill.paid && (!bill.paidMonth || bill.paidMonth === targetMonthKey));
        const evDate = new Date(year, month, dueDay);
        evDate.setHours(0, 0, 0, 0);
        const isOverdue = !isPaid && ((isCurrentMonth && evDate < today) || isPastMonth);

        const amt = Number(bill.amount) || 0;
        if (!isPaid) totalOutAndBills += amt;
        dueAgendaCount++;

        addEvent(dueDay, {
            id: `bill_${bill.id}`,
            billId: bill.id,
            sourceType: 'bill',
            filterGroup: 'bills',
            dotType: 'bill',
            icon: 'receipt_long',
            title: bill.name || 'Tagihan',
            subtitle: isPaid ? t('cal_status_paid') : (isOverdue ? t('cal_status_overdue') : t('cal_status_due')),
            amount: amt,
            isIncome: false,
            isPaid,
            isOverdue,
            isBillLinked: true
        });
    });

    // 2. Transaksi Aktual (pemasukan, pengeluaran, & kategori tagihan)
    (state.transactions || []).forEach(tx => {
        const d = parseLocalDate(tx.date);
        if (d.getFullYear() !== year || d.getMonth() !== month) return;
        const amt = Number(tx.amount) || 0;
        const isInternal = !!(tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId));
        const isInc = tx.type === 'income';
        const billLinked = isBillLinkedTransaction(tx);

        if (!isInternal) {
            if (isInc) totalIncome += amt;
            else totalOutAndBills += amt;
        }

        const day = d.getDate();
        const wallet = (state.wallets || []).find(w => w.id === tx.walletId);
        addEvent(day, {
            id: `tx_${tx.id}`,
            txId: tx.id,
            sourceType: 'tx',
            filterGroup: billLinked ? 'bills' : (isInc ? 'income' : 'expense'),
            dotType: isInc ? 'income' : (billLinked ? 'bill' : 'expense'),
            icon: isInc ? 'arrow_downward' : (billLinked ? 'electric_bolt' : 'arrow_upward'),
            title: tx.category || (isInc ? t('income') : t('expense')),
            subtitle: [wallet ? wallet.name : '', tx.note || ''].filter(Boolean).join(' · ') || (isInc ? t('income') : t('expense')),
            amount: amt,
            isIncome: isInc,
            isBillLinked: billLinked
        });
    });

    // 3. Hutang / Cicilan Aktif dengan tanggal jatuh tempo
    (state.debts || []).forEach(debt => {
        const remaining = Math.max(0, (Number(debt.amount) || 0) - (Number(debt.paidAmount) || 0));
        if (remaining <= 0 || !debt.dueDate) return;
        const d = parseLocalDate(debt.dueDate);
        if (d.getFullYear() !== year || d.getMonth() !== month) return;
        dueAgendaCount++;
        const isPayable = debt.type === 'payable';
        if (isPayable) totalOutAndBills += remaining;
        addEvent(d.getDate(), {
            id: `debt_${debt.id}`,
            sourceType: 'debt',
            filterGroup: 'bills',
            dotType: 'bill',
            icon: 'handshake',
            title: `${isPayable ? 'Cicilan/Hutang' : 'Piutang'}: ${debt.person || 'Kontak'}`,
            subtitle: debt.note || (isPayable ? t('cal_status_due') : 'Jadwal Terima'),
            amount: remaining,
            isIncome: !isPayable,
            isOverdue: d < today,
            isBillLinked: true
        });
    });

    // 4. Rencana Belanja Terjadwal
    (state.shoppingList || []).forEach(item => {
        if (item.isPurchased || !item.buyDate) return;
        const d = parseLocalDate(item.buyDate);
        if (d.getFullYear() !== year || d.getMonth() !== month) return;
        dueAgendaCount++;
        addEvent(d.getDate(), {
            id: `shop_${item.id}`,
            sourceType: 'shopping',
            filterGroup: 'plans',
            dotType: 'plan',
            icon: 'shopping_cart',
            title: item.name || 'Belanja',
            subtitle: item.notes || t('quick_shopping'),
            amount: Number(item.estimatedPrice) || 0,
            isIncome: false
        });
    });

    // 5. Milestone Life Event Planner
    (state.lifeEvents || []).forEach(ev => {
        if (!ev.targetDate) return;
        const d = parseLocalDate(ev.targetDate);
        if (d.getFullYear() !== year || d.getMonth() !== month) return;
        dueAgendaCount++;
        const preset = LIFE_EVENT_PRESETS[ev.category] || LIFE_EVENT_PRESETS.other;
        addEvent(d.getDate(), {
            id: `le_${ev.id}`,
            sourceType: 'life-event',
            filterGroup: 'plans',
            dotType: 'plan',
            icon: ev.icon || preset.icon || 'celebration',
            title: ev.title || 'Life Event',
            subtitle: t('le_title'),
            amount: Math.max(0, (Number(ev.targetAmount) || 0) - (Number(ev.savedAmount) || 0)),
            isIncome: false
        });
    });

    // 6. Jadwal Transaksi Berulang Otomatis (misal: Tgl 1 Gajian, langganan rutin)
    (state.recurringRules || []).forEach(rule => {
        if (!rule.active || rule.mode !== 'auto') return;
        const freq = rule.frequency || 'monthly';
        const anchor = parseLocalDate(rule.nextRunDate || rule.baseDate || new Date());
        const amt = Number(rule.amount) || 0;
        const isInc = rule.type === 'income';
        const billLinked = isBillLinkedTransaction(rule);
        const alreadyLoggedDay = new Set(
            (state.transactions || [])
                .filter(tx => tx.recurringRuleId === rule.id)
                .map(tx => {
                    const td = parseLocalDate(tx.date);
                    return (td.getFullYear() === year && td.getMonth() === month) ? td.getDate() : -1;
                })
        );

        const pushProjected = (dayNum) => {
            if (alreadyLoggedDay.has(dayNum)) return;
            dueAgendaCount++;
            addEvent(dayNum, {
                id: `rec_${rule.id}_${year}_${month}_${dayNum}`,
                sourceType: 'recurring',
                filterGroup: billLinked ? 'bills' : (isInc ? 'income' : 'expense'),
                dotType: isInc ? 'income' : (billLinked ? 'bill' : 'plan'),
                icon: 'repeat',
                title: rule.note || rule.category || 'Transaksi Rutin',
                subtitle: `${t('rec_mode_auto')} (${freq})`,
                amount: amt,
                isIncome: isInc,
                isBillLinked: billLinked
            });
        };

        if (freq === 'monthly') {
            const targetDay = Math.min(anchor.getDate(), daysInMonth);
            pushProjected(targetDay);
        } else if (freq === 'weekly') {
            const targetWd = anchor.getDay();
            for (let dNum = 1; dNum <= daysInMonth; dNum++) {
                const dt = new Date(year, month, dNum);
                if (dt >= new Date(todayYear, todayMonth, today.getDate()) && dt.getDay() === targetWd) {
                    pushProjected(dNum);
                }
            }
        }
    });

    // 7. Penanda Tanggal Gajian / Awal Siklus Bulanan dari Profil Pengguna
    const paydayDayRaw = parseInt(state.profile?.paydayDate, 10);
    if (!isNaN(paydayDayRaw) && paydayDayRaw >= 1) {
        const paydayDay = Math.min(Math.min(28, paydayDayRaw), daysInMonth);
        const existingOnPayday = byDay[paydayDay] || [];
        const hasSalaryEvent = existingOnPayday.some(ev => ev.isIncome && /gaji/i.test(`${ev.title || ''} ${ev.subtitle || ''}`));
        if (!hasSalaryEvent) {
            addEvent(paydayDay, {
                id: `payday_${year}_${month}_${paydayDay}`,
                sourceType: 'payday',
                filterGroup: 'income',
                dotType: 'income',
                icon: 'payments',
                title: 'Jadwal Gajian / Awal Siklus',
                subtitle: 'Pengaturan Siklus Profil',
                amount: 0,
                isIncome: true
            });
        }
    }

    return { byDay, daysInMonth, totalIncome, totalOutAndBills, dueAgendaCount };
}
window.buildCalendarEventsMap = buildCalendarEventsMap;

function matchesCalendarFilter(ev) {
    if (calendarFilter === 'all') return true;
    if (calendarFilter === 'bills') return ev.filterGroup === 'bills' || ev.isBillLinked || ev.sourceType === 'bill';
    if (calendarFilter === 'income') return ev.isIncome && ev.sourceType !== 'bill';
    if (calendarFilter === 'expense') return !ev.isIncome && ev.sourceType === 'tx';
    if (calendarFilter === 'plans') return ev.filterGroup === 'plans';
    return true;
}

function renderCalendarView() {
    const gridEl = document.getElementById('cal-days-grid');
    if (!gridEl) return;

    const loc = (typeof getActiveLocale === 'function') ? getActiveLocale() : 'id-ID';
    const monthLabelEl = document.getElementById('cal-month-label');
    const monthTitle = new Date(calendarViewYear, calendarViewMonth, 1).toLocaleDateString(loc, { month: 'long', year: 'numeric' });
    if (monthLabelEl) monthLabelEl.textContent = monthTitle;

    // Render Weekday Headers (Minggu -> Sabtu)
    const weekdaysEl = document.getElementById('cal-weekdays-row');
    if (weekdaysEl) {
        const baseSunday = new Date(2026, 10, 1); // Sunday Nov 1, 2026
        let wdHtml = '';
        for (let i = 0; i < 7; i++) {
            const wd = new Date(baseSunday);
            wd.setDate(baseSunday.getDate() + i);
            wdHtml += `<div class="cal-weekday-cell${i === 0 ? ' is-sun' : ''}">${escapeHTML(wd.toLocaleDateString(loc, { weekday: 'short' }))}</div>`;
        }
        weekdaysEl.innerHTML = wdHtml;
    }

    const calData = buildCalendarEventsMap(calendarViewYear, calendarViewMonth);
    const sumIncEl = document.getElementById('cal-sum-income');
    const sumOutEl = document.getElementById('cal-sum-out');
    const sumCntEl = document.getElementById('cal-sum-count');
    if (sumIncEl) sumIncEl.textContent = formatCurrency(calData.totalIncome);
    if (sumOutEl) sumOutEl.textContent = formatCurrency(calData.totalOutAndBills);
    if (sumCntEl) sumCntEl.textContent = String(calData.dueAgendaCount);

    // Sync filter chip active state
    document.querySelectorAll('#cal-filter-chips .activity-chip').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-cal-filter') === calendarFilter);
    });

    if (calendarSelectedDay > calData.daysInMonth) {
        calendarSelectedDay = calData.daysInMonth;
    }

    const today = new Date();
    const isCurrentMonth = today.getFullYear() === calendarViewYear && today.getMonth() === calendarViewMonth;
    const firstWeekday = new Date(calendarViewYear, calendarViewMonth, 1).getDay();

    let cellsHtml = '';
    for (let blank = 0; blank < firstWeekday; blank++) {
        cellsHtml += '<div class="cal-day-cell is-empty"></div>';
    }

    for (let day = 1; day <= calData.daysInMonth; day++) {
        const dayEvents = (calData.byDay[day] || []).filter(matchesCalendarFilter);
        const dotSet = new Set();
        dayEvents.forEach(ev => dotSet.add(ev.dotType));
        const dotsHtml = Array.from(dotSet).slice(0, 4)
            .map(dt => `<span class="cal-dot is-${dt}"></span>`)
            .join('');

        const isToday = isCurrentMonth && today.getDate() === day;
        const isSelected = calendarSelectedDay === day;
        const isWeekend = new Date(calendarViewYear, calendarViewMonth, day).getDay() === 0;
        const cls = ['cal-day-cell'];
        if (isToday) cls.push('is-today');
        if (isSelected) cls.push('is-selected');
        if (isWeekend) cls.push('is-weekend');

        cellsHtml += `
            <button type="button" class="${cls.join(' ')}" onclick="selectCalendarDay(${day})">
                <span class="cal-day-num">${day}</span>
                <span class="cal-day-dots">${dotsHtml}</span>
            </button>
        `;
    }
    gridEl.innerHTML = cellsHtml;

    // Render Selected Day Agenda Panel
    const dateTitleEl = document.getElementById('cal-selected-date-title');
    const countEl = document.getElementById('cal-selected-count');
    const agendaEl = document.getElementById('cal-day-agenda-list');
    const selectedDateObj = new Date(calendarViewYear, calendarViewMonth, calendarSelectedDay);
    if (dateTitleEl) {
        dateTitleEl.textContent = selectedDateObj.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }

    const selectedEvents = (calData.byDay[calendarSelectedDay] || []).filter(matchesCalendarFilter);
    if (countEl) countEl.textContent = `${selectedEvents.length} ${t('cal_btn_tx')}`;

    if (agendaEl) {
        if (selectedEvents.length === 0) {
            agendaEl.innerHTML = `<div style="text-align:center; padding:18px 10px; font-size:0.82rem; color:var(--text-secondary);">${escapeHTML(t('cal_empty_day'))}</div>`;
        } else {
            agendaEl.innerHTML = selectedEvents.map(ev => {
                const amtClass = ev.sourceType === 'bill' ? 'is-bill' : (ev.isIncome ? 'is-income' : 'is-expense');
                const amtPrefix = ev.sourceType === 'bill' || ev.sourceType === 'plan' || ev.sourceType === 'shopping' || ev.sourceType === 'life-event'
                    ? ''
                    : (ev.isIncome ? '+ ' : '- ');
                let badgeHtml = '';
                if (ev.sourceType === 'bill') {
                    const bCls = ev.isPaid ? 'is-paid' : (ev.isOverdue ? 'is-overdue' : 'is-due');
                    badgeHtml = `<span class="cal-badge ${bCls}">${escapeHTML(ev.subtitle)}</span>`;
                } else if (ev.isBillLinked) {
                    badgeHtml = `<span class="cal-badge is-linked">${escapeHTML(t('cal_status_linked'))}</span>`;
                }

                const billBtnHtml = ev.sourceType === 'bill' && ev.billId
                    ? `<button type="button" class="cal-pay-mini-btn ${ev.isPaid ? 'is-paid' : ''}" onclick="toggleBillPaid('${escapeJsAttrArg(ev.billId)}')">${escapeHTML(ev.isPaid ? t('cal_unmark_paid') : t('cal_mark_paid'))}</button>`
                    : '';

                const rightAmountHtml = ev.sourceType === 'payday'
                    ? `<span class="cal-badge is-paid">Siklus Gajian</span>`
                    : `<span class="cal-agenda-amt ${amtClass}">${amtPrefix}${formatCurrency(ev.amount)}</span>`;

                return `
                    <div class="cal-agenda-card is-${ev.dotType}">
                        <div class="cal-agenda-icon">
                            <span class="material-symbols-outlined">${escapeHTML(ev.icon || 'event')}</span>
                        </div>
                        <div class="cal-agenda-body">
                            <div class="cal-agenda-title">${escapeHTML(ev.title)}</div>
                            <div class="cal-agenda-meta">
                                ${badgeHtml}
                                ${ev.sourceType !== 'bill' ? `<span>${escapeHTML(ev.subtitle || '')}</span>` : ''}
                            </div>
                        </div>
                        <div class="cal-agenda-right">
                            ${rightAmountHtml}
                            ${billBtnHtml}
                        </div>
                    </div>
                `;
            }).join('');
        }
    }
}
window.renderCalendarView = renderCalendarView;

window.shiftCalendarMonth = function (delta) {
    calendarViewMonth += delta;
    if (calendarViewMonth < 0) {
        calendarViewMonth = 11;
        calendarViewYear--;
    } else if (calendarViewMonth > 11) {
        calendarViewMonth = 0;
        calendarViewYear++;
    }
    const maxD = new Date(calendarViewYear, calendarViewMonth + 1, 0).getDate();
    if (calendarSelectedDay > maxD) calendarSelectedDay = maxD;
    renderCalendarView();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.resetCalendarToToday = function () {
    const now = new Date();
    calendarViewYear = now.getFullYear();
    calendarViewMonth = now.getMonth();
    calendarSelectedDay = now.getDate();
    renderCalendarView();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.selectCalendarDay = function (day) {
    calendarSelectedDay = day;
    renderCalendarView();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.setCalendarFilter = function (filter) {
    calendarFilter = filter || 'all';
    renderCalendarView();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.openTransactionModalForSelectedDay = function () {
    openTransactionModalForType('expense', getSelectedCalendarIsoDate());
};

window.openBillModalForSelectedDay = function () {
    openBillModal(calendarSelectedDay);
};

window.openCalendarQuickAdd = function () {
    openTransactionModalForType('expense', getSelectedCalendarIsoDate());
};

// ==========================================================================
// 2. FINANSIAL FREEDOM CALCULATOR MODULE (#view-financial-freedom)
// ==========================================================================
let freedomProjectionChart = null;

function getDefaultFinancialFreedomState() {
    return {
        monthlyExpense: 5000000,
        productiveAssets: 50000000,
        passiveIncome: 500000,
        monthlyContrib: 1500000,
        currentAge: 28,
        targetAge: 45,
        swrRate: 4,
        returnRate: 8,
        inflationRate: 4,
        useInflation: true
    };
}

function calculateFinancialFreedom(rawParams = {}) {
    const def = getDefaultFinancialFreedomState();
    const monthlyExpense = Math.max(0, Number(rawParams.monthlyExpense ?? def.monthlyExpense) || 0);
    const productiveAssets = Math.max(0, Number(rawParams.productiveAssets ?? def.productiveAssets) || 0);
    const passiveIncome = Math.max(0, Number(rawParams.passiveIncome ?? def.passiveIncome) || 0);
    const monthlyContrib = Math.max(0, Number(rawParams.monthlyContrib ?? def.monthlyContrib) || 0);
    const currentAge = Math.max(15, Math.min(90, Math.round(Number(rawParams.currentAge ?? def.currentAge) || 28)));
    const targetAge = Math.max(currentAge + 1, Math.min(100, Math.round(Number(rawParams.targetAge ?? def.targetAge) || (currentAge + 15))));
    const swrRate = Math.max(0.5, Math.min(20, Number(rawParams.swrRate ?? def.swrRate) || 4));
    const returnRate = Math.max(0, Math.min(40, Number(rawParams.returnRate ?? def.returnRate) || 0));
    const inflationRate = Math.max(0, Math.min(25, Number(rawParams.inflationRate ?? def.inflationRate) || 0));
    const useInflation = rawParams.useInflation !== undefined ? !!rawParams.useInflation : true;

    const yearsLeft = Math.max(1, targetAge - currentAge);
    const swrDecimal = swrRate / 100;
    const annualRet = returnRate / 100;
    const annualInf = inflationRate / 100;

    const fireTargetToday = monthlyExpense > 0 ? Math.round((monthlyExpense * 12) / swrDecimal) : 0;
    const futureMonthlyExpense = useInflation
        ? monthlyExpense * Math.pow(1 + annualInf, yearsLeft)
        : monthlyExpense;
    const fireTargetAtAge = futureMonthlyExpense > 0 ? Math.round((futureMonthlyExpense * 12) / swrDecimal) : 0;

    const rMonth = annualRet / 12;
    const totalMonths = yearsLeft * 12;
    const fvAssetsOnly = productiveAssets * Math.pow(1 + annualRet, yearsLeft);
    const fvContribOnly = rMonth > 0
        ? monthlyContrib * ((Math.pow(1 + rMonth, totalMonths) - 1) / rMonth)
        : monthlyContrib * totalMonths;
    const projectedAssetsAtAge = Math.round(fvAssetsOnly + fvContribOnly);

    const gapCorpusToday = Math.max(0, fireTargetToday - productiveAssets);
    const gapCorpusAtAge = Math.max(0, fireTargetAtAge - projectedAssetsAtAge);
    const gapPassiveMonthly = Math.max(0, monthlyExpense - passiveIncome);

    // Investasi bulanan yang dibutuhkan untuk mencapai fireTargetAtAge tepat di targetAge
    const netTargetFromContrib = Math.max(0, fireTargetAtAge - fvAssetsOnly);
    let requiredMonthlySaving = 0;
    if (netTargetFromContrib > 0) {
        if (rMonth > 0) {
            requiredMonthlySaving = Math.ceil((netTargetFromContrib * rMonth) / (Math.pow(1 + rMonth, totalMonths) - 1));
        } else {
            requiredMonthlySaving = Math.ceil(netTargetFromContrib / totalMonths);
        }
    }

    const assetProgressPct = fireTargetToday > 0 ? Math.min(100, Math.round((productiveAssets / fireTargetToday) * 100)) : 0;
    const passiveCoveragePct = monthlyExpense > 0 ? Math.min(100, Math.round((passiveIncome / monthlyExpense) * 100)) : 0;

    // Simulasi tahunan untuk grafik & estimasi usia tercapai
    const yearlySeries = [];
    let simAssets = productiveAssets;
    let simExpenseMonthly = monthlyExpense;
    let estimatedFreedomAge = null;
    if (fireTargetToday > 0 && productiveAssets >= fireTargetToday) {
        estimatedFreedomAge = currentAge;
    }

    const maxSimYears = Math.max(yearsLeft, 45);
    for (let y = 0; y <= maxSimYears; y++) {
        const age = currentAge + y;
        const targetForYear = simExpenseMonthly > 0 ? Math.round((simExpenseMonthly * 12) / swrDecimal) : 0;
        if (estimatedFreedomAge === null && targetForYear > 0 && simAssets >= targetForYear) {
            estimatedFreedomAge = age;
        }
        if (y <= yearsLeft) {
            yearlySeries.push({
                age,
                projectedAssets: Math.round(simAssets),
                fireTarget: targetForYear
            });
        }
        // Majukan 1 tahun (compounding bulanan)
        for (let m = 0; m < 12; m++) {
            simAssets = simAssets * (1 + rMonth) + monthlyContrib;
        }
        if (useInflation) {
            simExpenseMonthly = simExpenseMonthly * (1 + annualInf);
        }
    }

    let statusKey = 'ff_status_need_boost';
    if (fireTargetToday > 0 && (productiveAssets >= fireTargetToday || passiveIncome >= monthlyExpense)) {
        statusKey = 'ff_status_achieved';
    } else if (projectedAssetsAtAge >= fireTargetAtAge && fireTargetAtAge > 0) {
        statusKey = 'ff_status_ontrack';
    }

    return {
        monthlyExpense,
        productiveAssets,
        passiveIncome,
        monthlyContrib,
        currentAge,
        targetAge,
        yearsLeft,
        swrRate,
        returnRate,
        inflationRate,
        useInflation,
        futureMonthlyExpense: Math.round(futureMonthlyExpense),
        fireTargetToday,
        fireTargetAtAge,
        projectedAssetsAtAge,
        gapCorpusToday,
        gapCorpusAtAge,
        gapPassiveMonthly,
        requiredMonthlySaving,
        assetProgressPct,
        passiveCoveragePct,
        estimatedFreedomAge,
        statusKey,
        yearlySeries
    };
}
window.calculateFinancialFreedom = calculateFinancialFreedom;

function syncFreedomInputsFromState() {
    const cfg = state.financialFreedom || getDefaultFinancialFreedomState();
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    };
    setVal('ff-monthly-expense', formatNumberWithDots(cfg.monthlyExpense || 0));
    setVal('ff-productive-assets', formatNumberWithDots(cfg.productiveAssets || 0));
    setVal('ff-passive-income', formatNumberWithDots(cfg.passiveIncome || 0));
    setVal('ff-monthly-contrib', formatNumberWithDots(cfg.monthlyContrib || 0));
    setVal('ff-current-age', String(cfg.currentAge || 28));
    setVal('ff-target-age', String(cfg.targetAge || 45));
    setVal('ff-swr-rate', String(cfg.swrRate ?? 4));
    setVal('ff-return-rate', String(cfg.returnRate ?? 8));
    setVal('ff-inflation-rate', String(cfg.inflationRate ?? 4));

    const infChk = document.getElementById('ff-use-inflation');
    const infSw = document.getElementById('ff-inflation-switch');
    const useInf = cfg.useInflation !== undefined ? !!cfg.useInflation : true;
    if (infChk) infChk.checked = useInf;
    if (infSw) infSw.classList.toggle('active', useInf);
}

function readFreedomInputsToState() {
    const def = getDefaultFinancialFreedomState();
    const numFromCur = (id, fallback) => {
        const el = document.getElementById(id);
        return el ? parseFormattedInput(el.value) : fallback;
    };
    const numPlain = (id, fallback) => {
        const el = document.getElementById(id);
        return el ? (parseFloat(el.value) || 0) : fallback;
    };
    const cur = state.financialFreedom || def;
    const infChk = document.getElementById('ff-use-inflation');
    state.financialFreedom = {
        monthlyExpense: numFromCur('ff-monthly-expense', cur.monthlyExpense),
        productiveAssets: numFromCur('ff-productive-assets', cur.productiveAssets),
        passiveIncome: numFromCur('ff-passive-income', cur.passiveIncome),
        monthlyContrib: numFromCur('ff-monthly-contrib', cur.monthlyContrib),
        currentAge: numPlain('ff-current-age', cur.currentAge),
        targetAge: numPlain('ff-target-age', cur.targetAge),
        swrRate: numPlain('ff-swr-rate', cur.swrRate) || 4,
        returnRate: numPlain('ff-return-rate', cur.returnRate),
        inflationRate: numPlain('ff-inflation-rate', cur.inflationRate),
        useInflation: infChk ? !!infChk.checked : !!cur.useInflation
    };
    return state.financialFreedom;
}

function renderFreedomChart(res) {
    const canvas = document.getElementById('freedomProjectionChart');
    if (!canvas || typeof Chart === 'undefined') return;

    const labels = res.yearlySeries.map(pt => `${pt.age}`);
    const assetData = res.yearlySeries.map(pt => pt.projectedAssets);
    const targetData = res.yearlySeries.map(pt => pt.fireTarget);
    const accentColor = getComputedStyle(document.body).getPropertyValue('--accent-azure').trim() || '#5889FA';
    const warnColor = getComputedStyle(document.body).getPropertyValue('--warning-color').trim() || '#F59E0B';
    const secColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim() || '#64748B';
    const gridColor = getComputedStyle(document.body).getPropertyValue('--surface-border').trim() || 'rgba(148,163,184,0.2)';

    if (freedomProjectionChart && freedomProjectionChart.canvas === canvas) {
        freedomProjectionChart.data.labels = labels;
        freedomProjectionChart.data.datasets[0].label = t('ff_lbl_assets');
        freedomProjectionChart.data.datasets[0].data = assetData;
        freedomProjectionChart.data.datasets[0].borderColor = accentColor;
        freedomProjectionChart.data.datasets[1].label = t('ff_target_corpus_label');
        freedomProjectionChart.data.datasets[1].data = targetData;
        freedomProjectionChart.data.datasets[1].borderColor = warnColor;
        if (freedomProjectionChart.options?.scales?.x?.ticks) {
            freedomProjectionChart.options.scales.x.ticks.color = secColor;
        }
        if (freedomProjectionChart.options?.scales?.y) {
            freedomProjectionChart.options.scales.y.ticks.color = secColor;
            freedomProjectionChart.options.scales.y.grid.color = gridColor;
        }
        if (freedomProjectionChart.options?.plugins?.legend?.labels) {
            freedomProjectionChart.options.plugins.legend.labels.color = secColor;
        }
        freedomProjectionChart.update('none');
        return;
    }

    if (freedomProjectionChart) {
        try { freedomProjectionChart.destroy(); } catch (e) { }
    }

    freedomProjectionChart = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: t('ff_lbl_assets'),
                    data: assetData,
                    borderColor: accentColor,
                    backgroundColor: 'rgba(88,137,250,0.14)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: 2
                },
                {
                    label: t('ff_target_corpus_label'),
                    data: targetData,
                    borderColor: warnColor,
                    borderDash: [5, 4],
                    fill: false,
                    tension: 0.2,
                    pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { ticks: { color: secColor, maxTicksLimit: 7 }, grid: { display: false } },
                y: {
                    ticks: {
                        color: secColor,
                        callback: (val) => {
                            if (val >= 1e9) return (val / 1e9).toFixed(1) + 'M';
                            if (val >= 1e6) return (val / 1e6).toFixed(0) + 'Jt';
                            return val;
                        }
                    },
                    grid: { color: gridColor }
                }
            },
            plugins: {
                legend: { position: 'top', labels: { color: secColor, boxWidth: 12, font: { size: 11 } } },
                tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${formatCurrency(c.parsed.y)}` } }
            }
        }
    });
}

function updateFinancialFreedomUI(res) {
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

    setText('ff-target-corpus', formatCurrency(res.useInflation ? res.fireTargetAtAge : res.fireTargetToday));
    setText('ff-status-badge', t(res.statusKey));
    setText('ff-asset-pct', `${res.assetProgressPct}%`);
    setText('ff-passive-pct', `${res.passiveCoveragePct}%`);
    const assetBar = document.getElementById('ff-asset-bar');
    const passiveBar = document.getElementById('ff-passive-bar');
    if (assetBar) assetBar.style.width = `${Math.min(100, res.assetProgressPct)}%`;
    if (passiveBar) passiveBar.style.width = `${Math.min(100, res.passiveCoveragePct)}%`;

    setText('ff-gap-corpus', formatCurrency(res.gapCorpusToday));
    setText('ff-gap-years-sub', `${res.yearsLeft} thn ke usia ${res.targetAge} (${res.useInflation ? 'Target: ' + formatCurrency(res.fireTargetAtAge) : 'Hari Ini'})`);
    setText('ff-gap-passive', formatCurrency(res.gapPassiveMonthly));
    setText('ff-required-monthly', formatCurrency(res.requiredMonthlySaving));
    setText('ff-est-age-sub', res.estimatedFreedomAge ? `Estimasi tercapai usia ${res.estimatedFreedomAge} thn` : 'Perlu tambah porsi investasi');

    setText('ff-swr-val', `${res.swrRate.toFixed(1)}%`);
    setText('ff-return-val', `${res.returnRate.toFixed(1)}%`);
    setText('ff-inflation-val', `${res.inflationRate.toFixed(1)}%`);

    renderFreedomChart(res);
}

function renderFinancialFreedom() {
    syncFreedomInputsFromState();
    const res = calculateFinancialFreedom(state.financialFreedom);
    updateFinancialFreedomUI(res);
}
window.renderFinancialFreedom = renderFinancialFreedom;

window.onFinancialFreedomInput = function () {
    const cfg = readFreedomInputsToState();
    const res = calculateFinancialFreedom(cfg);
    updateFinancialFreedomUI(res);
    try { localStorage.setItem('cashflow_financial_freedom', JSON.stringify(state.financialFreedom)); } catch (e) { }
};

window.prefillFreedomFromAppData = function () {
    // 1. Total aset produktif dari portofolio state.assets
    const totalAssets = (state.assets || []).reduce((acc, a) => acc + (Number(a.value) || 0), 0);

    // 2. Rata-rata pengeluaran bulanan dari transaksi 90 hari terakhir + tagihan rutin belum masuk tx
    const now = new Date();
    const cutoff = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const monthTotals = {};
    (state.transactions || []).forEach(tx => {
        if (tx.type !== 'expense' || tx.isInternalTransfer) return;
        const d = parseLocalDate(tx.date);
        if (d < cutoff) return;
        const mKey = `${d.getFullYear()}-${d.getMonth()}`;
        monthTotals[mKey] = (monthTotals[mKey] || 0) + (Number(tx.amount) || 0);
    });
    const mVals = Object.values(monthTotals);
    const avgTxExpense = mVals.length > 0 ? Math.round(mVals.reduce((a, b) => a + b, 0) / mVals.length) : 0;
    const billsSum = (state.bills || []).reduce((acc, b) => acc + (Number(b.amount) || 0), 0);
    const estimatedMonthlyExpense = avgTxExpense > 0 ? avgTxExpense : billsSum;

    state.financialFreedom = state.financialFreedom || getDefaultFinancialFreedomState();
    if (estimatedMonthlyExpense > 0) state.financialFreedom.monthlyExpense = estimatedMonthlyExpense;
    if (totalAssets > 0) state.financialFreedom.productiveAssets = totalAssets;

    renderFinancialFreedom();
    try { localStorage.setItem('cashflow_financial_freedom', JSON.stringify(state.financialFreedom)); } catch (e) { }
    showToast('Data pengeluaran & aset berhasil disinkronkan!', 'success');
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.toggleFreedomInflationAdjustment = function () {
    const chk = document.getElementById('ff-use-inflation');
    const sw = document.getElementById('ff-inflation-switch');
    if (!chk) return;
    chk.checked = !chk.checked;
    if (sw) sw.classList.toggle('active', chk.checked);
    onFinancialFreedomInput();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.resetFreedomAssumptions = function () {
    state.financialFreedom = state.financialFreedom || getDefaultFinancialFreedomState();
    state.financialFreedom.swrRate = 4;
    state.financialFreedom.returnRate = 8;
    state.financialFreedom.inflationRate = 4;
    state.financialFreedom.useInflation = true;
    renderFinancialFreedom();
    try { localStorage.setItem('cashflow_financial_freedom', JSON.stringify(state.financialFreedom)); } catch (e) { }
    showToast('Asumsi kembali ke standar (SWR 4%, Return 8%, Inflasi 4%).', 'info');
};

window.saveFinancialFreedomScenario = function () {
    readFreedomInputsToState();
    saveData('Skenario Kebebasan Finansial tersimpan!', 'success', true);
    renderFinancialFreedom();
};

// ==========================================================================
// 3. LIFE EVENT PLANNER MODULE (#view-life-events)
// ==========================================================================
const LIFE_EVENT_PRESETS = {
    wedding: {
        titleKey: 'le_tpl_wedding', icon: 'favorite', color: '#EC4899', bg: 'rgba(236,72,153,0.14)', defaultMonths: 18,
        idrDefaultTarget: 50000000,
        starterChecklist: [
            { name: 'Mahar & Cincin', amount: 10000000, done: false },
            { name: 'Gedung & Katering', amount: 28000000, done: false },
            { name: 'Dekorasi & Dokumentasi', amount: 12000000, done: false }
        ]
    },
    home: {
        titleKey: 'le_tpl_home', icon: 'home', color: '#3B82F6', bg: 'rgba(59,130,246,0.14)', defaultMonths: 36,
        idrDefaultTarget: 80000000,
        starterChecklist: [
            { name: 'Uang Muka (DP) Rumah', amount: 55000000, done: false },
            { name: 'Biaya KPR, Notaris & BPHTB', amount: 15000000, done: false },
            { name: 'Perabot & Pindahan Awal', amount: 10000000, done: false }
        ]
    },
    education: {
        titleKey: 'le_tpl_education', icon: 'school', color: '#8B5CF6', bg: 'rgba(139,92,246,0.14)', defaultMonths: 48,
        idrDefaultTarget: 40000000,
        starterChecklist: [
            { name: 'Uang Pangkal Masuk', amount: 25000000, done: false },
            { name: 'Cadangan SPP Tahun Pertama', amount: 10000000, done: false },
            { name: 'Buku & Seragam', amount: 5000000, done: false }
        ]
    },
    hajj: {
        titleKey: 'le_tpl_hajj', icon: 'mosque', color: '#10B981', bg: 'rgba(16,185,129,0.14)', defaultMonths: 30,
        idrDefaultTarget: 35000000,
        starterChecklist: [
            { name: 'Setoran Paket / Porsi', amount: 28000000, done: false },
            { name: 'Paspor, Vaksin & Perlengkapan', amount: 3500000, done: false },
            { name: 'Bekal Keluarga di Rumah', amount: 3500000, done: false }
        ]
    },
    emergency: {
        titleKey: 'le_tpl_emergency', icon: 'health_and_safety', color: '#F59E0B', bg: 'rgba(245,158,11,0.14)', defaultMonths: 12,
        idrDefaultTarget: 24000000,
        starterChecklist: [
            { name: 'Dana Darurat Bulan 1-3', amount: 12000000, done: false },
            { name: 'Dana Darurat Bulan 4-6', amount: 12000000, done: false }
        ]
    },
    business: {
        titleKey: 'le_tpl_business', icon: 'rocket_launch', color: '#06B6D4', bg: 'rgba(6,182,212,0.14)', defaultMonths: 20,
        idrDefaultTarget: 30000000,
        starterChecklist: [
            { name: 'Aset / Peralatan Utama', amount: 18000000, done: false },
            { name: 'Modal Operasional Awal', amount: 12000000, done: false }
        ]
    },
    vacation: {
        titleKey: 'le_tpl_vacation', icon: 'flight_takeoff', color: '#6366F1', bg: 'rgba(99,102,241,0.14)', defaultMonths: 10,
        idrDefaultTarget: 15000000,
        starterChecklist: [
            { name: 'Tiket & Transportasi', amount: 6500000, done: false },
            { name: 'Akomodasi Hotel', amount: 5000000, done: false },
            { name: 'Kuliner & Tiket Wisata', amount: 3500000, done: false }
        ]
    },
    other: {
        titleKey: 'le_hero_chip', icon: 'celebration', color: '#5889FA', bg: 'rgba(88,137,250,0.14)', defaultMonths: 12,
        idrDefaultTarget: 10000000,
        starterChecklist: []
    }
};

let currentLifeEventFilter = 'all';
let leDraftChecklist = [];

function getCurrencyScaledLifeEventAmount(idrAmt) {
    const curr = (state.settings && state.settings.currency) ? state.settings.currency : 'IDR';
    if (curr === 'IDR') return idrAmt;
    if (typeof convertCurrency === 'function') {
        return Math.max(100, Math.round(convertCurrency(idrAmt, 'IDR', curr)));
    }
    return Math.max(100, Math.round(idrAmt / 15500));
}

function calculateLifeEventMetrics(ev) {
    const target = Math.max(0, Number(ev.targetAmount) || 0);
    const saved = Math.max(0, Number(ev.savedAmount) || 0);
    const remaining = Math.max(0, target - saved);
    const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    const isAchieved = target > 0 && saved >= target;

    const now = new Date();
    const targetDate = parseLocalDate(ev.targetDate);
    const monthsDiff = (targetDate.getFullYear() - now.getFullYear()) * 12 + (targetDate.getMonth() - now.getMonth());
    const monthsLeft = Math.max(1, monthsDiff);
    const monthlyNeeded = isAchieved ? 0 : Math.ceil(remaining / monthsLeft);
    const weeklyNeeded = isAchieved ? 0 : Math.ceil(monthlyNeeded / 4.33);
    const yearsHoriz = Math.max(0.25, monthsLeft / 12);
    const inflatedTarget5Pct = Math.round(target * Math.pow(1.05, yearsHoriz));

    let healthStatus = 'on_track';
    if (isAchieved) healthStatus = 'achieved';
    else if (monthsDiff < 0) healthStatus = 'overdue';
    else {
        const elapsedTotal = ev.createdAt ? Math.max(1, (targetDate - new Date(ev.createdAt)) / (30 * 86400000)) : monthsLeft;
        const passed = Math.max(0, elapsedTotal - monthsLeft);
        const expectedPct = elapsedTotal > 1 ? Math.min(95, (passed / elapsedTotal) * 100) : 0;
        if (monthsLeft <= 3 && pct < 65) healthStatus = 'catch_up';
        else if (pct + 15 < expectedPct) healthStatus = 'catch_up';
    }

    const checklist = Array.isArray(ev.checklist) ? ev.checklist : [];
    const checklistDone = checklist.filter(x => x && x.done).length;
    const checklistTotal = checklist.length;

    return {
        target, saved, remaining, pct, isAchieved,
        monthsDiff, monthsLeft, monthlyNeeded, weeklyNeeded,
        inflatedTarget5Pct, healthStatus, checklistDone, checklistTotal
    };
}
window.calculateLifeEventMetrics = calculateLifeEventMetrics;

function estimateAvgMonthlyNetSurplus() {
    const txs = Array.isArray(state.transactions) ? state.transactions : [];
    const now = new Date();
    let inc = 0;
    let exp = 0;
    const monthSet = new Set();
    txs.forEach(tx => {
        if (!tx || tx.isInternalTransfer || tx.isTransfer) return;
        const d = parseLocalDate(tx.date);
        const diffM = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
        if (diffM >= 0 && diffM <= 2) {
            monthSet.add(`${d.getFullYear()}-${d.getMonth()}`);
            const amt = Number(tx.amount) || 0;
            if (tx.type === 'income') inc += amt;
            else exp += amt;
        }
    });
    const divisor = Math.max(1, monthSet.size);
    return Math.round((inc - exp) / divisor);
}

function renderLifeEvents() {
    const listEl = document.getElementById('life-events-list');
    if (!listEl) return;

    if (!Array.isArray(state.lifeEvents)) state.lifeEvents = [];

    let sumSaved = 0;
    let sumTarget = 0;
    let sumMonthlyNeeded = 0;
    let achievedCount = 0;
    let activeCount = 0;

    state.lifeEvents.forEach(ev => {
        const m = calculateLifeEventMetrics(ev);
        sumSaved += m.saved;
        sumTarget += m.target;
        sumMonthlyNeeded += m.monthlyNeeded;
        if (m.isAchieved) achievedCount++;
        else activeCount++;
    });

    const overallPct = sumTarget > 0 ? Math.min(100, Math.round((sumSaved / sumTarget) * 100)) : 0;
    const elSaved = document.getElementById('le-total-saved');
    const elTarget = document.getElementById('le-total-target-lbl');
    const elMonthly = document.getElementById('le-total-monthly-lbl');
    const elPct = document.getElementById('le-readiness-pct');
    const elFill = document.getElementById('le-readiness-fill');
    const elInsight = document.getElementById('le-hero-insight-bar');
    if (elSaved) elSaved.textContent = formatCurrency(sumSaved);
    if (elTarget) elTarget.textContent = `Target: ${formatCurrency(sumTarget)}`;
    if (elMonthly) elMonthly.textContent = `${formatCurrency(sumMonthlyNeeded)}/bln`;
    if (elPct) elPct.textContent = `${overallPct}% Siap`;
    if (elFill) elFill.style.width = `${overallPct}%`;
    if (elInsight) {
        if (state.lifeEvents.length === 0) {
            elInsight.textContent = '✨ Pilih salah satu template momen di bawah untuk mulai menyusun dana masa depan.';
        } else {
            const avgSurplus = estimateAvgMonthlyNetSurplus();
            let cashHint = '';
            if (sumMonthlyNeeded <= 0) {
                cashHint = 'Seluruh target momen hidup Anda telah terpenuhi!';
            } else if (avgSurplus >= sumMonthlyNeeded) {
                cashHint = `Sesuai arus kas: rata-rata surplus (${formatCurrency(avgSurplus)}/bln) mencukupi.`;
            } else if (avgSurplus > 0) {
                cashHint = `Saran: tambah alokasi tabungan atau sesuaikan tenggat agar sesuai surplus (${formatCurrency(avgSurplus)}/bln).`;
            } else {
                cashHint = `Sisihkan rutin ${formatCurrency(sumMonthlyNeeded)}/bln agar semua target tercapai tepat waktu.`;
            }
            elInsight.textContent = `📊 ${activeCount} aktif · ${achievedCount} tercapai — ${cashHint}`;
        }
    }

    document.querySelectorAll('#le-filter-tabs .debt-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-le-filter') === currentLifeEventFilter);
    });

    let filtered = [...state.lifeEvents];
    if (currentLifeEventFilter === 'high') {
        filtered = filtered.filter(ev => ev.priority === 'high' && !calculateLifeEventMetrics(ev).isAchieved);
    } else if (currentLifeEventFilter === 'medium') {
        filtered = filtered.filter(ev => ev.priority === 'medium' && !calculateLifeEventMetrics(ev).isAchieved);
    } else if (currentLifeEventFilter === 'achieved') {
        filtered = filtered.filter(ev => calculateLifeEventMetrics(ev).isAchieved);
    }

    if (filtered.length === 0) {
        listEl.innerHTML = emptyState(
            'celebration',
            'Belum ada rencana momen besar',
            'Gunakan template cepat atau ketuk + untuk menyiapkan rencana masa depan.',
            'Tambah Acara',
            'openLifeEventModal()'
        );
        return;
    }

    const loc = (typeof getActiveLocale === 'function') ? getActiveLocale() : 'id-ID';
    listEl.innerHTML = filtered.map(ev => {
        const m = calculateLifeEventMetrics(ev);
        const preset = LIFE_EVENT_PRESETS[ev.category] || LIFE_EVENT_PRESETS.other;
        const prioBadgeClass = m.isAchieved ? 'is-done' : (ev.priority === 'high' ? 'is-high' : (ev.priority === 'low' ? 'is-low' : 'is-medium'));
        const prioLabel = m.isAchieved ? t('le_status_done') : (ev.priority === 'high' ? t('le_prio_high') : (ev.priority === 'low' ? t('le_prio_low') : t('le_prio_med')));
        const dateLabel = parseLocalDate(ev.targetDate).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
        let horizonLabel = `${m.monthsLeft} bln lagi`;
        if (m.isAchieved) horizonLabel = t('le_status_done');
        else if (m.monthsDiff < 0) horizonLabel = 'Lewat tenggat';
        else if (m.monthsLeft >= 12) {
            const yrs = Math.floor(m.monthsLeft / 12);
            const remM = m.monthsLeft % 12;
            horizonLabel = remM > 0 ? `${yrs} thn ${remM} bln lagi` : `${yrs} tahun lagi`;
        }

        let healthHtml = `<span class="le-health-badge is-ontrack">Sesuai Jalur</span>`;
        if (m.isAchieved) healthHtml = `<span class="le-health-badge is-done">✓ Terpenuhi</span>`;
        else if (m.healthStatus === 'overdue' || m.healthStatus === 'catch_up') {
            healthHtml = `<span class="le-health-badge is-catchup">⚡ Perlu Dikebut</span>`;
        }

        const checklist = Array.isArray(ev.checklist) ? ev.checklist : [];
        const checklistHtml = checklist.length > 0 ? `
            <div class="le-card-milestones">
                ${checklist.map((item, idx) => `
                    <button type="button" class="le-milestone-pill ${item.done ? 'is-checked' : ''}" onclick="toggleLifeEventChecklistItem('${escapeJsAttrArg(ev.id)}', ${idx})">
                        <span>${item.done ? '☑' : '☐'}</span>
                        <span>${escapeHTML(item.name)}</span>
                    </button>
                `).join('')}
            </div>
        ` : '';

        return `
            <div class="le-card glass-card">
                <div class="le-card-accent" style="background:${preset.color};"></div>
                <div class="le-card-top">
                    <div class="le-card-icon" style="background:${preset.bg}; color:${preset.color};">
                        <span class="material-symbols-outlined">${escapeHTML(preset.icon)}</span>
                    </div>
                    <div class="le-card-head">
                        <div class="le-card-title">${escapeHTML(ev.title)}</div>
                        <div class="le-card-meta">
                            <span class="le-prio-badge ${prioBadgeClass}">${escapeHTML(prioLabel)}</span>
                            ${healthHtml}
                            <span>📅 ${escapeHTML(dateLabel)} · ${escapeHTML(horizonLabel)}</span>
                        </div>
                    </div>
                    <button type="button" class="tx-delete-btn" onclick="deleteLifeEvent('${escapeJsAttrArg(ev.id)}')" aria-label="Hapus rencana">
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                </div>

                <div class="le-progress-wrap">
                    <div class="le-progress-labels">
                        <span>${formatCurrency(m.saved)} <span style="font-weight:500; color:var(--text-secondary);">/ ${formatCurrency(m.target)}</span></span>
                        <span style="color:${preset.color};">${m.pct}%</span>
                    </div>
                    <div class="le-progress-bar">
                        <div class="le-progress-fill" style="width:${m.pct}%;"></div>
                        <span class="le-progress-tick" style="left:25%;"></span>
                        <span class="le-progress-tick" style="left:50%;"></span>
                        <span class="le-progress-tick" style="left:75%;"></span>
                    </div>
                    <div class="le-gap-hint">
                        <span>${m.isAchieved ? '🎉 Siap digunakan' : `Kurang ${formatCurrency(m.remaining)}`}</span>
                        ${m.checklistTotal > 0 ? `<span>${m.checklistDone}/${m.checklistTotal} pos siap</span>` : ''}
                    </div>
                </div>

                ${checklistHtml}
                ${ev.notes ? `<div style="font-size:0.74rem; color:var(--text-secondary);">📝 ${escapeHTML(ev.notes)}</div>` : ''}

                <div class="le-card-footer">
                    <div class="le-monthly-hint">
                        ${m.isAchieved ? '🎉 Target dana terpenuhi!' : `Saran nabung: <strong>${formatCurrency(m.monthlyNeeded)}/bln</strong>`}
                    </div>
                    <div class="le-card-actions">
                        <button type="button" class="tx-edit-btn" onclick="openLifeEventModal('${escapeJsAttrArg(ev.id)}')" aria-label="Edit acara">
                            <span class="material-symbols-outlined">edit</span>
                        </button>
                        <button type="button" class="le-fund-btn" onclick="openLifeEventFundModal('${escapeJsAttrArg(ev.id)}')">
                            + Tabung
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}
window.renderLifeEvents = renderLifeEvents;

window.toggleLifeEventChecklistItem = function (evId, itemIdx) {
    const ev = (state.lifeEvents || []).find(e => e.id === evId);
    if (!ev || !Array.isArray(ev.checklist) || !ev.checklist[itemIdx]) return;
    ev.checklist[itemIdx].done = !ev.checklist[itemIdx].done;
    saveData(ev.checklist[itemIdx].done ? `Pos "${ev.checklist[itemIdx].name}" ditandai siap!` : 'Status pos diperbarui.', 'info');
    renderLifeEvents();
};

function renderLifeEventChecklistDraft() {
    const container = document.getElementById('le-checklist-rows');
    if (!container) return;
    if (leDraftChecklist.length === 0) {
        container.innerHTML = `<div style="font-size:0.72rem; color:var(--text-secondary);">Belum ada rincian pos biaya (tambahkan di bawah atau gunakan langsung Target Dana).</div>`;
        return;
    }
    container.innerHTML = leDraftChecklist.map((it, idx) => `
        <div class="le-cb-item">
            <span style="font-weight:700; color:var(--text-primary); flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(it.name)}</span>
            <span style="font-weight:800; color:var(--accent-azure); font-variant-numeric:tabular-nums;">${formatCurrency(it.amount)}</span>
            <button type="button" onclick="removeLifeEventChecklistDraftItem(${idx})" style="border:none; background:rgba(239,68,68,0.14); color:#EF4444; width:20px; height:20px; border-radius:6px; font-weight:800; cursor:pointer;">✕</button>
        </div>
    `).join('');
}

window.addLifeEventChecklistDraftItem = function () {
    const nameEl = document.getElementById('le-new-subitem-name');
    const amtEl = document.getElementById('le-new-subitem-amt');
    const name = (nameEl?.value || '').trim();
    const amount = parseFormattedInput(amtEl?.value || '0');
    if (!name || amount <= 0) {
        showToast('Isi nama pos dan nominal biaya yang valid.', 'warning');
        return;
    }
    leDraftChecklist.push({ name, amount, done: false });
    if (nameEl) nameEl.value = '';
    if (amtEl) amtEl.value = '';
    renderLifeEventChecklistDraft();
};

window.removeLifeEventChecklistDraftItem = function (idx) {
    leDraftChecklist.splice(idx, 1);
    renderLifeEventChecklistDraft();
};

window.applyChecklistSumToLifeEventTarget = function () {
    if (leDraftChecklist.length === 0) {
        showToast('Tambahkan minimal 1 pos rincian terlebih dahulu.', 'info');
        return;
    }
    const sum = leDraftChecklist.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const targetEl = document.getElementById('le-target');
    if (targetEl && sum > 0) {
        targetEl.value = formatNumberWithDots(sum);
        updateLifeEventFormSimulator();
        showToast(`Target disetel sesuai rincian: ${formatCurrency(sum)}`, 'success');
    }
};

window.updateLifeEventFormSimulator = function () {
    const mainEl = document.getElementById('le-sim-monthly-text');
    const subEl = document.getElementById('le-sim-sub-text');
    const infBtn = document.getElementById('le-sim-inflate-btn');
    if (!mainEl) return;

    const targetAmount = parseFormattedInput(document.getElementById('le-target')?.value || '0');
    const savedAmount = parseFormattedInput(document.getElementById('le-saved')?.value || '0');
    const targetDate = document.getElementById('le-target-date')?.value || getLocalIsoDateString(new Date());
    if (targetAmount <= 0) {
        mainEl.textContent = 'Masukkan target & tanggal untuk melihat simulasi setoran bulanan';
        if (subEl) subEl.textContent = '';
        if (infBtn) infBtn.style.display = 'none';
        return;
    }
    const m = calculateLifeEventMetrics({ targetAmount, savedAmount, targetDate });
    if (m.isAchieved) {
        mainEl.textContent = '🎉 Selamat! Dana terkumpul sudah memenuhi target ini.';
        if (subEl) subEl.textContent = `Tersedia ${formatCurrency(m.saved)} dari target ${formatCurrency(m.target)}.`;
        if (infBtn) infBtn.style.display = 'none';
        return;
    }
    mainEl.textContent = `💡 Perlu sisihkan ${formatCurrency(m.monthlyNeeded)}/bulan (${formatCurrency(m.weeklyNeeded)}/minggu)`;
    if (subEl) {
        subEl.textContent = `Sisa kebutuhan ${formatCurrency(m.remaining)} dalam ${m.monthsLeft} bulan · Estimasi target +inflasi 5%/thn: ${formatCurrency(m.inflatedTarget5Pct)}`;
    }
    if (infBtn) {
        infBtn.style.display = m.monthsLeft >= 12 && m.inflatedTarget5Pct > targetAmount ? 'inline-flex' : 'none';
        infBtn.dataset.inflated = String(m.inflatedTarget5Pct);
    }
};

window.applyLifeEventInflationTarget = function () {
    const infBtn = document.getElementById('le-sim-inflate-btn');
    const targetEl = document.getElementById('le-target');
    const val = parseInt(infBtn?.dataset?.inflated || '0', 10);
    if (targetEl && val > 0) {
        targetEl.value = formatNumberWithDots(val);
        updateLifeEventFormSimulator();
        showToast('Target disesuaikan dengan perkiraan inflasi 5%/tahun.', 'info');
    }
};

window.filterLifeEvents = function (filter) {
    currentLifeEventFilter = filter || 'all';
    renderLifeEvents();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.openLifeEventModal = function (editId = '', presetCategory = '') {
    const form = document.getElementById('life-event-form');
    if (form) form.reset();
    const idInput = document.getElementById('le-edit-id');
    if (idInput) idInput.value = editId || '';

    const titleEl = document.getElementById('life-event-modal-title');
    const existing = editId ? (state.lifeEvents || []).find(e => e.id === editId) : null;

    if (existing) {
        if (titleEl) titleEl.textContent = 'Edit Life Event';
        document.getElementById('le-title').value = existing.title || '';
        document.getElementById('le-category').value = existing.category || 'other';
        document.getElementById('le-target').value = formatNumberWithDots(existing.targetAmount || 0);
        document.getElementById('le-saved').value = formatNumberWithDots(existing.savedAmount || 0);
        document.getElementById('le-target-date').value = existing.targetDate || '';
        document.getElementById('le-priority').value = existing.priority || 'medium';
        document.getElementById('le-notes').value = existing.notes || '';
        leDraftChecklist = Array.isArray(existing.checklist)
            ? existing.checklist.map(c => ({ name: c.name, amount: Number(c.amount) || 0, done: !!c.done }))
            : [];
    } else {
        if (titleEl) titleEl.textContent = t('modal_add_le');
        const cat = presetCategory || 'wedding';
        const preset = LIFE_EVENT_PRESETS[cat] || LIFE_EVENT_PRESETS.other;
        const d = new Date();
        d.setMonth(d.getMonth() + (preset.defaultMonths || 12));
        document.getElementById('le-category').value = cat;
        if (presetCategory && document.getElementById('le-title')) {
            document.getElementById('le-title').value = t(preset.titleKey);
            const scaledTarget = getCurrencyScaledLifeEventAmount(preset.idrDefaultTarget || 10000000);
            document.getElementById('le-target').value = formatNumberWithDots(scaledTarget);
        }
        document.getElementById('le-target-date').value = getLocalIsoDateString(d);
        document.getElementById('le-saved').value = '0';
        document.getElementById('le-priority').value = (cat === 'emergency' || cat === 'home') ? 'high' : 'medium';
        leDraftChecklist = presetCategory && Array.isArray(preset.starterChecklist)
            ? preset.starterChecklist.map(c => ({ name: c.name, amount: getCurrencyScaledLifeEventAmount(c.amount), done: false }))
            : [];
    }
    renderLifeEventChecklistDraft();
    updateLifeEventFormSimulator();
    openModal('life-event-modal');
};

window.openLifeEventTemplate = function (presetCategory) {
    openLifeEventModal('', presetCategory);
};

window.deleteLifeEvent = async function (id) {
    const ev = (state.lifeEvents || []).find(e => e.id === id);
    if (!ev) return;
    const ok = await showAppConfirm({
        title: 'Hapus Rencana Hidup',
        message: `Hapus rencana "${ev.title}" (${formatCurrency(ev.targetAmount)})?`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    state.lifeEvents = state.lifeEvents.filter(e => e.id !== id);
    saveData('Rencana hidup dihapus.', 'info');
};

window.setQuickLifeEventFundAmount = function (amount) {
    const amtEl = document.getElementById('le-fund-amount');
    if (amtEl && amount > 0) {
        amtEl.value = formatNumberWithDots(Math.round(amount));
    }
};

window.openLifeEventFundModal = function (id) {
    const ev = (state.lifeEvents || []).find(e => e.id === id);
    if (!ev) return;
    const idEl = document.getElementById('le-fund-id');
    const amtEl = document.getElementById('le-fund-amount');
    if (idEl) idEl.value = id;
    if (amtEl) amtEl.value = '';

    const m = calculateLifeEventMetrics(ev);
    const bannerEl = document.getElementById('le-fund-event-banner');
    if (bannerEl) {
        bannerEl.innerHTML = `<strong>${escapeHTML(ev.title)}</strong><br>Terkumpul ${formatCurrency(m.saved)} dari ${formatCurrency(m.target)} (${m.pct}%) · Sisa kurang: <strong>${formatCurrency(m.remaining)}</strong>`;
    }
    const qChipsEl = document.getElementById('le-fund-quick-chips');
    if (qChipsEl) {
        const opts = [];
        if (m.monthlyNeeded > 0) opts.push({ lbl: `Saran/Bln (${formatCurrency(m.monthlyNeeded)})`, val: m.monthlyNeeded });
        if (m.remaining > 0) {
            const q25 = Math.max(1000, Math.round(m.remaining * 0.25));
            const q50 = Math.max(1000, Math.round(m.remaining * 0.5));
            opts.push({ lbl: '25% Sisa', val: q25 });
            opts.push({ lbl: '50% Sisa', val: q50 });
            opts.push({ lbl: 'Lunasi', val: m.remaining });
        }
        qChipsEl.innerHTML = opts.map(o => `<button type="button" class="le-fund-qchip" onclick="setQuickLifeEventFundAmount(${o.val})">${escapeHTML(o.lbl)}</button>`).join('');
    }
    const histEl = document.getElementById('le-fund-history');
    if (histEl) {
        const contribs = Array.isArray(ev.contributions) ? ev.contributions : [];
        if (contribs.length > 0) {
            histEl.style.display = 'block';
            histEl.innerHTML = `<div style="font-weight:800; color:var(--text-primary); margin-bottom:4px;">Riwayat Setoran Terakhir</div>`
                + contribs.slice(0, 3).map(c => `<div>• ${escapeHTML(c.date)} — <strong>${formatCurrency(c.amount)}</strong>${c.walletName ? ` (${escapeHTML(c.walletName)})` : ''}</div>`).join('');
        } else {
            histEl.style.display = 'none';
        }
    }

    const walletSelect = document.getElementById('le-fund-wallet');
    if (walletSelect) {
        let opts = '<option value="">Jangan Potong Saldo (Hanya Catat Progres)</option>';
        (state.wallets || []).forEach(w => {
            const bal = getWalletBalance(w.id).balance;
            opts += `<option value="${w.id}">Potong dari: ${escapeHTML(w.name)} (${formatCurrency(bal)})</option>`;
        });
        walletSelect.innerHTML = opts;
        walletSelect.value = '';
    }
    openModal('life-event-fund-modal');
};

function initLifeEventFormListeners() {
    const leForm = document.getElementById('life-event-form');
    if (leForm && typeof leForm.addEventListener === 'function') {
        leForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const editId = document.getElementById('le-edit-id')?.value || '';
            const title = (document.getElementById('le-title')?.value || '').trim() || 'Rencana Hidup';
            const category = document.getElementById('le-category')?.value || 'other';
            const targetAmount = parseFormattedInput(document.getElementById('le-target')?.value);
            const savedAmount = parseFormattedInput(document.getElementById('le-saved')?.value);
            const targetDate = document.getElementById('le-target-date')?.value || getLocalIsoDateString(new Date());
            const priority = document.getElementById('le-priority')?.value || 'medium';
            const notes = (document.getElementById('le-notes')?.value || '').trim();
            const checklistCopy = leDraftChecklist.map(c => ({ name: c.name, amount: Number(c.amount) || 0, done: !!c.done }));

            if (targetAmount <= 0) {
                showToast('Masukkan target dana yang valid', 'warning');
                return;
            }

            if (!Array.isArray(state.lifeEvents)) state.lifeEvents = [];
            if (editId) {
                const ev = state.lifeEvents.find(item => item.id === editId);
                if (ev) {
                    ev.title = title;
                    ev.category = category;
                    ev.targetAmount = targetAmount;
                    ev.savedAmount = savedAmount;
                    ev.targetDate = targetDate;
                    ev.priority = priority;
                    ev.notes = notes;
                    ev.checklist = checklistCopy;
                    saveData(`"${title}" diperbarui!`, 'success');
                }
            } else {
                state.lifeEvents.push({
                    id: 'le_' + Date.now(),
                    title,
                    category,
                    targetAmount,
                    savedAmount,
                    targetDate,
                    priority,
                    notes,
                    checklist: checklistCopy,
                    contributions: [],
                    createdAt: new Date().toISOString()
                });
                saveData(`Rencana "${title}" ditambahkan!`, 'success');
            }
            closeModal('life-event-modal');
            leForm.reset();
        });
    }

    const fundForm = document.getElementById('life-event-fund-form');
    if (fundForm && typeof fundForm.addEventListener === 'function') {
        fundForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const id = document.getElementById('le-fund-id')?.value || '';
            const addAmount = parseFormattedInput(document.getElementById('le-fund-amount')?.value);
            if (addAmount <= 0) {
                showToast('Masukkan nominal dana yang valid', 'warning');
                return;
            }
            const walletId = document.getElementById('le-fund-wallet')?.value || '';
            let walletName = '';
            if (walletId) {
                const bal = getWalletBalance(walletId).balance;
                if (addAmount > bal) {
                    showToast(`Saldo dompet tidak mencukupi (Tersedia: ${formatCurrency(bal)})`, 'warning');
                    return;
                }
                walletName = (state.wallets || []).find(w => w.id === walletId)?.name || '';
            }

            const ev = (state.lifeEvents || []).find(item => item.id === id);
            if (ev) {
                ev.savedAmount = (Number(ev.savedAmount) || 0) + addAmount;
                if (!Array.isArray(ev.contributions)) ev.contributions = [];
                ev.contributions.unshift({
                    date: getLocalIsoDateString(new Date()),
                    amount: addAmount,
                    walletName
                });
                if (ev.contributions.length > 20) ev.contributions.length = 20;
                if (walletId) {
                    state.transactions.push({
                        id: String(Date.now()),
                        type: 'expense',
                        amount: addAmount,
                        category: 'Life Event: ' + ev.title,
                        date: getLocalIsoDateString(new Date()),
                        walletId
                    });
                }
                if (ev.savedAmount >= ev.targetAmount) {
                    fireConfetti();
                    saveData(`🎉 Dana "${ev.title}" tercapai!`, 'success');
                } else {
                    saveData(`Dana "${ev.title}" berhasil ditambah!`, 'success');
                }
            }
            closeModal('life-event-fund-modal');
            fundForm.reset();
        });
    }
}

// ==========================================================================
// 4. FREEDOM CALCULATOR HINTS & GLOSSARY HELPERS
// ==========================================================================
const FREEDOM_TERM_HINTS = {
    expense: {
        title: 'Pengeluaran Bulanan',
        message: 'Total biaya hidup rata-rata Anda per bulan (makan, transportasi, tagihan listrik/internet, cicilan, belanja). Contoh: Rp 5.000.000/bulan. Anda juga bisa mengetuk "Isi dari Data JagaSaku" agar dihitung otomatis.'
    },
    assets: {
        title: 'Total Aset Produktif',
        message: 'Total kekayaan yang menghasilkan imbal hasil atau nilainya bertumbuh (tabungan/deposito, emas, reksa dana, saham, obligasi, properti sewa). Barang konsumtif seperti HP atau kendaraan pribadi tidak dihitung.'
    },
    passive: {
        title: 'Pendapatan Pasif Bulanan',
        message: 'Uang yang masuk rutin setiap bulan tanpa harus bekerja aktif—contohnya dividen saham, bunga deposito/obligasi, hasil sewa kos/properti, atau royalti. Jika belum ada, isi 0.'
    },
    contrib: {
        title: 'Rencana Investasi / Bulan',
        message: 'Nominal uang yang sanggup Anda sisihkan dan investasikan setiap bulan mulai sekarang menuju target usia bebas finansial.'
    },
    swr: {
        title: 'Safe Withdrawal Rate (SWR)',
        message: 'Persentase dana yang aman diambil dari portofolio investasi setiap tahun tanpa membuat modal cepat habis. Standar umum dunia adalah 4% per tahun (setara kebutuhan modal = 25 × pengeluaran tahunan).'
    },
    return: {
        title: 'Estimasi Return Investasi / Tahun',
        message: 'Rata-rata imbal hasil investasi tahunan sebelum inflasi. Sebagai gambaran: deposito/pasar uang ~4–5%, obligasi/reksa dana campuran ~6–8%, saham jangka panjang ~9–12%.'
    },
    inflation: {
        title: 'Asumsi Inflasi / Tahun',
        message: 'Kenaikan harga barang dan biaya hidup rata-rata per tahun (di Indonesia berkisar 3–5%). Jika diaktifkan, target dana menyesuaikan daya beli di masa depan saat mencapai usia target.'
    }
};
window.FREEDOM_TERM_HINTS = FREEDOM_TERM_HINTS;

window.toggleFreedomGuide = function () {
    const card = document.getElementById('ff-guide-card');
    const body = document.getElementById('ff-guide-body');
    if (!body) return;
    const isHidden = body.style.display === 'none' || !body.style.display;
    body.style.display = isHidden ? 'block' : 'none';
    if (card) card.classList.toggle('is-open', isHidden);
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.showFreedomTermHint = function (termKey) {
    const info = FREEDOM_TERM_HINTS[termKey];
    if (!info) return;
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    showAppConfirm({
        title: info.title,
        message: info.message,
        confirmText: 'Mengerti',
        hideCancel: true,
        tone: 'azure',
        danger: false,
        icon: 'lightbulb'
    });
};

// ==========================================================================
// 5. QUICK RECURRING HABITS & ROUTINE TRANSACTIONS MODULE (state.recurringRules)
// ==========================================================================
function getHabitIcon(category = '', type = 'expense') {
    const text = String(category || '').toLowerCase();
    if (type === 'income') return 'payments';
    if (/kopi|cafe|kafe|minum|tea|boba/.test(text)) return 'local_cafe';
    if (/makan|sarapan|siang|malam|nasi|bakso|mie|food|resto|jajan/.test(text)) return 'restaurant';
    if (/bensin|bbm|parkir|tol|ojol|gojek|grab|transport/.test(text)) return 'local_gas_station';
    if (/belanja|minimarket|indomaret|alfamart|grocer|galon|beras/.test(text)) return 'shopping_bag';
    if (/listrik|air|internet|wifi|tagihan|netflix|spotify|langganan/.test(text)) return 'receipt_long';
    return 'bolt';
}

function computeNextRecurringDate(fromIso, frequency = 'monthly') {
    const d = parseLocalDate(fromIso);
    if (frequency === 'daily') d.setDate(d.getDate() + 1);
    else if (frequency === 'weekly') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    return getLocalIsoDateString(d);
}
window.computeNextRecurringDate = computeNextRecurringDate;

function registerRecurringHabitRule(cfg) {
    if (!Array.isArray(state.recurringRules)) state.recurringRules = [];
    const title = (cfg.note || '').trim() || cfg.category || 'Kebiasaan';
    const dup = state.recurringRules.find(r =>
        r.type === cfg.type &&
        Number(r.amount) === Number(cfg.amount) &&
        String(r.category).toLowerCase() === String(cfg.category).toLowerCase() &&
        String(r.note || '').toLowerCase() === String(cfg.note || '').toLowerCase()
    );
    const todayIso = getLocalIsoDateString(new Date());
    const baseDate = cfg.baseDate || todayIso;

    if (dup) {
        dup.mode = cfg.mode || dup.mode || 'shortcut';
        dup.frequency = cfg.frequency || dup.frequency || 'monthly';
        dup.walletId = cfg.walletId || dup.walletId;
        dup.active = true;
        if (dup.mode === 'auto' && (!dup.nextRunDate || dup.nextRunDate <= baseDate)) {
            dup.nextRunDate = computeNextRecurringDate(baseDate, dup.frequency);
        }
        renderRecurringHabits();
        return dup;
    }

    const rule = {
        id: 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        title,
        type: cfg.type || 'expense',
        amount: Number(cfg.amount) || 0,
        category: cfg.category || 'Makan & Minum',
        note: (cfg.note || '').trim(),
        walletId: cfg.walletId || (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default'),
        mode: cfg.mode || 'shortcut',
        frequency: cfg.frequency || 'monthly',
        baseDate,
        nextRunDate: (cfg.mode === 'auto') ? computeNextRecurringDate(baseDate, cfg.frequency || 'monthly') : null,
        lastRunDate: baseDate,
        active: true,
        usageCount: 1
    };
    state.recurringRules.unshift(rule);
    renderRecurringHabits();
    return rule;
}
window.registerRecurringHabitRule = registerRecurringHabitRule;

window.saveTxAsRecurringHabit = function (txId) {
    const tx = (state.transactions || []).find(t => t.id === txId);
    if (!tx) return;
    registerRecurringHabitRule({
        type: tx.type,
        amount: tx.amount,
        category: tx.category,
        note: tx.note || tx.category,
        walletId: tx.walletId,
        mode: 'shortcut',
        frequency: 'daily',
        baseDate: tx.date || getLocalIsoDateString(new Date())
    });
    saveData(`"${tx.note || tx.category}" disimpan ke Catat Cepat Kebiasaan!`, 'success');
};

window.toggleTxRecurringBox = function (forceState = null) {
    const chk = document.getElementById('tx-recurring-enabled');
    const sw = document.getElementById('tx-recurring-switch');
    const opts = document.getElementById('tx-recurring-options');
    if (!chk) return;
    chk.checked = (forceState !== null) ? Boolean(forceState) : !chk.checked;
    if (sw) sw.classList.toggle('active', chk.checked);
    if (opts) opts.style.display = chk.checked ? 'block' : 'none';
    onTxRecurringModeChange();
    if (forceState === null && typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.onTxRecurringModeChange = function () {
    const modeEl = document.getElementById('tx-recurring-mode');
    const freqEl = document.getElementById('tx-recurring-freq');
    if (modeEl && freqEl) {
        freqEl.style.display = modeEl.value === 'auto' ? 'block' : 'none';
    }
};

function resetTxRecurringToggle(enable = false) {
    const chk = document.getElementById('tx-recurring-enabled');
    const sw = document.getElementById('tx-recurring-switch');
    const opts = document.getElementById('tx-recurring-options');
    const modeEl = document.getElementById('tx-recurring-mode');
    const freqEl = document.getElementById('tx-recurring-freq');
    if (chk) chk.checked = !!enable;
    if (sw) sw.classList.toggle('active', !!enable);
    if (opts) opts.style.display = enable ? 'block' : 'none';
    if (modeEl) modeEl.value = 'shortcut';
    if (freqEl) freqEl.style.display = 'none';
}
window.resetTxRecurringToggle = resetTxRecurringToggle;

function renderTxRecurringPresets() {
    const wrap = document.getElementById('tx-recurring-presets-wrap');
    const box = document.getElementById('tx-recurring-presets');
    if (!wrap || !box) return;
    const activeRules = (state.recurringRules || []).filter(r => r.active !== false);
    if (activeRules.length === 0) {
        wrap.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    wrap.style.display = 'block';
    box.innerHTML = activeRules.slice(0, 10).map(r => `
        <button type="button" class="tx-rec-preset-pill" onclick="applyRecurringPresetToModal('${escapeJsAttrArg(r.id)}')">
            ${escapeHTML(r.title || r.category)} · ${formatCurrency(r.amount)}
        </button>
    `).join('');
}
window.renderTxRecurringPresets = renderTxRecurringPresets;

window.applyRecurringPresetToModal = function (ruleId) {
    const rule = (state.recurringRules || []).find(r => r.id === ruleId);
    if (!rule) return;
    const incEl = document.getElementById('type-income');
    const expEl = document.getElementById('type-expense');
    if (rule.type === 'income' && incEl) incEl.checked = true;
    else if (expEl) expEl.checked = true;
    updateCategoryChips(rule.type);

    const amtEl = document.getElementById('amount');
    const catEl = document.getElementById('category');
    const noteEl = document.getElementById('tx-note');
    const walletEl = document.getElementById('tx-wallet');
    if (amtEl) amtEl.value = formatNumberWithDots(rule.amount || 0);
    if (catEl) catEl.value = rule.category || '';
    if (noteEl) noteEl.value = rule.note || '';
    if (walletEl && rule.walletId) walletEl.value = rule.walletId;
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function renderRecurringHabits() {
    const strip = document.getElementById('dashboard-habits-strip');
    if (!strip) return;
    const activeRules = (state.recurringRules || []).filter(r => r.active !== false);
    if (activeRules.length === 0) {
        strip.innerHTML = `
            <button type="button" class="habit-add-empty-pill" onclick="openTransactionModalForType('expense', null, true)">
                <span class="material-symbols-outlined" style="font-size:16px;">add_circle</span>
                <span>Simpan Kebiasaan Beli (Kopi, Makan, Bensin) → 1-Ketuk</span>
            </button>
        `;
        return;
    }

    strip.innerHTML = activeRules.slice(0, 12).map(r => `
        <button type="button" class="habit-quick-pill ${r.type === 'income' ? 'is-income' : ''}" onclick="quickRecordRecurring('${escapeJsAttrArg(r.id)}')">
            <span class="habit-icon-dot">
                <span class="material-symbols-outlined">${getHabitIcon(r.category, r.type)}</span>
            </span>
            <span class="habit-meta">
                <span class="habit-title">${escapeHTML(r.title || r.category)}</span>
                <span class="habit-amt tabular-nums">${r.type === 'income' ? '+' : '-'}${formatCurrency(r.amount)}</span>
            </span>
        </button>
    `).join('');
}
window.renderRecurringHabits = renderRecurringHabits;

window.quickRecordRecurring = function (ruleId) {
    const rule = (state.recurringRules || []).find(r => r.id === ruleId);
    if (!rule) return;

    const walletId = rule.walletId || (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default');
    const amt = Number(rule.amount) || 0;
    if (rule.type === 'expense') {
        const currentBal = getWalletBalance(walletId).balance;
        if (amt > currentBal) {
            const targetWallet = (state.wallets || []).find(w => w.id === walletId) || { name: 'Dompet' };
            showToast(`Saldo "${targetWallet.name}" tidak cukup (${formatCurrency(currentBal)})`, 'danger');
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
            return;
        }
    }

    const todayIso = getLocalIsoDateString(new Date());
    const recTx = {
        id: String(Date.now()),
        type: rule.type || 'expense',
        amount: amt,
        category: rule.category || 'Pengeluaran',
        note: rule.note || rule.title || '',
        date: todayIso,
        walletId,
        recurringRuleId: rule.id,
        createdAt: new Date().toISOString()
    };
    state.transactions.push(recTx);
    rule.usageCount = (Number(rule.usageCount) || 0) + 1;
    rule.lastRunDate = todayIso;
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationSuccess();
    saveData(`⚡ ${rule.title || rule.category} (${formatCurrency(amt)}) dicatat!`, 'success');
    if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(recTx);
};

function renderRecurringManagerList() {
    const listEl = document.getElementById('recurring-list');
    if (!listEl) return;
    const rules = state.recurringRules || [];
    if (rules.length === 0) {
        listEl.innerHTML = emptyState('repeat', 'Belum ada kebiasaan berulang', 'Aktifkan switch "Simpan sebagai Kebiasaan Berulang" saat mencatat transaksi agar bisa diinput dengan 1 ketukan.');
        return;
    }

    listEl.innerHTML = rules.map(r => {
        const modeDesc = r.mode === 'auto'
            ? `${t('rec_mode_auto')} (${r.frequency || 'monthly'})`
            : t('rec_mode_shortcut');
        return `
            <div class="recurring-rule-card">
                <div class="recurring-rule-info">
                    <div class="recurring-rule-title">${escapeHTML(r.title || r.category)} · ${formatCurrency(r.amount)}</div>
                    <div class="recurring-rule-sub">${escapeHTML(r.category)} · ${escapeHTML(modeDesc)}${r.active === false ? ' · Dijeda' : ''}</div>
                </div>
                <div style="display:flex; gap:6px; align-items:center;">
                    <button type="button" class="cal-pay-mini-btn ${r.active === false ? 'is-paid' : ''}" onclick="toggleRecurringRuleActive('${escapeJsAttrArg(r.id)}')">
                        ${r.active === false ? 'Aktifkan' : 'Aktif'}
                    </button>
                    <button type="button" class="tx-delete-btn" onclick="deleteRecurringRule('${escapeJsAttrArg(r.id)}')" aria-label="Hapus kebiasaan">
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}
window.renderRecurringManagerList = renderRecurringManagerList;

window.openRecurringManagerModal = function () {
    renderRecurringManagerList();
    openModal('recurring-modal');
};

window.toggleRecurringRuleActive = function (ruleId) {
    const rule = (state.recurringRules || []).find(r => r.id === ruleId);
    if (!rule) return;
    rule.active = rule.active === false ? true : false;
    saveData(rule.active ? 'Kebiasaan diaktifkan!' : 'Kebiasaan dijeda.', 'info');
    renderRecurringManagerList();
    renderRecurringHabits();
};

window.deleteRecurringRule = async function (ruleId) {
    const rule = (state.recurringRules || []).find(r => r.id === ruleId);
    if (!rule) return;
    const ok = await showAppConfirm({
        title: 'Hapus Kebiasaan Berulang',
        message: `Hapus "${rule.title || rule.category}" dari daftar kebiasaan berulang?`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    state.recurringRules = state.recurringRules.filter(r => r.id !== ruleId);
    saveData('Kebiasaan berulang dihapus.', 'info');
    renderRecurringManagerList();
    renderRecurringHabits();
};

function processDueRecurringTransactions(silent = true) {
    if (!Array.isArray(state.recurringRules) || state.recurringRules.length === 0) return 0;
    const todayIso = getLocalIsoDateString(new Date());
    let postedCount = 0;

    state.recurringRules.forEach(rule => {
        if (!rule.active || rule.mode !== 'auto' || !rule.nextRunDate) return;
        let guard = 0;
        while (rule.nextRunDate <= todayIso && guard < 12) {
            guard++;
            const runDate = rule.nextRunDate;
            const alreadyExists = (state.transactions || []).some(
                tx => tx.recurringRuleId === rule.id && tx.date === runDate
            );
            if (!alreadyExists) {
                state.transactions.push({
                    id: `${Date.now()}_${guard}_${Math.floor(Math.random() * 999)}`,
                    type: rule.type || 'expense',
                    amount: Number(rule.amount) || 0,
                    category: rule.category || 'Pengeluaran',
                    note: rule.note || rule.title || '',
                    date: runDate,
                    walletId: rule.walletId || (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default'),
                    recurringRuleId: rule.id,
                    source: 'recurring',
                    createdAt: new Date().toISOString()
                });
                postedCount++;
            }
            rule.lastRunDate = runDate;
            rule.nextRunDate = computeNextRecurringDate(runDate, rule.frequency || 'monthly');
        }
    });

    if (postedCount > 0) {
        try {
            localStorage.setItem('cashflow_transactions', JSON.stringify(state.transactions));
            localStorage.setItem('cashflow_recurring', JSON.stringify(state.recurringRules));
        } catch (e) { }
        if (!silent) {
            showToast(`${postedCount} transaksi rutin otomatis dicatat!`, 'success');
        }
    }
    return postedCount;
}
window.processDueRecurringTransactions = processDueRecurringTransactions;

// ==========================================================================
// PHASE 7: KALKULATOR PENGELUARAN & SIKLUS KEBUTUHAN (#view-expense-calculator)
// ==========================================================================
const EXPENSE_CYCLE_UNIT_DAYS = {
    days: 1,
    weeks: 7,
    months: 30,
    years: 365
};

const EXPENSE_CYCLE_UNIT_LABELS = {
    days: 'Hari',
    weeks: 'Minggu',
    months: 'Bulan',
    years: 'Tahun'
};

const EXPENSE_CYCLE_PRESETS = {
    galon: { name: 'Air Galon', amount: 20000, duration: 5, unit: 'days' },
    gas: { name: 'Gas Elpiji 3kg', amount: 22000, duration: 14, unit: 'days' },
    fuel: { name: 'Bensin / BBM', amount: 50000, duration: 4, unit: 'days' },
    meal: { name: 'Makan Harian', amount: 45000, duration: 1, unit: 'days' },
    data: { name: 'Kuota Internet', amount: 100000, duration: 30, unit: 'days' },
    coffee: { name: 'Kopi / Minuman', amount: 22000, duration: 2, unit: 'days' },
    toiletries: { name: 'Sabun & Kebutuhan Mandi', amount: 85000, duration: 30, unit: 'days' }
};

function getExpenseCycleDays(duration, unit = 'days') {
    const safeDur = Math.max(1, parseFloat(duration) || 1);
    const mult = EXPENSE_CYCLE_UNIT_DAYS[unit] || 1;
    return Math.max(1, safeDur * mult);
}

function calculateExpenseCycleItem(rawItem = {}) {
    const amount = Math.max(0, Number(rawItem.amount) || 0);
    const duration = Math.max(1, parseFloat(rawItem.duration) || 1);
    const unit = EXPENSE_CYCLE_UNIT_DAYS[rawItem.unit] ? rawItem.unit : 'days';
    const cycleDays = getExpenseCycleDays(duration, unit);
    const dailyCost = amount / cycleDays;
    const weeklyCost = dailyCost * 7;
    const monthlyCost = dailyCost * 30;
    const yearlyCost = dailyCost * 365;
    const monthlyFreq = 30 / cycleDays;

    return {
        id: rawItem.id || '',
        name: rawItem.name || '',
        amount,
        duration,
        unit,
        active: rawItem.active !== false,
        cycleDays,
        dailyCost,
        weeklyCost,
        monthlyCost,
        yearlyCost,
        monthlyFreq
    };
}
window.calculateExpenseCycleItem = calculateExpenseCycleItem;

function calculateExpenseCyclesSummary(items = state.expenseCycles) {
    const list = Array.isArray(items) ? items : [];
    const enriched = list.map(item => calculateExpenseCycleItem(item));
    const activeItems = enriched.filter(i => i.active);
    const totalDaily = activeItems.reduce((s, i) => s + i.dailyCost, 0);
    const totalWeekly = totalDaily * 7;
    const totalMonthly = totalDaily * 30;
    const totalYearly = totalDaily * 365;

    const withShares = enriched.map(i => ({
        ...i,
        sharePct: i.active && totalMonthly > 0 ? Math.round((i.monthlyCost / totalMonthly) * 100) : 0
    }));

    return {
        activeCount: activeItems.length,
        totalCount: enriched.length,
        totalDaily,
        totalWeekly,
        totalMonthly,
        totalYearly,
        items: withShares
    };
}
window.calculateExpenseCyclesSummary = calculateExpenseCyclesSummary;

function formatFreqLabel(freq) {
    if (!isFinite(freq) || freq <= 0) return '0×';
    return (Math.abs(freq - Math.round(freq)) < 0.05 ? String(Math.round(freq)) : freq.toFixed(1).replace('.', ',')) + '×';
}

window.onExpenseCycleDraftInput = function () {
    const amountEl = document.getElementById('ec-item-amount');
    const durationEl = document.getElementById('ec-item-duration');
    const unitEl = document.getElementById('ec-item-unit');

    const amount = amountEl ? parseFormattedInput(amountEl.value) : 0;
    const duration = durationEl ? Math.max(1, parseInt(durationEl.value, 10) || 1) : 1;
    const unit = unitEl ? unitEl.value : 'days';

    const calc = calculateExpenseCycleItem({ amount, duration, unit });
    const dailyEl = document.getElementById('ec-draft-daily');
    const freqEl = document.getElementById('ec-draft-freq');
    const monthlyEl = document.getElementById('ec-draft-monthly');

    if (dailyEl) dailyEl.textContent = formatCurrency(Math.round(calc.dailyCost));
    if (freqEl) freqEl.textContent = formatFreqLabel(calc.monthlyFreq);
    if (monthlyEl) monthlyEl.textContent = formatCurrency(Math.round(calc.monthlyCost));
};

window.applyExpenseCyclePreset = function (key) {
    const preset = EXPENSE_CYCLE_PRESETS[key];
    if (!preset) return;
    const editEl = document.getElementById('ec-edit-id');
    const nameEl = document.getElementById('ec-item-name');
    const amountEl = document.getElementById('ec-item-amount');
    const durationEl = document.getElementById('ec-item-duration');
    const unitEl = document.getElementById('ec-item-unit');
    const cancelBtn = document.getElementById('ec-cancel-edit-btn');
    const btnText = document.getElementById('ec-submit-btn-text');

    if (editEl) editEl.value = '';
    if (nameEl) nameEl.value = preset.name;
    if (amountEl) amountEl.value = formatNumberWithDots(preset.amount);
    if (durationEl) durationEl.value = String(preset.duration);
    if (unitEl) unitEl.value = preset.unit;
    if (cancelBtn) cancelBtn.style.display = 'none';
    if (btnText) btnText.textContent = t('ec_btn_add') || 'Tambah ke Hitungan Bulanan';

    onExpenseCycleDraftInput();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.clearExpenseCycleForm = function () {
    const form = document.getElementById('expense-cycle-form');
    if (form) form.reset();
    const editEl = document.getElementById('ec-edit-id');
    const durEl = document.getElementById('ec-item-duration');
    const unitEl = document.getElementById('ec-item-unit');
    const cancelBtn = document.getElementById('ec-cancel-edit-btn');
    const btnText = document.getElementById('ec-submit-btn-text');

    if (editEl) editEl.value = '';
    if (durEl) durEl.value = '5';
    if (unitEl) unitEl.value = 'days';
    if (cancelBtn) cancelBtn.style.display = 'none';
    if (btnText) btnText.textContent = t('ec_btn_add') || 'Tambah ke Hitungan Bulanan';
    onExpenseCycleDraftInput();
};

window.submitExpenseCycleForm = function (e) {
    if (e) e.preventDefault();
    const editId = document.getElementById('ec-edit-id')?.value || '';
    const name = document.getElementById('ec-item-name')?.value.trim() || '';
    const amount = parseFormattedInput(document.getElementById('ec-item-amount')?.value || '0');
    const duration = Math.max(1, parseInt(document.getElementById('ec-item-duration')?.value || '1', 10) || 1);
    const unit = document.getElementById('ec-item-unit')?.value || 'days';

    if (!name || amount <= 0) {
        showToast('Masukkan nama kebutuhan dan nominal yang valid.', 'warning');
        return;
    }

    if (!Array.isArray(state.expenseCycles)) state.expenseCycles = [];

    if (editId) {
        const existing = state.expenseCycles.find(c => String(c.id) === String(editId));
        if (existing) {
            existing.name = name;
            existing.amount = amount;
            existing.duration = duration;
            existing.unit = EXPENSE_CYCLE_UNIT_DAYS[unit] ? unit : 'days';
            saveData(`"${name}" diperbarui!`, 'success', true);
        }
    } else {
        state.expenseCycles.push({
            id: 'ec_' + Date.now() + '_' + Math.floor(Math.random() * 999),
            name,
            amount,
            duration,
            unit: EXPENSE_CYCLE_UNIT_DAYS[unit] ? unit : 'days',
            active: true
        });
        saveData(`"${name}" ditambahkan ke hitungan bulanan!`, 'success', true);
    }

    clearExpenseCycleForm();
    renderExpenseCalculator();
};

window.toggleExpenseCycleItem = function (id) {
    const item = (state.expenseCycles || []).find(c => String(c.id) === String(id));
    if (!item) return;
    item.active = item.active === false ? true : false;
    saveData(null, 'info');
    renderExpenseCalculator();
};

window.editExpenseCycleItem = function (id) {
    const item = (state.expenseCycles || []).find(c => String(c.id) === String(id));
    if (!item) return;
    const editEl = document.getElementById('ec-edit-id');
    const nameEl = document.getElementById('ec-item-name');
    const amountEl = document.getElementById('ec-item-amount');
    const durationEl = document.getElementById('ec-item-duration');
    const unitEl = document.getElementById('ec-item-unit');
    const cancelBtn = document.getElementById('ec-cancel-edit-btn');
    const btnText = document.getElementById('ec-submit-btn-text');

    if (editEl) editEl.value = item.id;
    if (nameEl) nameEl.value = item.name;
    if (amountEl) amountEl.value = formatNumberWithDots(item.amount);
    if (durationEl) durationEl.value = String(item.duration || 1);
    if (unitEl) unitEl.value = item.unit || 'days';
    if (cancelBtn) cancelBtn.style.display = 'inline-flex';
    if (btnText) btnText.textContent = t('ec_btn_update') || 'Simpan Perubahan Item';

    onExpenseCycleDraftInput();
    if (typeof window.scrollTo === 'function') window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteExpenseCycleItem = async function (id) {
    const item = (state.expenseCycles || []).find(c => String(c.id) === String(id));
    if (!item) return;
    const ok = await showAppConfirm({
        title: 'Hapus Item Pengeluaran',
        message: `Hapus "${item.name}" dari kalkulator bulanan?`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    state.expenseCycles = (state.expenseCycles || []).filter(c => String(c.id) !== String(id));
    saveData(`"${item.name}" dihapus.`, 'info', true);
    renderExpenseCalculator();
};

window.importBillsToExpenseCycles = function () {
    const bills = Array.isArray(state.bills) ? state.bills : [];
    if (bills.length === 0) {
        showToast('Belum ada data tagihan bulanan untuk ditarik.', 'info');
        return;
    }
    if (!Array.isArray(state.expenseCycles)) state.expenseCycles = [];
    const existingNames = new Set(state.expenseCycles.map(c => String(c.name || '').trim().toLowerCase()));
    let added = 0;

    bills.forEach(b => {
        const billName = String(b.name || 'Tagihan').trim();
        const billAmt = Number(b.amount) || 0;
        if (billAmt <= 0 || existingNames.has(billName.toLowerCase())) return;
        state.expenseCycles.push({
            id: 'ec_bill_' + (b.id || Date.now() + '_' + added),
            name: billName,
            amount: billAmt,
            duration: 1,
            unit: 'months',
            active: true
        });
        existingNames.add(billName.toLowerCase());
        added++;
    });

    if (added > 0) {
        saveData(`${added} tagihan rutin ditambahkan sebagai siklus bulanan!`, 'success', true);
        renderExpenseCalculator();
    } else {
        showToast('Seluruh tagihan rutin sudah masuk dalam daftar.', 'info');
    }
};

function renderExpenseCalculator() {
    const summary = calculateExpenseCyclesSummary(state.expenseCycles);
    const totalMonthlyEl = document.getElementById('ec-total-monthly');
    const avgDailyEl = document.getElementById('ec-avg-daily');
    const activeCountEl = document.getElementById('ec-active-count');
    const totalWeeklyEl = document.getElementById('ec-total-weekly');
    const totalYearlyEl = document.getElementById('ec-total-yearly');
    const listEl = document.getElementById('ec-items-list');

    if (totalMonthlyEl) totalMonthlyEl.textContent = formatCurrency(Math.round(summary.totalMonthly));
    if (avgDailyEl) avgDailyEl.textContent = formatCurrency(Math.round(summary.totalDaily)) + '/hr';
    if (activeCountEl) activeCountEl.textContent = `${summary.activeCount} item aktif`;
    if (totalWeeklyEl) totalWeeklyEl.textContent = formatCurrency(Math.round(summary.totalWeekly));
    if (totalYearlyEl) totalYearlyEl.textContent = formatCurrency(Math.round(summary.totalYearly));

    if (listEl) {
        if (summary.items.length === 0) {
            listEl.innerHTML = emptyState('calculate', 'Belum ada item siklus pengeluaran', 'Pilih preset cepat (seperti Galon 5 hari) atau isi form di atas untuk menghitung biaya harian & bulanan Anda.');
        } else {
            listEl.innerHTML = summary.items.map(item => {
                const unitLabel = EXPENSE_CYCLE_UNIT_LABELS[item.unit] || 'Hari';
                const freqText = formatFreqLabel(item.monthlyFreq);
                return `
                <div class="ec-item-card ${item.active ? '' : 'is-paused'}">
                    <div class="ec-item-top">
                        <div class="ec-item-left">
                            <input type="checkbox" class="ec-item-toggle" ${item.active ? 'checked' : ''} onchange="toggleExpenseCycleItem('${escapeHTML(item.id)}')" aria-label="Aktifkan ${escapeHTML(item.name)}">
                            <div class="ec-item-info">
                                <div class="ec-item-name">${escapeHTML(item.name)}</div>
                                <div class="ec-item-rule">${formatCurrency(item.amount)} · habis ${item.duration} ${unitLabel} (${freqText}/bln)</div>
                            </div>
                        </div>
                        <div class="ec-item-right">
                            <div class="ec-item-monthly">${formatCurrency(Math.round(item.monthlyCost))}/bln</div>
                            <div class="ec-item-daily">${formatCurrency(Math.round(item.dailyCost))}/hari</div>
                        </div>
                    </div>
                    <div class="ec-item-bottom">
                        <div class="ec-item-share-wrap">
                            <div class="ec-item-prog-track"><div class="ec-item-prog-fill" style="width:${item.sharePct}%;"></div></div>
                            <span class="ec-item-share-pct">${item.active ? `${item.sharePct}% dari total` : 'Dijeda'}</span>
                        </div>
                        <div class="ec-item-actions">
                            <button type="button" class="icon-btn" onclick="editExpenseCycleItem('${escapeJsAttrArg(item.id)}')" aria-label="Edit item" title="Edit">
                                <span class="material-symbols-outlined">edit</span>
                            </button>
                            <button type="button" class="icon-btn" onclick="deleteExpenseCycleItem('${escapeJsAttrArg(item.id)}')" aria-label="Hapus item" title="Hapus">
                                <span class="material-symbols-outlined">delete</span>
                            </button>
                        </div>
                    </div>
                </div>`;
            }).join('');
        }
    }

    onExpenseCycleDraftInput();
}
window.renderExpenseCalculator = renderExpenseCalculator;

