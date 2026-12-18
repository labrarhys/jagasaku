const WALLET_TYPE_META = {
    cash: { key: 'cash', label: 'Tunai', shortBadge: 'TUNAI', cardSubLabel: 'Dompet Tunai', icon: 'wallet', suggestedName: 'Tunai' },
    bank: { key: 'bank', label: 'Rekening Bank', shortBadge: 'BANK', cardSubLabel: 'Rekening Bank', icon: 'account_balance', suggestedName: 'Rekening Bank' },
    ewallet: { key: 'ewallet', label: 'E-Wallet', shortBadge: 'E-WALLET', cardSubLabel: 'Akun E-Wallet', icon: 'smartphone', suggestedName: 'E-Wallet' },
    savings: { key: 'savings', label: 'Tabungan', shortBadge: 'TABUNGAN', cardSubLabel: 'Rekening Tabungan', icon: 'savings', suggestedName: 'Tabungan' }
};
window.WALLET_TYPE_META = WALLET_TYPE_META;

function resolveWalletType(wallet) {
    if (wallet && wallet.walletType && WALLET_TYPE_META[wallet.walletType]) {
        return wallet.walletType;
    }
    const icon = String(wallet?.icon || '').toLowerCase();
    const name = String(wallet?.name || '').toLowerCase();
    if (icon === 'account_balance' || icon === 'credit_card' || /\b(bank|bca|mandiri|bri|bni|seabank|jago|cimb|bsi|permata|danamon|blu|rekening)\b/.test(name)) {
        return 'bank';
    }
    if (icon === 'smartphone' || /\b(e-?wallet|ewallet|gopay|ovo|dana|shopeepay|linkaja|qris|sakuku)\b/.test(name)) {
        return 'ewallet';
    }
    if (icon === 'savings' || /\b(tabungan|simpanan|deposito|celengan)\b/.test(name)) {
        return 'savings';
    }
    return 'cash';
}
window.resolveWalletType = resolveWalletType;

function getWalletTypeMeta(walletOrType) {
    const key = typeof walletOrType === 'string'
        ? (WALLET_TYPE_META[walletOrType] ? walletOrType : 'cash')
        : resolveWalletType(walletOrType);
    return WALLET_TYPE_META[key] || WALLET_TYPE_META.cash;
}
window.getWalletTypeMeta = getWalletTypeMeta;

// --- State Management ---
const DEFAULT_WALLET = { id: 'w_default', name: 'Dompet Utama', icon: 'wallet', color: '#6366F1', walletType: 'cash', isDefault: true };

function safeParseStorage(key, fallback, expectArray = false) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        if (expectArray) {
            return Array.isArray(parsed) ? parsed : fallback;
        }
        return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (err) {
        console.warn('Recovering corrupt storage key:', key, err);
        return fallback;
    }
}

const parsedWallets = safeParseStorage('cashflow_wallets', [{ ...DEFAULT_WALLET }], true);

let state = {
    transactions: safeParseStorage('cashflow_transactions', [], true),
    bills: safeParseStorage('cashflow_bills', [], true),
    assets: safeParseStorage('cashflow_assets', [], true),
    challenges: safeParseStorage('cashflow_challenges', [
        { id: 'c1', title: 'Puasa Jajan 7 Hari', desc: 'Selesaikan tantangan selama 7 hari berturut-turut.', target: 7, current: 0, status: 'active' },
        { id: 'c2', title: 'Nabung Rp10.000/Hari', desc: 'Konsisten menabung setiap hari selama 30 hari.', target: 30, current: 0, status: 'active' },
        { id: 'c3', title: 'Bulan Bebas Utang', desc: 'Tidak ada penambahan tagihan baru tertunggak.', target: 30, current: 0, status: 'active' }
    ], true),
    wallets: parsedWallets.length > 0 ? parsedWallets : [{ ...DEFAULT_WALLET }],
    profile: safeParseStorage('cashflow_profile', { name: 'Pengguna', avatar: '', occupation: 'employee', paydayDate: 1, savingsTargetPct: 20 }, false),
    shoppingList: safeParseStorage('cashflow_shopping', [], true),
    priceComparisons: safeParseStorage('cashflow_price_comparisons', [], true),
    debts: safeParseStorage('cashflow_debts', [], true),
    lifeEvents: safeParseStorage('cashflow_life_events', [], true),
    recurringRules: safeParseStorage('cashflow_recurring', [], true),
    expenseCycles: safeParseStorage('cashflow_expense_cycles', [], true),
    budgets: safeParseStorage('cashflow_budgets', [], true),
    financialFreedom: safeParseStorage('cashflow_financial_freedom', {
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
    }, false),
    theme: localStorage.getItem('cashflow_theme') || 'system',
    settings: safeParseStorage('cashflow_settings', {
        currency: 'IDR',
        language: 'id',
        chips: {
            expense: ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan', 'Hiburan'],
            income: ['Gaji', 'Bonus', 'Hasil Usaha', 'Hadiah'],
            bills: ['Listrik', 'Air', 'Internet', 'Cicilan Motor', 'BPJS', 'Netflix'],
            assets: ['Tabungan BCA', 'Tabungan Mandiri', 'Emas', 'Saham', 'Reksa Dana']
        },
        txReminders: {
            enabled: false,
            times: ['20:00'],
            days: [1, 2, 3, 4, 5, 6, 7],
            focusType: 'both',
            customTitle: 'Waktunya Catat Keuangan!',
            customMessage: 'Yuk luangkan 10 detik untuk mencatat pemasukan & pengeluaran hari ini di JagaSaku.'
        }
    }, false)
};
window.state = state;

