// ============================================================
// SMART PRICE COMPARISON (Komparasi Harga per Ukuran / Kuantitas)
// ============================================================

const PRICE_COMPARE_UNITS = {
    ml:      { key: 'ml',      label: 'mL',      family: 'volume', factor: 1 },
    l:       { key: 'l',       label: 'Liter',   family: 'volume', factor: 1000 },
    g:       { key: 'g',       label: 'gram',    family: 'weight', factor: 1 },
    ons:     { key: 'ons',     label: 'ons',     family: 'weight', factor: 100 },
    kg:      { key: 'kg',      label: 'kg',      family: 'weight', factor: 1000 },
    pcs:     { key: 'pcs',     label: 'pcs',     family: 'count',  factor: 1 },
    buah:    { key: 'buah',    label: 'buah',    family: 'count',  factor: 1 },
    bungkus: { key: 'bungkus', label: 'bungkus', family: 'count',  factor: 1 },
    pak:     { key: 'pak',     label: 'pak',     family: 'count',  factor: 1 },
    sachet:  { key: 'sachet',  label: 'sachet',  family: 'count',  factor: 1 },
    lusin:   { key: 'lusin',   label: 'lusin',   family: 'count',  factor: 12 },
    cm:      { key: 'cm',      label: 'cm',      family: 'length', factor: 1 },
    m:       { key: 'm',       label: 'meter',   family: 'length', factor: 100 }
};

const PRICE_COMPARE_FAMILIES = {
    volume: { label: 'Volume', displayUnit: 'L',   displayFactor: 1000, subUnit: '100 mL', subFactor: 100 },
    weight: { label: 'Berat',  displayUnit: 'kg',  displayFactor: 1000, subUnit: '100 g',  subFactor: 100 },
    count:  { label: 'Satuan', displayUnit: 'pcs', displayFactor: 1,    subUnit: null,     subFactor: null },
    length: { label: 'Panjang',displayUnit: 'm',   displayFactor: 100,  subUnit: '10 cm',  subFactor: 10 }
};

window.PRICE_COMPARE_UNITS = PRICE_COMPARE_UNITS;

let pcDraftProductName = 'Minyak Goreng';
let pcDraftOptions = [
    { id: 'pc_a', label: 'Kemasan 1 L', packCount: 1, qty: 1, unit: 'l', price: 18000 },
    { id: 'pc_b', label: 'Kemasan 2 L', packCount: 1, qty: 2, unit: 'l', price: 34000 }
];
let pcInitialized = false;

function formatUnitMetricNumber(val, unitLabel) {
    const n = Number(val) || 0;
    const rounded = Math.round(n);
    const fmt = (typeof formatCurrency === 'function')
        ? formatCurrency(rounded)
        : `Rp ${rounded.toLocaleString('id-ID')}`;
    return `${fmt}/${unitLabel}`;
}

function formatTotalQtyLabel(opt) {
    const pack = Math.max(1, Number(opt.packCount) || 1);
    const qty = Number(opt.qty) || 0;
    const unitMeta = PRICE_COMPARE_UNITS[opt.unit] || PRICE_COMPARE_UNITS.pcs;
    const qtyStr = Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100);
    return pack > 1 ? `${pack} × ${qtyStr} ${unitMeta.label}` : `${qtyStr} ${unitMeta.label}`;
}

