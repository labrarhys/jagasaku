// ============================================================
// AURORA UX UTILITIES
// ============================================================

/**
 * Escape HTML to prevent XSS and formatting crashes
 */
function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
window.escapeHTML = escapeHTML;

function sanitizeHexColor(color, fallback = '#5889FA') {
    const safeFallback = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(fallback || '').trim())
        ? String(fallback).trim()
        : '#5889FA';
    if (typeof color !== 'string') return safeFallback;
    const trimmed = color.trim();
    if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) {
        return trimmed;
    }
    return safeFallback;
}
window.sanitizeHexColor = sanitizeHexColor;

function escapeJsAttrArg(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/\\/g, '\\u005c')
        .replace(/'/g, '\\u0027')
        .replace(/"/g, '\\u0022')
        .replace(/`/g, '\\u0060')
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\//g, '\\u002f')
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}
window.escapeJsAttrArg = escapeJsAttrArg;

/**
 * Executive Sidebar Handlers - Top-level global exposure
 */
function openSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.add('active');
    if (overlay) overlay.classList.add('active');
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}
window.openSidebar = openSidebar;

function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('active');
    if (overlay) overlay.classList.remove('active');
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}
window.closeSidebar = closeSidebar;

function openSettingsModal() {
    closeSidebar();
    if (typeof app !== 'undefined' && typeof app.switchTab === 'function') {
        app.switchTab('settings');
    }
}
window.openSettingsModal = openSettingsModal;

/**
 * Show a toast notification with aurora styling
 * @param {string} message
 * @param {'success'|'error'|'info'|'warning'} type
 */
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
        success: 'check_circle',
        error: 'error',
        info: 'info',
        warning: 'warning'
    };

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `<span class="material-symbols-outlined">${icons[type] || 'notifications'}</span>${message}`;
    container.appendChild(toast);

    // Auto dismiss after 3s
    setTimeout(() => {
        toast.classList.add('dismissing');
        toast.addEventListener('animationend', () => toast.remove(), { once: true });
    }, 3000);
}

/**
 * Add ripple effect to a button element
 * @param {HTMLElement} btn
 * @param {MouseEvent|TouchEvent} e
 */
function addRipple(btn, e) {
    const ripple = document.createElement('span');
    ripple.className = 'ripple-effect';
    const rect = btn.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const size = Math.max(rect.width, rect.height);
    ripple.style.cssText = `
        width: ${size}px;
        height: ${size}px;
        left: ${clientX - rect.left - size / 2}px;
        top: ${clientY - rect.top - size / 2}px;
    `;
    btn.style.position = 'relative';
    btn.style.overflow = 'hidden';
    btn.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
}

/**
 * Apply stagger animation to a list of elements (Optimized for 120 FPS zero-lag)
 * @param {HTMLElement} container
 */
function applyStagger(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    const items = container.querySelectorAll('.transaction-item, .bill-item, .asset-item, .wealth-asset-card, .goal-item, .challenge-item, .shopping-item');
    const limit = Math.min(items.length, 8);
    for (let i = 0; i < limit; i++) {
        const item = items[i];
        if (!item.classList.contains('stagger-item')) {
            item.classList.add('stagger-item');
            item.style.animationDelay = `${i * 30}ms`;
        }
    }
}

/**
 * Update header greeting based on time of day
 */
function updateGreeting() {
    const hour = new Date().getHours();
    const greetEl = document.getElementById('greeting-time-text');
    if (!greetEl) return;
    if (hour >= 5 && hour < 12) greetEl.textContent = t('greeting_morning');
    else if (hour >= 12 && hour < 15) greetEl.textContent = t('greeting_afternoon');
    else if (hour >= 15 && hour < 19) greetEl.textContent = t('greeting_evening');
    else greetEl.textContent = t('greeting_night');
}

/**
 * Global Balance Privacy Formatter
 */
function formatBalanceDisplay(amount) {
    if (!balanceVisible) return '••••••••';
    return formatCurrency(amount);
}
window.formatBalanceDisplay = formatBalanceDisplay;

/**
 * Toggle balance number visibility across all screens
 */
function toggleBalanceVisibility() {
    balanceVisible = !balanceVisible;
    try {
        localStorage.setItem('cashflow_balance_visible', balanceVisible ? 'true' : 'false');
    } catch (e) { }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();

    const eyeIcon = document.getElementById('balance-eye-icon');
    if (eyeIcon) {
        eyeIcon.textContent = balanceVisible ? 'visibility' : 'visibility_off';
    }

    renderDashboard();
    renderWalletsPage();
    if (typeof filterTransactions === 'function') filterTransactions();

    const assetTotalEl = document.getElementById('total-asset-value');
    if (assetTotalEl) {
        if (!balanceVisible) {
            assetTotalEl.textContent = '••••••••';
        } else if (typeof renderAssets === 'function') {
            renderAssets();
        }
    }

    if (typeof renderSettingsView === 'function') {
        renderSettingsView();
    }
}
window.toggleBalanceVisibility = toggleBalanceVisibility;

/**
 * Direct 1-Tap Transaction Modal Trigger & Overlay Performance Sync
 */
function scheduleLightHaptic() {
    if (typeof NativeHaptics === 'undefined') return;
    setTimeout(() => {
        try { NativeHaptics.impactLight(); } catch (e) { }
    }, 0);
}

function syncOverlayPerfState() {
    if (typeof document === 'undefined') return;
    const track = document.getElementById('dashboard-motivation-track');
    if (!track || !track.classList || typeof track.classList.toggle !== 'function') return;
    const hasModal = typeof document.querySelector === 'function' ? !!document.querySelector('.modal.active') : false;
    const dockEl = document.getElementById('fab-quick-dock');
    const hasDock = Boolean(dockEl && dockEl.classList && typeof dockEl.classList.contains === 'function' && dockEl.classList.contains('active'));
    track.classList.toggle('is-paused', !!(hasModal || hasDock));
}

function openFabQuickDock() {
    const dock = document.getElementById('fab-quick-dock');
    const backdrop = document.getElementById('fab-dock-backdrop');
    const fab = document.getElementById('fab-add-transaction');
    if (!dock) {
        openTransactionModalForType('expense');
        return;
    }
    dock.classList.add('active');
    if (typeof dock.setAttribute === 'function') dock.setAttribute('aria-hidden', 'false');
    if (backdrop) backdrop.classList.add('active');
    if (fab) {
        fab.classList.add('is-open');
        if (typeof fab.setAttribute === 'function') fab.setAttribute('aria-expanded', 'true');
    }
    syncOverlayPerfState();
    scheduleLightHaptic();
}
window.openFabQuickDock = openFabQuickDock;

function closeFabQuickDock() {
    const dock = document.getElementById('fab-quick-dock');
    const backdrop = document.getElementById('fab-dock-backdrop');
    const fab = document.getElementById('fab-add-transaction');
    if (dock) {
        dock.classList.remove('active');
        if (typeof dock.setAttribute === 'function') dock.setAttribute('aria-hidden', 'true');
    }
    if (backdrop) backdrop.classList.remove('active');
    if (fab) {
        fab.classList.remove('is-open');
        if (typeof fab.setAttribute === 'function') fab.setAttribute('aria-expanded', 'false');
    }
    syncOverlayPerfState();
}
window.closeFabQuickDock = closeFabQuickDock;

function runFabQuickAction(action) {
    closeFabQuickDock();
    if (action === 'income') {
        openTransactionModalForType('income');
    } else if (action === 'expense') {
        openTransactionModalForType('expense');
    }
}
window.runFabQuickAction = runFabQuickAction;

function toggleFab(e) {
    if (e && typeof e.stopPropagation === 'function') {
        e.stopPropagation();
    }
    const dock = document.getElementById('fab-quick-dock');
    if (dock && dock.classList && typeof dock.classList.contains === 'function' && dock.classList.contains('active')) {
        closeFabQuickDock();
        scheduleLightHaptic();
    } else {
        openFabQuickDock();
    }
}
window.toggleFab = toggleFab;

/**
 * Open transaction modal preset to a given type (Tambah Baru)
 * @param {'income'|'expense'} type
 */
function openTransactionModalForType(type, presetDate = null, preEnableRecurring = false) {
    const amtEl = document.getElementById('amount');
    if (amtEl) amtEl.value = '';

    const editIdInput = document.getElementById('tx-edit-id');
    if (editIdInput) editIdInput.value = '';

    const catEl = document.getElementById('category');
    if (catEl) catEl.value = '';

    const titleEl = document.getElementById('transaction-modal-title');
    if (titleEl) titleEl.textContent = t('modal_add_tx');

    const submitText = document.getElementById('tx-submit-text');
    if (submitText) submitText.textContent = t('btn_save_tx');

    const dateEl = document.getElementById('date');
    if (dateEl) {
        if (typeof presetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(presetDate)) {
            dateEl.value = presetDate;
        } else {
            const now = new Date();
            dateEl.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        }
    }

    const incEl = document.getElementById('type-income');
    const expEl = document.getElementById('type-expense');
    if (type === 'income' && incEl) {
        incEl.checked = true;
    } else if (expEl) {
        expEl.checked = true;
    }

    const noteEl = document.getElementById('tx-note');
    if (noteEl) noteEl.value = '';

    if (typeof resetTxRecurringToggle === 'function') resetTxRecurringToggle(!!preEnableRecurring);
    if (typeof renderTxRecurringPresets === 'function') renderTxRecurringPresets();

    updateCategoryChips(type);

    const defaultWalletId = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id;
    const walletSelect = document.getElementById('tx-wallet');
    if (walletSelect && defaultWalletId) walletSelect.value = defaultWalletId;

    openModal('transaction-modal');
}
window.openTransactionModalForType = openTransactionModalForType;

/**
 * Buka modal untuk mengedit transaksi yang sudah ada
 * @param {string} id
 */
window.editTx = function (id) {
    const tx = state.transactions.find(t => t.id === id);
    if (!tx) return;

    if (tx.transferPairId || tx.isTransfer) {
        if (typeof openTransferModalForEdit === 'function') {
            openTransferModalForEdit(tx);
        } else {
            showToast('Buka menu transfer untuk mengelola transfer ini.', 'info');
        }
        return;
    }

    const editIdInput = document.getElementById('tx-edit-id');
    if (editIdInput) editIdInput.value = tx.id;

    const titleEl = document.getElementById('transaction-modal-title');
    if (titleEl) titleEl.textContent = t('modal_edit_tx');

    const submitText = document.getElementById('tx-submit-text');
    if (submitText) submitText.textContent = t('btn_save_changes');

    if (tx.type === 'income') {
        document.getElementById('type-income').checked = true;
    } else {
        document.getElementById('type-expense').checked = true;
    }
    updateCategoryChips(tx.type);

    document.getElementById('amount').value = formatNumberWithDots(tx.amount);
    document.getElementById('category').value = tx.category;
    document.getElementById('date').value = tx.date;
    const noteEl = document.getElementById('tx-note');
    if (noteEl) noteEl.value = tx.note || '';

    const walletSelect = document.getElementById('tx-wallet');
    if (walletSelect) {
        walletSelect.value = tx.walletId || (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id);
    }

    openModal('transaction-modal');
};

/**
 * Buka modal untuk mengedit tagihan
 * @param {string} id
 */
window.editBill = function (id) {
    const bill = state.bills.find(b => b.id === id);
    if (!bill) return;

    document.getElementById('bill-edit-id').value = bill.id;
    document.getElementById('bill-modal-title').textContent = 'Edit Tagihan';
    const submitText = document.getElementById('bill-submit-text');
    if (submitText) submitText.textContent = 'Simpan Perubahan';

    document.getElementById('bill-name').value = bill.name;
    document.getElementById('bill-amount').value = formatNumberWithDots(bill.amount);
    document.getElementById('bill-due-date').value = bill.dueDate;

    openModal('bill-modal');
};

/**
 * Buka modal untuk mengedit aset
 * @param {string} id
 */
window.editAsset = function (id) {
    const asset = state.assets.find(a => a.id === id);
    if (!asset) return;

    document.getElementById('asset-edit-id').value = asset.id;
    document.getElementById('asset-modal-title').textContent = 'Edit Aset';
    const submitText = document.getElementById('asset-submit-text');
    if (submitText) submitText.textContent = 'Simpan Perubahan';

    document.getElementById('asset-name').value = asset.name;
    document.getElementById('asset-value').value = formatNumberWithDots(asset.value);

    const catEl = document.getElementById('asset-category');
    if (catEl) {
        const resolved = (typeof resolveAssetCategory === 'function') ? resolveAssetCategory(asset) : (asset.category || 'Tabungan');
        catEl.value = resolved === 'Saham & RD' ? 'Saham & RD' : resolved;
    }

    const notesEl = document.getElementById('asset-notes');
    if (notesEl) notesEl.value = asset.notes || '';

    if (typeof setAssetModalLiquidity === 'function' && typeof resolveAssetLiquidity === 'function') {
        setAssetModalLiquidity(resolveAssetLiquidity(asset), true);
    }

    openModal('asset-modal');
};

// =====================================================================
//  CAPACITOR NATIVE ANDROID INTEGRATION (Tahap 4)
// =====================================================================

let currentActiveTab = 'dashboard';

/**
 * Native Haptic Feedback Manager (Android Vibration & Browser Fallback)
 */
const NativeHaptics = {
    isAvailable: () => {
        return !!(window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('Haptics'));
    },
    impactLight: async () => {
        try {
            if (NativeHaptics.isAvailable()) {
                await window.Capacitor.Plugins.Haptics.impact({ style: 'LIGHT' });
            } else if (navigator.vibrate) {
                navigator.vibrate(12);
            }
        } catch (e) { }
    },
    impactMedium: async () => {
        try {
            if (NativeHaptics.isAvailable()) {
                await window.Capacitor.Plugins.Haptics.impact({ style: 'MEDIUM' });
            } else if (navigator.vibrate) {
                navigator.vibrate(25);
            }
        } catch (e) { }
    },
    success: async () => {
        try {
            if (NativeHaptics.isAvailable()) {
                await window.Capacitor.Plugins.Haptics.notification({ type: 'SUCCESS' });
            } else if (navigator.vibrate) {
                navigator.vibrate([15, 60, 25]);
            }
        } catch (e) { }
    },
    warning: async () => {
        try {
            if (NativeHaptics.isAvailable()) {
                await window.Capacitor.Plugins.Haptics.notification({ type: 'WARNING' });
            } else if (navigator.vibrate) {
                navigator.vibrate([30, 80, 30]);
            }
        } catch (e) { }
    },
    selection: async () => {
        try {
            if (NativeHaptics.isAvailable()) {
                await window.Capacitor.Plugins.Haptics.selectionStart();
            } else if (navigator.vibrate) {
                navigator.vibrate(8);
            }
        } catch (e) { }
    },
    notificationSuccess: async () => {
        return NativeHaptics.success();
    },
    notificationError: async () => {
        try {
            if (NativeHaptics.isAvailable()) {
                await window.Capacitor.Plugins.Haptics.notification({ type: 'ERROR' });
            } else if (navigator.vibrate) {
                navigator.vibrate([40, 100, 40]);
            }
        } catch (e) { }
    }
};

/**
 * Native Bridge Manager (Hardware Back Button, StatusBar, Splash Screen)
 */
const NativeBridge = {
    init: async () => {
        NativeBridge.enterSplashFullscreen();
        NativeBridge.initBackButton();
        NativeBridge.initNotificationTapListener();
        NativeBridge.initDeepLinkListener();
        // NOTE: Native splash handoff runs on double-rAF first paint; notification permissions are strictly deferred until AFTER #app-boot-splash completes!
    },

    initDeepLinkListener: () => {
        try {
            if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.consumePendingLaunchAction === 'function') {
                const pendingNativeUri = window.AndroidFileBridge.consumePendingLaunchAction();
                if (pendingNativeUri) handleDeepLinkUri(pendingNativeUri, { fromColdStart: true });
            }
            if (typeof window !== 'undefined' && window.location) {
                const rawLoc = String(window.location.search || '') + String(window.location.hash || '');
                if (rawLoc && rawLoc.includes('action=')) {
                    handleDeepLinkUri(String(window.location.href || rawLoc), { fromColdStart: true });
                }
            }
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('App') && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
                const CapApp = window.Capacitor.Plugins.App;
                if (typeof CapApp.getLaunchUrl === 'function') {
                    Promise.resolve(CapApp.getLaunchUrl()).then((res) => {
                        if (res && res.url) handleDeepLinkUri(res.url, { fromColdStart: true });
                    }).catch(() => { });
                }
                if (typeof CapApp.addListener === 'function') {
                    CapApp.addListener('appUrlOpen', (event) => {
                        if (event && event.url) handleDeepLinkUri(event.url);
                    });
                    CapApp.addListener('appStateChange', (stateInfo) => {
                        if (stateInfo && stateInfo.isActive) {
                            safeRun('onAppForegroundedOnResume', () => onAppForegrounded());
                            if (window.AndroidFileBridge && typeof window.AndroidFileBridge.consumePendingLaunchAction === 'function') {
                                const pendingUri = window.AndroidFileBridge.consumePendingLaunchAction();
                                if (pendingUri) handleDeepLinkUri(pendingUri);
                            }
                        }
                    });
                }
            }
        } catch (e) {
            console.warn('DeepLink listener init info:', e);
        }
    },

    initNotificationTapListener: () => {
        try {
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
                const { LocalNotifications } = window.Capacitor.Plugins;
                LocalNotifications.addListener('localNotificationActionPerformed', (notificationAction) => {
                    const extra = notificationAction?.notification?.extra || {};
                    if (extra.action === 'open_tx_modal') {
                        const targetType = extra.focusType === 'income' ? 'income' : 'expense';
                        setTimeout(() => {
                            if (typeof openTransactionModalForType === 'function') {
                                openTransactionModalForType(targetType);
                            }
                        }, 150);
                    } else if (extra.action === 'open_shopping') {
                        setTimeout(() => {
                            if (window.app && typeof window.app.switchTab === 'function') {
                                window.app.switchTab('shopping');
                            }
                        }, 150);
                    } else if (extra.action === 'open_budgets') {
                        setTimeout(() => {
                            if (window.app && typeof window.app.switchTab === 'function') {
                                window.app.switchTab('budgets');
                            }
                        }, 150);
                    }
                });
            }
        } catch (e) {
            console.warn('Notification tap listener error:', e);
        }
    },

    enterSplashFullscreen: async () => {
        try {
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('StatusBar')) {
                const { StatusBar } = window.Capacitor.Plugins;
                await StatusBar.setStyle({ style: 'DARK' });
            }
        } catch (e) { }
    },

    exitSplashFullscreen: async () => {
        try {
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('StatusBar')) {
                const { StatusBar } = window.Capacitor.Plugins;
                await StatusBar.setStyle({ style: 'DARK' });
            }
        } catch (e) { }
    },

    initStatusBar: async () => {
        try {
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('StatusBar')) {
                const { StatusBar } = window.Capacitor.Plugins;
                await StatusBar.setStyle({ style: 'DARK' });
            }
        } catch (e) {
            console.warn('StatusBar initialization info:', e);
        }
    },

    hideSplashScreen: async (fadeOutMs = 240) => {
        try {
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('SplashScreen')) {
                const { SplashScreen } = window.Capacitor.Plugins;
                await SplashScreen.hide({ fadeOutDuration: fadeOutMs });
            }
        } catch (e) {
            console.warn('SplashScreen hide info:', e);
        }
    },

    initBackButton: () => {
        let lastBackTap = 0;

        const handleBack = () => {
            // -2. Tutup Picker In-App (Select, Date/Month, Time) jika terbuka
            if (typeof JagaSakuPickers !== 'undefined' && JagaSakuPickers.closeAnyActive()) {
                NativeHaptics.impactLight();
                return;
            }

            // -1. Tutup Papan Ketik Angka Kustom jika sedang terbuka
            const numpadOverlay = document.getElementById('jgs-numpad-overlay');
            if (numpadOverlay && numpadOverlay.classList.contains('active') && typeof JagaSakuNumpad !== 'undefined') {
                JagaSakuNumpad.close(false);
                NativeHaptics.impactLight();
                return;
            }

            // -0.5. Tutup Floating Quick Dock (+) jika terbuka
            const fabDock = document.getElementById('fab-quick-dock');
            if (fabDock && fabDock.classList && typeof fabDock.classList.contains === 'function' && fabDock.classList.contains('active')) {
                closeFabQuickDock();
                NativeHaptics.impactLight();
                return;
            }

            // 0. Tutup Live Camera Scan jika terbuka
            const liveOverlay = document.getElementById('scan-live-camera-overlay');
            if (liveOverlay && liveOverlay.classList.contains('active')) {
                if (typeof closeLiveScanCamera === 'function') closeLiveScanCamera();
                NativeHaptics.impactLight();
                return;
            }

            // 1. Tutup modal yang sedang aktif (kecuali onboarding wajib)
            const activeModal = document.querySelector('.modal.active');
            if (activeModal) {
                if (activeModal.id === 'onboarding-modal' && typeof window.isOnboardingMandatoryActive === 'function' && window.isOnboardingMandatoryActive()) {
                    if (typeof window.handleOnboardingBackPress === 'function') {
                        window.handleOnboardingBackPress();
                    }
                    NativeHaptics.impactLight();
                    return;
                }
                closeModal(activeModal.id);
                NativeHaptics.impactLight();
                return;
            }

            // 2. Tutup sidebar jika terbuka
            const sidebar = document.getElementById('sidebar');
            if (sidebar && sidebar.classList.contains('active')) {
                sidebar.classList.remove('active');
                const overlay = document.getElementById('sidebar-overlay');
                if (overlay) overlay.classList.remove('active');
                NativeHaptics.impactLight();
                return;
            }

            // 3. Kembali ke tab Dashboard jika di tab lain
            if (currentActiveTab !== 'dashboard') {
                app.switchTab('dashboard');
                NativeHaptics.impactLight();
                return;
            }

            // 5. Double tap to exit saat di Dashboard
            const now = Date.now();
            if (now - lastBackTap < 2000) {
                if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
                    window.Capacitor.Plugins.App.exitApp();
                }
            } else {
                lastBackTap = now;
                showToast('Tekan sekali lagi untuk keluar dari aplikasi', 'info');
                NativeHaptics.impactLight();
            }
        };

        // Pasang listener tombol Back native Android via Capacitor App
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
            window.Capacitor.Plugins.App.addListener('backButton', () => {
                handleBack();
            });
        }

        // Pasang popstate fallback untuk browser / PWA
        window.addEventListener('popstate', () => {
            handleBack();
        });
    },

    requestNotificationPermissions: async () => {
        try {
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
                const { LocalNotifications } = window.Capacitor.Plugins;
                const status = await LocalNotifications.checkPermissions();
                if (status.display !== 'granted') {
                    await LocalNotifications.requestPermissions();
                }
                try {
                    await LocalNotifications.createChannel({
                        id: 'bill-reminders',
                        name: 'Pengingat Tagihan Bulanan',
                        description: 'Notifikasi pengingat jatuh tempo tagihan JagaSaku',
                        importance: 4,
                        visibility: 1,
                        vibration: true,
                        sound: 'default'
                    });
                    await LocalNotifications.createChannel({
                        id: 'tx-input-reminders',
                        name: 'Pengingat Catat Transaksi',
                        description: 'Notifikasi jadwal harian pencatatan pemasukan & pengeluaran JagaSaku',
                        importance: 4,
                        visibility: 1,
                        vibration: true,
                        sound: 'default'
                    });
                    await LocalNotifications.createChannel({
                        id: 'shopping-reminders',
                        name: 'Pengingat Daftar Belanja',
                        description: 'Notifikasi pengingat tanggal beli pada Daftar Belanja JagaSaku',
                        importance: 4,
                        visibility: 1,
                        vibration: true,
                        sound: 'default'
                    });
                    await LocalNotifications.createChannel({
                        id: 'budget-alarms',
                        name: 'Alarm Batas Anggaran',
                        description: 'Alarm pengingat mendesak saat pengeluaran mendekati atau melebihi batas anggaran',
                        importance: 5,
                        visibility: 1,
                        vibration: true,
                        sound: 'default'
                    });
                } catch (chErr) { }
                if (typeof syncTxReminderNotifications === 'function') {
                    syncTxReminderNotifications();
                }
                if (typeof syncShoppingReminders === 'function') {
                    syncShoppingReminders();
                }
            }
        } catch (e) {
            console.warn('LocalNotifications setup error:', e);
        }
    }
};

// --- Widget Snapshot & Deep-Link Action Router (IMP-2026-12-WIDGET) ---
let _pendingDeepLinkAction = null;
let _deferredPostOnboardingAction = null;
let _lastHandledDeepLink = { action: '', ts: 0 };
let _lastWidgetSyncSignature = '';

function resolveLaunchActionFromUri(rawUri) {
    if (!rawUri || typeof rawUri !== 'string') return null;
    const trimmed = rawUri.trim();
    if (!trimmed) return null;

    let candidate = '';
    const queryMatch = trimmed.match(/[?&#]action=([a-z0-9_-]+)/i);
    if (queryMatch && queryMatch[1]) {
        candidate = queryMatch[1].toLowerCase();
    } else if (/^jagasaku:\/\//i.test(trimmed)) {
        const cleanPath = trimmed.replace(/^jagasaku:\/\//i, '').split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
        const parts = cleanPath.split('/').filter(Boolean);
        if (parts.length >= 2 && parts[0].toLowerCase() === 'action') {
            candidate = parts[1].toLowerCase();
        } else if (parts.length === 1) {
            candidate = parts[0].toLowerCase();
        }
    }

    if (candidate === 'add-expense' || candidate === 'expense') return 'add-expense';
    if (candidate === 'add-income' || candidate === 'income') return 'add-income';
    if (candidate === 'scan-struk' || candidate === 'scan-receipt' || candidate === 'scan') return 'scan-struk';
    if (candidate === 'health-report' || candidate === 'health') return 'health-report';
    return null;
}

function executeLaunchAction(action) {
    if (!action) return false;
    try {
        if (typeof JagaSakuNumpad !== 'undefined' && typeof JagaSakuNumpad.close === 'function') {
            JagaSakuNumpad.close(true);
        }
        if (typeof JagaSakuPickers !== 'undefined' && typeof JagaSakuPickers.closeAnyActive === 'function') {
            JagaSakuPickers.closeAnyActive();
        }
        closeFabQuickDock();
        if (typeof closeSidebar === 'function') closeSidebar();
        if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
            document.querySelectorAll('.modal.active').forEach(m => {
                if (m && m.id && m.id !== 'onboarding-modal') {
                    closeModal(m.id);
                }
            });
        }

        if (action === 'add-expense' || action === 'add-income') {
            const txType = action === 'add-income' ? 'income' : 'expense';
            if (currentActiveTab !== 'dashboard' && currentActiveTab !== 'transactions' && typeof app !== 'undefined' && typeof app.switchTab === 'function') {
                app.switchTab('dashboard');
            }
            if (typeof openTransactionModalForType === 'function') {
                openTransactionModalForType(txType);
                return true;
            }
        } else if (action === 'scan-struk') {
            if (typeof app !== 'undefined' && typeof app.switchTab === 'function') {
                app.switchTab('scan-struk');
                return true;
            }
        } else if (action === 'health-report') {
            if (typeof app !== 'undefined' && typeof app.switchTab === 'function') {
                app.switchTab('health-report');
                return true;
            }
        }
    } catch (e) {
        console.warn('Deep link execution warning:', e);
    }
    return false;
}

function handleDeepLinkUri(rawUri, opts = {}) {
    const action = resolveLaunchActionFromUri(rawUri);
    if (!action) return false;

    const now = Date.now();
    if (_lastHandledDeepLink.action === action && (now - _lastHandledDeepLink.ts) < 650) {
        return true;
    }

    if (typeof window !== 'undefined' && !window.__appBootCompleted) {
        _pendingDeepLinkAction = action;
        return true;
    }

    const onbModal = typeof document !== 'undefined' ? document.getElementById('onboarding-modal') : null;
    if ((onbModal && onbModal.classList && onbModal.classList.contains('active'))
        || (opts.fromColdStart && typeof shouldShowOnboarding === 'function' && shouldShowOnboarding())) {
        _deferredPostOnboardingAction = action;
        return true;
    }

    _lastHandledDeepLink = { action, ts: now };
    return executeLaunchAction(action);
}

window.runPostOnboardingDeepLink = function () {
    const action = _deferredPostOnboardingAction || _pendingDeepLinkAction;
    if (!action) return false;
    _deferredPostOnboardingAction = null;
    _pendingDeepLinkAction = null;
    _lastHandledDeepLink = { action, ts: Date.now() };
    setTimeout(() => executeLaunchAction(action), 120);
    return true;
};

window.onJagaSakuDeepLink = function (rawUri) {
    return handleDeepLinkUri(rawUri);
};

window.NativeHaptics = NativeHaptics;
window.NativeBridge = NativeBridge;

// --- Initialization ---
let _initialLoadDone = false;

window.__onChartJsLoaded = function () {
    try {
        const active = typeof currentActiveTab !== 'undefined' ? currentActiveTab : 'dashboard';
        if (active === 'dashboard' && typeof renderCharts === 'function') renderCharts();
        else if (active === 'analytics' && typeof renderAnalytics === 'function') renderAnalytics();
        else if (active === 'financial-freedom' && typeof renderFinancialFreedom === 'function') renderFinancialFreedom();
    } catch (err) {
        console.warn('Deferred Chart render error:', err);
    }
};

document.addEventListener('DOMContentLoaded', () => {
    window.__appBootCompleted = false;
    window.__postBootStartupRan = false;
    window.__postBootPermissionsRan = false;

    const safeRun = (label, fn) => {
        try {
            fn();
        } catch (err) {
            console.error(`Startup stage "${label}" error:`, err);
        }
    };

    const setSplashProgress = (pct, msg) => {
        const fill = document.getElementById('boot-splash-bar-fill');
        const label = document.getElementById('boot-splash-status');
        if (fill) fill.style.width = `${pct}%`;
        if (label && msg) label.textContent = msg;
    };

    window.runPostBootPermissionsFlow = async function () {
        if (!window.__appBootCompleted || window.__postBootPermissionsRan) return;
        window.__postBootPermissionsRan = true;
        try {
            await NativeBridge.requestNotificationPermissions();
        } catch (e) { }
        if (typeof requestNotificationPermission === 'function') {
            try { await requestNotificationPermission(); } catch (e) { }
        }
        if (typeof checkBillReminders === 'function') {
            safeRun('postBoot.checkBillReminders', () => checkBillReminders());
        }
        if (typeof checkShoppingReminders === 'function') {
            safeRun('postBoot.checkShoppingReminders', () => checkShoppingReminders());
        }
    };

    const onBootSplashCompleted = () => {
        if (window.__postBootStartupRan) return;
        window.__postBootStartupRan = true;
        window.__appBootCompleted = true;

        syncAndroidWidget(true);

        if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.consumePendingLaunchAction === 'function') {
            const pendingBridgeUri = window.AndroidFileBridge.consumePendingLaunchAction();
            if (pendingBridgeUri) handleDeepLinkUri(pendingBridgeUri, { fromColdStart: true });
        }

        const pendingAction = _pendingDeepLinkAction;
        _pendingDeepLinkAction = null;

        setTimeout(() => {
            const needsOnboarding = typeof shouldShowOnboarding === 'function' && shouldShowOnboarding();
            if (needsOnboarding && typeof maybeShowOnboarding === 'function') {
                if (pendingAction) _deferredPostOnboardingAction = pendingAction;
                safeRun('maybeShowOnboarding', () => maybeShowOnboarding());
                // Permission prompts defer until user finishes/skips onboarding so no dialogs collide
            } else {
                if (pendingAction) {
                    _lastHandledDeepLink = { action: pendingAction, ts: Date.now() };
                    safeRun('deepLink.launchAction', () => executeLaunchAction(pendingAction));
                }
                window.runPostBootPermissionsFlow();
            }
        }, pendingAction ? 60 : 250);
    };

    safeRun('NativeBridge.init', () => NativeBridge.init());
    safeRun('initTheme', () => initTheme());
    setSplashProgress(22, 'Membuka brankas data lokal...');
    safeRun('processDueRecurringTransactions', () => { if (typeof processDueRecurringTransactions === 'function') processDueRecurringTransactions(true); });
    safeRun('updateGreeting', () => updateGreeting());
    safeRun('renderAll', () => renderAll());

    let hydrationPromise = Promise.resolve();
    if (typeof JagaSakuStorage !== 'undefined' && typeof JagaSakuStorage.hydrateFromIndexedDB === 'function') {
        hydrationPromise = Promise.resolve(JagaSakuStorage.hydrateFromIndexedDB()).then((res) => {
            if (res && res.appliedFromIdb) {
                safeRun('processDueRecurringTransactionsAfterIDB', () => { if (typeof processDueRecurringTransactions === 'function') processDueRecurringTransactions(true); });
                safeRun('renderBudgetsAfterIDB', () => { if (typeof renderBudgets === 'function') renderBudgets(); });
            }
            safeRun('drainPendingWidgetTransactionsAfterIDB', () => drainPendingWidgetTransactions(false));
            if (typeof maybeRunDailyAutoBackup === 'function') {
                safeRun('maybeRunDailyAutoBackup', () => maybeRunDailyAutoBackup());
            }
            safeRun('syncAndroidWidgetAfterIDB', () => syncAndroidWidget(true));
        }).catch(() => {
            safeRun('drainPendingWidgetTransactionsFallback', () => drainPendingWidgetTransactions(false));
            safeRun('syncAndroidWidgetFallback', () => syncAndroidWidget(true));
        });
    } else {
        safeRun('drainPendingWidgetTransactionsImmediate', () => drainPendingWidgetTransactions(false));
        safeRun('syncAndroidWidgetImmediate', () => syncAndroidWidget(true));
    }

    safeRun('updateFormCurrencyLabels', () => updateFormCurrencyLabels());
    safeRun('applyLanguage', () => applyLanguage());
    _initialLoadDone = true;
    safeRun('setupEventListeners', () => setupEventListeners());
    safeRun('JagaSakuNumpad.init', () => { if (typeof JagaSakuNumpad !== 'undefined') JagaSakuNumpad.init(); });
    safeRun('JagaSakuPickers.init', () => { if (typeof JagaSakuPickers !== 'undefined') JagaSakuPickers.init(); });
    safeRun('updateCategoryChips', () => updateCategoryChips('expense'));
    safeRun('renderStaticChips', () => renderStaticChips());
    safeRun('loadGridAvatars', () => { if (typeof window.loadGridAvatars === 'function') window.loadGridAvatars(); });

    // Set month filter default to current month
    const monthFilter = document.getElementById('tx-month-filter');
    if (monthFilter) {
        const now = new Date();
        monthFilter.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    // Add ripple only on primary form buttons
    document.querySelectorAll('.btn-primary').forEach(btn => {
        btn.addEventListener('click', (e) => addRipple(btn, e));
    });

    // Register Service Worker for PWA (NO notification permissions triggered here — strictly deferred post-splash!)
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js')
            .then(reg => {
                console.log('SW registered!', reg);
            })
            .catch(err => console.log('SW registration failed', err));
    }

    // Coordinate Unified Boot Loading Screen ("Jaga uangmu, jaga masa depanmu") exit BEFORE any permissions/onboarding
    const splashEl = document.getElementById('app-boot-splash');
    // Fallback hide in case early inline handoff was skipped
    if (!window.__osSplashHiddenEarly) {
        window.__osSplashHiddenEarly = true;
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => requestAnimationFrame(() => NativeBridge.hideSplashScreen(180)));
        } else {
            NativeBridge.hideSplashScreen(180);
        }
    }

    if (splashEl) {
        const elapsedSinceBootStart = Math.max(0, Date.now() - (window.__bootSplashStartMs || Date.now()));
        const targetSplashMs = _pendingDeepLinkAction ? 450 : 4000;
        const remainingWaitMs = _pendingDeepLinkAction
            ? Math.max(120, targetSplashMs - elapsedSinceBootStart)
            : Math.max(3200, targetSplashMs - elapsedSinceBootStart);
        setTimeout(() => setSplashProgress(46, 'Memeriksa penyimpanan offline...'), 850);
        setTimeout(() => setSplashProgress(74, 'Menyelaraskan modul keuangan...'), Math.min(2200, Math.round(remainingWaitMs * 0.54)));
        setTimeout(() => setSplashProgress(92, 'Menyiapkan ringkasan dompet...'), Math.min(3150, Math.round(remainingWaitMs * 0.80)));
        const minSplashWait = new Promise(resolve => setTimeout(resolve, remainingWaitMs));
        Promise.all([
            minSplashWait,
            Promise.race([hydrationPromise, new Promise(resolve => setTimeout(resolve, remainingWaitMs + 600))])
        ]).then(() => {
            setSplashProgress(100, 'Siap digunakan ✓');
            setTimeout(() => {
                splashEl.classList.add('is-hiding');
                setTimeout(() => {
                    splashEl.style.display = 'none';
                    onBootSplashCompleted();
                }, 520);
            }, 420);
        });
    } else {
        NativeBridge.exitSplashFullscreen();
        Promise.resolve(hydrationPromise).finally(onBootSplashCompleted);
    }
});

// --- Theme Management (Zero-Lag 3-Option Mode) ---
let themeSystemListenerBound = false;

function initTheme() {
    let activeTheme = state.theme;
    const mq = (typeof window.matchMedia === 'function') ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (activeTheme === 'system') {
        activeTheme = (mq && mq.matches) ? 'dark' : 'light';
    }

    applyTheme(activeTheme);

    // Bind system theme listener once
    if (!themeSystemListenerBound && mq) {
        themeSystemListenerBound = true;
        const onChange = e => {
            if (state.theme === 'system') {
                applyTheme(e.matches ? 'dark' : 'light');
            }
        };
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
        else if (typeof mq.addListener === 'function') mq.addListener(onChange);
    }
}

window.setThemeMode = function (mode) {
    const nextMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'system';
    if (state.theme === nextMode) return;
    state.theme = nextMode;
    localStorage.setItem('cashflow_theme', state.theme);
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();

    let resolved = nextMode;
    if (nextMode === 'system') {
        resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    applyTheme(resolved);
};

function toggleTheme() {
    // 1x Klik seluruh baris atau tombol geser: langsung berganti antara Mode Gelap <-> Mode Terang
    const currentlyDark = document.documentElement.getAttribute('data-theme') === 'dark';
    window.setThemeMode(currentlyDark ? 'light' : 'dark');
}
window.toggleTheme = toggleTheme;

function applyTheme(themeName) {
    const isDark = themeName === 'dark';
    const root = document.documentElement;
    // Disable mass CSS property transitions for 1 frame so theme switch is instant (<16ms)
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => root.classList.remove('theme-switching'));
        });
    } else {
        root.classList.remove('theme-switching');
    }

    if (themeIcon) {
        themeIcon.innerText = isDark ? 'light_mode' : 'dark_mode';
        if (state.theme === 'system') themeIcon.innerText = 'brightness_auto';
    }
    if (themeColorMeta) {
        themeColorMeta.setAttribute('content', isDark ? '#050B18' : '#F0F4FF');
    }

    if (typeof renderSettingsView === 'function') {
        renderSettingsView();
    }

    // Re-render chart only when dashboard is visible; otherwise mark dirty to avoid lag spike in Settings
    if (currentActiveTab === 'dashboard' && document.getElementById('trendBarChart')) {
        renderCharts();
    } else if (typeof tabDirtyFlags !== 'undefined') {
        tabDirtyFlags.dashboard = true;
    }
}

// --- Settings View Renderer ---
function renderSettingsView() {
    // 1. Profile information (avoid rewriting avatar src unnecessarily)
    const avatarImg = document.getElementById('settings-avatar');
    const nameDisplay = document.getElementById('settings-user-name');
    const profileName = (state.profile && state.profile.name) ? state.profile.name : 'Alex';
    const initial = (profileName.charAt(0) || 'A').toUpperCase();
    const defaultAvatarSvg = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='50' fill='%235889FA'/><text x='50' y='63' font-size='42' font-family='Helvetica Neue, sans-serif' text-anchor='middle' fill='white' font-weight='bold'>${initial}</text></svg>`;
    const avatarSrc = (state.profile && state.profile.avatar) ? state.profile.avatar : defaultAvatarSvg;

    if (avatarImg && avatarImg._lastSrc !== avatarSrc) {
        avatarImg.src = avatarSrc;
        avatarImg._lastSrc = avatarSrc;
    }
    if (nameDisplay && nameDisplay.innerText !== profileName) nameDisplay.innerText = profileName;

    // 2. Regional, Primary Currency & Language
    const activeCurr = getActiveCurrency();
    const currBadge = document.getElementById('settings-currency-badge');
    const currSub = document.getElementById('settings-currency-sub');
    if (currBadge) currBadge.innerHTML = `${activeCurr.flag} ${activeCurr.code}`;
    if (currSub) currSub.textContent = `${activeCurr.code} (${activeCurr.symbol}) · Format: ${formatCurrency(1500000)}`;

    const activeLang = getActiveLanguage();
    const langBadge = document.getElementById('settings-language-badge');
    const langSub = document.getElementById('settings-language-sub');
    if (langBadge) langBadge.innerHTML = `${activeLang.flag} ${activeLang.nativeName}`;
    if (langSub) langSub.textContent = `${activeLang.name} ${activeLang.code === 'id' ? '(Default)' : ''}`;

    // 3. Custom Transaction Input Reminders summary
    const remCfg = (state.settings && state.settings.txReminders) ? state.settings.txReminders : { enabled: false, times: ['20:00'], days: [1, 2, 3, 4, 5, 6, 7] };
    const remSub = document.getElementById('settings-reminder-sub');
    const remBadge = document.getElementById('settings-reminder-badge');
    if (remSub && remBadge) {
        if (remCfg.enabled && Array.isArray(remCfg.times) && remCfg.times.length > 0) {
            const previewTimes = remCfg.times.slice(0, 3).join(', ') + (remCfg.times.length > 3 ? ` +${remCfg.times.length - 3}` : '');
            const dayCount = (remCfg.days && remCfg.days.length) ? remCfg.days.length : 7;
            remSub.textContent = `Aktif · ${remCfg.times.length} jadwal (${previewTimes}) · ${dayCount === 7 ? 'Setiap hari' : `${dayCount} hari/mg`}`;
            remBadge.textContent = `${remCfg.times.length}x/hari`;
            remBadge.style.background = 'rgba(245, 158, 11, 0.16)';
            remBadge.style.color = '#D97706';
            remBadge.style.borderColor = 'rgba(245, 158, 11, 0.35)';
        } else {
            remSub.textContent = 'Nonaktif · Ketuk untuk atur jadwal pengingat';
            remBadge.textContent = 'Off';
            remBadge.style.background = 'rgba(148, 163, 184, 0.14)';
            remBadge.style.color = 'var(--text-secondary)';
            remBadge.style.borderColor = 'rgba(148, 163, 184, 0.28)';
        }
    }

    // 4. 1-Click Full-Row Theme Box & Sliding Toggle Switch
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const themeRow = document.getElementById('setting-theme-row');
    const themeSwitch = document.getElementById('settings-theme-switch');
    const themeLabel = document.getElementById('settings-theme-label');
    const themeIconEl = document.getElementById('settings-theme-icon');
    if (themeSwitch) themeSwitch.classList.toggle('active', isDark);
    if (themeRow && typeof themeRow.setAttribute === 'function') themeRow.setAttribute('aria-checked', isDark ? 'true' : 'false');
    if (themeLabel) {
        themeLabel.textContent = isDark ? t('settings_dark_mode_active') : t('settings_light_mode_active');
    }
    if (themeIconEl) {
        themeIconEl.textContent = isDark ? 'dark_mode' : 'light_mode';
    }
    if (typeof updateAutoBackupStatusUI === 'function') {
        updateAutoBackupStatusUI();
    }
    if (typeof updateSettingsRatingBadgeUI === 'function') {
        updateSettingsRatingBadgeUI();
    }
}
window.renderSettingsView = renderSettingsView;

// --- Navigation ---
const app = {
    switchTab: (tabId) => {
        if (typeof JagaSakuNumpad !== 'undefined') JagaSakuNumpad.close(true);
        if (typeof JagaSakuPickers !== 'undefined') JagaSakuPickers.closeAnyActive();
        closeFabQuickDock();
        if (currentActiveTab === 'scan-struk' && tabId !== 'scan-struk' && typeof stopLiveScanCamera === 'function') {
            stopLiveScanCamera();
        }
        currentActiveTab = tabId;
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();

        // Close sidebar if open
        if (typeof window.closeSidebar === 'function') {
            window.closeSidebar();
        }

        // Hide all views
        document.querySelectorAll('.view').forEach(view => {
            view.classList.remove('active');
        });

        // Show selected view
        const viewEl = document.getElementById(`view-${tabId}`);
        if (viewEl) viewEl.classList.add('active');

        // Scroll view back to top
        window.scrollTo({ top: 0, behavior: 'instant' });

        // Update nav styling
        navItems.forEach(item => {
            if (item.dataset.target) {
                if (item.dataset.target === tabId) item.classList.add('active');
                else item.classList.remove('active');
            } else {
                item.classList.remove('active');
            }
        });

        // Sync active indicator in Sidebar menu items
        document.querySelectorAll('#sidebar .sidebar-menu li').forEach(li => {
            const targetTab = li.dataset ? (li.dataset.tab || li.dataset.target) : null;
            li.classList.toggle('is-active', targetTab === tabId);
        });

        // Show/hide FAB container
        const fabContainer = document.getElementById('fab-container');
        if (fabContainer) {
            fabContainer.style.display = (tabId === 'dashboard' || tabId === 'transactions') ? 'flex' : 'none';
        }

        // Re-render and initialize the target view
        if (tabId === 'dashboard') renderDashboard();
        else if (tabId === 'transactions') renderTransactions();
        else if (tabId === 'bills') renderBills();
        else if (tabId === 'assets') renderAssets();
        else if (tabId === 'challenges') renderChallenges();
        else if (tabId === 'shopping') {
            renderShoppingList();
            if (typeof checkShoppingReminders === 'function') checkShoppingReminders(true);
        }
        else if (tabId === 'converter') {
            if (typeof window.fetchCurrencyRates === 'function') window.fetchCurrencyRates();
        }
        else if (tabId === 'health-report') renderHealthReport();
        else if (tabId === 'scan-struk') {
            if (typeof initScanStruk === 'function') initScanStruk();
        }
        else if (tabId === 'voice-note') {
            if (typeof initVoiceNote === 'function') initVoiceNote();
        }
        else if (tabId === 'wallets') renderWalletsPage();
        else if (tabId === 'debts') renderDebts();
        else if (tabId === 'budgets' && typeof renderBudgets === 'function') renderBudgets();
        else if (tabId === 'expense-calculator' && typeof renderExpenseCalculator === 'function') renderExpenseCalculator();
        else if (tabId === 'price-compare' && typeof renderPriceCompareView === 'function') renderPriceCompareView();
        else if (tabId === 'calendar' && typeof renderCalendarView === 'function') renderCalendarView();
        else if (tabId === 'financial-freedom' && typeof renderFinancialFreedom === 'function') renderFinancialFreedom();
        else if (tabId === 'life-events' && typeof renderLifeEvents === 'function') renderLifeEvents();

        else if (tabId === 'analytics') {
            requestAnimationFrame(() => {
                setTimeout(renderAnalytics, 30);
            });
        }
        else if (tabId === 'settings') renderSettingsView();

        // Apply stagger animation to new view
        if (viewEl) {
            if (typeof JagaSakuPickers !== 'undefined') JagaSakuPickers.syncAllIn(viewEl);
            setTimeout(() => applyStagger(viewEl), 50);
        }
    }
};

window.app = app;
window.switchTab = app.switchTab;

// --- Modals Logic ---
function openModal(id) {
    closeFabQuickDock();
    const el = document.getElementById(id);
    if (el) {
        if (typeof JagaSakuPickers !== 'undefined') JagaSakuPickers.syncAllIn(el);
        el.classList.add('active');
        syncOverlayPerfState();
        scheduleLightHaptic();
    }
}
window.openModal = openModal;

function closeModal(id) {
    if (typeof JagaSakuNumpad !== 'undefined') JagaSakuNumpad.close(true);
    if (typeof JagaSakuPickers !== 'undefined') JagaSakuPickers.closeAnyActive();
    const el = document.getElementById(id);
    if (el) {
        el.classList.remove('active');
        syncOverlayPerfState();
        scheduleLightHaptic();
    }
    if (id === 'app-dialog-modal' && typeof appDialogResolver === 'function') {
        const resolver = appDialogResolver;
        appDialogResolver = null;
        resolver(null);
    }
}
window.closeModal = closeModal;

// =====================================================================
//  CUSTOM IN-APP DIALOG SYSTEM (Pengganti prompt() / confirm() Sistem)
// =====================================================================
let appDialogResolver = null;

function resolveAppDialog(result) {
    const resolver = appDialogResolver;
    appDialogResolver = null;
    const cb = document.getElementById('app-dialog-cancel-btn');
    if (cb) cb.style.display = '';
    closeModal('app-dialog-modal');
    if (typeof resolver === 'function') {
        resolver(result);
    }
}
window.resolveAppDialog = resolveAppDialog;

/**
 * Tampilkan modal konfirmasi bergaya JagaSaku (pengganti window.confirm)
 * @param {object|string} opts
 * @returns {Promise<boolean>}
 */
function showAppConfirm(opts) {
    const cfg = typeof opts === 'string' ? { message: opts } : (opts || {});
    const modal = document.getElementById('app-dialog-modal');
    if (!modal || typeof Promise === 'undefined') {
        return Promise.resolve(true);
    }

    return new Promise((resolve) => {
        appDialogResolver = (val) => resolve(Boolean(val));

        const iconWrap = document.getElementById('app-dialog-icon-wrap');
        const iconEl = document.getElementById('app-dialog-icon');
        const titleEl = document.getElementById('app-dialog-title');
        const msgEl = document.getElementById('app-dialog-message');
        const inputWrap = document.getElementById('app-dialog-input-wrap');
        const confirmBtn = document.getElementById('app-dialog-confirm-btn');
        const cancelBtn = document.getElementById('app-dialog-cancel-btn');

        const isDanger = cfg.danger !== false && (cfg.tone === 'danger' || /hapus|reset|timpa|putus/i.test(cfg.message || ''));

        if (iconWrap) {
            iconWrap.className = 'app-dialog-icon-wrap ' + (isDanger ? 'is-danger' : 'is-azure');
        }
        if (iconEl) iconEl.textContent = cfg.icon || (isDanger ? 'warning' : 'help');
        if (titleEl) titleEl.textContent = cfg.title || 'Konfirmasi';
        if (msgEl) msgEl.textContent = cfg.message || '';
        if (inputWrap) inputWrap.style.display = 'none';
        if (cancelBtn) {
            cancelBtn.style.display = cfg.hideCancel ? 'none' : '';
            cancelBtn.textContent = cfg.cancelText || 'Batal';
        }
        if (confirmBtn) {
            confirmBtn.textContent = cfg.confirmText || (isDanger ? 'Ya, Hapus' : 'Lanjutkan');
            confirmBtn.className = 'app-dialog-btn primary ' + (isDanger ? 'is-danger' : '');
            confirmBtn.onclick = () => resolveAppDialog(true);
        }
        if (cancelBtn) cancelBtn.onclick = () => resolveAppDialog(false);

        openModal('app-dialog-modal');
    });
}
window.showAppConfirm = showAppConfirm;

/**
 * Tampilkan modal input bergaya JagaSaku (pengganti window.prompt)
 * @param {object} opts
 * @returns {Promise<string|null>}
 */
function showAppPrompt(opts) {
    const cfg = typeof opts === 'string' ? { title: opts } : (opts || {});
    const modal = document.getElementById('app-dialog-modal');
    if (!modal || typeof Promise === 'undefined') {
        return Promise.resolve(cfg.defaultValue || '');
    }

    return new Promise((resolve) => {
        appDialogResolver = resolve;

        const iconWrap = document.getElementById('app-dialog-icon-wrap');
        const iconEl = document.getElementById('app-dialog-icon');
        const titleEl = document.getElementById('app-dialog-title');
        const msgEl = document.getElementById('app-dialog-message');
        const inputWrap = document.getElementById('app-dialog-input-wrap');
        const inputEl = document.getElementById('app-dialog-input');
        const confirmBtn = document.getElementById('app-dialog-confirm-btn');
        const cancelBtn = document.getElementById('app-dialog-cancel-btn');

        const isDanger = cfg.tone === 'danger';
        if (iconWrap) iconWrap.className = 'app-dialog-icon-wrap ' + (isDanger ? 'is-danger' : 'is-azure');
        if (iconEl) iconEl.textContent = cfg.icon || 'edit_note';
        if (titleEl) titleEl.textContent = cfg.title || 'Masukkan Data';
        if (msgEl) msgEl.textContent = cfg.message || '';

        if (inputWrap) inputWrap.style.display = 'block';
        if (inputEl) {
            inputEl.value = cfg.defaultValue !== undefined ? String(cfg.defaultValue) : '';
            inputEl.placeholder = cfg.placeholder || 'Ketik di sini...';
            inputEl.type = cfg.numeric ? 'tel' : 'text';
            inputEl.inputMode = cfg.numeric ? 'none' : 'text';
            inputEl.pattern = cfg.numeric ? '[0-9.]*' : '';
            inputEl.autocomplete = 'off';
            inputEl.className = cfg.numeric ? 'currency-input' : '';
            if (inputEl.dataset) {
                inputEl.dataset.numpad = cfg.numeric ? 'currency' : 'off';
            }
            if (cfg.numeric && typeof JagaSakuNumpad !== 'undefined') {
                JagaSakuNumpad.bindInput(inputEl);
            }
            inputEl.onkeydown = (ev) => {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    resolveAppDialog(inputEl.value);
                }
            };
        }

        if (cancelBtn) cancelBtn.textContent = cfg.cancelText || 'Batal';
        if (confirmBtn) {
            confirmBtn.textContent = cfg.confirmText || 'Simpan';
            confirmBtn.className = 'app-dialog-btn primary ' + (isDanger ? 'is-danger' : '');
            confirmBtn.onclick = () => resolveAppDialog(inputEl ? inputEl.value : '');
        }
        if (cancelBtn) cancelBtn.onclick = () => resolveAppDialog(null);

        openModal('app-dialog-modal');
        setTimeout(() => {
            if (inputEl) {
                inputEl.focus();
                if (cfg.numeric && typeof JagaSakuNumpad !== 'undefined') {
                    JagaSakuNumpad.open(inputEl);
                }
            }
        }, 120);
    });
}
window.showAppPrompt = showAppPrompt;

// --- Data Operations & Rendering ---
// Zero-Lag Debounced Storage & Smart Lazy Render Engine (IMP-2026-11-JS-012)
let storageDebounceTimer = null;

function commitStorageToDisk() {
    const safeWriteLS = (k, val) => {
        try {
            localStorage.setItem(k, val);
        } catch (err) {
            console.warn(`localStorage write skipped (${k}):`, err && err.message ? err.message : err);
        }
    };
    const kvSnapshot = {
        cashflow_transactions: JSON.stringify(state.transactions),
        cashflow_bills: JSON.stringify(state.bills),
        cashflow_assets: JSON.stringify(state.assets),
        cashflow_challenges: JSON.stringify(state.challenges),
        cashflow_shopping: JSON.stringify(state.shoppingList),
        cashflow_price_comparisons: JSON.stringify(state.priceComparisons || []),
        cashflow_profile: JSON.stringify(state.profile),
        cashflow_wallets: JSON.stringify(state.wallets),
        cashflow_debts: JSON.stringify(state.debts || []),
        cashflow_life_events: JSON.stringify(state.lifeEvents || []),
        cashflow_recurring: JSON.stringify(state.recurringRules || []),
        cashflow_expense_cycles: JSON.stringify(state.expenseCycles || []),
        cashflow_budgets: JSON.stringify(state.budgets || [])
    };
    if (state.financialFreedom) {
        kvSnapshot.cashflow_financial_freedom = JSON.stringify(state.financialFreedom);
    }
    if (state.settings) {
        kvSnapshot.cashflow_settings = JSON.stringify(state.settings);
    }

    try {
        Object.keys(kvSnapshot).forEach(k => safeWriteLS(k, kvSnapshot[k]));

        if (typeof JagaSakuStorage !== 'undefined') {
            if (typeof JagaSakuStorage.markUserMutation === 'function') {
                JagaSakuStorage.markUserMutation();
            }
            const auxScan = localStorage.getItem('cashflow_scan_history');
            const auxVoice = localStorage.getItem('cashflow_voice_history');
            const auxTheme = localStorage.getItem('cashflow_theme');
            const auxStats = localStorage.getItem('cashflow_stats');
            if (auxScan !== null) kvSnapshot.cashflow_scan_history = auxScan;
            if (auxVoice !== null) kvSnapshot.cashflow_voice_history = auxVoice;
            if (auxTheme !== null) kvSnapshot.cashflow_theme = auxTheme;
            if (auxStats !== null) kvSnapshot.cashflow_stats = auxStats;
            if (typeof JagaSakuStorage.setItems === 'function') {
                JagaSakuStorage.setItems(kvSnapshot);
            }
        }
        if (typeof maybeRunDailyAutoBackup === 'function') {
            maybeRunDailyAutoBackup();
        }
        syncAndroidWidget(true);
    } catch (err) {
        console.error('Penyimpanan ke localStorage gagal:', err);
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.warning();
        if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
            showToast('Penyimpanan browser penuh! Cadangkan dan bersihkan sebagian riwayat.', 'error');
        }
    }
}

