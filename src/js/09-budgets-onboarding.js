// ============================================================
// MONTHLY CATEGORY BUDGETING (OPSI 3) & ONBOARDING (OPSI 7)
// ============================================================

let budgetSelectedMonth = '';
const BUDGET_STARTER_CATS = ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan', 'Kopi & Camilan', 'Kesehatan', 'Hiburan'];

function getCurrentYearMonthLocal() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

function getActiveBudgetMonth() {
    if (!budgetSelectedMonth || !/^\d{4}-\d{2}$/.test(budgetSelectedMonth)) {
        budgetSelectedMonth = getCurrentYearMonthLocal();
    }
    return budgetSelectedMonth;
}

function formatBudgetMonthDisplay(ym) {
    const parts = String(ym || getCurrentYearMonthLocal()).split('-');
    const year = parseInt(parts[0], 10) || new Date().getFullYear();
    const monthIdx = (parseInt(parts[1], 10) || 1) - 1;
    const d = new Date(year, monthIdx, 1);
    const locale = (typeof getActiveLocale === 'function') ? getActiveLocale() : 'id-ID';
    try {
        return d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    } catch (e) {
        return ym;
    }
}

window.changeBudgetMonth = function (delta) {
    const currentYm = getActiveBudgetMonth();
    const [yStr, mStr] = currentYm.split('-');
    const d = new Date(parseInt(yStr, 10), (parseInt(mStr, 10) - 1) + Number(delta || 0), 1);
    budgetSelectedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    renderBudgets();
};

const BUDGET_CATEGORY_ALIASES = {
    'makanan': 'makan & minum',
    'makan': 'makan & minum',
    'kuliner': 'makan & minum',
    'minuman': 'kopi & camilan',
    'jajan': 'kopi & camilan',
    'kopi': 'kopi & camilan',
    'snack': 'kopi & camilan',
    'transport': 'transportasi',
    'bensin': 'transportasi',
    'parkir': 'transportasi',
    'ojek': 'transportasi',
    'listrik': 'tagihan',
    'air': 'tagihan',
    'internet': 'tagihan',
    'wifi': 'tagihan',
    'bpjs': 'tagihan',
    'obat': 'kesehatan',
    'dokter': 'kesehatan',
    'klinik': 'kesehatan'
};

function normalizeBudgetCategoryKey(catName) {
    return String(catName || 'Lainnya')
        .replace(/\((?:scan(?:\s*struk)?|suara)\)/ig, '')
        .replace(/^pelunasan\s+hutang:\s*/i, '')
        .trim()
        .toLowerCase() || 'lainnya';
}

function resolveBudgetBucketForTx(txCategory, exactBudgetMap) {
    const rawKey = String(txCategory || 'Lainnya').trim().toLowerCase();
    if (exactBudgetMap.has(rawKey)) return rawKey;
    const strippedKey = normalizeBudgetCategoryKey(txCategory);
    if (exactBudgetMap.has(strippedKey)) return strippedKey;
    const aliasTarget = BUDGET_CATEGORY_ALIASES[strippedKey];
    if (aliasTarget && exactBudgetMap.has(aliasTarget)) return aliasTarget;
    return rawKey;
}

function getMonthlySpentByCategory(ym) {
    const monthPrefix = String(ym || getActiveBudgetMonth());
    const spentMap = {};
    const exactBudgetMap = new Set(
        (state.budgets || []).map(b => String(b.category || '').trim().toLowerCase()).filter(Boolean)
    );
    (state.transactions || []).forEach(tx => {
        if (!tx || tx.type !== 'expense' || tx.isTransfer || tx.isInternalTransfer) return;
        const txDate = String(tx.date || '');
        if (!txDate.startsWith(monthPrefix)) return;
        const bucket = resolveBudgetBucketForTx(tx.category, exactBudgetMap);
        spentMap[bucket] = (spentMap[bucket] || 0) + (Number(tx.amount) || 0);
    });
    return spentMap;
}

function renderBudgetCategoryChips(selectedCat = '') {
    const container = document.getElementById('budget-category-chips');
    if (!container) return;
    const fromChips = (state.settings && state.settings.chips && Array.isArray(state.settings.chips.expense))
        ? state.settings.chips.expense : [];
    const fromTx = (state.transactions || [])
        .filter(tx => tx && tx.type === 'expense' && tx.category && !tx.isTransfer)
        .map(tx => String(tx.category).trim());
    const seen = new Set();
    const uniqueCats = [];
    [...fromChips, ...BUDGET_STARTER_CATS, ...fromTx].forEach(c => {
        const clean = String(c || '').trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            uniqueCats.push(clean);
        }
    });

    const targetLower = String(selectedCat || '').trim().toLowerCase();
    container.innerHTML = uniqueCats.slice(0, 14).map(cat => {
        const isActive = targetLower && cat.toLowerCase() === targetLower;
        return `<button type="button" class="chip ${isActive ? 'selected' : ''}" onclick="selectBudgetCategoryChip('${escapeHTML(cat)}')">${escapeHTML(cat)}</button>`;
    }).join('');
}

window.selectBudgetCategoryChip = function (catName) {
    const input = document.getElementById('budget-category');
    if (input) input.value = catName;
    renderBudgetCategoryChips(catName);
};