function evaluatePriceComparison(optionsList) {
    const items = Array.isArray(optionsList) ? optionsList : [];
    const filled = items
        .map((raw, idx) => {
            const unitKey = PRICE_COMPARE_UNITS[raw && raw.unit] ? raw.unit : 'pcs';
            const unitMeta = PRICE_COMPARE_UNITS[unitKey];
            const packCount = Math.max(1, Number(raw && raw.packCount) || 1);
            const qty = Number(raw && raw.qty) || 0;
            const price = Number(raw && raw.price) || 0;
            const totalBaseQty = packCount * qty * unitMeta.factor;
            return {
                index: idx,
                id: (raw && raw.id) || `pc_${idx}`,
                label: String((raw && raw.label) || `Opsi ${String.fromCharCode(65 + idx)}`).trim() || `Opsi ${String.fromCharCode(65 + idx)}`,
                packCount,
                qty,
                unit: unitKey,
                unitMeta,
                price,
                totalBaseQty
            };
        })
        .filter(x => x.price > 0 && x.qty > 0 && x.totalBaseQty > 0);

    if (filled.length < 2) {
        return { ok: false, error: 'need_two', validCount: filled.length, results: [] };
    }

    const families = [...new Set(filled.map(x => x.unitMeta.family))];
    if (families.length > 1) {
        return { ok: false, error: 'incompatible_units', families, validCount: filled.length, results: [] };
    }

    const familyKey = families[0];
    const familyMeta = PRICE_COMPARE_FAMILIES[familyKey] || PRICE_COMPARE_FAMILIES.count;

    const computed = filled.map(x => {
        const unitPriceBase = x.price / x.totalBaseQty;
        const unitPriceDisplay = unitPriceBase * familyMeta.displayFactor;
        const unitPriceSub = familyMeta.subFactor ? unitPriceBase * familyMeta.subFactor : null;
        return {
            ...x,
            family: familyKey,
            displayUnit: familyMeta.displayUnit,
            subUnit: familyMeta.subUnit,
            unitPriceBase,
            unitPriceDisplay,
            unitPriceSub
        };
    });

    const ranked = [...computed].sort((a, b) => a.unitPriceBase - b.unitPriceBase);
    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    const runnerUp = ranked.length >= 2 ? ranked[1] : null;
    const isTie = Math.abs(worst.unitPriceBase - best.unitPriceBase) < 1e-6;

    const savingsPerDisplayUnit = Math.max(0, worst.unitPriceDisplay - best.unitPriceDisplay);
    const savingsPct = worst.unitPriceDisplay > 0 ? (savingsPerDisplayUnit / worst.unitPriceDisplay) * 100 : 0;
    const savingsVsWorstTotal = Math.max(0, Math.round((worst.unitPriceBase - best.unitPriceBase) * best.totalBaseQty));
    const savingsVsRunnerUpPct = (runnerUp && runnerUp.unitPriceDisplay > 0)
        ? Math.max(0, ((runnerUp.unitPriceDisplay - best.unitPriceDisplay) / runnerUp.unitPriceDisplay) * 100)
        : 0;

    return {
        ok: true,
        family: familyKey,
        familyLabel: familyMeta.label,
        displayUnit: familyMeta.displayUnit,
        subUnit: familyMeta.subUnit,
        isTie,
        winner: best,
        worst,
        runnerUp,
        savingsPerDisplayUnit,
        savingsPct,
        savingsVsWorstTotal,
        savingsVsRunnerUpPct,
        results: ranked
    };
}
window.evaluatePriceComparison = evaluatePriceComparison;

function buildUnitSelectOptionsHtml(selectedKey) {
    const groups = [
        { label: 'Volume', keys: ['l', 'ml'] },
        { label: 'Berat', keys: ['kg', 'g', 'ons'] },
        { label: 'Jumlah', keys: ['pcs', 'bungkus', 'pak', 'sachet', 'buah', 'lusin'] },
        { label: 'Panjang', keys: ['m', 'cm'] }
    ];
    return groups.map(g => {
        const opts = g.keys.map(k => {
            const u = PRICE_COMPARE_UNITS[k];
            return `<option value="${u.key}" ${u.key === selectedKey ? 'selected' : ''}>${u.label}</option>`;
        }).join('');
        return `<optgroup label="${g.label}">${opts}</optgroup>`;
    }).join('');
}