// --- Data Migration & Type Normalization (Zero Corruption Safety) ---
function normalizeAndMigrateState() {
    const defaultId = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default';
    let changed = false;

    // Normalisasi Transaksi
    if (Array.isArray(state.transactions)) {
        state.transactions.forEach(tx => {
            if (!tx.walletId) {
                tx.walletId = defaultId;
                changed = true;
            }
            if (typeof tx.amount !== 'number' || isNaN(tx.amount)) {
                tx.amount = parseFloat(tx.amount) || 0;
                changed = true;
            }
        });
    }

    // Normalisasi Tagihan Bulanan & Siklus Reset Bulanan
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    if (Array.isArray(state.bills)) {
        state.bills.forEach(b => {
            if (typeof b.amount !== 'number' || isNaN(b.amount)) {
                b.amount = parseFloat(b.amount) || 0;
                changed = true;
            }
            const parsedDue = parseInt(b.dueDate, 10);
            if (isNaN(parsedDue) || parsedDue < 1 || parsedDue > 31) {
                b.dueDate = 1;
                changed = true;
            } else if (b.dueDate !== parsedDue) {
                b.dueDate = parsedDue;
                changed = true;
            }
            // Reset tagihan yang dibayar di bulan lampau agar kembali aktif di siklus bulan baru
            if (b.paid && b.paidMonth && b.paidMonth !== currentMonthKey) {
                b.paid = false;
                b.notified = false;
                b.paidMonth = null;
                changed = true;
            }
        });
    }

    // Normalisasi Aset
    if (Array.isArray(state.assets)) {
        state.assets.forEach(a => {
            if (typeof a.value !== 'number' || isNaN(a.value)) {
                a.value = parseFloat(a.value) || 0;
                changed = true;
            }
        });
    }

    // Normalisasi Shopping List
    if (Array.isArray(state.shoppingList)) {
        state.shoppingList.forEach(s => {
            if (typeof s.estimatedPrice !== 'number' || isNaN(s.estimatedPrice)) {
                s.estimatedPrice = parseFloat(s.estimatedPrice) || 0;
                changed = true;
            }
        });
    }

    // Normalisasi Hutang & Piutang
    if (Array.isArray(state.debts)) {
        state.debts.forEach(d => {
            if (typeof d.amount !== 'number' || isNaN(d.amount)) {
                d.amount = parseFloat(d.amount) || 0;
                changed = true;
            }
            if (typeof d.paidAmount !== 'number' || isNaN(d.paidAmount)) {
                d.paidAmount = parseFloat(d.paidAmount) || 0;
                changed = true;
            }
            if (!Array.isArray(d.payments)) {
                d.payments = [];
                changed = true;
            }
        });
    }

    // Normalisasi Life Events & Financial Freedom Plan
    if (!Array.isArray(state.lifeEvents)) {
        state.lifeEvents = [];
        changed = true;
    } else {
        state.lifeEvents.forEach(ev => {
            if (typeof ev.targetAmount !== 'number' || isNaN(ev.targetAmount)) {
                ev.targetAmount = parseFloat(ev.targetAmount) || 0;
                changed = true;
            }
            if (typeof ev.savedAmount !== 'number' || isNaN(ev.savedAmount)) {
                ev.savedAmount = parseFloat(ev.savedAmount) || 0;
                changed = true;
            }
        });
    }
    if (!state.financialFreedom || typeof state.financialFreedom !== 'object') {
        state.financialFreedom = {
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
        changed = true;
    }

    // Normalisasi Kebiasaan Berulang
    if (!Array.isArray(state.recurringRules)) {
        state.recurringRules = [];
        changed = true;
    } else {
        state.recurringRules.forEach(r => {
            if (typeof r.amount !== 'number' || isNaN(r.amount)) {
                r.amount = parseFloat(r.amount) || 0;
                changed = true;
            }
            if (!r.walletId) {
                r.walletId = defaultId;
                changed = true;
            }
        });
    }

    // Normalisasi Anggaran Kategori Bulanan
    if (!Array.isArray(state.budgets)) {
        state.budgets = [];
        changed = true;
    } else {
        state.budgets = state.budgets
            .filter(b => b && typeof b === 'object' && String(b.category || '').trim())
            .map((b, idx) => {
                const amt = (typeof b.limitAmount === 'number' && !isNaN(b.limitAmount))
                    ? Math.max(0, b.limitAmount)
                    : Math.max(0, parseFloat(b.limitAmount) || 0);
                const threshold = (typeof b.alertThreshold === 'number' && !isNaN(b.alertThreshold))
                    ? Math.min(100, Math.max(10, b.alertThreshold))
                    : 80;
                if (amt !== b.limitAmount || threshold !== b.alertThreshold || !b.id) changed = true;
                return {
                    id: String(b.id || ('bdg_' + (Date.now() + idx))),
                    category: String(b.category).trim(),
                    limitAmount: amt,
                    alertThreshold: threshold,
                    alarmEnabled: b.alarmEnabled !== false,
                    notes: String(b.notes || ''),
                    createdAt: b.createdAt || new Date().toISOString(),
                    updatedAt: b.updatedAt || new Date().toISOString()
                };
            });
    }

    // Normalisasi Siklus Pengeluaran (Kalkulator Pengeluaran)
    if (!Array.isArray(state.expenseCycles)) {
        state.expenseCycles = [];
        changed = true;
    } else {
        state.expenseCycles.forEach(c => {
            if (typeof c.amount !== 'number' || isNaN(c.amount)) {
                c.amount = parseFloat(c.amount) || 0;
                changed = true;
            }
            if (typeof c.duration !== 'number' || isNaN(c.duration) || c.duration < 1) {
                c.duration = Math.max(1, parseFloat(c.duration) || 1);
                changed = true;
            }
            if (!c.unit || !['days', 'weeks', 'months', 'years'].includes(c.unit)) {
                c.unit = 'days';
                changed = true;
            }
            if (c.active === undefined) {
                c.active = true;
                changed = true;
            }
        });
    }

    // Normalisasi Profil Pengguna & Siklus Keuangan
    const ALLOWED_PRIMARY_GOALS = ['control_spending', 'emergency_fund', 'debt_free', 'grow_wealth'];
    if (!state.profile || typeof state.profile !== 'object') {
        state.profile = { name: 'Pengguna', avatar: '', paydayDate: 1, savingsTargetPct: 20, primaryGoal: 'control_spending' };
        changed = true;
    } else {
        if (!state.profile.name || typeof state.profile.name !== 'string') {
            state.profile.name = 'Pengguna';
            changed = true;
        }
        if (typeof state.profile.avatar !== 'string') {
            state.profile.avatar = '';
            changed = true;
        }
        if (!ALLOWED_PRIMARY_GOALS.includes(state.profile.primaryGoal)) {
            state.profile.primaryGoal = 'control_spending';
            changed = true;
        }
        const parsedPayday = parseInt(state.profile.paydayDate, 10);
        const clampedPayday = isNaN(parsedPayday) ? 1 : Math.min(28, Math.max(1, parsedPayday));
        if (state.profile.paydayDate !== clampedPayday) {
            state.profile.paydayDate = clampedPayday;
            changed = true;
        }
        const parsedSavings = parseInt(state.profile.savingsTargetPct, 10);
        const clampedSavings = isNaN(parsedSavings) ? 20 : Math.min(90, Math.max(0, parsedSavings));
        if (state.profile.savingsTargetPct !== clampedSavings) {
            state.profile.savingsTargetPct = clampedSavings;
            changed = true;
        }
        if ('bio' in state.profile || 'email' in state.profile || 'goal' in state.profile || 'occupation' in state.profile) {
            delete state.profile.bio;
            delete state.profile.email;
            delete state.profile.goal;
            delete state.profile.occupation;
            changed = true;
        }
    }

    // Normalisasi Dompet (pastikan walletType, icon, dan color selalu valid)
    if (!Array.isArray(state.wallets) || state.wallets.length === 0) {
        state.wallets = [{ ...DEFAULT_WALLET }];
        changed = true;
    } else {
        state.wallets.forEach(w => {
            if (!w || typeof w !== 'object') return;
            const resolvedType = resolveWalletType(w);
            if (w.walletType !== resolvedType) {
                w.walletType = resolvedType;
                changed = true;
            }
            if (!w.icon) {
                w.icon = getWalletTypeMeta(resolvedType).icon;
                changed = true;
            }
            if (!w.color) {
                w.color = '#6366F1';
                changed = true;
            }
        });
    }

    // Normalisasi Settings, Mata Uang & Bahasa
    if (!state.settings) state.settings = {};
    if (!state.settings.currency || !SUPPORTED_CURRENCIES[state.settings.currency]) {
        state.settings.currency = 'IDR';
        changed = true;
    }
    if (!state.settings.language || !SUPPORTED_LANGUAGES[state.settings.language]) {
        state.settings.language = 'id';
        changed = true;
    }
    if (state.settings.budgetAlarmEnabled === undefined) {
        state.settings.budgetAlarmEnabled = true;
        changed = true;
    }
    if (!state.settings.chips || typeof state.settings.chips !== 'object') {
        state.settings.chips = {
            expense: ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan', 'Hiburan'],
            income: ['Gaji', 'Bonus', 'Hasil Usaha', 'Hadiah'],
            bills: ['Listrik', 'Air', 'Internet', 'Cicilan Motor', 'BPJS', 'Netflix'],
            assets: ['Tabungan BCA', 'Tabungan Mandiri', 'Emas', 'Saham', 'Reksa Dana']
        };
        changed = true;
    } else if (Array.isArray(state.settings.chips.expense)) {
        const dedupedExp = [];
        const seenExp = new Set();
        let chipsModified = false;
        state.settings.chips.expense.forEach(rawCat => {
            const trimmed = String(rawCat || '').trim();
            if (!trimmed) {
                chipsModified = true;
                return;
            }
            const normalizedCat = trimmed.toLowerCase() === 'makanan' ? 'Makan & Minum' : trimmed;
            if (normalizedCat !== trimmed) chipsModified = true;
            const key = normalizedCat.toLowerCase();
            if (!seenExp.has(key)) {
                seenExp.add(key);
                dedupedExp.push(normalizedCat);
            } else {
                chipsModified = true;
            }
        });
        if (chipsModified) {
            state.settings.chips.expense = dedupedExp;
            changed = true;
        }
    }

    if (changed) {
        try {
            localStorage.setItem('cashflow_wallets', JSON.stringify(state.wallets));
            localStorage.setItem('cashflow_profile', JSON.stringify(state.profile));
            localStorage.setItem('cashflow_transactions', JSON.stringify(state.transactions));
            localStorage.setItem('cashflow_bills', JSON.stringify(state.bills));
            localStorage.setItem('cashflow_assets', JSON.stringify(state.assets));
            localStorage.setItem('cashflow_shopping', JSON.stringify(state.shoppingList));
            localStorage.setItem('cashflow_price_comparisons', JSON.stringify(state.priceComparisons || []));
            localStorage.setItem('cashflow_debts', JSON.stringify(state.debts));
            localStorage.setItem('cashflow_life_events', JSON.stringify(state.lifeEvents));
            localStorage.setItem('cashflow_recurring', JSON.stringify(state.recurringRules));
            localStorage.setItem('cashflow_expense_cycles', JSON.stringify(state.expenseCycles));
            localStorage.setItem('cashflow_budgets', JSON.stringify(state.budgets || []));
            localStorage.setItem('cashflow_financial_freedom', JSON.stringify(state.financialFreedom));
            localStorage.setItem('cashflow_settings', JSON.stringify(state.settings));
        } catch (e) {
            console.warn('Storage initial normalization write warning:', e);
        }
    }
}
normalizeAndMigrateState();
window.normalizeAndMigrateState = normalizeAndMigrateState;

/**
 * Mengidentifikasi transaksi mutasi internal antar-dompet (Transfer keluar/masuk antar dompet milik sendiri).
 * Biaya admin transfer (source === 'transfer_fee') dan transfer eksternal tidak dianggap transfer internal.
 */
function isInternalTransferTx(tx) {
    if (!tx || typeof tx !== 'object') return false;
    if (tx.source === 'transfer_fee') return false;
    return Boolean(tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId) || tx.isTransfer);
}
window.isInternalTransferTx = isInternalTransferTx;