function renderBudgets() {
    const listEl = document.getElementById('budgets-list');
    const monthLabelEl = document.getElementById('budget-month-label');
    const totalSummaryEl = document.getElementById('budget-total-summary');
    const remainingTextEl = document.getElementById('budget-remaining-text');
    const overallBadgeEl = document.getElementById('budget-overall-badge');
    const totalBarEl = document.getElementById('budget-total-bar');
    const dangerChipEl = document.getElementById('budget-count-danger');
    const warningChipEl = document.getElementById('budget-count-warning');
    const safeChipEl = document.getElementById('budget-count-safe');

    const ym = getActiveBudgetMonth();
    if (monthLabelEl) monthLabelEl.textContent = formatBudgetMonthDisplay(ym);

    const budgets = Array.isArray(state.budgets) ? state.budgets : [];
    const spentMap = getMonthlySpentByCategory(ym);

    let totalLimit = 0;
    let totalSpentInBudgets = 0;
    let dangerCount = 0;
    let warningCount = 0;
    let safeCount = 0;

    const enriched = budgets.map(b => {
        const limit = Math.max(0, Number(b.limitAmount) || 0);
        const threshold = Math.min(100, Math.max(10, Number(b.alertThreshold) || 80));
        const spent = spentMap[String(b.category || '').trim().toLowerCase()] || 0;
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : (spent > 0 ? 100 : 0);
        let statusClass = 'is-safe';
        let statusText = t('budget_status_safe');
        if (pct >= 100) {
            statusClass = 'is-danger';
            statusText = t('budget_status_danger');
            dangerCount++;
        } else if (pct >= threshold) {
            statusClass = 'is-warning';
            statusText = t('budget_status_warning');
            warningCount++;
        } else {
            safeCount++;
        }
        totalLimit += limit;
        totalSpentInBudgets += spent;
        return { budget: b, limit, threshold, spent, pct, statusClass, statusText };
    });

    if (totalSummaryEl) {
        totalSummaryEl.textContent = `${formatCurrency(totalSpentInBudgets)} / ${formatCurrency(totalLimit)}`;
    }
    if (remainingTextEl) {
        const diff = totalLimit - totalSpentInBudgets;
        remainingTextEl.textContent = diff >= 0
            ? `${t('budget_remaining_prefix')} ${formatCurrency(diff)}`
            : `${t('budget_over_prefix')} ${formatCurrency(Math.abs(diff))}`;
    }

    const totalPct = totalLimit > 0 ? Math.round((totalSpentInBudgets / totalLimit) * 100) : 0;
    if (totalBarEl) {
        totalBarEl.style.width = `${Math.min(100, Math.max(0, totalPct))}%`;
        totalBarEl.className = `budget-progress-fill ${totalPct >= 100 ? 'is-danger' : (totalPct >= 80 ? 'is-warning' : 'is-safe')}`;
    }
    if (overallBadgeEl) {
        const oClass = totalPct >= 100 ? 'is-danger' : (totalPct >= 80 ? 'is-warning' : 'is-safe');
        const oText = totalLimit === 0
            ? '0%'
            : (totalPct >= 100 ? `${t('budget_status_danger')} (${totalPct}%)` : (totalPct >= 80 ? `${t('budget_status_warning')} (${totalPct}%)` : `${totalPct}%`));
        overallBadgeEl.className = `budget-status-pill ${oClass}`;
        overallBadgeEl.textContent = oText;
    }

    if (dangerChipEl) dangerChipEl.textContent = `${dangerCount} ${t('budget_chip_over')}`;
    if (warningChipEl) warningChipEl.textContent = `${warningCount} ${t('budget_chip_warn')}`;
    if (safeChipEl) safeChipEl.textContent = `${safeCount} ${t('budget_chip_safe')}`;

    syncBudgetAlarmToolbarUI();
    renderBudgetAlarmBanner(enriched);
    updateBudgetQuickAlertBadge(enriched);

    if (!listEl) return;
    if (enriched.length === 0) {
        listEl.innerHTML = emptyState(
            'donut_large',
            t('budget_empty_title'),
            t('budget_empty_desc'),
            t('budget_btn_add'),
            'openBudgetModal()'
        );
        return;
    }

    listEl.innerHTML = enriched.map(item => {
        const { budget, limit, threshold, spent, pct, statusClass, statusText } = item;
        const diff = limit - spent;
        const remLabel = diff >= 0
            ? `${t('budget_remaining_prefix')} ${formatCurrency(diff)}`
            : `${t('budget_over_prefix')} ${formatCurrency(Math.abs(diff))}`;
        const fillPct = Math.min(100, Math.max(0, pct));
        const alarmOn = isBudgetAlarmEnabled() && budget.alarmEnabled !== false;

        return `
            <div class="budget-card" data-budget-id="${escapeHTML(budget.id)}">
                <div class="budget-card-head">
                    <div>
                        <h4 class="budget-card-title">${escapeHTML(budget.category)}</h4>
                        ${budget.notes ? `<div class="budget-card-note">${escapeHTML(budget.notes)}</div>` : ''}
                    </div>
                    <span class="budget-status-pill ${statusClass}">${escapeHTML(statusText)} · ${pct}%</span>
                </div>
                <div class="budget-card-metrics">
                    <span class="budget-card-spent tabular-nums">${formatCurrency(spent)}</span>
                    <span class="budget-card-limit tabular-nums">${t('budget_of_limit')} ${formatCurrency(limit)} (${t('budget_alert_at')} ${threshold}%)</span>
                </div>
                <div class="budget-progress-track">
                    <div class="budget-progress-fill ${statusClass}" style="width:${fillPct}%;"></div>
                </div>
                <div class="budget-card-foot">
                    <span class="budget-card-rem ${diff < 0 ? 'is-over' : ''}">${escapeHTML(remLabel)}<span class="budget-card-alarm-chip ${alarmOn ? '' : 'is-muted'}">${alarmOn ? '🔔 Alarm' : '🔕 Senyap'}</span></span>
                    <div class="budget-card-actions">
                        <button type="button" class="budget-icon-btn" onclick="editBudget('${escapeJsAttrArg(budget.id)}')" aria-label="Edit anggaran">
                            <span class="material-symbols-outlined" style="font-size:18px;">edit</span>
                        </button>
                        <button type="button" class="budget-icon-btn is-delete" onclick="deleteBudget('${escapeJsAttrArg(budget.id)}')" aria-label="Hapus anggaran">
                            <span class="material-symbols-outlined" style="font-size:18px;">delete</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}
window.renderBudgets = renderBudgets;

window.setBudgetThresholdPreset = function (pct) {
    const val = Math.min(100, Math.max(10, parseInt(pct, 10) || 80));
    const input = document.getElementById('budget-threshold');
    if (input) input.value = String(val);
    document.querySelectorAll('.budget-thresh-chip').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.textContent, 10) === val);
    });
};

window.openBudgetModal = function (editId = '') {
    const idEl = document.getElementById('budget-edit-id');
    const catEl = document.getElementById('budget-category');
    const limitEl = document.getElementById('budget-limit');
    const threshEl = document.getElementById('budget-threshold');
    const alarmEl = document.getElementById('budget-alarm-enabled');
    const notesEl = document.getElementById('budget-notes');
    const prefixEl = document.getElementById('budget-amount-prefix');
    const titleEl = document.getElementById('budget-modal-title');

    if (prefixEl && typeof getCurrencySymbol === 'function') {
        prefixEl.textContent = getCurrencySymbol();
    }

    if (editId) {
        const found = (state.budgets || []).find(b => b.id === editId);
        if (found) {
            if (idEl) idEl.value = found.id;
            if (catEl) catEl.value = found.category;
            if (limitEl) limitEl.value = formatNumberWithDots(found.limitAmount);
            if (threshEl) threshEl.value = String(found.alertThreshold || 80);
            if (alarmEl) alarmEl.checked = found.alarmEnabled !== false;
            window.setBudgetThresholdPreset(found.alertThreshold || 80);
            if (notesEl) notesEl.value = found.notes || '';
            if (titleEl) titleEl.textContent = t('budget_modal_edit');
            renderBudgetCategoryChips(found.category);
            openModal('budget-modal');
            return;
        }
    }

    if (idEl) idEl.value = '';
    if (catEl) catEl.value = '';
    if (limitEl) limitEl.value = '';
    if (threshEl) threshEl.value = '80';
    if (alarmEl) alarmEl.checked = true;
    window.setBudgetThresholdPreset(80);
    if (notesEl) notesEl.value = '';
    if (titleEl) titleEl.textContent = t('budget_modal_add');
    renderBudgetCategoryChips('');
    openModal('budget-modal');
};

window.editBudget = function (id) {
    window.openBudgetModal(id);
};

window.deleteBudget = async function (id) {
    const target = (state.budgets || []).find(b => b.id === id);
    if (!target) return;
    const ok = await showAppConfirm({
        title: t('budget_delete_confirm_title'),
        message: `${t('budget_delete_confirm_msg')} "${target.category}"?`,
        confirmText: 'Hapus',
        tone: 'danger',
        danger: true,
        icon: 'delete'
    });
    if (!ok) return;
    state.budgets = (state.budgets || []).filter(b => b.id !== id);
    saveData('Anggaran kategori dihapus.', 'info');
    renderBudgets();
};

const BUDGET_PLANNER_WEIGHTS = {
    'Makan & Minum': 0.35,
    'Transportasi': 0.15,
    'Belanja': 0.15,
    'Tagihan': 0.20,
    'Kopi & Camilan': 0.05,
    'Kesehatan': 0.05,
    'Hiburan': 0.05
};

let autoBudgetDraftRows = [];

function isCleanBudgetCategoryName(name) {
    const clean = String(name || '').trim();
    if (!clean || clean.length > 36) return false;
    return !/\((?:scan(?:\s*struk)?|suara)\)|^life\s*event:/i.test(clean);
}

function buildAutoBudgetDraftRows(includeHistory = false) {
    const existingLower = new Set((state.budgets || []).map(b => String(b.category || '').trim().toLowerCase()));
    const ym = getActiveBudgetMonth();
    const spentMap = includeHistory ? getMonthlySpentByCategory(ym) : {};

    const candidateMap = new Map();
    const chipsExp = (state.settings && state.settings.chips && Array.isArray(state.settings.chips.expense))
        ? state.settings.chips.expense : [];
    [...BUDGET_STARTER_CATS, ...chipsExp].forEach(cat => {
        const clean = String(cat || '').trim();
        const k = clean.toLowerCase();
        if (clean && isCleanBudgetCategoryName(clean) && !existingLower.has(k) && !candidateMap.has(k)) {
            candidateMap.set(k, clean);
        }
    });

    if (includeHistory) {
        (state.transactions || []).forEach(tx => {
            if (!tx || tx.type !== 'expense' || tx.isTransfer || !tx.category) return;
            const cat = String(tx.category).trim();
            const k = cat.toLowerCase();
            if (isCleanBudgetCategoryName(cat) && !existingLower.has(k) && !candidateMap.has(k)) {
                candidateMap.set(k, cat);
            }
        });
    }

    const curr = (state.settings && state.settings.currency) ? state.settings.currency : 'IDR';
    const roundStep = curr === 'IDR' ? 50000 : (curr === 'JPY' || curr === 'KRW' || curr === 'VND' ? 1000 : 10);
    const defaultPool = curr === 'IDR' ? 4000000 : (curr === 'JPY' || curr === 'KRW' ? 60000 : 600);

    const rows = [];
    for (const [k, catName] of candidateMap.entries()) {
        if (rows.length >= 8) break;
        const weight = BUDGET_PLANNER_WEIGHTS[catName] || 0.12;
        const planDefault = Math.max(roundStep, Math.round((defaultPool * weight) / roundStep) * roundStep);
        const histSpent = includeHistory ? (spentMap[k] || 0) : 0;
        const limitAmount = (includeHistory && histSpent > 0)
            ? Math.max(roundStep, Math.ceil((histSpent * 1.2) / roundStep) * roundStep)
            : planDefault;
        rows.push({
            category: catName,
            checked: rows.length < 4,
            limitAmount
        });
    }
    return rows;
}

function renderAutoBudgetRows() {
    const listEl = document.getElementById('budget-auto-list');
    if (!listEl) return;
    if (autoBudgetDraftRows.length === 0) {
        listEl.innerHTML = `<div style="padding:12px; text-align:center; font-size:0.78rem; color:var(--text-secondary);">${escapeHTML(t('budget_suggest_none'))}</div>`;
        return;
    }
    listEl.innerHTML = autoBudgetDraftRows.map((row, idx) => `
        <div class="bdg-auto-row">
            <label class="bdg-auto-check-wrap">
                <input type="checkbox" ${row.checked ? 'checked' : ''} onchange="toggleAutoBudgetRowCheck(${idx}, this.checked)">
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(row.category)}</span>
            </label>
            <input type="tel" class="bdg-auto-limit-input" inputmode="numeric" value="${formatNumberWithDots(row.limitAmount)}" onchange="updateAutoBudgetRowLimit(${idx}, this)" oninput="formatInputCurrency(this)">
        </div>
    `).join('');
}

window.toggleAutoBudgetRowCheck = function (idx, checked) {
    if (autoBudgetDraftRows[idx]) autoBudgetDraftRows[idx].checked = !!checked;
};

window.updateAutoBudgetRowLimit = function (idx, inputEl) {
    if (autoBudgetDraftRows[idx]) {
        autoBudgetDraftRows[idx].limitAmount = Math.max(0, parseFormattedInput(inputEl.value));
    }
};

window.toggleAutoBudgetHistoryMode = function (includeHistory) {
    autoBudgetDraftRows = buildAutoBudgetDraftRows(!!includeHistory);
    renderAutoBudgetRows();
};

window.distributeAutoBudgetTotal = function () {
    const poolInput = document.getElementById('budget-auto-total-pool');
    const totalPool = parseFormattedInput(poolInput?.value || '0');
    const selected = autoBudgetDraftRows.filter(r => r.checked);
    if (totalPool <= 0 || selected.length === 0) {
        showToast('Masukkan total rencana anggaran dan pilih minimal 1 kategori.', 'warning');
        return;
    }
    const curr = (state.settings && state.settings.currency) ? state.settings.currency : 'IDR';
    const step = curr === 'IDR' ? 25000 : 5;
    let weightSum = 0;
    selected.forEach(r => { weightSum += (BUDGET_PLANNER_WEIGHTS[r.category] || 0.15); });
    selected.forEach(r => {
        const w = BUDGET_PLANNER_WEIGHTS[r.category] || 0.15;
        const raw = (totalPool * w) / (weightSum || 1);
        r.limitAmount = Math.max(step, Math.round(raw / step) * step);
    });
    renderAutoBudgetRows();
    showToast('Batas kategori berhasil dibagi proporsional!', 'success');
};

window.openAutoBudgetPlanner = function () {
    const histChk = document.getElementById('budget-auto-include-history');
    if (histChk) histChk.checked = false;
    const prefixEl = document.getElementById('budget-auto-prefix');
    if (prefixEl && typeof getCurrencySymbol === 'function') {
        prefixEl.textContent = getCurrencySymbol();
    }
    autoBudgetDraftRows = buildAutoBudgetDraftRows(false);
    renderAutoBudgetRows();
    openModal('budget-auto-modal');
};

window.suggestBudgetsFromExpenses = function (opts = {}) {
    const includeHistory = Boolean(opts && opts.includeHistory === true);
    const sourceRows = Array.isArray(opts?.selectedItems)
        ? opts.selectedItems
        : buildAutoBudgetDraftRows(includeHistory).slice(0, 4);

    if (sourceRows.length === 0) {
        showToast(t('budget_suggest_none'), 'info');
        return 0;
    }

    const existingLower = new Set((state.budgets || []).map(b => String(b.category || '').trim().toLowerCase()));
    let added = 0;
    if (!Array.isArray(state.budgets)) state.budgets = [];
    for (const row of sourceRows) {
        const catName = String(row.category || '').trim();
        const k = catName.toLowerCase();
        const limitAmount = Math.max(0, Number(row.limitAmount) || 0);
        if (!catName || existingLower.has(k) || limitAmount <= 0) continue;
        existingLower.add(k);
        state.budgets.push({
            id: `bdg_${Date.now()}_${added}`,
            category: catName,
            limitAmount,
            alertThreshold: 80,
            notes: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });
        added++;
    }

    if (added > 0) {
        saveData(`${added} ${t('budget_suggest_added')}`, 'success');
        renderBudgets();
    } else {
        showToast(t('budget_suggest_none'), 'info');
    }
    return added;
};

function isBudgetAlarmEnabled() {
    return !(state && state.settings && state.settings.budgetAlarmEnabled === false);
}

function syncBudgetAlarmToolbarUI() {
    const btn = document.getElementById('budget-alarm-toggle-btn');
    const icon = document.getElementById('budget-alarm-toggle-icon');
    const label = document.getElementById('budget-alarm-toggle-label');
    const on = isBudgetAlarmEnabled();
    if (btn) {
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (icon) icon.textContent = on ? 'notifications_active' : 'notifications_off';
    if (label) label.textContent = on ? 'Alarm Aktif' : 'Alarm Senyap';
}

window.toggleBudgetAlarmGlobal = function () {
    if (!state.settings || typeof state.settings !== 'object') state.settings = {};
    const nextVal = !isBudgetAlarmEnabled();
    state.settings.budgetAlarmEnabled = nextVal;
    saveData(nextVal ? '🔔 Alarm batas anggaran diaktifkan.' : '🔕 Alarm batas anggaran disenyapkan.', nextVal ? 'success' : 'info');
    syncBudgetAlarmToolbarUI();
    renderBudgets();
    if (nextVal) playBudgetAlarmTone('warning');
};

function playBudgetAlarmTone(level = 'warning') {
    if (!isBudgetAlarmEnabled()) return;
    try {
        const AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const pattern = level === 'error'
            ? [{ f: 1046.5, t: 0, d: 0.14 }, { f: 880, t: 0.18, d: 0.14 }, { f: 1046.5, t: 0.36, d: 0.22 }]
            : [{ f: 784, t: 0, d: 0.12 }, { f: 987.77, t: 0.16, d: 0.16 }];
        pattern.forEach(step => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(step.f, ctx.currentTime + step.t);
            gain.gain.setValueAtTime(0.001, ctx.currentTime + step.t);
            gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + step.t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + step.t + step.d);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + step.t);
            osc.stop(ctx.currentTime + step.t + step.d + 0.02);
        });
        setTimeout(() => { try { ctx.close(); } catch (e) {} }, 800);
    } catch (e) { }
}
window.playBudgetAlarmTone = playBudgetAlarmTone;

async function triggerBudgetAlarmNotification(alertData) {
    if (!alertData || !isBudgetAlarmEnabled()) return;
    const title = alertData.level === 'error'
        ? `🚨 Alarm Overbudget: ${alertData.category}`
        : `⚡ Pengingat Batas Anggaran: ${alertData.category}`;
    const body = alertData.message;
    try {
        if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
            const { LocalNotifications } = window.Capacitor.Plugins;
            await LocalNotifications.schedule({
                notifications: [{
                    id: 73000 + Math.abs(String(alertData.category || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 900,
                    title,
                    body,
                    channelId: 'budget-alarms',
                    smallIcon: 'ic_stat_icon',
                    extra: { action: 'open_budgets', category: alertData.category },
                    schedule: { at: new Date(Date.now() + 250) }
                }]
            });
            return;
        }
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(title, { body });
        }
    } catch (e) { }
}

function getCurrentMonthBudgetAlerts(enrichedOverride = null) {
    const ym = getCurrentYearMonthLocal();
    const spentMap = getMonthlySpentByCategory(ym);
    const items = enrichedOverride || (state.budgets || []).map(b => {
        const limit = Math.max(0, Number(b.limitAmount) || 0);
        const threshold = Math.min(100, Math.max(10, Number(b.alertThreshold) || 80));
        const spent = spentMap[String(b.category || '').trim().toLowerCase()] || 0;
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : (spent > 0 ? 100 : 0);
        return {
            budget: b,
            limit,
            threshold,
            spent,
            pct,
            statusClass: pct >= 100 ? 'is-danger' : (pct >= threshold ? 'is-warning' : 'is-safe')
        };
    });
    return items.filter(it => it.statusClass === 'is-danger' || it.statusClass === 'is-warning');
}

function updateBudgetQuickAlertBadge(enrichedOverride = null) {
    const badge = document.getElementById('budget-quick-alarm-badge');
    if (!badge) return;
    const alerts = getCurrentMonthBudgetAlerts(enrichedOverride);
    const hasOver = alerts.some(a => a.statusClass === 'is-danger');
    if (alerts.length > 0) {
        badge.style.display = 'flex';
        badge.textContent = String(alerts.length);
        badge.style.background = hasOver ? '#EF4444' : '#F59E0B';
    } else {
        badge.style.display = 'none';
    }
}
window.updateBudgetQuickAlertBadge = updateBudgetQuickAlertBadge;

function renderBudgetAlarmBanner(enriched) {
    const banner = document.getElementById('budget-alarm-banner');
    const titleEl = document.getElementById('budget-alarm-banner-title');
    const descEl = document.getElementById('budget-alarm-banner-desc');
    if (!banner || !titleEl || !descEl) return;

    const alerts = (enriched || []).filter(i => i.statusClass === 'is-danger' || i.statusClass === 'is-warning');
    if (alerts.length === 0) {
        banner.style.display = 'none';
        return;
    }
    const overList = alerts.filter(a => a.statusClass === 'is-danger');
    const warnList = alerts.filter(a => a.statusClass === 'is-warning');
    banner.style.display = 'flex';
    banner.classList.toggle('is-warning', overList.length === 0);

    if (overList.length > 0) {
        titleEl.textContent = `🚨 ${overList.length} Anggaran Melebihi Batas!`;
        descEl.textContent = overList.slice(0, 2).map(a => `${a.budget.category} (${a.pct}%)`).join(', ')
            + (warnList.length > 0 ? ` · ${warnList.length} kategori waspada` : '');
    } else {
        titleEl.textContent = `⚡ ${warnList.length} Anggaran Mendekati Batas`;
        descEl.textContent = warnList.slice(0, 2).map(a => `${a.budget.category} (${a.pct}%)`).join(', ');
    }
}

window.openBudgetAlarmModal = function (singleAlert = null) {
    const listEl = document.getElementById('budget-alarm-modal-list');
    const titleEl = document.getElementById('budget-alarm-modal-title');
    const subEl = document.getElementById('budget-alarm-modal-sub');
    if (!listEl) return;

    const alerts = singleAlert
        ? [{
            budget: { id: singleAlert.id || '', category: singleAlert.category },
            spent: singleAlert.spent,
            limit: singleAlert.limit,
            pct: singleAlert.pct,
            statusClass: singleAlert.level === 'error' ? 'is-danger' : 'is-warning'
        }]
        : getCurrentMonthBudgetAlerts();

    if (alerts.length === 0) return;
    const hasOver = alerts.some(a => a.statusClass === 'is-danger');
    if (titleEl) titleEl.textContent = hasOver ? '🚨 Alarm: Anggaran Terlampaui!' : '⚡ Pengingat Batas Anggaran';
    if (subEl) subEl.textContent = hasOver
        ? 'Pengeluaran Anda telah melampaui batas kategori bulan ini'
        : 'Pengeluaran mendekati batas maksimal yang Anda tetapkan';

    listEl.innerHTML = alerts.map(a => {
        const isOver = a.statusClass === 'is-danger';
        const diff = Math.abs((a.limit || 0) - (a.spent || 0));
        return `
            <div class="bdg-alarm-item-card ${isOver ? '' : 'is-warning'}">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                    <strong style="font-size:0.9rem; color:var(--text-primary);">${escapeHTML(a.budget.category)}</strong>
                    <span class="budget-status-pill ${a.statusClass}">${a.pct}%</span>
                </div>
                <div style="font-size:0.78rem; color:var(--text-secondary); margin-bottom:6px;">
                    Terpakai <strong>${formatCurrency(a.spent)}</strong> dari batas <strong>${formatCurrency(a.limit)}</strong>
                    ${isOver ? ` · <span style="color:#DC2626; font-weight:700;">Lebih ${formatCurrency(diff)}</span>` : ` · Sisa ${formatCurrency(diff)}`}
                </div>
                <div class="budget-progress-track">
                    <div class="budget-progress-fill ${a.statusClass}" style="width:${Math.min(100, a.pct)}%;"></div>
                </div>
            </div>
        `;
    }).join('');
    openModal('budget-alarm-modal');
};

function checkBudgetAlertAfterExpense(tx) {
    if (!tx || tx.type !== 'expense' || tx.isTransfer || tx.isInternalTransfer) return { triggered: false };
    const catClean = String(tx.category || '').trim();
    if (!catClean) return { triggered: false };

    const budgets = Array.isArray(state.budgets) ? state.budgets : [];
    const exactMap = new Set(budgets.map(b => String(b.category || '').trim().toLowerCase()).filter(Boolean));
    const bucketKey = resolveBudgetBucketForTx(catClean, exactMap);
    const matched = budgets.find(b => String(b.category || '').trim().toLowerCase() === bucketKey);
    if (!matched || !(Number(matched.limitAmount) > 0)) return { triggered: false };

    const ym = String(tx.date || getCurrentYearMonthLocal()).slice(0, 7);
    const spent = getMonthlySpentByCategory(ym)[bucketKey] || 0;
    const limit = Number(matched.limitAmount);
    const threshold = Math.min(100, Math.max(10, Number(matched.alertThreshold) || 80));
    const pct = Math.round((spent / limit) * 100);

    let level = null;
    let message = '';
    if (pct >= 100) {
        level = 'error';
        message = `🚨 ALARM ANGGARAN "${matched.category}" melebihi batas (${pct}% · ${formatCurrency(spent)} / ${formatCurrency(limit)})!`;
    } else if (pct >= threshold) {
        level = 'warning';
        message = `⚡ Anggaran "${matched.category}" mencapai ${pct}% (${formatCurrency(spent)} / ${formatCurrency(limit)})!`;
    }

    updateBudgetQuickAlertBadge();

    if (level) {
        const alertObj = {
            id: matched.id,
            category: matched.category,
            pct,
            spent,
            limit,
            threshold,
            level,
            message,
            alarmFired: false,
            timestamp: Date.now()
        };
        window._lastBudgetAlert = alertObj;
        const canRing = isBudgetAlarmEnabled() && matched.alarmEnabled !== false;
        showToast(message, level);

        if (canRing) {
            alertObj.alarmFired = true;
            playBudgetAlarmTone(level);
            triggerBudgetAlarmNotification(alertObj);
            if (typeof NativeHaptics !== 'undefined') {
                if (level === 'error' && typeof NativeHaptics.notificationError === 'function') NativeHaptics.notificationError();
                else if (typeof NativeHaptics.notificationWarning === 'function') NativeHaptics.notificationWarning();
            }
            if (level === 'error' && typeof document !== 'undefined' && document.getElementById('budget-alarm-modal')) {
                window.openBudgetAlarmModal(alertObj);
            }
        }
        return { triggered: true, level, pct, spent, limit, message, alarmFired: alertObj.alarmFired };
    }
    return { triggered: false, pct, spent, limit };
}
window.checkBudgetAlertAfterExpense = checkBudgetAlertAfterExpense;

function bindBudgetForm() {
    const form = document.getElementById('budget-form');
    if (!form || form.dataset.bound === '1') return;
    form.dataset.bound = '1';

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const editId = (document.getElementById('budget-edit-id')?.value || '').trim();
        const category = (document.getElementById('budget-category')?.value || '').trim();
        const limitAmount = parseFormattedInput(document.getElementById('budget-limit')?.value || '0');
        const thresholdRaw = parseInt(document.getElementById('budget-threshold')?.value || '80', 10);
        const alertThreshold = Math.min(100, Math.max(10, isNaN(thresholdRaw) ? 80 : thresholdRaw));
        const alarmEl = document.getElementById('budget-alarm-enabled');
        const alarmEnabled = alarmEl ? !!alarmEl.checked : true;
        const notes = (document.getElementById('budget-notes')?.value || '').trim();

        if (!category) {
            showToast('Masukkan nama kategori pengeluaran.', 'warning');
            return;
        }
        if (limitAmount <= 0) {
            showToast('Masukkan batas anggaran bulanan yang valid.', 'warning');
            return;
        }

        if (!Array.isArray(state.budgets)) state.budgets = [];
        const duplicate = state.budgets.find(b =>
            b.id !== editId && String(b.category || '').trim().toLowerCase() === category.toLowerCase()
        );

        if (editId) {
            const target = state.budgets.find(b => b.id === editId);
            if (target) {
                target.category = category;
                target.limitAmount = limitAmount;
                target.alertThreshold = alertThreshold;
                target.alarmEnabled = alarmEnabled;
                target.notes = notes;
                target.updatedAt = new Date().toISOString();
            }
        } else if (duplicate) {
            duplicate.limitAmount = limitAmount;
            duplicate.alertThreshold = alertThreshold;
            duplicate.alarmEnabled = alarmEnabled;
            if (notes) duplicate.notes = notes;
            duplicate.updatedAt = new Date().toISOString();
        } else {
            state.budgets.push({
                id: `bdg_${Date.now()}`,
                category,
                limitAmount,
                alertThreshold,
                alarmEnabled,
                notes,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            });
        }

        closeModal('budget-modal');
        saveData('Anggaran bulanan berhasil disimpan!', 'success');
        renderBudgets();
    });

    const autoForm = document.getElementById('budget-auto-form');
    if (autoForm && autoForm.dataset.bound !== '1') {
        autoForm.dataset.bound = '1';
        autoForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const chosen = autoBudgetDraftRows.filter(r => r.checked && Number(r.limitAmount) > 0);
            if (chosen.length === 0) {
                showToast('Pilih minimal 1 pos rencana anggaran dengan batas nominal valid.', 'warning');
                return;
            }
            const addedCount = suggestBudgetsFromExpenses({ selectedItems: chosen });
            if (addedCount > 0) {
                closeModal('budget-auto-modal');
            }
        });
    }
}

// ============================================================
// 3-STEP NEW-USER ONBOARDING WIZARD (OPSI 7)
// ============================================================

const ONBOARDING_KEY = 'cashflow_onboarded';
let currentOnboardingStep = 1;
let selectedOnboardingColor = '#38BDF8';
let selectedOnboardingCats = ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan'];
let selectedOnboardingGoal = 'control_spending';
let selectedOnboardingSavingsPct = 20;
let selectedOnboardingWalletType = 'cash';
let hasCustomOnboardingWalletName = false;

function shouldShowOnboarding() {
    if (localStorage.getItem(ONBOARDING_KEY) === '1') return false;
    const hasData = (state.transactions && state.transactions.length > 0) ||
        (state.bills && state.bills.length > 0) ||
        (state.assets && state.assets.length > 0) ||
        (state.budgets && state.budgets.length > 0) ||
        (state.debts && state.debts.length > 0);
    return !hasData;
}
window.shouldShowOnboarding = shouldShowOnboarding;

function getOnboardingCategoryEmoji(cat) {
    const c = String(cat || '').toLowerCase();
    if (c.includes('makan') || c.includes('food')) return '🍽️';
    if (c.includes('kopi') || c.includes('jajan') || c.includes('coffee')) return '☕';
    if (c.includes('transport') || c.includes('bensin')) return '🚗';
    if (c.includes('belanja') || c.includes('shop')) return '🛍️';
    if (c.includes('tagihan') || c.includes('listrik')) return '⚡';
    if (c.includes('hiburan') || c.includes('game')) return '🎮';
    if (c.includes('sehat') || c.includes('obat')) return '🏥';
    if (c.includes('invest') || c.includes('tabung')) return '📈';
    return '🏷️';
}

function renderOnboardingStarterCategories() {
    const grid = document.getElementById('onb-starter-categories');
    if (!grid) return;
    grid.innerHTML = BUDGET_STARTER_CATS.map(cat => {
        const selected = selectedOnboardingCats.includes(cat);
        const emoji = getOnboardingCategoryEmoji(cat);
        return `
            <button type="button" class="onb-cat-chip ${selected ? 'selected' : ''}" onclick="toggleOnboardingStarterCategory('${escapeHTML(cat)}')">
                <span aria-hidden="true">${emoji}</span>
                <span>${escapeHTML(cat)}</span>
            </button>
        `;
    }).join('');
}

window.toggleOnboardingStarterCategory = function (cat) {
    if (selectedOnboardingCats.includes(cat)) {
        if (selectedOnboardingCats.length > 1) {
            selectedOnboardingCats = selectedOnboardingCats.filter(c => c !== cat);
        }
    } else {
        selectedOnboardingCats.push(cat);
    }
    renderOnboardingStarterCategories();
    updateOnboardingLivePreviews();
};

window.selectOnboardingWalletColor = function (colorHex) {
    selectedOnboardingColor = colorHex || '#38BDF8';
    const hidden = document.getElementById('onb-wallet-color');
    if (hidden) hidden.value = selectedOnboardingColor;
    document.querySelectorAll('#onb-color-swatches .onb-swatch').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.color === selectedOnboardingColor);
    });
    updateOnboardingLivePreviews();
};

window.selectOnboardingPrimaryGoal = function (goalKey) {
    const allowed = ['control_spending', 'emergency_fund', 'debt_free', 'grow_wealth'];
    selectedOnboardingGoal = allowed.includes(goalKey) ? goalKey : 'control_spending';
    document.querySelectorAll('#onb-goal-grid .onb-goal-card').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.goal === selectedOnboardingGoal);
    });
    const recPct = selectedOnboardingGoal === 'emergency_fund' ? 30 : (selectedOnboardingGoal === 'grow_wealth' ? 30 : 20);
    window.setOnboardingSavingsTarget(recPct, false);
    updateOnboardingLivePreviews();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.setOnboardingSavingsTarget = function (pct, withHaptic = true) {
    const clamped = Math.max(10, Math.min(50, Number(pct) || 20));
    selectedOnboardingSavingsPct = clamped;
    document.querySelectorAll('#onb-savings-pills .onb-sav-pill').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.pct) === clamped);
    });
    updateOnboardingLivePreviews();
    if (withHaptic && typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.onOnboardingWalletNameTyped = function () {
    hasCustomOnboardingWalletName = true;
};

window.selectOnboardingWalletPreset = function (wType, suggestedName) {
    selectedOnboardingWalletType = wType || 'cash';
    document.querySelectorAll('#onb-wallet-presets .onb-wtype-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.wtype === selectedOnboardingWalletType);
    });
    const typeMeta = (typeof getWalletTypeMeta === 'function')
        ? getWalletTypeMeta(selectedOnboardingWalletType)
        : { shortBadge: 'TUNAI', suggestedName: 'Tunai', icon: 'wallet' };
    const badgeEl = document.getElementById('onb-card-type-badge');
    if (badgeEl) badgeEl.textContent = typeMeta.shortBadge || 'DOMPET';
    const iconPreviewEl = document.getElementById('onb-card-icon-preview');
    if (iconPreviewEl) iconPreviewEl.textContent = typeMeta.icon || 'wallet';
    const wInput = document.getElementById('onb-wallet-name');
    if (wInput && (!hasCustomOnboardingWalletName || !wInput.value.trim())) {
        wInput.value = suggestedName || typeMeta.suggestedName || 'Tunai';
    }
    updateOnboardingLivePreviews();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.toggleOnboardingBudgetSetup = function () {
    const chk = document.getElementById('onb-budget-check');
    const cfg = document.getElementById('onb-budget-config');
    if (cfg) cfg.style.display = (chk && chk.checked) ? 'block' : 'none';
    updateOnboardingLivePreviews();
};

window.setOnboardingBudgetPreset = function (amount) {
    const val = Math.max(0, Number(amount) || 0);
    const input = document.getElementById('onb-budget-total-input');
    if (input) {
        input.value = val > 0 ? (typeof formatNumberWithDots === 'function' ? formatNumberWithDots(val) : String(val)) : '';
    }
    document.querySelectorAll('.onb-bdg-pill').forEach(btn => {
        const raw = btn.getAttribute('onclick') || '';
        btn.classList.toggle('active', raw.includes(`(${val})`));
    });
    updateOnboardingLivePreviews();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function updateOnboardingLivePreviews() {
    const rawName = (document.getElementById('onb-name')?.value || '').trim();
    const currCode = document.getElementById('onb-currency')?.value || state.settings?.currency || 'IDR';
    const fallbackWalletName = (typeof getWalletTypeMeta === 'function')
        ? getWalletTypeMeta(selectedOnboardingWalletType).suggestedName
        : 'Tunai';
    const walletName = (document.getElementById('onb-wallet-name')?.value || '').trim() || fallbackWalletName;
    const balNum = typeof parseFormattedInput === 'function'
        ? parseFormattedInput(document.getElementById('onb-initial-balance')?.value || '0')
        : (parseInt(String(document.getElementById('onb-initial-balance')?.value || '0').replace(/\D/g, ''), 10) || 0);

    const greetingEl = document.getElementById('onb-live-greeting-text');
    if (greetingEl) {
        greetingEl.textContent = rawName
            ? `Halo, ${rawName}! ✨ Keuanganmu (${currCode}) siap diatur rapi.`
            : `Halo! Yuk atur JagaSaku (${currCode}) dalam 30 detik.`;
    }

    const cardEl = document.getElementById('onb-live-card-preview');
    if (cardEl) {
        const shade = (typeof adjustColor === 'function') ? adjustColor(selectedOnboardingColor, -28) : selectedOnboardingColor;
        cardEl.style.background = `linear-gradient(135deg, ${selectedOnboardingColor}, ${shade})`;
    }
    const cardNameEl = document.getElementById('onb-card-name-preview');
    if (cardNameEl) cardNameEl.textContent = walletName;

    const holderEl = document.getElementById('onb-card-holder-preview');
    if (holderEl) holderEl.textContent = rawName || 'Pemilik Kartu';

    const sym = (typeof SUPPORTED_CURRENCIES !== 'undefined' && SUPPORTED_CURRENCIES[currCode])
        ? SUPPORTED_CURRENCIES[currCode].symbol
        : 'Rp';

    const cardBalEl = document.getElementById('onb-card-bal-preview');
    if (cardBalEl) {
        const formatted = (typeof formatNumberWithDots === 'function' && balNum > 0)
            ? formatNumberWithDots(balNum)
            : '0';
        cardBalEl.textContent = `${sym} ${formatted}`;
    }

    const budgetPrefixEl = document.getElementById('onb-budget-prefix');
    if (budgetPrefixEl) budgetPrefixEl.textContent = sym;

    const onbPlaybookEl = document.getElementById('onb-goal-playbook');
    if (onbPlaybookEl && typeof renderPrimaryGoalPlaybookHTML === 'function') {
        onbPlaybookEl.innerHTML = renderPrimaryGoalPlaybookHTML(selectedOnboardingGoal, { mode: 'onboarding' });
    }

    const sumTextEl = document.getElementById('onb-summary-text');
    if (sumTextEl) {
        const namePart = rawName ? `${rawName} · ` : '';
        const bdgActive = !!document.getElementById('onb-budget-check')?.checked;
        const remActive = document.getElementById('onb-reminder-check')?.checked !== false;
        const extras = [`Target tabung ${selectedOnboardingSavingsPct}%`];
        if (bdgActive) extras.push('Anggaran aktif');
        if (remActive) extras.push('Pengingat 20:00');
        sumTextEl.textContent = `✨ ${namePart}${walletName} (${currCode}) · ${selectedOnboardingCats.length} kategori · ${extras.join(' · ')}`;
    }
}
window.updateOnboardingLivePreviews = updateOnboardingLivePreviews;

window.setOnboardingQuickBalance = function (amount) {
    const val = Math.max(0, Number(amount) || 0);
    const input = document.getElementById('onb-initial-balance');
    if (input) {
        input.value = val > 0 ? (typeof formatNumberWithDots === 'function' ? formatNumberWithDots(val) : String(val)) : '';
    }
    document.querySelectorAll('.onb-bal-pill').forEach(btn => {
        const raw = btn.getAttribute('onclick') || '';
        const active = raw.includes(`(${val})`);
        btn.classList.toggle('active', active);
    });
    updateOnboardingLivePreviews();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.previewOnboardingLanguage = function (langCode) {
    if (langCode && typeof applyLanguage === 'function') {
        applyLanguage(langCode);
    }
    updateOnboardingStepUI();
};

window.jumpOnboardingStep = function (stepNum) {
    const target = Math.max(1, Math.min(3, Number(stepNum) || 1));
    currentOnboardingStep = target;
    updateOnboardingStepUI();
};

function updateOnboardingStepUI() {
    const stepText = document.getElementById('onb-step-label');
    if (stepText) stepText.textContent = `${t('onb_step_word')} ${currentOnboardingStep} ${t('onb_of_word')} 3`;

    const fillEl = document.getElementById('onb-progress-fill');
    if (fillEl) fillEl.style.width = `${Math.round((currentOnboardingStep / 3) * 100)}%`;

    [1, 2, 3].forEach(n => {
        const panel = document.getElementById(`onb-step-${n}`);
        if (panel) panel.classList.toggle('active', n === currentOnboardingStep);
        const dot = document.getElementById(`onb-dot-${n}`);
        if (dot) {
            dot.classList.toggle('active', n === currentOnboardingStep);
            dot.classList.toggle('done', n < currentOnboardingStep);
        }
        const pill = document.getElementById(`onb-pill-${n}`);
        if (pill) {
            pill.classList.toggle('active', n === currentOnboardingStep);
            pill.classList.toggle('done', n < currentOnboardingStep);
        }
    });

    const prevBtn = document.getElementById('onb-btn-prev');
    if (prevBtn) prevBtn.style.display = currentOnboardingStep > 1 ? 'inline-flex' : 'none';

    const nextBtn = document.getElementById('onb-btn-next');
    if (nextBtn) {
        const span = nextBtn.querySelector('span[data-i18n]');
        const nextText = currentOnboardingStep === 3 ? t('onb_btn_finish') : t('onb_btn_next');
        if (span) span.textContent = nextText;
        else nextBtn.textContent = nextText;
    }

    const prefixEl = document.getElementById('onb-initial-prefix');
    const currSel = document.getElementById('onb-currency');
    if (prefixEl) {
        const chosenCode = currSel ? currSel.value : (state.settings?.currency || 'IDR');
        if (typeof SUPPORTED_CURRENCIES !== 'undefined' && SUPPORTED_CURRENCIES[chosenCode]) {
            prefixEl.textContent = SUPPORTED_CURRENCIES[chosenCode].symbol;
        } else if (typeof getCurrencySymbol === 'function') {
            prefixEl.textContent = getCurrencySymbol();
        }
    }
    updateOnboardingLivePreviews();
}

window.openOnboardingModal = function (step = 1, force = false) {
    if (!force && !shouldShowOnboarding()) return false;
    currentOnboardingStep = Math.max(1, Math.min(3, Number(step) || 1));

    const nameEl = document.getElementById('onb-name');
    if (nameEl) nameEl.value = (state.profile && state.profile.name && state.profile.name !== 'Alex') ? state.profile.name : '';

    const langEl = document.getElementById('onb-language');
    if (langEl) langEl.value = (state.settings && state.settings.language) ? state.settings.language : 'id';

    const currEl = document.getElementById('onb-currency');
    if (currEl) {
        if (currEl.options.length === 0 && typeof SUPPORTED_CURRENCIES !== 'undefined') {
            Object.keys(SUPPORTED_CURRENCIES).forEach(code => {
                const c = SUPPORTED_CURRENCIES[code];
                const opt = document.createElement('option');
                opt.value = code;
                opt.textContent = `${c.flag || ''} ${code} (${c.symbol}) - ${c.name}`.trim();
                currEl.appendChild(opt);
            });
        }
        currEl.value = (state.settings && state.settings.currency) ? state.settings.currency : 'IDR';
    }

    const defaultW = (state.wallets || []).find(w => w.isDefault) || (state.wallets || [])[0];
    hasCustomOnboardingWalletName = false;
    selectedOnboardingGoal = (state.profile && state.profile.primaryGoal) || 'control_spending';
    selectedOnboardingSavingsPct = (state.profile && Number(state.profile.savingsTargetPct)) || 20;
    const initType = (typeof resolveWalletType === 'function' && defaultW) ? resolveWalletType(defaultW) : 'cash';
    const initSuggestedName = (defaultW && defaultW.name && defaultW.name !== 'Dompet Utama')
        ? defaultW.name
        : ((typeof getWalletTypeMeta === 'function') ? getWalletTypeMeta(initType).suggestedName : 'Tunai');
    window.selectOnboardingWalletPreset(initType, initSuggestedName);
    const walletNameEl = document.getElementById('onb-wallet-name');
    if (walletNameEl) walletNameEl.value = initSuggestedName;
    window.selectOnboardingWalletColor((defaultW && defaultW.color) ? defaultW.color : '#38BDF8');

    document.querySelectorAll('#onb-goal-grid .onb-goal-card').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.goal === selectedOnboardingGoal);
    });
    document.querySelectorAll('#onb-savings-pills .onb-sav-pill').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.pct) === selectedOnboardingSavingsPct);
    });

    const budgetCheck = document.getElementById('onb-budget-check');
    if (budgetCheck) budgetCheck.checked = false;
    const budgetCfg = document.getElementById('onb-budget-config');
    if (budgetCfg) budgetCfg.style.display = 'none';

    const remCheck = document.getElementById('onb-reminder-check');
    if (remCheck) remCheck.checked = true;

    const initBalEl = document.getElementById('onb-initial-balance');
    if (initBalEl) initBalEl.value = '';

    const autoBackupCheck = document.getElementById('onb-auto-backup-check');
    if (autoBackupCheck) autoBackupCheck.checked = typeof isAutoBackupEnabled === 'function' ? isAutoBackupEnabled() : true;

    renderOnboardingStarterCategories();
    updateOnboardingStepUI();
    openModal('onboarding-modal');
    return true;
};

window.maybeShowOnboarding = function () {
    if (!shouldShowOnboarding()) return false;
    return window.openOnboardingModal(1, false);
};

window.nextOnboardingStep = function () {
    if (currentOnboardingStep < 3) {
        currentOnboardingStep++;
        updateOnboardingStepUI();
        return;
    }
    window.finishOnboarding();
};

window.prevOnboardingStep = function () {
    if (currentOnboardingStep > 1) {
        currentOnboardingStep--;
        updateOnboardingStepUI();
    }
};

function persistOnboardingFlag() {
    try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch (e) {}
    if (typeof JagaSakuStorage !== 'undefined' && typeof JagaSakuStorage.setItem === 'function') {
        JagaSakuStorage.setItem(ONBOARDING_KEY, '1');
    }
}

window.skipOnboarding = function () {
    persistOnboardingFlag();
    closeModal('onboarding-modal');
    if (typeof window.runPostOnboardingDeepLink === 'function' && window.runPostOnboardingDeepLink()) {
        // Pending quick-action shortcut/widget executes smoothly post-onboarding
    }
    if (typeof window.runPostBootPermissionsFlow === 'function' && window.__appBootCompleted) {
        setTimeout(() => window.runPostBootPermissionsFlow(), 350);
    }
};

window.finishOnboarding = function () {
    const nameInput = (document.getElementById('onb-name')?.value || '').trim();
    const langVal = document.getElementById('onb-language')?.value || state.settings?.language || 'id';
    const currVal = document.getElementById('onb-currency')?.value || state.settings?.currency || 'IDR';
    const walletNameInput = (document.getElementById('onb-wallet-name')?.value || '').trim();
    const walletColor = document.getElementById('onb-wallet-color')?.value || selectedOnboardingColor || '#38BDF8';
    const initialBalance = parseFormattedInput(document.getElementById('onb-initial-balance')?.value || '0');
    const autoBackupChecked = document.getElementById('onb-auto-backup-check')?.checked !== false;
    const starterBudgetChecked = !!document.getElementById('onb-budget-check')?.checked;
    const starterBudgetTotal = parseFormattedInput(document.getElementById('onb-budget-total-input')?.value || '0');
    const dailyReminderChecked = document.getElementById('onb-reminder-check')?.checked !== false;

    if (!state.profile || typeof state.profile !== 'object') state.profile = {};
    if (nameInput) state.profile.name = nameInput;
    state.profile.primaryGoal = selectedOnboardingGoal || 'control_spending';
    state.profile.savingsTargetPct = Math.max(10, Math.min(50, Number(selectedOnboardingSavingsPct) || 20));
    delete state.profile.occupation;

    if (!state.settings || typeof state.settings !== 'object') state.settings = {};
    state.settings.language = langVal;
    state.settings.currency = currVal;
    if (dailyReminderChecked) {
        const prevRem = (typeof getTxReminderConfig === 'function') ? getTxReminderConfig() : { times: ['20:00'], days: [1,2,3,4,5,6,7], focusType: 'both', customTitle: 'Waktunya Catat Keuangan!', customMessage: 'Yuk luangkan 10 detik untuk mencatat pemasukan & pengeluaran hari ini di JagaSaku.' };
        prevRem.enabled = true;
        state.settings.txReminders = prevRem;
    }
    if (!state.settings.chips) state.settings.chips = { income: ['Gaji', 'Bonus', 'Investasi'], expense: [] };
    if (!Array.isArray(state.settings.chips.expense)) state.settings.chips.expense = [];
    selectedOnboardingCats.forEach(cat => {
        if (!state.settings.chips.expense.some(c => String(c).toLowerCase() === cat.toLowerCase())) {
            state.settings.chips.expense.unshift(cat);
        }
    });

    const resolvedType = (typeof WALLET_TYPE_META !== 'undefined' && WALLET_TYPE_META[selectedOnboardingWalletType])
        ? selectedOnboardingWalletType
        : 'cash';
    const typeMeta = (typeof getWalletTypeMeta === 'function')
        ? getWalletTypeMeta(resolvedType)
        : { icon: 'wallet', suggestedName: 'Tunai' };
    const safeOnbWalletColor = sanitizeHexColor(walletColor, '#5889FA');
    if (!Array.isArray(state.wallets) || state.wallets.length === 0) {
        state.wallets = [{ id: 'w_default', name: typeMeta.suggestedName, isDefault: true, walletType: resolvedType, color: safeOnbWalletColor, icon: typeMeta.icon }];
    }
    const primaryWallet = state.wallets.find(w => w.isDefault) || state.wallets[0];
    primaryWallet.walletType = resolvedType;
    primaryWallet.name = walletNameInput || typeMeta.suggestedName;
    primaryWallet.color = safeOnbWalletColor;
    const walletIconMap = { cash: 'wallet', bank: 'account_balance', ewallet: 'smartphone', savings: 'savings' };
    primaryWallet.icon = walletIconMap[resolvedType] || typeMeta.icon || 'wallet';

    if (starterBudgetChecked && starterBudgetTotal > 0 && selectedOnboardingCats.length > 0) {
        if (!Array.isArray(state.budgets)) state.budgets = [];
        const catsForBudget = selectedOnboardingCats.slice(0, 4);
        const perCatRaw = starterBudgetTotal / catsForBudget.length;
        const unit = currVal === 'IDR' ? 50000 : 10;
        const perCat = Math.max(unit, Math.round(perCatRaw / unit) * unit);
        catsForBudget.forEach((cat, idx) => {
            if (!state.budgets.some(b => String(b.category || '').trim().toLowerCase() === cat.toLowerCase())) {
                state.budgets.push({
                    id: `bdg_onb_${Date.now()}_${idx}`,
                    category: cat,
                    limitAmount: perCat,
                    alertThreshold: 80,
                    alarmEnabled: true,
                    notes: 'Anggaran awal dari Onboarding'
                });
            }
        });
    }

    if (initialBalance > 0) {
        state.transactions.push({
            id: `onb_bal_${Date.now()}`,
            type: 'income',
            amount: initialBalance,
            category: 'Saldo Awal',
            note: 'Saldo awal dompet saat onboarding',
            date: new Date().toISOString().split('T')[0],
            walletId: primaryWallet.id,
            createdAt: new Date().toISOString()
        });
    }

    if (typeof toggleAutoBackupSetting === 'function') {
        try { localStorage.setItem('cashflow_auto_backup_enabled', autoBackupChecked ? 'true' : 'false'); } catch (e) {}
    }

    persistOnboardingFlag();
    closeModal('onboarding-modal');

    if (typeof applyLanguage === 'function') applyLanguage(langVal);
    if (typeof updateCurrencyLabels === 'function') updateCurrencyLabels();
    if (typeof updateCategoryChips === 'function') {
        const typeEl = document.getElementById('type-income');
        updateCategoryChips(typeEl && typeEl.checked ? 'income' : 'expense');
    }
    if (typeof updateAutoBackupStatusUI === 'function') updateAutoBackupStatusUI();
    saveData(t('onb_welcome_toast'), 'success');
    if (typeof fireConfetti === 'function') fireConfetti();
    if (typeof window.runPostOnboardingDeepLink === 'function' && window.runPostOnboardingDeepLink()) {
        // Pending quick-action shortcut/widget executes smoothly post-onboarding
    }
    if (typeof window.runPostBootPermissionsFlow === 'function' && window.__appBootCompleted) {
        setTimeout(() => window.runPostBootPermissionsFlow(), 450);
    }
};

document.addEventListener('DOMContentLoaded', () => {
    bindBudgetForm();
    const currSel = document.getElementById('onb-currency');
    if (currSel) {
        currSel.addEventListener('change', () => updateOnboardingStepUI());
    }
});

// ============================================================
// WAWASAN ANGGARAN BERBAHASA MANUSIA (Dashboard Home Card)
// ============================================================
function formatDashboardInsightMoney(amount) {
    if (typeof balanceVisible !== 'undefined' && !balanceVisible) {
        return '••••••••';
    }
    const val = Number(amount) || 0;
    if (typeof formatCurrency === 'function') {
        return formatCurrency(val);
    }
    return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

function buildDashboardBudgetInsights(nowOverride = null) {
    const now = nowOverride instanceof Date ? new Date(nowOverride.getTime()) : new Date();
    const langRaw = String(state?.settings?.language || 'id').toLowerCase();
    const isEn = langRaw !== 'id';
    const insights = [];

    const currYear = now.getFullYear();
    const currMonthIdx = now.getMonth();
    const currentYm = `${currYear}-${String(currMonthIdx + 1).padStart(2, '0')}`;

    // 1. Sisa anggaran per kategori dibagi sisa hari bulan ini
    const budgets = Array.isArray(state?.budgets) ? state.budgets : [];
    const activeBudgets = budgets.filter(b => b && String(b.category || '').trim() && (Number(b.limitAmount) || 0) > 0);
    if (activeBudgets.length > 0 && typeof getMonthlySpentByCategory === 'function') {
        const spentMap = getMonthlySpentByCategory(currentYm);
        const daysInMonth = new Date(currYear, currMonthIdx + 1, 0).getDate();
        const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);

        const evaluated = activeBudgets.map(b => {
            const limit = Number(b.limitAmount) || 0;
            const cat = String(b.category).trim();
            const spent = spentMap[cat.toLowerCase()] || 0;
            const remaining = limit - spent;
            const ratio = limit > 0 ? (spent / limit) : 0;
            return {
                category: cat,
                limit,
                spent,
                remaining,
                ratio,
                perDay: remaining > 0 ? (remaining / remainingDays) : 0
            };
        });

        const underCap = evaluated
            .filter(item => item.remaining > 0)
            .sort((a, b) => (b.ratio - a.ratio) || (a.perDay - b.perDay));

        if (underCap.length > 0) {
            const top = underCap[0];
            const remTxt = formatDashboardInsightMoney(top.remaining);
            const perDayTxt = formatDashboardInsightMoney(top.perDay);
            const text = isEn
                ? `Your ${top.category} budget has ${remTxt} left for the next ${remainingDays} days—aim for about ${perDayTxt}/day to stay comfortably on track.`
                : `Sisa anggaran ${top.category} masih ${remTxt} untuk ${remainingDays} hari ke depan, jaga belanja sekitar ${perDayTxt}/hari.`;
            insights.push({
                id: 'budget-pacing',
                tone: top.ratio >= 0.8 ? 'warning' : 'positive',
                icon: 'donut_large',
                targetTab: 'budgets',
                text
            });
        } else {
            const mostOver = [...evaluated].sort((a, b) => (b.spent - b.limit) - (a.spent - a.limit))[0];
            if (mostOver) {
                const overAmt = Math.max(0, mostOver.spent - mostOver.limit);
                const overTxt = formatDashboardInsightMoney(overAmt);
                const text = isEn
                    ? `${mostOver.category} has passed this month's target by ${overTxt}; pausing optional items here can help balance the rest of the month.`
                    : `Pos ${mostOver.category} sudah melewati batas bulan ini sebesar ${overTxt}; tunda belanja opsional di pos ini agar anggaran tetap seimbang.`;
                insights.push({
                    id: 'budget-rebalance',
                    tone: 'warning',
                    icon: 'tune',
                    targetTab: 'budgets',
                    text
                });
            }
        }
    }

    // 2. Perbandingan pengeluaran minggu ini (7 hari terakhir) vs minggu lalu (7 hari sebelumnya)
    const txs = Array.isArray(state?.transactions) ? state.transactions : [];
    const todayMidnight = new Date(currYear, currMonthIdx, now.getDate());
    todayMidnight.setHours(0, 0, 0, 0);
    const msPerDay = 86400000;
    let thisWeekSpend = 0;
    let prevWeekSpend = 0;

    txs.forEach(tx => {
        if (!tx || tx.type !== 'expense') return;
        const isTrf = typeof isInternalTransferTx === 'function'
            ? isInternalTransferTx(tx)
            : Boolean(tx.isTransfer || tx.isInternalTransfer);
        if (isTrf) return;
        const amt = Number(tx.amount) || 0;
        if (amt <= 0) return;

        const d = typeof parseLocalDate === 'function' ? parseLocalDate(tx.date) : new Date(tx.date);
        if (!d || isNaN(d.getTime())) return;
        d.setHours(0, 0, 0, 0);
        const dayDiff = Math.round((todayMidnight.getTime() - d.getTime()) / msPerDay);
        if (dayDiff >= 0 && dayDiff <= 6) {
            thisWeekSpend += amt;
        } else if (dayDiff >= 7 && dayDiff <= 13) {
            prevWeekSpend += amt;
        }
    });

    if (prevWeekSpend > 0 && thisWeekSpend > 0) {
        const diff = thisWeekSpend - prevWeekSpend;
        const pct = Math.round((Math.abs(diff) / prevWeekSpend) * 100);
        const thisTxt = formatDashboardInsightMoney(thisWeekSpend);
        const prevTxt = formatDashboardInsightMoney(prevWeekSpend);

        let text = '';
        let tone = 'info';
        if (pct < 5) {
            text = isEn
                ? `Your spending over the last 7 days (${thisTxt}) is steady with the prior week (${prevTxt}).`
                : `Pengeluaran 7 hari terakhir (${thisTxt}) berjalan stabil dibanding minggu sebelumnya (${prevTxt}).`;
        } else if (diff < 0) {
            tone = 'positive';
            text = isEn
                ? `Your spending over the last 7 days is ${pct}% lighter (${thisTxt} vs ${prevTxt} the week before)—keep up the calm rhythm.`
                : `Pengeluaran 7 hari terakhir lebih hemat ${pct}% (${thisTxt} dibanding ${prevTxt} minggu lalu)—pertahankan ritme baik ini.`;
        } else {
            tone = 'warning';
            text = isEn
                ? `Your spending over the last 7 days is ${pct}% higher (${thisTxt} vs ${prevTxt} the week before); a quick scan of recent categories can show where to ease off.`
                : `Pengeluaran 7 hari terakhir naik ${pct}% (${thisTxt} dibanding ${prevTxt} minggu lalu); cek pos harian yang paling cepat bertambah untuk mengerem pelan.`;
        }
        insights.push({
            id: 'weekly-comparison',
            tone,
            icon: diff <= 0 ? 'trending_down' : 'trending_up',
            targetTab: 'transactions',
            text
        });
    }

    // 3. Tagihan terdekat belum lunas vs total saldo
    const unpaidBills = (Array.isArray(state?.bills) ? state.bills : [])
        .filter(b => b && !b.paid && (Number(b.amount) || 0) > 0);
    if (unpaidBills.length > 0 && typeof getBillDueInfo === 'function') {
        const sortedBills = unpaidBills
            .map(b => ({ bill: b, due: getBillDueInfo(b) }))
            .sort((a, b) => a.due.daysLeft - b.due.daysLeft);

        const nearest = sortedBills[0];
        const billName = String(nearest.bill.name || (isEn ? 'Bill' : 'Tagihan')).trim();
        const billAmt = Number(nearest.bill.amount) || 0;
        const daysLeft = nearest.due.daysLeft;
        const totalBalance = typeof computeTotalBalanceAcrossWallets === 'function'
            ? computeTotalBalanceAcrossWallets()
            : 0;

        let dueId = 'hari ini';
        let dueEn = 'today';
        if (daysLeft > 0) {
            dueId = `dalam ${daysLeft} hari`;
            dueEn = `in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
        } else if (daysLeft < 0) {
            const absDays = Math.abs(daysLeft);
            dueId = `lewat ${absDays} hari`;
            dueEn = `${absDays} day${absDays === 1 ? '' : 's'} past due`;
        }

        const amtTxt = formatDashboardInsightMoney(billAmt);
        let text = '';
        let tone = 'info';

        if (totalBalance >= billAmt) {
            const remainingAfter = totalBalance - billAmt;
            const afterTxt = formatDashboardInsightMoney(remainingAfter);
            tone = 'positive';
            text = isEn
                ? `Your next bill, ${billName} (${amtTxt}), is due ${dueEn}; your current balance covers it with about ${afterTxt} left.`
                : `Tagihan terdekat ${billName} (${amtTxt}) jatuh tempo ${dueId}; saldo saat ini mencukupi dengan sisa sekitar ${afterTxt}.`;
        } else {
            const shortfall = billAmt - Math.max(0, totalBalance);
            const shortTxt = formatDashboardInsightMoney(shortfall);
            tone = 'warning';
            text = isEn
                ? `Your next bill, ${billName} (${amtTxt}), is due ${dueEn}; setting aside around ${shortTxt} more will help pay it on time.`
                : `Tagihan terdekat ${billName} (${amtTxt}) jatuh tempo ${dueId}; sisihkan sekitar ${shortTxt} lagi agar siap dibayar tepat waktu.`;
        }

        insights.push({
            id: 'nearest-bill-balance',
            tone,
            icon: 'event_upcoming',
            targetTab: 'bills',
            text
        });
    }

    return insights.slice(0, 3);
}
window.buildDashboardBudgetInsights = buildDashboardBudgetInsights;

function renderDashboardBudgetInsights() {
    if (typeof document === 'undefined') return;
    const section = document.getElementById('dash-budget-insights-section');
    const listEl = document.getElementById('dash-budget-insights-list');
    if (!section || !listEl) return;

    const insights = buildDashboardBudgetInsights();
    if (!Array.isArray(insights) || insights.length === 0) {
        section.style.display = 'none';
        listEl.innerHTML = '';
        return;
    }

    const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
    const escArg = typeof escapeJsAttrArg === 'function' ? escapeJsAttrArg : (s => String(s || ''));
    listEl.innerHTML = insights.map(item => {
        const toneCls = item.tone === 'positive' ? 'is-positive' : (item.tone === 'warning' ? 'is-warning' : '');
        const tabArg = escArg(item.targetTab || 'budgets');
        return `
            <button type="button" class="dash-insight-item" onclick="app.switchTab('${tabArg}')">
                <span class="dash-insight-icon ${toneCls}" aria-hidden="true">
                    <span class="material-symbols-outlined">${esc(item.icon || 'lightbulb')}</span>
                </span>
                <span class="dash-insight-text">${esc(item.text)}</span>
                <span class="material-symbols-outlined dash-insight-chevron" aria-hidden="true">chevron_right</span>
            </button>
        `;
    }).join('');
    section.style.display = 'block';
}
window.renderDashboardBudgetInsights = renderDashboardBudgetInsights;