function renderPriceCompareOptionsForm() {
    const container = document.getElementById('pc-options-container');
    if (!container) return;
    const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
    const canRemove = pcDraftOptions.length > 2;

    container.innerHTML = pcDraftOptions.map((opt, idx) => {
        const letter = String.fromCharCode(65 + idx);
        const priceFmt = Number(opt.price) > 0 && typeof formatNumberWithDots === 'function'
            ? formatNumberWithDots(opt.price)
            : (opt.price ? String(opt.price) : '');
        return `
            <div class="pc-option-card glass-card" data-pc-idx="${idx}">
                <div class="pc-option-head">
                    <span class="pc-option-badge">Opsi ${letter}</span>
                    <input type="text" class="pc-label-input" value="${esc(opt.label || '')}" placeholder="Nama toko / kemasan" oninput="updatePriceCompareField(${idx}, 'label', this.value)">
                    ${canRemove ? `<button type="button" class="pc-opt-del-btn" onclick="removePriceCompareOption(${idx})" aria-label="Hapus opsi ${letter}">×</button>` : ''}
                </div>
                <div class="pc-option-grid">
                    <div class="pc-field">
                        <label>Pak</label>
                        <input type="number" min="1" step="1" inputmode="numeric" value="${opt.packCount || 1}" oninput="updatePriceCompareField(${idx}, 'packCount', this.value)">
                    </div>
                    <div class="pc-field">
                        <label>Ukuran</label>
                        <input type="number" min="0" step="any" inputmode="decimal" value="${opt.qty || ''}" placeholder="1" oninput="updatePriceCompareField(${idx}, 'qty', this.value)">
                    </div>
                    <div class="pc-field">
                        <label>Satuan</label>
                        <select onchange="updatePriceCompareField(${idx}, 'unit', this.value)">${buildUnitSelectOptionsHtml(opt.unit || 'l')}</select>
                    </div>
                </div>
                <div class="pc-price-field">
                    <label>Total Harga (<span class="currency-symbol-label">Rp</span>)</label>
                    <input type="tel" class="currency-input" inputmode="numeric" placeholder="0" value="${priceFmt}" oninput="formatInputCurrency(this); updatePriceCompareField(${idx}, 'price', this.value);">
                </div>
            </div>
        `;
    }).join('');

    const addBtn = document.getElementById('pc-add-opt-btn');
    if (addBtn) addBtn.style.display = pcDraftOptions.length >= 4 ? 'none' : 'inline-flex';
}