// Immediate flush on pagehide / beforeunload / visibility hidden
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('beforeunload', () => commitStorageToDisk(), { passive: true });
    window.addEventListener('pagehide', () => commitStorageToDisk(), { passive: true });
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            commitStorageToDisk();
        } else if (document.visibilityState === 'visible') {
            onAppForegrounded();
        }
    }, { passive: true });
}

function saveData(toastMessage = null, toastType = 'success', immediate = false, opts = {}) {
    if (immediate) {
        if (storageDebounceTimer) clearTimeout(storageDebounceTimer);
        commitStorageToDisk();
    } else {
        if (storageDebounceTimer) clearTimeout(storageDebounceTimer);
        storageDebounceTimer = setTimeout(commitStorageToDisk, 120);
    }

    renderAll(opts);
    if (toastMessage) {
        showToast(toastMessage, toastType);
        if (typeof NativeHaptics !== 'undefined') {
            if (toastType === 'success') NativeHaptics.impactMedium();
            else if (toastType === 'error' || toastType === 'warning') NativeHaptics.warning();
            else NativeHaptics.impactLight();
        }
    }
}

function formatCurrency(amount) {
    const val = Number(amount) || 0;
    const curr = (typeof getActiveCurrency === 'function') ? getActiveCurrency() : (SUPPORTED_CURRENCIES[state?.settings?.currency] || SUPPORTED_CURRENCIES['IDR']);
    try {
        return new Intl.NumberFormat(curr.locale, {
            style: 'currency',
            currency: curr.code,
            minimumFractionDigits: curr.fractionDigits,
            maximumFractionDigits: curr.fractionDigits
        }).format(val);
    } catch (e) {
        return `${curr.symbol} ${val.toLocaleString('id-ID')}`;
    }
}
window.formatCurrency = formatCurrency;