// --- Dual-Layer Storage Engine (IndexedDB Primary + localStorage Mirror/Fallback) ---
const JagaSakuStorage = (function () {
    const DB_NAME = 'JagaSakuDB';
    const DB_VERSION = 1;
    const STORE_NAME = 'kv_store';
    const MIGRATED_FLAG = 'cashflow_idb_migrated_v1';
    const IDB_SYNC_TS_KEY = 'cashflow_idb_last_sync_ts';

    const STATE_KEY_MAP = {
        transactions: 'cashflow_transactions',
        bills: 'cashflow_bills',
        assets: 'cashflow_assets',
        challenges: 'cashflow_challenges',
        shoppingList: 'cashflow_shopping',
        priceComparisons: 'cashflow_price_comparisons',
        profile: 'cashflow_profile',
        wallets: 'cashflow_wallets',
        debts: 'cashflow_debts',
        lifeEvents: 'cashflow_life_events',
        recurringRules: 'cashflow_recurring',
        expenseCycles: 'cashflow_expense_cycles',
        budgets: 'cashflow_budgets',
        financialFreedom: 'cashflow_financial_freedom',
        settings: 'cashflow_settings'
    };

    const AUX_KEYS = [
        'cashflow_scan_history',
        'cashflow_voice_history',
        'cashflow_theme',
        'cashflow_stats',
        'cashflow_currency_rates',
        'cashflow_currency_updated',
        'cashflow_onboarded',
        'cashflow_auto_backup_enabled',
        'cashflow_auto_backup_last_ts',
        'cashflow_auto_backup_status',
        'cashflow_auto_backup_snapshot',
        'cashflow_balance_visible',
        'cashflow_active_wallet'
    ];

    let _dbPromise = null;
    let _hydrated = false;
    let _hydrationPromise = null;
    let _mutatedBeforeHydrate = false;

    function isSupported() {
        return typeof indexedDB !== 'undefined' && indexedDB !== null;
    }

    function openDB() {
        if (!isSupported()) return Promise.resolve(null);
        if (_dbPromise) return _dbPromise;
        _dbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open(DB_NAME, DB_VERSION);
                req.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        db.createObjectStore(STORE_NAME);
                    }
                };
                req.onsuccess = () => {
                    const db = req.result;
                    db.onversionchange = () => {
                        try { db.close(); } catch (e) {}
                        _dbPromise = null;
                    };
                    resolve(db);
                };
                req.onerror = () => {
                    console.warn('JagaSakuStorage openDB warning:', req.error);
                    _dbPromise = null;
                    resolve(null);
                };
                req.onblocked = () => {
                    resolve(null);
                };
            } catch (err) {
                console.warn('JagaSakuStorage openDB exception:', err);
                _dbPromise = null;
                resolve(null);
            }
        });
        return _dbPromise;
    }

    function safeLocalStorageSet(key, valStr) {
        try {
            localStorage.setItem(key, valStr);
            return true;
        } catch (err) {
            return false;
        }
    }

    async function setItems(kvMap) {
        if (!kvMap || typeof kvMap !== 'object') return false;
        const db = await openDB();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const keys = Object.keys(kvMap);
                for (let i = 0; i < keys.length; i++) {
                    const k = keys[i];
                    if (kvMap[k] !== undefined) {
                        store.put(kvMap[k], k);
                    }
                }
                const syncTs = Date.now();
                store.put(syncTs, IDB_SYNC_TS_KEY);
                tx.oncomplete = () => {
                    safeLocalStorageSet(IDB_SYNC_TS_KEY, String(syncTs));
                    resolve(true);
                };
                tx.onerror = () => resolve(false);
                tx.onabort = () => resolve(false);
            } catch (err) {
                console.warn('JagaSakuStorage setItems error:', err);
                resolve(false);
            }
        });
    }

    async function setItem(key, value) {
        return setItems({ [key]: value });
    }

    async function getItem(key) {
        const db = await openDB();
        if (!db) return undefined;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const req = store.get(key);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(undefined);
            } catch (err) {
                resolve(undefined);
            }
        });
    }

    async function getAllItems() {
        const db = await openDB();
        if (!db) return {};
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const result = {};
                const req = store.openCursor();
                req.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (cursor) {
                        result[String(cursor.key)] = cursor.value;
                        cursor.continue();
                    } else {
                        resolve(result);
                    }
                };
                req.onerror = () => resolve({});
            } catch (err) {
                resolve({});
            }
        });
    }

    async function clearAll() {
        const db = await openDB();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.clear();
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            } catch (err) {
                resolve(false);
            }
        });
    }

    function buildFullLocalSnapshot() {
        const snapshot = {};
        Object.keys(STATE_KEY_MAP).forEach(prop => {
            snapshot[STATE_KEY_MAP[prop]] = JSON.stringify(state[prop]);
        });
        AUX_KEYS.forEach(k => {
            const raw = localStorage.getItem(k);
            if (raw !== null) snapshot[k] = raw;
        });
        return snapshot;
    }

    function applyStateFromStorageMap(idbMap) {
        let applied = false;
        Object.keys(STATE_KEY_MAP).forEach(prop => {
            const key = STATE_KEY_MAP[prop];
            if (!Object.prototype.hasOwnProperty.call(idbMap, key)) return;
            const rawVal = idbMap[key];
            try {
                const parsed = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal;
                if (parsed !== null && parsed !== undefined) {
                    state[prop] = parsed;
                    safeLocalStorageSet(key, typeof rawVal === 'string' ? rawVal : JSON.stringify(parsed));
                    applied = true;
                }
            } catch (e) {}
        });
        AUX_KEYS.forEach(k => {
            if (!Object.prototype.hasOwnProperty.call(idbMap, k)) return;
            const rawVal = idbMap[k];
            const strVal = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
            if (localStorage.getItem(k) === null && strVal !== undefined && strVal !== null) {
                safeLocalStorageSet(k, strVal);
            }
        });
        return applied;
    }

    async function hydrateFromIndexedDB(force = false) {
        if (_hydrationPromise && !force) return _hydrationPromise;
        _hydrationPromise = (async () => {
            if (!isSupported()) {
                _hydrated = true;
                return { supported: false, source: 'localStorage', migrated: false };
            }
            const idbMap = await getAllItems();
            const idbKeys = Object.keys(idbMap).filter(k => k !== IDB_SYNC_TS_KEY);

            if (idbKeys.length === 0) {
                // Migrasi satu kali localStorage -> IndexedDB saat pertama kali IDB kosong
                const snap = buildFullLocalSnapshot();
                await setItems(snap);
                safeLocalStorageSet(MIGRATED_FLAG, '1');
                _hydrated = true;
                return { supported: true, source: 'localStorage', migrated: true, keysCount: Object.keys(snap).length };
            }

            const idbTs = Number(idbMap[IDB_SYNC_TS_KEY]) || 0;
            const lsTs = Number(localStorage.getItem(IDB_SYNC_TS_KEY)) || 0;
            const lsEmpty = localStorage.getItem('cashflow_transactions') === null && localStorage.getItem('cashflow_wallets') === null;

            let appliedFromIdb = false;
            if (!_mutatedBeforeHydrate && (lsEmpty || idbTs > lsTs)) {
                appliedFromIdb = applyStateFromStorageMap(idbMap);
                if (appliedFromIdb) {
                    if (typeof normalizeAndMigrateState === 'function') normalizeAndMigrateState();
                    safeLocalStorageSet(MIGRATED_FLAG, '1');
                    safeLocalStorageSet(IDB_SYNC_TS_KEY, String(idbTs || Date.now()));
                    if (typeof renderAll === 'function') {
                        try { renderAll(); } catch (e) {}
                    }
                }
            } else if (!localStorage.getItem(MIGRATED_FLAG)) {
                safeLocalStorageSet(MIGRATED_FLAG, '1');
            }

            _hydrated = true;
            return { supported: true, source: appliedFromIdb ? 'indexeddb' : 'localStorage', migrated: false, appliedFromIdb };
        })();
        return _hydrationPromise;
    }

    function markUserMutation() {
        if (!_hydrated) _mutatedBeforeHydrate = true;
    }

    return {
        DB_NAME,
        DB_VERSION,
        STORE_NAME,
        STATE_KEY_MAP,
        AUX_KEYS,
        isSupported,
        openDB,
        setItem,
        setItems,
        getItem,
        getAllItems,
        clearAll,
        buildFullLocalSnapshot,
        hydrateFromIndexedDB,
        markUserMutation,
        safeLocalStorageSet
    };
})();
window.JagaSakuStorage = JagaSakuStorage;