function renderPriceCompareResult() {
    const box = document.getElementById('pc-result-card');
    if (!box) return;
    const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
    const evalRes = evaluatePriceComparison(pcDraftOptions);

    if (!evalRes.ok) {
        if (evalRes.error === 'incompatible_units') {
            box.innerHTML = `
                <div class="pc-result-warn">
                    <span class="material-symbols-outlined">warning</span>
                    <div>
                        <strong>Satuan berbeda kategori</strong>
                        <p>Pastikan semua opsi memakai satuan sejenis (contoh: mL dengan Liter, atau gram dengan kg).</p>
                    </div>
                </div>
            `;
        } else {
            box.innerHTML = `
                <div class="pc-result-empty">
                    <span class="material-symbols-outlined">balance</span>
                    <span>Isi minimal 2 opsi dengan harga dan ukuran valid untuk melihat pilihan paling ekonomis.</span>
                </div>
            `;
        }
        return;
    }

    const w = evalRes.winner;
    const worst = evalRes.worst;
    const maxUnit = worst.unitPriceDisplay || 1;
    const winLine = evalRes.isTie
        ? 'Harga per satuan sama persis di semua opsi.'
        : `Hemat ${formatCurrency(Math.round(evalRes.savingsPerDisplayUnit))}/${evalRes.displayUnit} (${evalRes.savingsPct.toFixed(1)}%) · setara ${formatCurrency(evalRes.savingsVsWorstTotal)} pada ukuran ${formatTotalQtyLabel(w)}.`;

    const barsHtml = evalRes.results.map((item, idx) => {
        const isBest = idx === 0 && !evalRes.isTie;
        const pctWidth = Math.max(18, Math.round((item.unitPriceDisplay / maxUnit) * 100));
        const subText = (item.unitPriceSub !== null && item.subUnit)
            ? ` · ${formatUnitMetricNumber(item.unitPriceSub, item.subUnit)}`
            : '';
        return `
            <div class="pc-rank-row ${isBest ? 'is-best' : ''}">
                <div class="pc-rank-top">
                    <span class="pc-rank-name">${isBest ? '🏆 ' : ''}${esc(item.label)} <small>(${esc(formatTotalQtyLabel(item))})</small></span>
                    <strong class="pc-rank-unit tabular-nums">${esc(formatUnitMetricNumber(item.unitPriceDisplay, item.displayUnit))}</strong>
                </div>
                <div class="pc-rank-bar-bg">
                    <div class="pc-rank-bar-fill ${isBest ? 'is-best' : ''}" style="width:${pctWidth}%;"></div>
                </div>
                <div class="pc-rank-meta">
                    <span>Total ${formatCurrency(item.price)}${esc(subText)}</span>
                    ${isBest ? '<span class="pc-best-pill">Lebih Ekonomis</span>' : (idx > 0 && !evalRes.isTie ? `<span class="pc-more-txt">+${(((item.unitPriceDisplay - w.unitPriceDisplay) / w.unitPriceDisplay) * 100).toFixed(1)}% lebih mahal</span>` : '')}
                </div>
            </div>
        `;
    }).join('');

    box.innerHTML = `
        <div class="pc-winner-banner">
            <div class="pc-winner-tag">${evalRes.isTie ? 'Harga Setara' : 'Pilihan Lebih Ekonomis'}</div>
            <div class="pc-winner-title">${esc(w.label)} (${esc(formatTotalQtyLabel(w))})</div>
            <div class="pc-winner-price tabular-nums">${esc(formatUnitMetricNumber(w.unitPriceDisplay, evalRes.displayUnit))}</div>
            <div class="pc-winner-save">${esc(winLine)}</div>
        </div>
        <div class="pc-rank-list">${barsHtml}</div>
    `;
}

function renderPriceCompareHistory() {
    const listEl = document.getElementById('pc-history-list');
    const clearBtn = document.getElementById('pc-history-clear-btn');
    if (!listEl) return;
    const hist = Array.isArray(state.priceComparisons) ? state.priceComparisons : [];
    if (clearBtn) clearBtn.style.display = hist.length > 0 ? 'inline-flex' : 'none';
    if (hist.length === 0) {
        listEl.innerHTML = `<div class="pc-history-empty">Belum ada riwayat perbandingan tersimpan.</div>`;
        return;
    }
    const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
    const escArg = typeof escapeJsAttrArg === 'function' ? escapeJsAttrArg : (s => String(s || ''));
    listEl.innerHTML = hist.slice(0, 12).map(h => {
        const evalRes = evaluatePriceComparison(h.options || []);
        const summary = evalRes.ok
            ? `${evalRes.winner.label}: ${formatUnitMetricNumber(evalRes.winner.unitPriceDisplay, evalRes.displayUnit)} (hemat ${evalRes.savingsPct.toFixed(1)}%)`
            : `${(h.options || []).length} opsi`;
        return `
            <div class="pc-history-row glass-card">
                <div class="pc-history-main" onclick="loadSavedPriceComparison('${escArg(h.id)}')" role="button" tabindex="0">
                    <strong>${esc(h.productName || 'Perbandingan Harga')}</strong>
                    <span>${esc(summary)}</span>
                </div>
                <button type="button" class="pc-opt-del-btn" onclick="deleteSavedPriceComparison('${escArg(h.id)}')" aria-label="Hapus riwayat">×</button>
            </div>
        `;
    }).join('');
}

window.renderPriceCompareView = function () {
    if (!pcInitialized) {
        pcInitialized = true;
    }
    const nameEl = document.getElementById('pc-product-name');
    if (nameEl && nameEl.value !== pcDraftProductName) {
        nameEl.value = pcDraftProductName;
    }
    renderPriceCompareOptionsForm();
    renderPriceCompareResult();
    renderPriceCompareHistory();
};