/**
 * Parse date string (termasuk format YYYY-MM-DD) sebagai waktu lokal tanpa timezone rollover bug
 * @param {string|Date|number} dateVal
 * @returns {Date}
 */
function parseLocalDate(dateVal) {
    if (!dateVal) return new Date();
    if (dateVal instanceof Date) return dateVal;
    if (typeof dateVal === 'string') {
        const trimmed = dateVal.trim();
        const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            return new Date(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10));
        }
    }
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? new Date() : d;
}

function formatDate(dateString) {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return parseLocalDate(dateString).toLocaleDateString('id-ID', options);
}

// Smart Lazy View Rendering Flags
const tabDirtyFlags = {
    dashboard: false,
    transactions: false,
    bills: false,
    assets: false,
    'health-report': false,
    challenges: false,
    shopping: false,
    wallets: false,
    debts: false,
    'expense-calculator': false,
    'price-compare': false,
    calendar: false,
    'financial-freedom': false,
    'life-events': false
};

function markOtherTabsDirty(activeTab) {
    Object.keys(tabDirtyFlags).forEach(tab => {
        if (tab !== activeTab) {
            tabDirtyFlags[tab] = true;
        }
    });
}

let deferredChartsTimer = null;

function computeWalletBalancesMap() {
    const map = {};
    let fallbackWalletId = null;
    if (Array.isArray(state.wallets) && state.wallets.length > 0) {
        state.wallets.forEach(w => {
            if (w && w.id) {
                map[w.id] = { income: 0, expense: 0, balance: 0 };
                if (w.isDefault && !fallbackWalletId) fallbackWalletId = w.id;
            }
        });
        if (!fallbackWalletId && state.wallets[0] && state.wallets[0].id) {
            fallbackWalletId = state.wallets[0].id;
        }
    }
    if (Array.isArray(state.transactions)) {
        state.transactions.forEach(tx => {
            if (!tx) return;
            const rawWid = tx.walletId;
            const wid = (rawWid && map[rawWid]) ? rawWid : fallbackWalletId;
            if (!wid) return;
            if (!map[wid]) map[wid] = { income: 0, expense: 0, balance: 0 };
            const amt = Number(tx.amount) || 0;
            if (tx.type === 'income') map[wid].income += amt;
            else map[wid].expense += amt;
        });
    }
    Object.keys(map).forEach(k => { map[k].balance = map[k].income - map[k].expense; });
    return map;
}