// ============================================================
// CURRENCY INPUT NUMBER-DOT FORMATTER & PARSER
// ============================================================
function formatNumberWithDots(val) {
    if (val === null || val === undefined || val === '') return '';
    const cleanStr = String(val).replace(/\D/g, '');
    if (!cleanStr) return '';
    return cleanStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
window.formatNumberWithDots = formatNumberWithDots;

function formatInputCurrency(el) {
    if (!el) return;
    const start = el.selectionStart;
    const prevLen = el.value.length;
    const formatted = formatNumberWithDots(el.value);
    el.value = formatted;
    const newLen = formatted.length;
    const diff = newLen - prevLen;
    if (start !== null) {
        try {
            const nextPos = Math.max(0, start + diff);
            el.setSelectionRange(nextPos, nextPos);
        } catch (e) {
            // Abaikan jika tipe input tidak support selection range
        }
    }
}
window.formatInputCurrency = formatInputCurrency;

function parseFormattedInput(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (!val) return 0;
    const clean = String(val).replace(/\./g, '').trim();
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
}
window.parseFormattedInput = parseFormattedInput;

// ============================================================
// PRIMARY FINANCIAL FOCUS PLAYBOOKS (Onboarding, Profile, Dashboard & Health)
// ============================================================
const PRIMARY_GOAL_PLAYBOOKS = {
    control_spending: {
        key: 'control_spending',
        icon: '🧾',
        shortLabel: 'Kontrol Belanja',
        badge: 'Ilmu Arus Kas',
        title: 'Kendalikan Arus Kas (Cash Flow) Harian',
        strategy: 'Kunci utamanya menjaga arus kas tetap positif: uang masuk lebih besar dari uang keluar dengan menekan bocoran kecil yang sering tak terasa.',
        recommendedPct: 20,
        tips: [
            {
                term: 'Fixed vs Variable Cost (Biaya Tetap vs Variabel)',
                text: 'Pisahkan tagihan wajib seperti listrik/cicilan (biaya tetap) dari jajan & hiburan (biaya variabel). Bagian variabel inilah yang paling aman dikurangi lebih dulu.'
            },
            {
                term: 'Impulse Buying (Belanja Impulsif)',
                text: 'Pakai aturan jeda 48 jam sebelum membeli barang yang hanya bersifat keinginan. Jeda singkat ini memberi waktu logika menimbang manfaat aslinya.'
            },
            {
                term: 'Lifestyle Creep (Inflasi Gaya Hidup)',
                text: 'Saat penghasilan naik, tahan agar standar pengeluaran tidak langsung ikut melonjak. Selisih kenaikan itu adalah sumber kekayaan masa depan.'
            }
        ]
    },
    emergency_fund: {
        key: 'emergency_fund',
        icon: '🛡️',
        shortLabel: 'Dana Darurat',
        badge: 'Ilmu Ketahanan',
        title: 'Bangun Dana Darurat (Emergency Fund)',
        strategy: 'Dana darurat adalah perisai keuangan 3–6 bulan biaya hidup agar Anda tidak panik atau berhutang berbunga tinggi saat terjadi kondisi mendadak.',
        recommendedPct: 30,
        tips: [
            {
                term: 'Monthly Burn Rate (Laju Biaya Hidup Bulanan)',
                text: 'Hitung rata-rata pengeluaran wajib per bulan (makan, tempat tinggal, tagihan). Kalikan 3 hingga 6 kali itulah target ideal dana darurat Anda.'
            },
            {
                term: 'Pay Yourself First (Sisihkan di Awal)',
                text: 'Begitu pemasukan diterima, sisihkan langsung target tabungan di awal bulan sebelum dipakai belanja — jangan menunggu uang sisa.'
            },
            {
                term: 'Liquid Assets (Aset Likuid / Mudah Cair)',
                text: 'Simpan dana darurat di instrumen yang mudah ditarik cepat tanpa rugi nilai (seperti tabungan terpisah atau reksadana pasar uang), bukan di properti.'
            }
        ]
    },
    debt_free: {
        key: 'debt_free',
        icon: '💳',
        shortLabel: 'Kelola Hutang & Tagihan',
        badge: 'Ilmu Kewajiban',
        title: 'Kendalikan Rasio Cicilan & Kewajiban',
        strategy: 'Fokus menjaga total cicilan tetap ringan agar arus kas bersih tidak habis hanya untuk membayar bunga dan denda.',
        recommendedPct: 20,
        tips: [
            {
                term: 'Debt-to-Income Ratio (Rasio Beban Cicilan)',
                text: 'Batas sehat ekonomi: total seluruh cicilan & tagihan rutin sebaiknya di bawah 30% penghasilan agar kebutuhan pokok & tabungan tak terganggu.'
            },
            {
                term: 'Metode Avalanche vs Snowball',
                text: 'Avalanche melunasi hutang berbunga paling tinggi dulu agar lebih hemat total biaya; Snowball melunasi saldo terkecil dulu agar mental cepat lega.'
            },
            {
                term: 'Compounding Debt (Efek Bunga Berbunga Utang)',
                text: 'Tagihan konsumtif yang menunggak memicu bunga majemuk yang makin berat. Bayar penuh tepat waktu dan hindari menambah cicilan baru.'
            }
        ]
    },
    grow_wealth: {
        key: 'grow_wealth',
        icon: '📈',
        shortLabel: 'Kembangkan Aset',
        badge: 'Ilmu Kekayaan',
        title: 'Tumbuhkan Kekayaan Bersih (Net Worth)',
        strategy: 'Alihkan surplus tabungan rutin menjadi aset produktif agar nilainya tumbuh melampaui inflasi jangka panjang.',
        recommendedPct: 30,
        tips: [
            {
                term: 'Dollar-Cost Averaging (DCA — Beli Bertahap)',
                text: 'Alih-alih menebak waktu terbaik pasar, investasikan nominal yang sama secara rutin tiap bulan agar harga beli rata-rata tetap aman.'
            },
            {
                term: 'Diversifikasi Portofolio & Likuiditas',
                text: 'Jangan taruh semua dana di satu jenis aset. Seimbangkan aset bertumbuh jangka panjang (saham, emas) dengan aset likuid sebagai cadangan cepat.'
            },
            {
                term: 'Compounding Return (Imbal Hasil Majemuk)',
                text: 'Hasil keuntungan investasi yang dibiarkan berputar kembali akan menghasilkan keuntungan baru di tahun-tahun berikutnya secara eksponensial.'
            }
        ]
    }
};
window.PRIMARY_GOAL_PLAYBOOKS = PRIMARY_GOAL_PLAYBOOKS;

function formatPlaybookMoney(amount) {
    const val = Math.round(Number(amount) || 0);
    if (typeof formatBalanceDisplay === 'function') {
        const isNeg = val < 0 && (typeof balanceVisible === 'undefined' || balanceVisible);
        return isNeg ? ('-' + formatBalanceDisplay(Math.abs(val))) : formatBalanceDisplay(val);
    }
    if (typeof formatCurrency === 'function') return formatCurrency(val);
    return 'Rp ' + val.toLocaleString('id-ID');
}

function getPrimaryGoalPlaybook(goalKey) {
    const key = PRIMARY_GOAL_PLAYBOOKS[goalKey] ? goalKey : (state?.profile?.primaryGoal || 'control_spending');
    const base = PRIMARY_GOAL_PLAYBOOKS[key] || PRIMARY_GOAL_PLAYBOOKS.control_spending;
    const snap = (typeof computeFinancialHealthSnapshot === 'function')
        ? computeFinancialHealthSnapshot(typeof activeHealthPeriodMode !== 'undefined' ? activeHealthPeriodMode : 'smart')
        : null;

    const assets = Array.isArray(state?.assets) ? state.assets : [];
    const totalAssets = assets.reduce((s, a) => s + (Number(a?.value) || 0), 0);
    let liquidAssets = 0;
    assets.forEach(a => {
        const isLiq = typeof isLiquidHealthAsset === 'function' ? isLiquidHealthAsset(a) : true;
        if (isLiq) liquidAssets += (Number(a?.value) || 0);
    });
    const liquidPct = totalAssets > 0 ? Math.round((liquidAssets / totalAssets) * 100) : 0;

    const debts = Array.isArray(state?.debts) ? state.debts : [];
    const totalPayable = debts
        .filter(d => d && d.type === 'payable' && d.status !== 'paid')
        .reduce((s, d) => s + Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0)), 0);
    const unpaidBills = (Array.isArray(state?.bills) ? state.bills : []).filter(b => b && !b.paid).length;
    const budgetsCount = Array.isArray(state?.budgets) ? state.budgets.length : 0;

    let liveStatus = '';
    if (key === 'control_spending') {
        if (snap && snap.overBudgetCategories && snap.overBudgetCategories.length > 0) {
            liveStatus = `Perhatian: ${snap.overBudgetCategories.length} kategori melebihi anggaran (${snap.overBudgetCategories.slice(0, 2).join(', ')}).`;
        } else if (budgetsCount > 0 && snap) {
            liveStatus = `${budgetsCount} anggaran aktif · Kepatuhan ${snap.budgetCompliancePct}% bulan ini.`;
        } else if (snap && snap.effectiveExpense > 0) {
            liveStatus = `Pengeluaran terpantau ${formatPlaybookMoney(snap.effectiveExpense)}/bln · Pasang batas kategori agar makin terkontrol.`;
        } else {
            liveStatus = 'Belum ada Anggaran Bulanan aktif — mulai tetapkan batas untuk 3 pos harian.';
        }
    } else if (key === 'emergency_fund') {
        const liqMo = snap && snap.rasioLikuiditas !== null ? snap.rasioLikuiditas : null;
        const reserve = snap ? snap.totalLiquidReserve : liquidAssets;
        const burn = snap ? snap.monthlyBurnRaw : 0;
        if (liqMo !== null && liqMo >= 6) {
            liveStatus = `Dana darurat sangat aman (${liqMo.toFixed(1)} bln) sebesar ${formatPlaybookMoney(reserve)}.`;
        } else if (liqMo !== null && burn > 0) {
            const need = Math.max(0, (burn * 6) - reserve);
            liveStatus = `Cakupan ${liqMo.toFixed(1)} / 6 bln (${formatPlaybookMoney(reserve)} likuid · kurang ${formatPlaybookMoney(need)}).`;
        } else if (reserve > 0) {
            liveStatus = `Cadangan likuid saat ini ${formatPlaybookMoney(reserve)} · Catat belanja bulanan untuk hitung bulan aman.`;
        } else {
            liveStatus = 'Target awal: kumpulkan penyangga 3× biaya hidup di Dompet & Aset Likuid.';
        }
    } else if (key === 'debt_free') {
        const debtPct = snap ? snap.rasioBebanTagihan : 0;
        if (totalPayable <= 0 && unpaidBills === 0) {
            liveStatus = 'Tidak ada hutang atau tagihan menunggak saat ini — pertahankan kas bebas beban.';
        } else {
            liveStatus = `${unpaidBills} tagihan belum dibayar · Sisa hutang ${formatPlaybookMoney(totalPayable)}${debtPct > 0 ? ` (${debtPct.toFixed(0)}% pemasukan)` : ''}.`;
        }
    } else {
        if (assets.length > 0) {
            liveStatus = `Portofolio saat ini: ${formatPlaybookMoney(totalAssets)} (${liquidPct}% Likuid · ${100 - liquidPct}% Non-Likuid).`;
        } else {
            liveStatus = 'Mulai catat tabungan investasi, emas, reksadana, atau properti di Aset & Portofolio.';
        }
    }

    return {
        ...base,
        liveStatus,
        savingsTargetPct: Math.min(50, Math.max(10, parseInt(state?.profile?.savingsTargetPct, 10) || base.recommendedPct))
    };
}
window.getPrimaryGoalPlaybook = getPrimaryGoalPlaybook;