window.updatePriceCompareProductName = function (val) {
    pcDraftProductName = String(val || '');
};

window.updatePriceCompareField = function (idx, field, val) {
    if (!pcDraftOptions[idx]) return;
    if (field === 'price') {
        pcDraftOptions[idx].price = typeof parseFormattedInput === 'function' ? parseFormattedInput(val) : (parseFloat(val) || 0);
    } else if (field === 'qty') {
        pcDraftOptions[idx].qty = parseFloat(val) || 0;
    } else if (field === 'packCount') {
        pcDraftOptions[idx].packCount = Math.max(1, parseInt(val, 10) || 1);
    } else if (field === 'unit') {
        pcDraftOptions[idx].unit = PRICE_COMPARE_UNITS[val] ? val : 'pcs';
    } else {
        pcDraftOptions[idx][field] = String(val || '');
    }
    renderPriceCompareResult();
};

window.addPriceCompareOption = function () {
    if (pcDraftOptions.length >= 4) return;
    const baseUnit = pcDraftOptions[0] ? pcDraftOptions[0].unit : 'l';
    const nextLetter = String.fromCharCode(65 + pcDraftOptions.length);
    pcDraftOptions.push({
        id: 'pc_' + Date.now() + '_' + pcDraftOptions.length,
        label: `Opsi ${nextLetter}`,
        packCount: 1,
        qty: 1,
        unit: baseUnit,
        price: 0
    });
    renderPriceCompareOptionsForm();
    renderPriceCompareResult();
};

window.removePriceCompareOption = function (idx) {
    if (pcDraftOptions.length <= 2) return;
    pcDraftOptions.splice(idx, 1);
    renderPriceCompareOptionsForm();
    renderPriceCompareResult();
};

window.loadPriceComparePreset = function (presetKey = 'oil') {
    if (presetKey === 'rice') {
        pcDraftProductName = 'Beras Premium';
        pcDraftOptions = [
            { id: 'pc_r1', label: 'Karung 5 kg', packCount: 1, qty: 5, unit: 'kg', price: 78000 },
            { id: 'pc_r2', label: 'Karung 10 kg', packCount: 1, qty: 10, unit: 'kg', price: 149000 }
        ];
    } else if (presetKey === 'milk') {
        pcDraftProductName = 'Susu UHT';
        pcDraftOptions = [
            { id: 'pc_m1', label: 'Kotak 250 mL × 4', packCount: 4, qty: 250, unit: 'ml', price: 24000 },
            { id: 'pc_m2', label: 'Kotak 1 L', packCount: 1, qty: 1, unit: 'l', price: 21500 }
        ];
    } else {
        pcDraftProductName = 'Minyak Goreng';
        pcDraftOptions = [
            { id: 'pc_a', label: 'Kemasan 1 L', packCount: 1, qty: 1, unit: 'l', price: 18000 },
            { id: 'pc_b', label: 'Kemasan 2 L', packCount: 1, qty: 2, unit: 'l', price: 34000 }
        ];
    }
    renderPriceCompareView();
};

window.savePriceComparisonHistory = function () {
    const evalRes = evaluatePriceComparison(pcDraftOptions);
    if (!evalRes.ok) {
        showToast('Lengkapi minimal 2 opsi dengan satuan sejenis sebelum menyimpan.', 'warning');
        return null;
    }
    if (!Array.isArray(state.priceComparisons)) state.priceComparisons = [];
    const rec = {
        id: 'pc_hist_' + Date.now(),
        productName: pcDraftProductName.trim() || 'Perbandingan Harga',
        options: pcDraftOptions.map(o => ({ ...o })),
        winnerLabel: evalRes.winner.label,
        winnerUnitPrice: Math.round(evalRes.winner.unitPriceDisplay),
        displayUnit: evalRes.displayUnit,
        savingsPct: Math.round(evalRes.savingsPct * 10) / 10,
        createdAt: new Date().toISOString()
    };
    state.priceComparisons.unshift(rec);
    if (state.priceComparisons.length > 30) state.priceComparisons = state.priceComparisons.slice(0, 30);
    saveData(`Perbandingan "${rec.productName}" disimpan!`, 'success');
    renderPriceCompareHistory();
    return rec;
};