function computeTotalBalanceAcrossWallets(balMap = null) {
    const map = balMap || computeWalletBalancesMap();
    let total = 0;
    if (Array.isArray(state.wallets)) {
        state.wallets.forEach(w => {
            total += (map[w.id]?.balance || 0);
        });
    }
    return total;
}
window.computeTotalBalanceAcrossWallets = computeTotalBalanceAcrossWallets;

function buildWidgetSnapshotData() {
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const totalBalance = computeTotalBalanceAcrossWallets();
    const budgets = Array.isArray(state.budgets) ? state.budgets : [];
    const spentMap = (typeof getMonthlySpentByCategory === 'function')
        ? getMonthlySpentByCategory(monthKey)
        : {};

    let totalBudgetLimit = 0;
    let totalBudgetSpent = 0;
    budgets.forEach(b => {
        const limit = Math.max(0, Number(b?.limitAmount) || 0);
        totalBudgetLimit += limit;
        const catKey = String(b?.category || '').trim().toLowerCase();
        totalBudgetSpent += (spentMap[catKey] || 0);
    });

    const hasBudgets = budgets.length > 0 && totalBudgetLimit > 0;
    const remainingBudget = totalBudgetLimit - totalBudgetSpent;
    const budgetPct = totalBudgetLimit > 0 ? Math.round((totalBudgetSpent / totalBudgetLimit) * 100) : 0;
    let budgetStatus = 'unset';
    if (hasBudgets) {
        budgetStatus = remainingBudget < 0 ? 'danger' : (budgetPct >= 80 ? 'warning' : 'safe');
    }

    const curr = (typeof getActiveCurrency === 'function')
        ? getActiveCurrency()
        : { code: 'IDR', symbol: 'Rp', locale: 'id-ID', fractionDigits: 0 };
    const langRaw = String(state?.settings?.language || 'id').toLowerCase();
    const lang = langRaw === 'en' ? 'en' : 'id';

    const formatRaw = (val) => {
        if (typeof formatCurrency === 'function') return formatCurrency(val);
        return `${curr.symbol} ${Math.round(val).toLocaleString('id-ID')}`;
    };

    const totalBalanceText = formatRaw(totalBalance);
    const remainingBudgetText = hasBudgets
        ? formatRaw(remainingBudget)
        : (lang === 'en' ? 'Not set' : 'Belum diatur');

    const healthSnap = (typeof computeFinancialHealthSnapshot === 'function')
        ? computeFinancialHealthSnapshot('smart')
        : null;
    const healthHasData = Boolean(healthSnap && healthSnap.hasData);
    const healthScore = healthHasData ? Math.round(Number(healthSnap.score) || 0) : 0;
    const healthTone = !healthHasData
        ? 'empty'
        : (healthScore >= 80 ? 'prime' : (healthScore >= 60 ? 'healthy' : (healthScore >= 40 ? 'fair' : (healthScore >= 15 ? 'caution' : 'critical'))));
    const healthLabelMap = lang === 'en'
        ? { empty: 'No data', prime: 'Prime', healthy: 'Healthy', fair: 'Fair', caution: 'Caution', critical: 'Critical' }
        : { empty: 'Belum ada', prime: 'Prima', healthy: 'Sehat', fair: 'Cukup', caution: 'Waspada', critical: 'Kritis' };
    const healthLabel = healthLabelMap[healthTone] || healthLabelMap.empty;

    const wallets = (Array.isArray(state.wallets) ? state.wallets : [])
        .filter(w => w && w.id)
        .slice(0, 8)
        .map(w => ({
            id: String(w.id),
            name: String(w.name || 'Dompet').slice(0, 32),
            isDefault: !!w.isDefault
        }));

    const expenseCategories = (Array.isArray(state?.settings?.chips?.expense) ? state.settings.chips.expense : [])
        .map(c => String(c || '').trim())
        .filter(Boolean)
        .slice(0, 12);

    const incomeCategories = (Array.isArray(state?.settings?.chips?.income) ? state.settings.chips.income : [])
        .map(c => String(c || '').trim())
        .filter(Boolean)
        .slice(0, 12);

    const budgetCategories = budgets
        .map(b => String(b?.category || '').trim().toLowerCase())
        .filter(Boolean);

    const habits = (Array.isArray(state.recurringRules) ? state.recurringRules : [])
        .filter(r => r && r.active !== false && Number(r.amount) > 0)
        .slice(0, 10)
        .map(r => ({
            id: String(r.id || ''),
            title: String(r.title || r.category || 'Kebiasaan').slice(0, 40),
            category: String(r.category || r.title || 'Kebiasaan').slice(0, 32),
            type: r.type === 'income' ? 'income' : 'expense',
            amount: Math.max(0, Number(r.amount) || 0),
            note: String(r.note || '').slice(0, 80),
            walletId: String(r.walletId || '')
        }));

    return {
        monthKey,
        totalBalance,
        totalBalanceText,
        hasBudgets,
        budgetCount: budgets.length,
        totalBudgetLimit,
        totalBudgetSpent,
        remainingBudget,
        remainingBudgetText,
        budgetStatus,
        budgetPct,
        healthHasData,
        healthScore,
        healthTone,
        healthLabel,
        currencyCode: curr.code || 'IDR',
        currencySymbol: curr.symbol || 'Rp',
        currencyLocale: curr.locale || 'id-ID',
        fractionDigits: Number.isFinite(curr.fractionDigits) ? curr.fractionDigits : 0,
        language: lang,
        wallets,
        expenseCategories,
        incomeCategories,
        budgetCategories,
        habits,
        updatedAt: Date.now()
    };
}