function renderPrimaryGoalPlaybookHTML(goalKey, opts = {}) {
    const mode = opts.mode || 'profile';
    const pb = getPrimaryGoalPlaybook(goalKey);
    const esc = typeof escapeHTML === 'function'
        ? escapeHTML
        : (s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
    const tipsHtml = pb.tips.map((tip, i) => `
        <li class="pg-tip-item">
            <span class="pg-tip-num">${i + 1}</span>
            <div class="pg-tip-body">
                <strong class="pg-tip-term">${esc(tip.term)}</strong>
                <span>${esc(tip.text)}</span>
            </div>
        </li>
    `).join('');

    if (mode === 'onboarding') {
        return `
            <div class="pg-playbook-head">
                <span class="pg-playbook-badge">${pb.icon} ${esc(pb.badge)}</span>
                <span class="pg-playbook-rec">Saran tabung ${pb.recommendedPct}%/bln</span>
            </div>
            <div class="pg-playbook-title">${esc(pb.title)}</div>
            <p class="pg-playbook-desc">${esc(pb.strategy)}</p>
            <ul class="pg-playbook-tips">${tipsHtml}</ul>
        `;
    }

    return `
        <div class="pg-playbook-head">
            <span class="pg-playbook-badge">${pb.icon} Panduan: ${esc(pb.shortLabel)}</span>
            <span class="pg-playbook-rec">${esc(pb.badge)}</span>
        </div>
        <div class="pg-playbook-title">${esc(pb.title)}</div>
        <p class="pg-playbook-desc">${esc(pb.strategy)}</p>
        <div class="pg-live-metric">${esc(pb.liveStatus)}</div>
        <ul class="pg-playbook-tips">${tipsHtml}</ul>
    `;
}
window.renderPrimaryGoalPlaybookHTML = renderPrimaryGoalPlaybookHTML;

// --- DOM Elements ---
const mainContent = document.getElementById('main-content');
const navItems = document.querySelectorAll('.nav-item');
const themeToggleBtn = document.getElementById('theme-toggle');
const themeIcon = document.getElementById('theme-icon');
const themeColorMeta = document.getElementById('theme-color-meta');

// --- Chart Instances ---
let trendBarChart = null;
let healthGaugeChart = null;

// --- Aurora UX State ---
let balanceVisible = localStorage.getItem('cashflow_balance_visible') !== 'false';