window.loadSavedPriceComparison = function (id) {
    const found = (state.priceComparisons || []).find(x => x.id === id);
    if (!found) return;
    pcDraftProductName = found.productName || '';
    pcDraftOptions = Array.isArray(found.options) && found.options.length >= 2
        ? found.options.map(o => ({ ...o }))
        : pcDraftOptions;
    renderPriceCompareView();
};

window.deleteSavedPriceComparison = function (id) {
    state.priceComparisons = (state.priceComparisons || []).filter(x => x.id !== id);
    saveData('Riwayat perbandingan dihapus.', 'info');
    renderPriceCompareHistory();
};

window.clearAllPriceComparisons = async function () {
    const ok = await showAppConfirm({
        title: 'Hapus Riwayat Komparasi',
        message: 'Hapus semua riwayat perbandingan harga tersimpan?',
        confirmText: 'Hapus Semua',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    state.priceComparisons = [];
    saveData('Semua riwayat komparasi dibersihkan.', 'info');
    renderPriceCompareHistory();
};

window.sendPriceComparisonToShoppingList = function () {
    const evalRes = evaluatePriceComparison(pcDraftOptions);
    if (!evalRes.ok) {
        showToast('Isi minimal 2 opsi valid terlebih dahulu.', 'warning');
        return null;
    }
    const name = pcDraftProductName.trim() || 'Item Belanja';
    const priceOptions = evalRes.results.map((item, idx) => ({
        id: 'po_pc_' + Date.now() + '_' + idx,
        store: item.label,
        label: formatTotalQtyLabel(item),
        price: item.price
    }));
    const newItem = {
        id: 's' + Date.now(),
        name,
        estimatedPrice: evalRes.winner.price,
        actualPrice: null,
        priority: 'medium',
        status: 'planned',
        isPurchased: false,
        buyDate: (typeof getLocalIsoDateString === 'function') ? getLocalIsoDateString(new Date()) : new Date().toISOString().split('T')[0],
        reminderEnabled: true,
        reminderTime: '08:00',
        notes: `Pilihan hemat: ${evalRes.winner.label} (${formatUnitMetricNumber(evalRes.winner.unitPriceDisplay, evalRes.displayUnit)})`,
        priceOptions,
        lastNotifiedDate: null
    };
    if (!Array.isArray(state.shoppingList)) state.shoppingList = [];
    state.shoppingList.unshift(newItem);
    saveData(`"${name}" ditambahkan ke Daftar Belanja dengan ${priceOptions.length} opsi harga!`, 'success');
    if (typeof syncShoppingReminders === 'function') syncShoppingReminders();
    if (typeof app !== 'undefined' && typeof app.switchTab === 'function') {
        app.switchTab('shopping');
    }
    return newItem;
};

window.openPriceCompareWithShoppingItem = function (item) {
    if (!item) return;
    pcDraftProductName = item.name || 'Produk';
    const opts = Array.isArray(item.priceOptions) ? item.priceOptions.filter(o => Number(o.price) > 0) : [];
    if (opts.length >= 2) {
        pcDraftOptions = opts.slice(0, 4).map((o, idx) => ({
            id: o.id || `pc_sh_${idx}`,
            label: o.store || o.label || `Opsi ${String.fromCharCode(65 + idx)}`,
            packCount: 1,
            qty: 1,
            unit: 'pcs',
            price: Number(o.price) || 0
        }));
    } else {
        pcDraftOptions = [
            { id: 'pc_sh_a', label: (opts[0] && opts[0].store) || 'Opsi A', packCount: 1, qty: 1, unit: 'pcs', price: Number(item.estimatedPrice) || 0 },
            { id: 'pc_sh_b', label: 'Opsi B', packCount: 1, qty: 2, unit: 'pcs', price: 0 }
        ];
    }
    renderPriceCompareView();
};