function drainPendingWidgetTransactions(notifyUser = false) {
    try {
        if (typeof window === 'undefined' || !window.AndroidFileBridge || typeof window.AndroidFileBridge.consumePendingWidgetTransactions !== 'function') {
            return { mergedCount: 0 };
        }
        const raw = window.AndroidFileBridge.consumePendingWidgetTransactions();
        if (!raw || raw === '[]') return { mergedCount: 0 };
        const items = JSON.parse(raw);
        if (!Array.isArray(items) || items.length === 0) return { mergedCount: 0 };

        if (!Array.isArray(state.transactions)) state.transactions = [];
        const existingIds = new Set(state.transactions.map(tx => String(tx?.id || '')));
        const defaultWalletId = (typeof getDefaultWalletId === 'function' ? getDefaultWalletId() : '')
            || (Array.isArray(state.wallets) && state.wallets.length > 0 ? state.wallets[0].id : 'w_default');
        const validWalletIds = new Set((Array.isArray(state.wallets) ? state.wallets : []).map(w => String(w?.id || '')));

        let mergedCount = 0;
        const now = new Date();
        const fallbackDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        items.forEach((item, idx) => {
            if (!item || typeof item !== 'object') return;
            const amount = Number(item.amount);
            if (!Number.isFinite(amount) || amount <= 0) return;

            const txId = String(item.id || `wtx_${Date.now()}_${idx}`);
            if (existingIds.has(txId)) return;

            const type = item.type === 'income' ? 'income' : 'expense';
            const category = String(item.category || (type === 'income' ? 'Lainnya' : 'Makan & Minum')).trim() || 'Lainnya';
            const dateStr = (typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) ? item.date : fallbackDate;
            const note = String(item.note || '').trim().slice(0, 140);
            const rawWalletId = String(item.walletId || '').trim();
            const walletId = (rawWalletId && validWalletIds.has(rawWalletId)) ? rawWalletId : defaultWalletId;

            state.transactions.push({
                id: txId,
                type,
                amount,
                category,
                date: dateStr,
                note,
                walletId,
                source: String(item.source || 'widget_quick'),
                createdAt: Number(item.createdAt) || Date.now()
            });
            existingIds.add(txId);
            mergedCount++;
        });

        if (mergedCount > 0) {
            if (typeof saveData === 'function') {
                saveData(null, 'success', true);
            }
            if (notifyUser && typeof showToast === 'function') {
                showToast(`${mergedCount} transaksi dari widget tersinkronkan`, 'success');
            }
        }
        return { mergedCount };
    } catch (e) {
        console.warn('drainPendingWidgetTransactions error:', e);
        return { mergedCount: 0 };
    }
}

function syncAndroidWidget(force = false) {
    try {
        const snap = buildWidgetSnapshotData();
        const habitsSig = snap.habits.map(h => `${h.id}:${h.amount}:${h.title}`).join(',');
        const walletsSig = snap.wallets.map(w => `${w.id}:${w.name}:${w.isDefault ? 1 : 0}`).join(',');
        const sig = `${snap.monthKey}|${snap.totalBalance}|${snap.totalBudgetLimit}|${snap.totalBudgetSpent}|${snap.healthHasData ? 1 : 0}:${snap.healthScore}:${snap.healthLabel}|${snap.currencyCode}|${snap.language}|${walletsSig}|${habitsSig}|${snap.expenseCategories.length}:${snap.incomeCategories.length}`;
        if (!force && sig === _lastWidgetSyncSignature) return false;
        _lastWidgetSyncSignature = sig;
        if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.syncWidgetSnapshot === 'function') {
            window.AndroidFileBridge.syncWidgetSnapshot(JSON.stringify(snap));
            return true;
        }
    } catch (e) {
    }
    return false;
}

function onAppForegrounded() {
    const res = drainPendingWidgetTransactions(true);
    syncAndroidWidget(true);
    return res;
}

window.JagaSakuDeepLink = {
    resolveLaunchActionFromUri,
    handleDeepLinkUri,
    executeLaunchAction,
    syncAndroidWidget,
    buildWidgetSnapshotData,
    drainPendingWidgetTransactions,
    onAppForegrounded
};

function renderAll(opts = {}) {
    // 1. Always render global shell (Profile & Wallet Selectors)
    renderProfile();
    populateWalletSelectors();

    // 2. Render active tab immediately
    const active = currentActiveTab || 'dashboard';
    if (active === 'dashboard') {
        renderDashboard(opts);
        renderWalletCarousel();
    } else if (active === 'transactions') {
        renderTransactions();
    } else if (active === 'bills') {
        renderBills();
    } else if (active === 'assets') {
        renderAssets();
    } else if (active === 'health-report') {
        renderHealthReport();
    } else if (active === 'challenges') {
        renderChallenges();
    } else if (active === 'shopping') {
        renderShoppingList();
    } else if (active === 'wallets') {
        renderWalletsPage();
    } else if (active === 'debts') {
        renderDebts();
    } else if (active === 'budgets' && typeof renderBudgets === 'function') {
        renderBudgets();
    } else if (active === 'expense-calculator' && typeof renderExpenseCalculator === 'function') {
        renderExpenseCalculator();
    } else if (active === 'price-compare' && typeof renderPriceCompareView === 'function') {
        renderPriceCompareView();
    } else if (active === 'calendar' && typeof renderCalendarView === 'function') {
        renderCalendarView();
    } else if (active === 'financial-freedom' && typeof renderFinancialFreedom === 'function') {
        renderFinancialFreedom();
    } else if (active === 'life-events' && typeof renderLifeEvents === 'function') {
        renderLifeEvents();
    }

    // Mark other views as dirty so they re-render when navigated to
    markOtherTabsDirty(active);
    syncAndroidWidget(false);
}

function renderProfile() {
    const profileName = (state.profile && state.profile.name) ? state.profile.name : 'Alex';

    const userNameDisplay = document.getElementById('user-name-display');
    if (userNameDisplay) {
        userNameDisplay.innerText = profileName;
    } else {
        const userNameEls = document.querySelectorAll('.user-name');
        userNameEls.forEach(el => el.innerText = profileName);
    }

    const sidebarUserName = document.getElementById('sidebar-user-name');
    if (sidebarUserName) {
        sidebarUserName.innerText = profileName;
    }

    const sidebarUserTag = document.getElementById('sidebar-user-tag');
    if (sidebarUserTag) {
        sidebarUserTag.innerText = typeof t === 'function' ? t('profile_privacy_note') : 'Tersimpan lokal & privat';
    }

    const headerAvatar = document.getElementById('header-avatar');
    const sidebarAvatar = document.getElementById('sidebar-avatar');
    const settingsAvatar = document.getElementById('settings-avatar');
    const settingsUserName = document.getElementById('settings-user-name');

    if (settingsUserName) {
        settingsUserName.innerText = profileName;
    }

    const initial = (profileName.charAt(0) || 'A').toUpperCase();
    const defaultAvatarSvg = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='50' fill='%235889FA'/><text x='50' y='63' font-size='42' font-family='Helvetica Neue, sans-serif' text-anchor='middle' fill='white' font-weight='bold'>${initial}</text></svg>`;

    const avatarSrc = (state.profile && state.profile.avatar) ? state.profile.avatar : defaultAvatarSvg;
    if (headerAvatar) {
        headerAvatar.src = avatarSrc;
        headerAvatar.style.display = 'block';
    }
    if (sidebarAvatar) {
        sidebarAvatar.src = avatarSrc;
        sidebarAvatar.style.display = 'block';
    }
    if (settingsAvatar) {
        settingsAvatar.src = avatarSrc;
        settingsAvatar.style.display = 'block';
    }
}

const DASHBOARD_MOTIVATION_QUOTES = {
    id: [
        'Disiplin kecil hari ini adalah ketenangan finansial di masa depan.',
        'Sisihkan tabungan di awal gajian, bukan menunggu sisa di akhir bulan.',
        'Catat setiap rupiah yang keluar agar tujuan besar tetap terjaga.',
        'Dana darurat yang siap adalah perisai terkuat saat kondisi tak terduga.',
        'Kendalikan gaya hidup hari ini supaya kebebasan finansial cepat terwujud.'
    ],
    en: [
        'Small daily discipline builds lasting financial peace tomorrow.',
        'Pay your future self first right when income arrives, not from leftovers.',
        'Track every expense intentionally so bigger goals stay on course.',
        'A funded emergency reserve is your calmest shield against surprises.',
        'Control lifestyle creep today to buy back your time sooner.'
    ],
    ja: [
        '日々の小さな積み重ねが、将来の大きな経済的安心をつくります。',
        '貯蓄は余ったらではなく、収入が入った瞬間に先取りしましょう。',
        'すべての支出を見える化することで、目標への道がぶれなくなります。',
        '生活防衛資金の準備が、不測の事態でも冷静さを保つ盾になります。'
    ],
    zh: [
        '今天的点滴自律，是未来财务安心的基石。',
        '拿到收入先储蓄再消费，不要等月底看剩余。',
        '记录每一笔开销，才能稳步守护长期目标。',
        '充足的应急储备金，是应对未知风险最稳的盾牌。'
    ],
    ar: [
        'الانضباط المالي البسيط اليوم يصنع راحة بالك غداً.',
        'ادخر فور استلام دخلك ولا تنتظر ما يتبقى آخر الشهر.',
        'تتبّع كل مصروف بوعي لتبقى أهدافك الكبيرة في مسارها.',
        'صندوق الطوارئ الجاهز هو درعك الأقوى أمام المفاجآت.'
    ],
    de: [
        'Kleine tägliche Disziplin schafft dauerhafte finanzielle Ruhe.',
        'Spare direkt am Zahltag zuerst, nicht erst vom Monatsrest.',
        'Wer jede Ausgabe im Blick behält, erreicht große Ziele schneller.',
        'Ein solider Notgroschen schützt deine Freiheit in jeder Lage.'
    ],
    fr: [
        'La régularité d’aujourd’hui bâtit votre sérénité financière de demain.',
        'Épargnez dès la paie reçue, sans attendre ce qu’il reste en fin de mois.',
        'Suivre chaque dépense garde vos grands projets sur la bonne voie.',
        'Une épargne de précaution solide reste votre meilleur bouclier.'
    ],
    es: [
        'La disciplina diaria construye tu tranquilidad financiera futura.',
        'Ahorra apenas recibas ingresos, sin esperar a lo que sobre.',
        'Registrar cada gasto mantiene tus grandes metas bien encaminadas.',
        'Un fondo de emergencia sólido es tu mejor respaldo ante imprevistos.'
    ]
};

function renderDashboardMotivationTicker(langOverride) {
    if (typeof document === 'undefined') return;
    const track = document.getElementById('dashboard-motivation-track');
    const chunk1 = document.getElementById('dashboard-motivation-text-1');
    const chunk2 = document.getElementById('dashboard-motivation-text-2');
    if (!track || !chunk1) return;

    const activeLang = (langOverride || (typeof state !== 'undefined' && state.settings && state.settings.language) || 'id');
    const quotes = DASHBOARD_MOTIVATION_QUOTES[activeLang] || DASHBOARD_MOTIVATION_QUOTES.id;
    const strip = quotes.join('   \u2726   ') + '   \u2726   ';

    if (chunk1.textContent !== strip) {
        chunk1.textContent = strip;
        if (chunk2) chunk2.textContent = strip;
    }
    const measuredWidth = typeof chunk1.offsetWidth === 'number' ? chunk1.offsetWidth : 0;
    const durationSec = measuredWidth > 120
        ? Math.max(54, Math.min(84, Math.round(measuredWidth / 31)))
        : Math.max(58, Math.min(82, Math.round(strip.length * 0.22)));
    track.style.animationDuration = durationSec + 's';
    track.style.animationPlayState = 'running';
}
window.renderDashboardMotivationTicker = renderDashboardMotivationTicker;

function renderDashboard(opts = {}) {
    if (typeof renderDashboardMotivationTicker === 'function') {
        renderDashboardMotivationTicker();
    }
    let totalIncome = 0;
    let totalExpense = 0;

    // Calculate current month's totals (Excluding internal wallet transfers)
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const prevMonth = prevMonthDate.getMonth();
    const prevYear = prevMonthDate.getFullYear();
    let prevIncome = 0;
    let prevExpense = 0;

    // Single-pass scan over transactions for current month, prev month, and all wallet balances
    const balMap = computeWalletBalancesMap();
    state.transactions.forEach(tx => {
        if (typeof isInternalTransferTx === 'function' ? isInternalTransferTx(tx) : (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId))) return;
        const txDate = parseLocalDate(tx.date);
        const m = txDate.getMonth();
        const y = txDate.getFullYear();
        const amt = Number(tx.amount) || 0;
        if (m === currentMonth && y === currentYear) {
            if (tx.type === 'income') totalIncome += amt;
            else totalExpense += amt;
        } else if (m === prevMonth && y === prevYear) {
            if (tx.type === 'income') prevIncome += amt;
            else prevExpense += amt;
        }
    });

    const monthCashflow = totalIncome - totalExpense;

    // Calculate total accumulated balance across all active wallets (Dompet Utama)
    const grandTotal = computeTotalBalanceAcrossWallets(balMap);

    const balEl = document.getElementById('total-balance');
    const incEl = document.getElementById('total-income');
    const expEl = document.getElementById('total-expense');
    const eyeIcon = document.getElementById('balance-eye-icon');

    if (eyeIcon) {
        eyeIcon.textContent = balanceVisible ? 'visibility' : 'visibility_off';
    }

    if (balEl) {
        balEl.textContent = formatBalanceDisplay(grandTotal);
        if (!balanceVisible) balEl.classList.add('masked');
        else balEl.classList.remove('masked');
    }
    if (incEl) incEl.textContent = formatCurrency(totalIncome);
    if (expEl) expEl.textContent = formatCurrency(totalExpense);

    const prevNet = prevIncome - prevExpense;
    const trendEl = document.getElementById('exec-trend-text');
    const trendPill = document.getElementById('exec-cashflow-trend');
    if (trendEl && trendPill) {
        if (prevNet === 0 && monthCashflow === 0) {
            trendEl.textContent = 'Aktif bulan ini';
            trendPill.className = 'exec-change-badge';
        } else if (prevNet === 0) {
            trendEl.textContent = 'Bulan perdana';
            trendPill.className = 'exec-change-badge positive';
        } else {
            const diffPercent = ((monthCashflow - prevNet) / Math.abs(prevNet)) * 100;
            const sign = diffPercent >= 0 ? '+' : '';
            trendEl.textContent = `${sign}${diffPercent.toFixed(1)}% vs bln lalu`;
            trendPill.className = diffPercent >= 0 ? 'exec-change-badge positive' : 'exec-change-badge negative';
        }
    }

    // Check notification badge on header
    const notifDot = document.getElementById('header-notif-dot');
    if (notifDot) {
        const hasUnpaidUrgent = state.bills.some(b => !b.paid && (getBillDueInfo(b).isUrgent || getBillDueInfo(b).isOverdue));
        notifDot.style.display = hasUnpaidUrgent ? 'block' : 'none';
    }

    // Recent transactions (last 5, terbaru ke terlama)
    const recentTx = [...state.transactions].sort(compareTransactionsDesc).slice(0, 5);
    const recentList = document.getElementById('recent-transactions-list');
    if (recentList) {
        recentList.innerHTML = recentTx.map(tx => txHTML(tx)).join('') || emptyState('receipt_long', 'Belum ada transaksi');
        applyStagger(recentList);
    }

    // Render Charts (defer during modal close so animation runs at full 120 FPS)
    if (opts && opts.deferHeavy) {
        if (deferredChartsTimer) clearTimeout(deferredChartsTimer);
        deferredChartsTimer = setTimeout(() => {
            renderCharts();
        }, 190);
    } else {
        renderCharts();
    }

    // Render wallet carousel, recurring quick habits & human-language budget insights on dashboard
    renderWalletCarousel();
    if (typeof renderRecurringHabits === 'function') renderRecurringHabits();
    if (typeof renderDashboardBudgetInsights === 'function') renderDashboardBudgetInsights();
    if (typeof updateBudgetQuickAlertBadge === 'function') updateBudgetQuickAlertBadge();
}

// =====================================================================
//  JAGASAKU CUSTOM FINTECH NUMERIC KEYPAD ENGINE (Input Angka Khusus)
// =====================================================================
const JagaSakuNumpad = (() => {
    const CURRENCY_IDS = new Set([
        'amount', 'bill-amount', 'asset-value', 'shopping-price', 'transfer-amount',
        'transfer-fee', 'debt-amount', 'pay-amount', 'voice-edit-amount',
        'ff-monthly-expense', 'ff-productive-assets', 'ff-passive-income', 'ff-monthly-contrib',
        'ec-item-amount', 'le-target', 'le-saved', 'le-new-subitem-amt', 'le-fund-amount',
        'budget-limit', 'budget-auto-total-pool', 'onb-initial-balance', 'onb-budget-total-input'
    ]);
    const INTEGER_IDS = new Set([
        'bill-due-date', 'challenge-target', 'debt-installments-count',
        'ff-current-age', 'ff-target-age', 'ec-item-duration', 'budget-threshold'
    ]);
    const ACCOUNT_IDS = new Set(['wallet-account-number']);

    let activeInput = null;
    let isInitialized = false;
    let bsHoldTimer = null;
    let bsRepeatTimer = null;

    function safeGetAttr(node, k) {
        if (!node) return '';
        return typeof node.getAttribute === 'function' ? (node.getAttribute(k) || '') : (node[k] || '');
    }

    function safeSetAttr(node, k, v) {
        if (!node) return;
        if (typeof node.setAttribute === 'function') node.setAttribute(k, v);
        else node[k] = v;
    }

    function setBodyNumpadClass(isOpenFlag) {
        if (typeof document !== 'undefined' && document.body && document.body.classList) {
            document.body.classList.toggle('has-numpad-open', !!isOpenFlag);
        }
    }

    function getMode(el) {
        if (!el || el.tagName !== 'INPUT' || el.disabled) return null;
        const type = String(safeGetAttr(el, 'type') || el.type || 'text').toLowerCase();
        if (['hidden', 'radio', 'checkbox', 'file', 'range', 'date', 'time', 'month', 'search'].includes(type)) return null;
        if (typeof el.closest === 'function' && el.closest('#jgs-numpad-overlay')) return null;
        if (el.dataset && el.dataset.numpad === 'off') return null;

        if (el.id === 'app-dialog-input') {
            if (el.dataset?.numpad === 'currency' || (el.classList && el.classList.contains('currency-input'))) return 'currency';
            return null;
        }
        if (el.id === 'converter-amount' || el.dataset?.numpad === 'decimal') return 'decimal';
        if (ACCOUNT_IDS.has(el.id)) return 'account';
        if (CURRENCY_IDS.has(el.id) || (el.classList && (el.classList.contains('currency-input') || el.classList.contains('bdg-auto-limit-input')))) {
            return 'currency';
        }
        if (INTEGER_IDS.has(el.id) || type === 'number') return 'integer';
        return null;
    }

    function bindInput(el) {
        const mode = getMode(el);
        if (!mode) return null;
        if (el.dataset) el.dataset.numpadMode = mode;
        const origType = String(safeGetAttr(el, 'type') || el.type || '').toLowerCase();
        if (origType === 'number') {
            if (el.dataset && el.min !== '' && el.min !== undefined) el.dataset.numpadMin = el.min;
            if (el.dataset && el.max !== '' && el.max !== undefined) el.dataset.numpadMax = el.max;
            el.type = 'tel';
        }
        if (el.dataset && !el.dataset.numpadMin && safeGetAttr(el, 'min')) el.dataset.numpadMin = safeGetAttr(el, 'min');
        if (el.dataset && !el.dataset.numpadMax && safeGetAttr(el, 'max')) el.dataset.numpadMax = safeGetAttr(el, 'max');
        safeSetAttr(el, 'inputmode', 'none');
        return mode;
    }

    function resolveInputLabel(el) {
        if (!el) return 'Masukkan Angka';
        if (el.id && typeof document.querySelector === 'function') {
            const lbl = document.querySelector(`label[for="${el.id}"]`);
            if (lbl) {
                const txt = String(lbl.textContent || '').replace(/\s+/g, ' ').trim();
                if (txt) return txt;
            }
        }
        if (el.id === 'app-dialog-input') {
            const dlgTitle = document.getElementById('app-dialog-title')?.textContent;
            if (dlgTitle) return dlgTitle.trim();
        }
        const ph = String(el.placeholder || '').trim();
        return ph ? `Isi (${ph})` : 'Masukkan Angka';
    }

    function formatPreview(el, mode) {
        const val = String(el?.value || '').trim();
        if (mode === 'currency') {
            const sym = (typeof getActiveCurrency === 'function' ? getActiveCurrency().symbol : 'Rp') || 'Rp';
            const displayVal = val || '0';
            return `${sym} ${displayVal}`;
        }
        return val || '0';
    }

    function updatePreview() {
        const previewEl = document.getElementById('jgs-numpad-preview');
        if (!previewEl || !activeInput) return;
        const mode = getMode(activeInput) || 'currency';
        previewEl.textContent = formatPreview(activeInput, mode);
    }

    function dispatchValueEvents(el, emitChange = false) {
        if (!el || typeof el.dispatchEvent !== 'function' || typeof Event !== 'function') return;
        try {
            el.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (e) { }
        if (emitChange) {
            try {
                el.dispatchEvent(new Event('change', { bubbles: true }));
            } catch (e) { }
        }
    }

    function ensureVisibleAboveNumpad(el) {
        if (!el || typeof el.getBoundingClientRect !== 'function') return;
        const overlay = document.getElementById('jgs-numpad-overlay');
        if (!overlay || typeof overlay.getBoundingClientRect !== 'function') return;
        setTimeout(() => {
            if (!overlay.classList?.contains('active') || activeInput !== el) return;
            const ovTop = overlay.getBoundingClientRect().top;
            const rect = el.getBoundingClientRect();
            if (ovTop > 0 && rect.bottom > ovTop - 18) {
                try {
                    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                } catch (e) { }
            }
        }, 70);
    }

    function releaseReadOnly(el) {
        if (el && el.dataset && el.dataset.jgsTouchRo === '1') {
            el.readOnly = false;
            delete el.dataset.jgsTouchRo;
        }
    }

    function open(el) {
        const mode = bindInput(el);
        if (!mode) return false;

        if (activeInput && activeInput !== el) {
            activeInput.classList?.remove('jgs-numpad-active-field');
            releaseReadOnly(activeInput);
        }

        activeInput = el;
        activeInput.classList?.add('jgs-numpad-active-field');

        const overlay = document.getElementById('jgs-numpad-overlay');
        const labelEl = document.getElementById('jgs-numpad-label');
        const extraKey = document.getElementById('jgs-numpad-extra-key');
        const tripleKey = document.getElementById('jgs-numpad-triple-key');
        if (!overlay) return false;

        if (labelEl) labelEl.textContent = resolveInputLabel(el);

        if (extraKey) {
            const allowDecimal = mode === 'decimal';
            extraKey.textContent = allowDecimal ? '.' : '';
            extraKey.classList?.toggle('is-empty', !allowDecimal);
            safeSetAttr(extraKey, 'aria-hidden', allowDecimal ? 'false' : 'true');
            extraKey.disabled = !allowDecimal;
        }

        if (tripleKey) {
            const maxNum = Number(el.dataset?.numpadMax || 0);
            const hideTriple = mode === 'integer' && maxNum > 0 && maxNum <= 500;
            tripleKey.classList?.toggle('is-empty', hideTriple);
            tripleKey.disabled = hideTriple;
            safeSetAttr(tripleKey, 'aria-hidden', hideTriple ? 'true' : 'false');
        }

        updatePreview();
        overlay.classList?.add('active');
        safeSetAttr(overlay, 'aria-hidden', 'false');
        setBodyNumpadClass(true);
        ensureVisibleAboveNumpad(el);
        return true;
    }

    function applyBoundsIfNeeded(el, mode) {
        if (!el || mode !== 'integer') return;
        const maxNum = Number(el.dataset?.numpadMax || 0);
        const minNum = el.dataset?.numpadMin !== undefined && el.dataset.numpadMin !== '' ? Number(el.dataset.numpadMin) : null;
        if (!el.value) return;
        let num = parseInt(el.value, 10);
        if (isNaN(num)) return;
        if (maxNum > 0 && num > maxNum) num = maxNum;
        if (minNum !== null && !isNaN(minNum) && num < minNum) num = minNum;
        if (String(num) !== el.value) {
            el.value = String(num);
            dispatchValueEvents(el, true);
        }
    }

    function close(silent = false) {
        stopBackspaceHold();
        const overlay = document.getElementById('jgs-numpad-overlay');
        if (overlay) {
            overlay.classList?.remove('active');
            safeSetAttr(overlay, 'aria-hidden', 'true');
        }
        setBodyNumpadClass(false);

        if (activeInput) {
            const el = activeInput;
            const mode = el.dataset?.numpadMode || getMode(el);
            releaseReadOnly(el);
            el.classList?.remove('jgs-numpad-active-field');
            if (!silent && mode) {
                applyBoundsIfNeeded(el, mode);
                dispatchValueEvents(el, true);
            }
            activeInput = null;
            if (!silent && typeof el.blur === 'function') {
                try { el.blur(); } catch (e) { }
            }
        }
    }

    function stopBackspaceHold() {
        if (bsHoldTimer) { clearTimeout(bsHoldTimer); bsHoldTimer = null; }
        if (bsRepeatTimer) { clearInterval(bsRepeatTimer); bsRepeatTimer = null; }
    }

    function pressKey(key) {
        if (!activeInput) return;
        const el = activeInput;
        const mode = getMode(el) || 'currency';

        if (typeof NativeHaptics !== 'undefined' && key !== 'hide') {
            NativeHaptics.impactLight();
        }

        if (key === 'done' || key === 'hide') {
            close(false);
            return;
        }

        if (key === 'clear') {
            el.value = '';
            dispatchValueEvents(el, true);
            updatePreview();
            return;
        }

        if (key === 'backspace') {
            if (mode === 'currency') {
                const digits = String(el.value || '').replace(/\D/g, '');
                const next = digits.slice(0, -1);
                el.value = next && typeof formatNumberWithDots === 'function' ? formatNumberWithDots(next) : next;
            } else {
                el.value = String(el.value || '').slice(0, -1);
            }
            dispatchValueEvents(el, true);
            updatePreview();
            return;
        }

        if (key === 'extra') {
            if (mode !== 'decimal') return;
            const cur = String(el.value || '');
            if (cur.includes('.')) return;
            el.value = cur === '' ? '0.' : (cur + '.');
            dispatchValueEvents(el, true);
            updatePreview();
            return;
        }

        if (mode === 'currency') {
            let digits = String(el.value || '').replace(/\D/g, '');
            if (digits === '0') digits = '';
            if (digits === '' && (key === '0' || key === '000')) {
                el.value = '0';
            } else {
                const nextDigits = (digits + key).slice(0, 15);
                el.value = typeof formatNumberWithDots === 'function' ? formatNumberWithDots(nextDigits) : nextDigits;
            }
        } else if (mode === 'decimal') {
            let cur = String(el.value || '');
            if (cur === '0' && key !== '0' && key !== '000') cur = '';
            const next = (cur + key).slice(0, 16);
            el.value = next;
        } else if (mode === 'account') {
            const digits = String(el.value || '').replace(/\D/g, '');
            el.value = (digits + key).slice(0, 24);
        } else {
            let digits = String(el.value || '').replace(/\D/g, '');
            if (digits === '0') digits = '';
            el.value = digits === '' && key === '0' ? '0' : (digits + key).slice(0, 6);
        }

        dispatchValueEvents(el, true);
        updatePreview();
    }

    function init() {
        if (isInitialized) return;
        isInitialized = true;

        if (typeof document.querySelectorAll === 'function') {
            document.querySelectorAll('input').forEach(el => bindInput(el));
        }

        const overlay = document.getElementById('jgs-numpad-overlay');
        if (overlay && typeof overlay.addEventListener === 'function') {
            overlay.addEventListener('pointerdown', (e) => {
                const btn = typeof e.target?.closest === 'function' ? e.target.closest('[data-numpad-key]') : null;
                if (!btn) return;
                e.preventDefault();
                if (btn.dataset?.numpadKey === 'backspace') {
                    stopBackspaceHold();
                    bsHoldTimer = setTimeout(() => {
                        bsRepeatTimer = setInterval(() => pressKey('backspace'), 75);
                    }, 420);
                }
            });
            overlay.addEventListener('pointerup', stopBackspaceHold);
            overlay.addEventListener('pointercancel', stopBackspaceHold);
            overlay.addEventListener('pointerleave', stopBackspaceHold);

            overlay.addEventListener('click', (e) => {
                const btn = typeof e.target?.closest === 'function' ? e.target.closest('[data-numpad-key]') : null;
                if (!btn || btn.disabled) return;
                e.preventDefault();
                e.stopPropagation();
                pressKey(btn.dataset.numpadKey);
            });
        }

        if (typeof document.addEventListener === 'function') {
            document.addEventListener('pointerdown', (e) => {
                const target = e.target;
                if (!target) return;
                if (typeof target.closest === 'function' && target.closest('#jgs-numpad-overlay')) return;
                const mode = target.tagName === 'INPUT' ? getMode(target) : null;
                if (!mode) {
                    if (activeInput && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
                        close(true);
                    }
                    return;
                }
                bindInput(target);
                if (e.pointerType !== 'mouse' || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) {
                    target.readOnly = true;
                    if (target.dataset) target.dataset.jgsTouchRo = '1';
                }
            }, true);

            document.addEventListener('focusin', (e) => {
                const target = e.target;
                if (!target) return;
                if (typeof target.closest === 'function' && target.closest('#jgs-numpad-overlay')) return;
                const mode = getMode(target);
                if (mode) {
                    open(target);
                } else if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
                    close(true);
                }
            }, true);

            document.addEventListener('click', (e) => {
                const target = e.target;
                if (target && target.tagName === 'INPUT') {
                    if (getMode(target)) {
                        open(target);
                    } else if (activeInput && (!target.closest || !target.closest('#jgs-numpad-overlay'))) {
                        close(true);
                    }
                    return;
                }
                if (activeInput && target && typeof target.closest === 'function') {
                    if (target.closest('#jgs-numpad-overlay')) return;
                    const submitBtn = target.closest('button[type="submit"], input[type="submit"], #app-dialog-confirm-btn');
                    if (submitBtn) {
                        close(false);
                    }
                }
            }, true);

            document.addEventListener('submit', () => {
                if (activeInput) close(false);
            }, true);
        }
    }

    return {
        init,
        open,
        close,
        bindInput,
        getMode,
        pressKey,
        isOpen: () => !!document.getElementById('jgs-numpad-overlay')?.classList.contains('active')
    };
})();
window.JagaSakuNumpad = JagaSakuNumpad;

