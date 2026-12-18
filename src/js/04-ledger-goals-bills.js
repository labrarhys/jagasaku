function renderCharts() {
    const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim();
    const secondaryColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim();
    const successColor = getComputedStyle(document.body).getPropertyValue('--success-color').trim();
    const dangerColor = getComputedStyle(document.body).getPropertyValue('--danger-color').trim();
    const borderColor = getComputedStyle(document.body).getPropertyValue('--surface-border').trim();

    // --- Bar Chart (Tren 6 Bulan Terakhir) ---
    const months = [];
    const incomes = [];
    const expenses = [];
    const monthIndexMap = {};
    const activeLoc = (typeof getActiveLocale === 'function') ? getActiveLocale() : 'id-ID';

    // Generate last 6 months labels
    for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const idx = 5 - i;
        monthIndexMap[`${d.getFullYear()}-${d.getMonth()}`] = idx;
        months.push(d.toLocaleDateString(activeLoc, { month: 'short' }));
        incomes.push(0);
        expenses.push(0);
    }

    state.transactions.forEach(tx => {
        if (typeof isInternalTransferTx === 'function' ? isInternalTransferTx(tx) : (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId))) return;
        const txDate = parseLocalDate(tx.date);
        const key = `${txDate.getFullYear()}-${txDate.getMonth()}`;
        const idx = monthIndexMap[key];
        if (idx !== undefined) {
            if (tx.type === 'income') incomes[idx] += Number(tx.amount) || 0;
            else expenses[idx] += Number(tx.amount) || 0;
        }
    });

    const barCtx = document.getElementById('trendBarChart');
    if (!barCtx) return;

    if (typeof Chart === 'undefined') {
        const wrapper = barCtx.parentElement;
        if (wrapper && !wrapper.querySelector('.chart-fallback-note')) {
            const fallback = document.createElement('div');
            fallback.className = 'chart-fallback-note';
            fallback.style.cssText = 'position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:var(--text-muted); font-size:0.85rem; text-align:center; padding:16px;';
            fallback.textContent = 'Grafik akan aktif otomatis setelah terhubung ke internet.';
            wrapper.style.position = 'relative';
            wrapper.appendChild(fallback);
        }
        return;
    }
    const prevFallback = barCtx.parentElement?.querySelector('.chart-fallback-note');
    if (prevFallback) prevFallback.remove();

    // In-place chart update (avoids destroy + re-init lag spike on every transaction save/theme switch)
    if (trendBarChart && trendBarChart.canvas === barCtx) {
        trendBarChart.data.labels = months;
        trendBarChart.data.datasets[0].label = t('income');
        trendBarChart.data.datasets[0].data = incomes;
        trendBarChart.data.datasets[0].backgroundColor = successColor;
        trendBarChart.data.datasets[1].label = t('expense');
        trendBarChart.data.datasets[1].data = expenses;
        trendBarChart.data.datasets[1].backgroundColor = dangerColor;
        if (trendBarChart.options?.scales?.y) {
            trendBarChart.options.scales.y.ticks.color = secondaryColor;
            trendBarChart.options.scales.y.grid.color = borderColor;
        }
        if (trendBarChart.options?.scales?.x) {
            trendBarChart.options.scales.x.ticks.color = secondaryColor;
        }
        if (trendBarChart.options?.plugins?.legend?.labels) {
            trendBarChart.options.plugins.legend.labels.color = textColor;
        }
        trendBarChart.update('none');
        return;
    }

    if (trendBarChart) {
        try { trendBarChart.destroy(); } catch (e) { }
    }

    trendBarChart = new Chart(barCtx.getContext('2d'), {
        type: 'bar',
        data: {
            labels: months,
            datasets: [
                {
                    label: t('income'),
                    data: incomes,
                    backgroundColor: successColor,
                    borderRadius: 4
                },
                {
                    label: t('expense'),
                    data: expenses,
                    backgroundColor: dangerColor,
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    ticks: { color: secondaryColor, font: { family: 'Inter' } },
                    grid: { color: borderColor }
                },
                x: {
                    ticks: { color: secondaryColor, font: { family: 'Inter' } },
                    grid: { display: false }
                }
            },
            plugins: {
                legend: { position: 'top', labels: { color: textColor, font: { family: 'Inter' } } }
            }
        }
    });
}

/**
 * Komparator untuk mengurutkan transaksi dari yang TERBARU ke TERLAMA
 * 1. Urutkan berdasarkan tanggal (descending: hari ini lebih baru dari kemarin)
 * 2. Jika tanggal sama, urutkan berdasarkan waktu pencatatan / timestamp ID (descending)
 */
function compareTransactionsDesc(a, b) {
    const timeA = parseLocalDate(a.date).getTime();
    const timeB = parseLocalDate(b.date).getTime();
    if (timeB !== timeA) {
        return timeB - timeA;
    }

    // Jika tanggal sama persis, bandingkan waktu pencatatan (createdAt atau timestamp ID)
    const getTimeStamp = (item) => {
        if (!item) return 0;
        if (item.createdAt) {
            const t = new Date(item.createdAt).getTime();
            if (!isNaN(t)) return t;
        }
        if (item.id) {
            const numId = Number(String(item.id).replace(/\D/g, '').slice(0, 13));
            if (!isNaN(numId) && numId > 1000000000000) return numId;
        }
        return 0;
    };

    return getTimeStamp(b) - getTimeStamp(a);
}
window.compareTransactionsDesc = compareTransactionsDesc;

let txActiveQuickFilter = 'all';

function setTxQuickFilter(mode) {
    txActiveQuickFilter = mode || 'all';
    document.querySelectorAll('#tx-filter-chips .activity-chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.txFilter === txActiveQuickFilter);
    });
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    filterTransactions();
}
window.setTxQuickFilter = setTxQuickFilter;

function clearTxSearch() {
    const s = document.getElementById('tx-search');
    if (s) {
        s.value = '';
        s.focus();
    }
    filterTransactions();
}
window.clearTxSearch = clearTxSearch;

function toggleAllMonthsFilter() {
    const m = document.getElementById('tx-month-filter');
    if (!m) return;
    if (m.value) {
        m.dataset.prevMonth = m.value;
        m.value = '';
    } else {
        const now = new Date();
        m.value = m.dataset.prevMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    filterTransactions();
}
window.toggleAllMonthsFilter = toggleAllMonthsFilter;

function getTxCategoryVisual(category, type, source) {
    const c = (category || '').toLowerCase();
    let icon = type === 'income' ? 'arrow_downward' : 'arrow_upward';
    let cls = type === 'income' ? 'income' : 'expense';

    if (/makan|minum|kopi|kuliner|jajan|nasi|resto|sarapan/.test(c)) {
        icon = 'restaurant'; cls = 'cat-food';
    } else if (/transport|bensin|ojek|parkir|tol|kereta|grab|gojek|taxi|taksi/.test(c)) {
        icon = 'directions_car'; cls = 'cat-transport';
    } else if (/belanja|baju|sepatu|pasar|mart|toko|shop/.test(c)) {
        icon = 'shopping_bag'; cls = 'cat-shopping';
    } else if (/tagihan|listrik|air|internet|wifi|pulsa|cicilan|bpjs|sewa|kos/.test(c)) {
        icon = 'receipt_long'; cls = 'cat-bill';
    } else if (/kesehatan|obat|dokter|rumah sakit|apotek|klinik/.test(c)) {
        icon = 'medical_services'; cls = 'cat-health';
    } else if (/pendidikan|sekolah|kuliah|kursus|buku/.test(c)) {
        icon = 'school'; cls = 'cat-edu';
    } else if (/hiburan|nonton|film|game|liburan|wisata/.test(c)) {
        icon = 'sports_esports'; cls = 'cat-fun';
    } else if (/gaji|bonus|usaha|hadiah|dividen|investasi|omzet|pendapatan/.test(c)) {
        icon = 'payments'; cls = 'cat-salary';
    } else if (/transfer|kirim|top up/.test(c)) {
        icon = 'swap_horiz'; cls = 'cat-transfer';
    }

    let sourceIcon = '';
    if (source === 'voice') sourceIcon = 'mic';
    else if (source === 'scan') sourceIcon = 'document_scanner';

    return { icon, cls, sourceIcon };
}
window.getTxCategoryVisual = getTxCategoryVisual;

function renderTransactions() {
    filterTransactions();
}

/**
 * Filter transactions by search query, month, type/source chip, and wallet (Terbaru ke Terlama)
 */
function filterTransactions() {
    const query = (document.getElementById('tx-search')?.value || '').toLowerCase().trim();
    const monthVal = document.getElementById('tx-month-filter')?.value || '';
    const walletFilter = document.getElementById('tx-wallet-filter')?.value || 'all';

    const clearSearchBtn = document.getElementById('tx-search-clear');
    if (clearSearchBtn) clearSearchBtn.style.display = query ? 'flex' : 'none';

    const allMonthsBtn = document.getElementById('tx-all-months-btn');
    if (allMonthsBtn) allMonthsBtn.classList.toggle('active', !monthVal);

    let allTx = [...state.transactions].sort(compareTransactionsDesc);

    if (monthVal) {
        const [year, month] = monthVal.split('-').map(Number);
        allTx = allTx.filter(tx => {
            const d = parseLocalDate(tx.date);
            return d.getFullYear() === year && (d.getMonth() + 1) === month;
        });
    }

    if (walletFilter && walletFilter !== 'all') {
        allTx = allTx.filter(tx => tx.walletId === walletFilter);
    }

    const isTransferMutation = (tx) => (typeof isInternalTransferTx === 'function')
        ? isInternalTransferTx(tx)
        : Boolean(tx && tx.source !== 'transfer_fee' && (tx.isInternalTransfer || tx.isTransfer || (tx.source === 'transfer' && tx.transferPairId)));

    if (txActiveQuickFilter === 'income') {
        allTx = allTx.filter(tx => tx.type === 'income' && !isTransferMutation(tx));
    } else if (txActiveQuickFilter === 'expense') {
        allTx = allTx.filter(tx => tx.type === 'expense' && !isTransferMutation(tx));
    } else if (txActiveQuickFilter === 'transfer') {
        allTx = allTx.filter(tx => isTransferMutation(tx) || tx.source === 'transfer_fee');
    } else if (txActiveQuickFilter === 'voice') {
        allTx = allTx.filter(tx => tx.source === 'voice');
    } else if (txActiveQuickFilter === 'scan') {
        allTx = allTx.filter(tx => tx.source === 'scan' || (tx.items && tx.items.length > 0));
    }

    if (query) {
        allTx = allTx.filter(tx => {
            const wName = (state.wallets.find(w => w.id === tx.walletId)?.name || '').toLowerCase();
            return (tx.category || '').toLowerCase().includes(query) ||
                String(tx.amount).includes(query) ||
                (tx.note && tx.note.toLowerCase().includes(query)) ||
                wName.includes(query);
        });
    }

    // Update Activity Period Summary Card (exclude internal wallet transfers from income/expense cashflow)
    let sumIncome = 0;
    let sumExpense = 0;
    allTx.forEach(tx => {
        if (isTransferMutation(tx)) return;
        const amt = Number(tx.amount) || 0;
        if (tx.type === 'income') sumIncome += amt;
        else sumExpense += amt;
    });
    const sumNet = sumIncome - sumExpense;
    const netEl = document.getElementById('activity-sum-net');
    const incEl = document.getElementById('activity-sum-income');
    const expEl = document.getElementById('activity-sum-expense');
    const cntEl = document.getElementById('activity-sum-count');

    if (netEl) netEl.textContent = !balanceVisible ? '••••••••' : ((sumNet < 0 ? '-' : '') + formatCurrency(Math.abs(sumNet)));
    if (incEl) incEl.textContent = formatBalanceDisplay(sumIncome);
    if (expEl) expEl.textContent = formatBalanceDisplay(sumExpense);
    if (cntEl) cntEl.textContent = `${allTx.length} ${t('tx_count_suffix')}`;

    const list = document.getElementById('all-transactions-list');
    if (!list) return;

    if (allTx.length === 0) {
        if (query || monthVal || txActiveQuickFilter !== 'all' || (walletFilter && walletFilter !== 'all')) {
            list.innerHTML = emptyState(
                'search_off',
                'Tidak Ada Hasil Pencarian',
                'Coba gunakan kata kunci lain atau bersihkan filter pencarian.',
                '<button type="button" class="launchpad-btn secondary" onclick="resetTxFilter()"><span class="material-symbols-outlined">backspace</span> Reset Filter</button>'
            );
        } else {
            list.innerHTML = emptyState(
                'receipt_long',
                'Belum Ada Transaksi',
                'Mulai catat pemasukan atau pengeluaran harian Anda.',
                '<button type="button" class="launchpad-btn" onclick="openTransactionModalForType(\'expense\')"><span class="material-symbols-outlined">add</span> Catat Transaksi</button>'
            );
        }
        return;
    }

    // Group by date (menjaga urutan tanggal terbaru ke terlama secara eksplisit)
    const dateKeys = [];
    const groups = {};
    allTx.forEach(tx => {
        const dateKey = tx.date;
        if (!groups[dateKey]) {
            groups[dateKey] = [];
            dateKeys.push(dateKey);
        }
        groups[dateKey].push(tx);
    });

    let html = '';
    dateKeys.forEach(dateKey => {
        const txs = groups[dateKey];
        const label = formatDateGroup(dateKey);
        let dayNet = 0;
        txs.forEach(t => {
            if (isTransferMutation(t)) return;
            dayNet += t.type === 'income' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0);
        });
        const netCls = dayNet > 0 ? 'income' : (dayNet < 0 ? 'expense' : 'neutral');
        const netSign = dayNet > 0 ? '+' : (dayNet < 0 ? '-' : '');
        const netLabel = dayNet === 0 ? formatCurrency(0) : `${netSign}${formatCurrency(Math.abs(dayNet))}`;

        html += `
        <div class="tx-group-date">
            <div class="tx-group-label-wrap">
                <span>${label}</span>
                <span class="tx-group-count">${txs.length}</span>
            </div>
            <span class="tx-group-net ${netCls}">${netLabel}</span>
        </div>`;
        html += txs.map(tx => txHTML(tx)).join('');
    });

    list.innerHTML = html;
    applyStagger(list);
}
window.filterTransactions = filterTransactions;

function resetTxFilter() {
    const s = document.getElementById('tx-search');
    if (s) s.value = '';
    const m = document.getElementById('tx-month-filter');
    if (m) m.value = '';
    const w = document.getElementById('tx-wallet-filter');
    if (w) w.value = 'all';
    txActiveQuickFilter = 'all';
    document.querySelectorAll('#tx-filter-chips .activity-chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.txFilter === 'all');
    });
    filterTransactions();
}
window.resetTxFilter = resetTxFilter;

function formatDateGroup(dateString) {
    const d = parseLocalDate(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    today.setHours(0, 0, 0, 0);
    yesterday.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);

    if (d.getTime() === today.getTime()) return t('date_today');
    if (d.getTime() === yesterday.getTime()) return t('date_yesterday');
    const loc = (typeof getActiveLocale === 'function') ? getActiveLocale() : 'id-ID';
    return parseLocalDate(dateString).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
}

function openBillModal(presetDueDay = null) {
    const form = document.getElementById('bill-form');
    if (form) form.reset();
    const editId = document.getElementById('bill-edit-id');
    if (editId) editId.value = '';
    const dueEl = document.getElementById('bill-due-date');
    if (dueEl && presetDueDay !== null && !isNaN(parseInt(presetDueDay, 10))) {
        dueEl.value = String(Math.max(1, Math.min(31, parseInt(presetDueDay, 10))));
    }
    const titleEl = document.getElementById('bill-modal-title');
    if (titleEl) titleEl.textContent = 'Tambah Tagihan';
    const submitText = document.getElementById('bill-submit-text');
    if (submitText) submitText.textContent = 'Simpan Tagihan';
    openModal('bill-modal');
}
window.openBillModal = openBillModal;

let assetModalLiquidityManual = false;

window.setAssetModalLiquidity = function (mode, isManual = true) {
    const val = (mode === 'illiquid') ? 'illiquid' : 'liquid';
    if (isManual) assetModalLiquidityManual = true;
    const hiddenEl = document.getElementById('asset-liquidity');
    if (hiddenEl) hiddenEl.value = val;
    document.querySelectorAll('#asset-liquidity-segmented .asset-liq-opt').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-liq-val') === val);
    });
    const hintEl = document.getElementById('asset-liquidity-hint');
    if (hintEl) {
        hintEl.textContent = val === 'liquid'
            ? 'Mudah dicairkan dalam hitungan jam–hari & otomatis memperkuat Dana Darurat.'
            : 'Aset jangka panjang / terikat (tidak dihitung sebagai Dana Darurat siap pakai).';
    }
};

window.suggestAssetModalLiquidity = function () {
    if (assetModalLiquidityManual) return;
    const name = document.getElementById('asset-name')?.value || '';
    const cat = document.getElementById('asset-category')?.value || 'Tabungan';
    const notes = document.getElementById('asset-notes')?.value || '';
    const suggested = typeof resolveAssetLiquidity === 'function'
        ? resolveAssetLiquidity({ name, category: cat, notes })
        : (cat === 'Properti' ? 'illiquid' : 'liquid');
    window.setAssetModalLiquidity(suggested, false);
};

function openAssetModal() {
    assetModalLiquidityManual = false;
    const form = document.getElementById('asset-form');
    if (form) form.reset();
    const editId = document.getElementById('asset-edit-id');
    if (editId) editId.value = '';
    const titleEl = document.getElementById('asset-modal-title');
    if (titleEl) titleEl.textContent = 'Tambah Aset';
    const submitText = document.getElementById('asset-submit-text');
    if (submitText) submitText.textContent = 'Simpan Aset';
    const catEl = document.getElementById('asset-category');
    if (catEl) {
        catEl.value = (typeof currentAssetFilter !== 'undefined' && currentAssetFilter !== 'all' && currentAssetFilter !== 'liquid' && currentAssetFilter !== 'illiquid')
            ? currentAssetFilter
            : 'Tabungan';
    }
    const notesEl = document.getElementById('asset-notes');
    if (notesEl) notesEl.value = '';
    if (currentAssetFilter === 'illiquid') {
        window.setAssetModalLiquidity('illiquid', false);
    } else {
        window.suggestAssetModalLiquidity();
    }
    openModal('asset-modal');
}
window.openAssetModal = openAssetModal;

function emptyState(icon, title, subtitle = '', actionBtnHTML = '') {
    if (!subtitle && !actionBtnHTML) {
        const t = (title || '').toLowerCase();
        const ic = (icon || '').toLowerCase();
        if (t.includes('transaksi') || ic.includes('receipt')) {
            subtitle = 'Mulai catat pemasukan atau pengeluaran harian Anda.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openTransactionModalForType(\'expense\')"><span class="material-symbols-outlined">add</span> Catat Transaksi</button>';
        } else if (t.includes('dompet') || ic.includes('wallet')) {
            subtitle = 'Tambahkan rekening bank, dompet tunai, atau e-wallet Anda.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openWalletModal()"><span class="material-symbols-outlined">add</span> Tambah Dompet</button>';
        } else if (t.includes('tagihan') || ic.includes('payments')) {
            subtitle = 'Catat tagihan rutin bulanan agar terhindar dari denda.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openBillModal()"><span class="material-symbols-outlined">add</span> Tambah Tagihan</button>';
        } else if (t.includes('aset') || ic.includes('account_balance')) {
            subtitle = 'Pantau pertumbuhan portofolio aset & kekayaan Anda.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openAssetModal()"><span class="material-symbols-outlined">add</span> Tambah Aset</button>';
        } else if (t.includes('target') || ic.includes('flag')) {
            subtitle = 'Tentukan impian finansial dan sasaran tabungan masa depan Anda.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openLifeEventModal()"><span class="material-symbols-outlined">add</span> Buat Rencana</button>';
        } else if (t.includes('tantangan') || ic.includes('emoji_events')) {
            subtitle = 'Ikuti tantangan hemat untuk melatih kebiasaan finansial bijak.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openChallengeModal()"><span class="material-symbols-outlined">add</span> Ikuti Tantangan</button>';
        } else if (t.includes('belanja') || ic.includes('shopping')) {
            subtitle = 'Susun rencana belanja agar pengeluaran harian tetap terkendali.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openShoppingModal()"><span class="material-symbols-outlined">add</span> Tambah Item</button>';
        } else if (t.includes('hutang') || t.includes('piutang') || ic.includes('handshake')) {
            subtitle = 'Kelola catatan pinjaman dan piutang secara rapi dan transparan.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openDebtModal()"><span class="material-symbols-outlined">add</span> Catat Baru</button>';
        } else if (t.includes('pengeluaran') || ic.includes('category')) {
            subtitle = 'Pengeluaran yang tercatat akan otomatis dianalisis di sini.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="openTransactionModalForType(\'expense\')"><span class="material-symbols-outlined">add</span> Catat Pengeluaran</button>';
        } else if (t.includes('pencarian') || ic.includes('search')) {
            subtitle = 'Coba gunakan kata kunci lain atau bersihkan filter pencarian.';
            actionBtnHTML = '<button type="button" class="launchpad-btn secondary" onclick="resetTxFilter()"><span class="material-symbols-outlined">backspace</span> Reset Pencarian</button>';
        } else if (t.includes('struk') || ic.includes('receipt') || ic.includes('camera')) {
            subtitle = 'Pindai struk fisik dengan kamera untuk ekstraksi otomatis OCR AI.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="document.getElementById(\'scan-camera-btn\')?.click()"><span class="material-symbols-outlined">photo_camera</span> Pindai Struk</button>';
        } else if (t.includes('suara') || ic.includes('mic')) {
            subtitle = 'Gunakan suara Anda untuk mencatat transaksi secepat kilat.';
            actionBtnHTML = '<button type="button" class="launchpad-btn" onclick="document.getElementById(\'voice-record-btn\')?.click()"><span class="material-symbols-outlined">mic</span> Rekam Suara</button>';
        }
    }
    return `
        <div class="hallmark-launchpad">
            <div class="launchpad-icon-circle">
                <span class="material-symbols-outlined">${escapeHTML(icon)}</span>
            </div>
            <h4 class="launchpad-title">${escapeHTML(title)}</h4>
            ${subtitle ? `<p class="launchpad-desc">${escapeHTML(subtitle)}</p>` : ''}
            ${actionBtnHTML ? `<div class="launchpad-action">${actionBtnHTML}</div>` : ''}
        </div>
    `;
}

function formatTxDateTime(tx) {
    const baseDate = formatDate(tx.date);
    let timeStr = '';
    let d = null;
    if (tx.createdAt) {
        d = new Date(tx.createdAt);
    } else if (tx.id && !isNaN(Number(tx.id)) && Number(tx.id) > 1000000000000) {
        d = new Date(Number(tx.id));
    }

    if (d && !isNaN(d.getTime())) {
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        const ss = String(d.getSeconds()).padStart(2, '0');
        timeStr = `${hh}:${mm}:${ss}`;
    }

    return timeStr ? `${baseDate}, ${timeStr}` : baseDate;
}

function txHTML(tx) {
    const isInternal = (typeof isInternalTransferTx === 'function')
        ? isInternalTransferTx(tx)
        : Boolean(tx && tx.source !== 'transfer_fee' && (tx.isInternalTransfer || tx.isTransfer || (tx.source === 'transfer' && tx.transferPairId)));
    const visual = getTxCategoryVisual(tx.category, tx.type, tx.source);
    const sign = isInternal ? '⇄ ' : (tx.type === 'income' ? '+' : '-');
    const amtCls = isInternal ? 'transfer' : tx.type;
    const typeLabel = isInternal ? 'Transfer' : (tx.type === 'income' ? t('tx_in_tag') : t('tx_out_tag'));
    const wallet = state.wallets.find(w => w.id === tx.walletId);
    const wColor = wallet ? sanitizeHexColor(wallet.color, '#5889FA') : '#5889FA';
    const wBadgeBg = wColor.length === 7 ? `${wColor}15` : 'rgba(88, 137, 250, 0.08)';
    const walletBadge = wallet ? `<span class="tx-wallet-badge" style="background:${wBadgeBg}; color:${wColor};"><span class="material-symbols-outlined">${escapeHTML(wallet.icon)}</span>${escapeHTML(wallet.name)}</span>` : '';
    const hasItems = tx.items && tx.items.length > 0;
    const expandBtn = hasItems ? `<button class="tx-expand-btn" id="tx-expand-${escapeHTML(tx.id)}" onclick="event.stopPropagation(); toggleTxDetail('${escapeJsAttrArg(tx.id)}')" aria-label="Lihat detail item"><span class="material-symbols-outlined" style="font-size:18px;">expand_more</span></button>` : '';
    const sourceBadge = visual.sourceIcon ? `<span class="tx-source-mini" title="${tx.source === 'voice' ? 'Catat Suara' : 'Scan Struk'}"><span class="material-symbols-outlined">${visual.sourceIcon}</span></span>` : '';
    const notePreview = tx.note ? `<span class="tx-note-sub">${escapeHTML(tx.note)}</span>` : '';

    let itemsDetail = '';
    if (hasItems) {
        const itemRows = tx.items.map(item => {
            const metaStr = (item.qty > 1 || (item.unitPrice && Math.abs(item.unitPrice) !== Math.abs(item.amount)))
                ? ` <span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">(${item.qty} ${escapeHTML(item.unit || 'Pcs')} × ${formatCurrency(item.unitPrice || Math.round(Math.abs(item.amount) / item.qty))})</span>`
                : '';
            return `<div class="tx-detail-row"><span>${escapeHTML(item.name)}${metaStr}</span><span>${formatCurrency(item.amount)}</span></div>`;
        }).join('');
        const itemTotal = tx.items.reduce((s, i) => s + Number(i.amount), 0);
        itemsDetail = `
        <div class="tx-items-detail" id="tx-detail-${escapeHTML(tx.id)}">
            ${itemRows}
            <div class="tx-detail-total-row"><span>Total</span><span>${formatCurrency(itemTotal)}</span></div>
        </div>`;
    }

    return `
        <div class="transaction-item glass-card">
            <div class="tx-main-row">
                <div class="tx-left-cluster">
                    <div class="tx-icon-wrap ${visual.cls}">
                        <span class="material-symbols-outlined" style="font-size:20px;">${visual.icon}</span>
                        ${sourceBadge}
                    </div>
                    <div class="tx-info">
                        <span class="tx-category">${escapeHTML(tx.category)}</span>
                        ${notePreview}
                    </div>
                </div>
                <div class="tx-right">
                    <span class="tx-amount ${amtCls}">${sign}${formatCurrency(tx.amount)}</span>
                    <span class="tx-type-tag ${amtCls}">${typeLabel}</span>
                </div>
            </div>
            <div class="tx-meta-row">
                <div class="tx-meta-left">
                    ${walletBadge}
                    <span class="tx-date">${formatTxDateTime(tx)}${hasItems ? ` · ${tx.items.length} item` : ''}</span>
                </div>
                <div class="tx-meta-actions">
                    ${expandBtn}
                    <button type="button" class="tx-repeat-btn" onclick="event.stopPropagation(); saveTxAsRecurringHabit('${escapeJsAttrArg(tx.id)}')" aria-label="Jadikan kebiasaan berulang" title="Jadikan Kebiasaan 1-Ketuk">
                        <span class="material-symbols-outlined">repeat</span>
                    </button>
                    <button class="tx-edit-btn" onclick="editTx('${escapeJsAttrArg(tx.id)}')" aria-label="Edit transaksi">
                        <span class="material-symbols-outlined">edit</span>
                    </button>
                    <button class="tx-delete-btn" onclick="deleteTx('${escapeJsAttrArg(tx.id)}')" aria-label="Hapus transaksi">
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                </div>
            </div>
            ${itemsDetail}
        </div>
    `;
}

/**
 * Menghitung status hari jatuh tempo tagihan bulanan secara presisi kalender
 * @param {object} bill
 * @returns {{ daysLeft: number, statusText: string, isUrgent: boolean, isOverdue: boolean }}
 */
function getBillDueInfo(bill) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = parseInt(bill.dueDate, 10);
    if (isNaN(dueDay) || dueDay < 1 || dueDay > 31) {
        return { daysLeft: 0, statusText: `Tgl ${bill.dueDate}`, isUrgent: false, isOverdue: false };
    }

    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    // Jatuh tempo di bulan berjalan
    const maxDaysThisMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const actualDueThisMonth = Math.min(dueDay, maxDaysThisMonth);
    const dueDateThisMonth = new Date(currentYear, currentMonth, actualDueThisMonth);
    dueDateThisMonth.setHours(0, 0, 0, 0);

    const diffMs = dueDateThisMonth.getTime() - today.getTime();
    const diffDaysThisMonth = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (bill.paid) {
        // Sudah lunas bulan ini -> hitung jatuh tempo bulan depan
        const nextMonthYear = currentMonth === 11 ? currentYear + 1 : currentYear;
        const nextMonth = currentMonth === 11 ? 0 : currentMonth + 1;
        const maxDaysNextMonth = new Date(nextMonthYear, nextMonth + 1, 0).getDate();
        const actualDueNextMonth = Math.min(dueDay, maxDaysNextMonth);
        const dueDateNextMonth = new Date(nextMonthYear, nextMonth, actualDueNextMonth);
        dueDateNextMonth.setHours(0, 0, 0, 0);
        const daysToNext = Math.round((dueDateNextMonth.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return {
            daysLeft: daysToNext,
            statusText: `Lunas bulan ini (Berikutnya: ${daysToNext} hari lagi, Tgl ${actualDueNextMonth})`,
            isUrgent: false,
            isOverdue: false
        };
    }

    // Belum lunas bulan ini
    if (diffDaysThisMonth > 0) {
        const isUrgent = diffDaysThisMonth <= 3;
        return {
            daysLeft: diffDaysThisMonth,
            statusText: `Jatuh tempo dalam ${diffDaysThisMonth} hari (Tgl ${actualDueThisMonth}) ${isUrgent ? '⚠️' : ''}`,
            isUrgent: isUrgent,
            isOverdue: false
        };
    } else if (diffDaysThisMonth === 0) {
        return {
            daysLeft: 0,
            statusText: `Hari ini jatuh tempo! (Tgl ${actualDueThisMonth}) ⚠️`,
            isUrgent: true,
            isOverdue: false
        };
    } else {
        const overdueDays = Math.abs(diffDaysThisMonth);
        return {
            daysLeft: diffDaysThisMonth,
            statusText: `Lewat jatuh tempo ${overdueDays} hari! (Tgl ${actualDueThisMonth}) 🚨`,
            isUrgent: true,
            isOverdue: true
        };
    }
}

function renderBills() {
    const list = document.getElementById('bills-list');
    if (!list) return;

    if (state.bills.length === 0) {
        list.innerHTML = emptyState('payments', 'Belum ada tagihan');
        return;
    }

    list.innerHTML = state.bills.map(bill => {
        const dueInfo = getBillDueInfo(bill);
        const borderStyle = dueInfo.isOverdue
            ? 'border-left-color:var(--danger-color);'
            : (dueInfo.isUrgent ? 'border-left-color:var(--warning-color);' : '');

        return `
        <div class="bill-item glass-card ${bill.paid ? 'paid' : ''}" style="${borderStyle}">
            <div class="tx-info" style="flex:1; min-width:0;">
                <span class="item-name">${bill.name}</span>
                <span class="item-sub" style="${dueInfo.isOverdue ? 'color:var(--danger-color); font-weight:600;' : ''}">${dueInfo.statusText}</span>
                <span class="tx-amount" style="margin-top:4px; font-size:0.95rem;">${formatCurrency(bill.amount)}</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px; align-items:flex-end;">
                <button class="pay-btn" onclick="toggleBillPaid('${escapeJsAttrArg(bill.id)}')">
                    ${bill.paid ? '✓ Lunas' : 'Tandai Lunas'}
                </button>
                <div style="display:flex; gap:4px;">
                    <button class="tx-edit-btn" onclick="editBill('${escapeJsAttrArg(bill.id)}')" aria-label="Edit tagihan">
                        <span class="material-symbols-outlined">edit</span>
                    </button>
                    <button class="tx-delete-btn" onclick="deleteBill('${escapeJsAttrArg(bill.id)}')" aria-label="Hapus tagihan">
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                </div>
            </div>
        </div>
    `}).join('');

    applyStagger(list);
}

/**
 * Helper kategori Aset & Portofolio (Private Banking Classification)
 */
const ASSET_CATEGORIES = {
    'Tabungan': { label: 'Tabungan & Kas', color: '#3B82F6', icon: 'savings', bg: 'rgba(59,130,246,0.14)' },
    'Emas': { label: 'Emas & Mulia', color: '#F59E0B', icon: 'diamond', bg: 'rgba(245,158,11,0.14)' },
    'Saham & RD': { label: 'Saham & RD', color: '#10B981', icon: 'candlestick_chart', bg: 'rgba(16,185,129,0.14)' },
    'Kripto': { label: 'Aset Kripto', color: '#8B5CF6', icon: 'currency_bitcoin', bg: 'rgba(139,92,246,0.14)' },
    'Properti': { label: 'Properti', color: '#EC4899', icon: 'home', bg: 'rgba(236,72,153,0.14)' },
    'Lainnya': { label: 'Lainnya', color: '#06B6D4', icon: 'account_balance', bg: 'rgba(6,182,212,0.14)' }
};

function resolveAssetCategory(asset) {
    if (asset && asset.category && ASSET_CATEGORIES[asset.category]) {
        return asset.category;
    }
    const name = ((asset && asset.name) || '').toLowerCase();
    if (/emas|antam|ubs|gold|logam/.test(name)) return 'Emas';
    if (/saham|bbca|reksa|reksadana|bibit|bareksa|obligasi|sbn|ori|etf/.test(name)) return 'Saham & RD';
    if (/kripto|crypto|btc|bitcoin|eth|ethereum|sol|usdt|coin|token/.test(name)) return 'Kripto';
    if (/properti|rumah|tanah|ruko|apartemen|kost/.test(name)) return 'Properti';
    if (/tabungan|deposito|bank|bca|mandiri|bri|bni|jago|seabank|blu|kas|tunai/.test(name)) return 'Tabungan';
    return 'Lainnya';
}
window.resolveAssetCategory = resolveAssetCategory;

function resolveAssetLiquidity(asset) {
    if (asset && (asset.liquidity === 'liquid' || asset.liquidity === 'illiquid')) {
        return asset.liquidity;
    }
    const cat = resolveAssetCategory(asset);
    const hint = `${(asset && asset.name) || ''} ${(asset && asset.notes) || ''}`.toLowerCase();
    if (cat === 'Properti') return 'illiquid';
    if (/(rumah|tanah|properti|ruko|apartemen|kost|kavling|kendaraan|mobil|motor|modal usaha|bisnis|franchise|koleksi|terkunci|locked|staking)/.test(hint)) {
        return 'illiquid';
    }
    if (cat === 'Lainnya' && !/(kas|tunai|tabungan|deposito|reksa|saham|emas|logam|usd|valas|paypal|wise)/.test(hint)) {
        return 'illiquid';
    }
    return 'liquid';
}
window.resolveAssetLiquidity = resolveAssetLiquidity;

function getAssetLiquidityMeta(asset) {
    const key = resolveAssetLiquidity(asset);
    if (key === 'illiquid') {
        return {
            key: 'illiquid',
            label: 'Non-Likuid',
            speedHint: 'Terikat / Jangka Panjang',
            badgeClass: 'is-illiquid',
            icon: 'lock'
        };
    }
    return {
        key: 'liquid',
        label: 'Likuid',
        speedHint: 'Cair Cepat · Dana Darurat',
        badgeClass: 'is-liquid',
        icon: 'bolt'
    };
}
window.getAssetLiquidityMeta = getAssetLiquidityMeta;

window.toggleAssetsGuide = function (forceOpen = null) {
    const card = document.getElementById('assets-guide-card');
    const body = document.getElementById('assets-guide-body');
    const btn = document.getElementById('assets-guide-btn');
    const btnText = document.getElementById('assets-guide-btn-text');
    if (!body) return;
    const isCurrentlyOpen = body.style.display === 'block';
    const nextOpen = (typeof forceOpen === 'boolean') ? forceOpen : !isCurrentlyOpen;
    body.style.display = nextOpen ? 'block' : 'none';
    if (card) {
        card.style.display = nextOpen ? 'block' : 'none';
        card.classList.toggle('is-open', nextOpen);
        if (nextOpen && forceOpen === true && typeof card.scrollIntoView === 'function') {
            try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { }
        }
    }
    if (btn) {
        btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        btn.classList.toggle('is-active', nextOpen);
    }
    if (btnText) btnText.textContent = nextOpen ? 'Tutup Panduan' : 'Panduan';
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.toggleAssetLiquidity = function (id) {
    const asset = state.assets.find(a => a.id === id);
    if (!asset) return;
    const current = resolveAssetLiquidity(asset);
    const next = current === 'liquid' ? 'illiquid' : 'liquid';
    asset.liquidity = next;
    asset.updatedAt = new Date().toISOString().split('T')[0];
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    saveData(`"${asset.name}" ditandai sebagai Aset ${next === 'liquid' ? 'Likuid ⚡' : 'Non-Likuid 🔒'}`, 'success');
};

let currentAssetFilter = 'all';

window.filterAssetsByCategory = function (catKey) {
    currentAssetFilter = catKey || 'all';
    document.querySelectorAll('#assets-filter-tabs .debt-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-asset-filter') === currentAssetFilter);
    });
    const liqBox = document.getElementById('assets-liquid-card');
    const illiqBox = document.getElementById('assets-illiquid-card');
    if (liqBox) liqBox.classList.toggle('is-selected', currentAssetFilter === 'liquid');
    if (illiqBox) illiqBox.classList.toggle('is-selected', currentAssetFilter === 'illiquid');
    renderAssets();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.quickUpdateAssetValue = async function (id) {
    const asset = state.assets.find(a => a.id === id);
    if (!asset) return;
    const rawVal = await showAppPrompt({
        title: `Perbarui Nilai "${asset.name}"`,
        message: 'Masukkan nilai pasar terkini agar total portofolio Anda tetap akurat.',
        defaultValue: formatNumberWithDots(asset.value || 0),
        placeholder: '0',
        numeric: true,
        confirmText: 'Simpan Nilai',
        icon: 'trending_up'
    });
    if (rawVal === null) return;
    const parsedVal = parseFormattedInput(rawVal);
    if (parsedVal < 0) {
        showToast('Nilai aset tidak boleh negatif', 'warning');
        return;
    }
    asset.value = parsedVal;
    asset.updatedAt = new Date().toISOString().split('T')[0];
    saveData(`Nilai "${asset.name}" diperbarui!`, 'success');
};

function renderAssetCardHTML(asset, totalAssets) {
    const val = Number(asset.value) || 0;
    const cat = resolveAssetCategory(asset);
    const meta = ASSET_CATEGORIES[cat] || ASSET_CATEGORIES['Lainnya'];
    const liqMeta = getAssetLiquidityMeta(asset);
    const sharePct = totalAssets > 0 ? ((val / totalAssets) * 100).toFixed(1) : '0.0';
    const updatedText = asset.updatedAt ? `Diperbarui ${formatDate(asset.updatedAt)}` : 'Nilai terkini';
    const nextLiqText = liqMeta.key === 'liquid' ? 'Set Non-Likuid' : 'Set Likuid';

    return `
        <div class="wealth-asset-card glass-card">
            <div class="wealth-asset-main">
                <div class="wealth-asset-icon" style="background:${meta.bg}; color:${meta.color}; border:1px solid ${meta.color}33;">
                    <span class="material-symbols-outlined">${meta.icon}</span>
                </div>
                <div class="wealth-asset-info">
                    <div class="wealth-asset-title-row">
                        <span class="wealth-asset-name">${escapeHTML(asset.name)}</span>
                        <span class="wealth-cat-pill" style="background:${meta.bg}; color:${meta.color};">${escapeHTML(cat)}</span>
                        <span class="wealth-liq-pill ${liqMeta.badgeClass}"><span class="material-symbols-outlined">${liqMeta.icon}</span>${liqMeta.label}</span>
                    </div>
                    <div class="wealth-asset-sub">
                        ${asset.notes ? `<span>📍 ${escapeHTML(asset.notes)}</span> · ` : ''}<span>${liqMeta.speedHint}</span> · <span>${updatedText}</span>
                    </div>
                </div>
                <div class="wealth-asset-val-col">
                    <div class="wealth-asset-amount">${formatBalanceDisplay(val)}</div>
                    <div class="wealth-asset-pct">${sharePct}% porsi</div>
                </div>
            </div>

            <div class="wealth-item-bar-track">
                <div class="wealth-item-bar-fill" style="width:${Math.min(100, parseFloat(sharePct))}%; background:${meta.color};"></div>
            </div>

            <div class="wealth-asset-actions">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="wealth-action-btn is-primary" onclick="quickUpdateAssetValue('${escapeJsAttrArg(asset.id)}')">
                        <span class="material-symbols-outlined">trending_up</span>
                        <span>Update Nilai</span>
                    </button>
                    <button type="button" class="wealth-action-btn is-liq-toggle" onclick="toggleAssetLiquidity('${escapeJsAttrArg(asset.id)}')" title="Ubah status Likuid / Non-Likuid">
                        <span class="material-symbols-outlined">${liqMeta.key === 'liquid' ? 'lock' : 'bolt'}</span>
                        <span>${nextLiqText}</span>
                    </button>
                </div>
                <div style="display:flex; gap:6px;">
                    <button type="button" class="wealth-action-btn" onclick="editAsset('${escapeJsAttrArg(asset.id)}')" aria-label="Edit aset" title="Edit Aset">
                        <span class="material-symbols-outlined">edit</span>
                    </button>
                    <button type="button" class="wealth-action-btn is-danger" onclick="deleteAsset('${escapeJsAttrArg(asset.id)}')" aria-label="Hapus aset" title="Hapus Aset">
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                </div>
            </div>
        </div>
    `;
}

function renderAssets() {
    let totalAssets = 0;
    let liquidTotal = 0;
    let illiquidTotal = 0;
    let liquidCount = 0;
    let illiquidCount = 0;

    const list = document.getElementById('assets-list');
    const totalEl = document.getElementById('total-asset-value');
    const countEl = document.getElementById('assets-count-label');
    const topBadgeEl = document.getElementById('assets-top-badge');
    const heroLiqBadgeEl = document.getElementById('assets-liquidity-badge');
    const heroLiqWrap = document.getElementById('assets-hero-liq-wrap');
    const heroLiqText = document.getElementById('assets-hero-liq-text');
    const heroNonLiqText = document.getElementById('assets-hero-nonliq-text');
    const heroLiqFill = document.getElementById('assets-hero-liq-fill');
    const heroNonLiqFill = document.getElementById('assets-hero-nonliq-fill');

    const liqBento = document.getElementById('assets-liquidity-bento');
    const liqTotalEl = document.getElementById('assets-liquid-total');
    const liqPctEl = document.getElementById('assets-liquid-pct');
    const liqMetaEl = document.getElementById('assets-liquid-meta');
    const illiqTotalEl = document.getElementById('assets-illiquid-total');
    const illiqPctEl = document.getElementById('assets-illiquid-pct');
    const illiqMetaEl = document.getElementById('assets-illiquid-meta');

    const allocCard = document.getElementById('assets-allocation-card');
    const allocBar = document.getElementById('assets-allocation-bar');
    const allocLegend = document.getElementById('assets-allocation-legend');
    if (!list) return;

    const categoryTotals = {};
    state.assets.forEach(a => {
        const val = Number(a.value) || 0;
        totalAssets += val;
        const cat = resolveAssetCategory(a);
        categoryTotals[cat] = (categoryTotals[cat] || 0) + val;
        if (resolveAssetLiquidity(a) === 'illiquid') {
            illiquidTotal += val;
            illiquidCount++;
        } else {
            liquidTotal += val;
            liquidCount++;
        }
    });

    const liqPct = totalAssets > 0 ? Math.round((liquidTotal / totalAssets) * 100) : 0;
    const illiqPct = totalAssets > 0 ? Math.max(0, 100 - liqPct) : 0;

    if (totalEl) totalEl.textContent = formatBalanceDisplay(totalAssets);
    if (countEl) countEl.textContent = `${state.assets.length} Instrumen Aktif`;
    if (heroLiqBadgeEl) heroLiqBadgeEl.innerHTML = `<span class="material-symbols-outlined">bolt</span><span>Likuid: ${liqPct}%</span>`;

    if (heroLiqWrap) {
        if (state.assets.length > 0 && totalAssets > 0) {
            heroLiqWrap.style.display = 'block';
            if (heroLiqText) heroLiqText.textContent = `Likuid ${liqPct}%`;
            if (heroNonLiqText) heroNonLiqText.textContent = `Non-Likuid ${illiqPct}%`;
            if (heroLiqFill) heroLiqFill.style.width = `${liqPct}%`;
            if (heroNonLiqFill) heroNonLiqFill.style.width = `${illiqPct}%`;
        } else {
            heroLiqWrap.style.display = 'none';
        }
    }

    if (liqBento) {
        if (state.assets.length > 0) {
            liqBento.style.display = 'block';
            if (liqTotalEl) liqTotalEl.textContent = formatBalanceDisplay(liquidTotal);
            if (liqPctEl) liqPctEl.textContent = `${liqPct}%`;
            if (liqMetaEl) liqMetaEl.textContent = `${liquidCount} instrumen · Cair cepat`;
            if (illiqTotalEl) illiqTotalEl.textContent = formatBalanceDisplay(illiquidTotal);
            if (illiqPctEl) illiqPctEl.textContent = `${illiqPct}%`;
            if (illiqMetaEl) illiqMetaEl.textContent = `${illiquidCount} instrumen · Jangka panjang`;
        } else {
            liqBento.style.display = 'none';
        }
    }

    // Find top category for hero highlight
    const sortedCats = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
    if (topBadgeEl) {
        if (sortedCats.length > 0 && totalAssets > 0) {
            const topCat = sortedCats[0];
            const pct = Math.round((topCat[1] / totalAssets) * 100);
            topBadgeEl.innerHTML = `<span class="material-symbols-outlined">pie_chart</span><span>Dominan: ${escapeHTML(topCat[0])} (${pct}%)</span>`;
        } else {
            topBadgeEl.innerHTML = `<span class="material-symbols-outlined">trending_up</span><span>Siap Tumbuh</span>`;
        }
    }

    // Portfolio allocation bar & legend
    if (allocCard && allocBar && allocLegend) {
        if (state.assets.length > 0 && totalAssets > 0) {
            allocCard.style.display = 'block';
            allocBar.innerHTML = sortedCats.map(([catKey, val]) => {
                const pct = ((val / totalAssets) * 100).toFixed(1);
                const meta = ASSET_CATEGORIES[catKey] || ASSET_CATEGORIES['Lainnya'];
                return `<div class="wealth-alloc-seg" style="width:${pct}%; background:${meta.color};" title="${escapeHTML(meta.label)}: ${pct}%"></div>`;
            }).join('');

            allocLegend.innerHTML = sortedCats.map(([catKey, val]) => {
                const pct = Math.round((val / totalAssets) * 100);
                const meta = ASSET_CATEGORIES[catKey] || ASSET_CATEGORIES['Lainnya'];
                return `
                <div class="wealth-legend-pill">
                    <span class="wealth-legend-dot" style="background:${meta.color};"></span>
                    <span>${escapeHTML(catKey)}</span>
                    <strong>${pct}%</strong>
                </div>`;
            }).join('');
        } else {
            allocCard.style.display = 'none';
        }
    }

    let filteredAssets;
    if (currentAssetFilter === 'liquid') {
        filteredAssets = state.assets.filter(a => resolveAssetLiquidity(a) === 'liquid');
    } else if (currentAssetFilter === 'illiquid') {
        filteredAssets = state.assets.filter(a => resolveAssetLiquidity(a) === 'illiquid');
    } else if (currentAssetFilter === 'all') {
        filteredAssets = [...state.assets];
    } else {
        filteredAssets = state.assets.filter(a => resolveAssetCategory(a) === currentAssetFilter);
    }

    filteredAssets.sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));

    if (state.assets.length === 0) {
        list.innerHTML = emptyState('account_balance', 'Belum ada aset');
        return;
    }

    if (filteredAssets.length === 0) {
        const emptyFilterLabel = currentAssetFilter === 'liquid'
            ? 'Likuid'
            : (currentAssetFilter === 'illiquid' ? 'Non-Likuid' : currentAssetFilter);
        list.innerHTML = emptyState(
            'filter_list_off',
            `Belum Ada Aset ${emptyFilterLabel}`,
            'Tambahkan instrumen yang sesuai atau tampilkan semua portofolio Anda.',
            `<button type="button" class="launchpad-btn secondary" onclick="filterAssetsByCategory('all')"><span class="material-symbols-outlined">apps</span> Tampilkan Semua</button>`
        );
        return;
    }

    if (currentAssetFilter === 'all') {
        const liqItems = filteredAssets.filter(a => resolveAssetLiquidity(a) === 'liquid');
        const illiqItems = filteredAssets.filter(a => resolveAssetLiquidity(a) === 'illiquid');
        let sectionsHtml = '';
        if (liqItems.length > 0) {
            const subTotal = liqItems.reduce((s, a) => s + (Number(a.value) || 0), 0);
            sectionsHtml += `
                <div class="wealth-group-header">
                    <span class="wealth-group-title is-liquid"><span class="material-symbols-outlined">bolt</span> Aset Likuid (${liqItems.length})</span>
                    <span class="wealth-group-sum">${formatBalanceDisplay(subTotal)}</span>
                </div>
                ${liqItems.map(a => renderAssetCardHTML(a, totalAssets)).join('')}
            `;
        }
        if (illiqItems.length > 0) {
            const subTotal = illiqItems.reduce((s, a) => s + (Number(a.value) || 0), 0);
            sectionsHtml += `
                <div class="wealth-group-header">
                    <span class="wealth-group-title is-illiquid"><span class="material-symbols-outlined">lock</span> Aset Non-Likuid (${illiqItems.length})</span>
                    <span class="wealth-group-sum">${formatBalanceDisplay(subTotal)}</span>
                </div>
                ${illiqItems.map(a => renderAssetCardHTML(a, totalAssets)).join('')}
            `;
        }
        list.innerHTML = sectionsHtml;
    } else {
        list.innerHTML = filteredAssets.map(asset => renderAssetCardHTML(asset, totalAssets)).join('');
    }

    applyStagger(list);
}

function renderStaticChips() {
    const isBillsEdit = !!(typeof categoryEditMode !== 'undefined' && categoryEditMode.bills);
    const isAssetsEdit = !!(typeof categoryEditMode !== 'undefined' && categoryEditMode.assets);

    const billContainer = document.getElementById('bill-chips');
    if (billContainer && state.settings?.chips?.bills) {
        billContainer.innerHTML = state.settings.chips.bills.map(cat =>
            createChipButtonHTML(cat, 'bills', 'bill-name', isBillsEdit)
        ).join('');
    }
    const assetContainer = document.getElementById('asset-chips');
    if (assetContainer && state.settings?.chips?.assets) {
        assetContainer.innerHTML = state.settings.chips.assets.map(cat =>
            createChipButtonHTML(cat, 'assets', 'asset-name', isAssetsEdit)
        ).join('');
    }
}

function renderChallenges() {
    const list = document.getElementById('challenges-list');
    if (!list) return;

    if (state.challenges.length === 0) {
        list.innerHTML = emptyState('emoji_events', 'Belum ada tantangan');
        return;
    }

    list.innerHTML = state.challenges.map(c => {
        const percentage = Math.min(100, Math.round((c.current / c.target) * 100));
        const isCompleted = c.status === 'completed' || c.current >= c.target;

        return `
            <div class="challenge-item glass-card ${isCompleted ? 'completed' : ''}" style="margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
                    <div style="flex:1; min-width:0;">
                        <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:${isCompleted ? 'var(--success-color)' : 'var(--text-primary)'}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                            ${isCompleted ? '🏆 ' : '⭐ '}${c.title}
                        </h3>
                        <p style="margin:4px 0 0 0; font-size:0.82rem; color:var(--text-secondary);">${c.desc}</p>
                    </div>
                    <div style="display:flex; gap:6px; margin-left:8px;">
                        <button class="tx-delete-btn" onclick="editChallenge('${escapeJsAttrArg(c.id)}')" aria-label="Edit tantangan">
                            <span class="material-symbols-outlined">edit</span>
                        </button>
                        <button class="tx-delete-btn" onclick="deleteChallenge('${escapeJsAttrArg(c.id)}')" aria-label="Hapus tantangan">
                            <span class="material-symbols-outlined">delete</span>
                        </button>
                    </div>
                </div>

                <div class="progress-bar-bg challenge-progress-bar" style="height:10px; margin:14px 0 10px;">
                    <div class="progress-bar-fill" style="width:${percentage}%; ${isCompleted ? 'background:linear-gradient(90deg,var(--aurora-green),var(--aurora-cyan));' : 'background:linear-gradient(90deg,#FBBF24,#F97316);'}"></div>
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-weight:700; font-size:0.92rem; color:var(--text-secondary);">${c.current} / ${c.target} Hari</span>
                    ${!isCompleted
                ? `<button class="btn-primary" style="width:auto; padding:8px 18px; border-radius:var(--radius-full); font-size:0.82rem; margin-top:0; background:linear-gradient(135deg,#FBBF24,#F97316); box-shadow:0 4px 12px rgba(245,158,11,0.35);" onclick="progressChallenge('${escapeJsAttrArg(c.id)}')">
                            Berhasil Hari Ini!
                           </button>`
                : `<span style="color:var(--success-color); font-weight:700; font-size:0.9rem; display:flex; align-items:center; gap:4px;">
                             <span class="material-symbols-outlined" style="font-size:18px;">celebration</span> Selesai!
                           </span>`
            }
                </div>
            </div>
        `;
    }).join('');

    applyStagger(list);
}

window.progressChallenge = function (id) {
    const challenge = state.challenges.find(c => c.id === id);
    if (challenge && challenge.status !== 'completed' && challenge.current < challenge.target) {
        challenge.current += 1;
        if (challenge.current >= challenge.target) {
            challenge.status = 'completed';
            fireConfetti();
        } else {
            showToast(`Hari ${challenge.current}/${challenge.target} tercatat! 💪`, 'success');
        }
        saveData();
    }
}

window.openChallengeModal = function () {
    document.getElementById('challenge-form').reset();
    document.getElementById('challenge-id').value = '';
    document.getElementById('challenge-modal-title').innerText = 'Tambah Tantangan';
    openModal('challenge-modal');
}

window.editChallenge = function (id) {
    const c = state.challenges.find(c => c.id === id);
    if (c) {
        document.getElementById('challenge-id').value = c.id;
        document.getElementById('challenge-title').value = c.title;
        document.getElementById('challenge-desc').value = c.desc;
        document.getElementById('challenge-target').value = c.target;
        document.getElementById('challenge-modal-title').innerText = 'Edit Tantangan';
        openModal('challenge-modal');
    }
}

window.deleteChallenge = async function (id) {
    const c = state.challenges.find(item => item.id === id);
    if (c) {
        const ok = await showAppConfirm({
            title: 'Hapus Tantangan',
            message: `Hapus tantangan "${c.title}" dari daftar aktif?`,
            confirmText: 'Hapus',
            tone: 'danger',
            icon: 'delete'
        });
        if (!ok) return;
    }
    state.challenges = state.challenges.filter(item => item.id !== id);
    saveData('Tantangan dihapus.', 'info');
};

function getLocalIsoDateString(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

let shoppingActiveFilter = 'all';
let shoppingActiveSort = 'priority';

function normalizeShoppingPriority(p) {
    const val = String(p || 'medium').toLowerCase();
    if (val === 'high' || val === 'urgent' || val === 'mendesak') return 'high';
    if (val === 'low' || val === 'optional' || val === 'opsional') return 'low';
    return 'medium';
}
window.normalizeShoppingPriority = normalizeShoppingPriority;

function normalizeShoppingStatus(item) {
    if (!item) return 'planned';
    const st = String(item.status || '').toLowerCase();
    if (st === 'purchased' || item.isPurchased) return 'purchased';
    if (st === 'postponed' || st === 'ditunda') return 'postponed';
    return 'planned';
}
window.normalizeShoppingStatus = normalizeShoppingStatus;

function getShoppingPriorityMeta(p) {
    const key = normalizeShoppingPriority(p);
    if (key === 'high') return { key: 'high', label: 'Mendesak', rank: 0, cls: 'is-high', icon: 'priority_high' };
    if (key === 'low') return { key: 'low', label: 'Opsional', rank: 2, cls: 'is-low', icon: 'low_priority' };
    return { key: 'medium', label: 'Penting', rank: 1, cls: 'is-medium', icon: 'flag' };
}
window.getShoppingPriorityMeta = getShoppingPriorityMeta;

function getShoppingStatusMeta(st) {
    const key = (st === 'purchased' || st === 'postponed') ? st : 'planned';
    if (key === 'purchased') return { key: 'purchased', label: 'Sudah Dibeli', cls: 'is-purchased', icon: 'check_circle' };
    if (key === 'postponed') return { key: 'postponed', label: 'Ditunda', cls: 'is-postponed', icon: 'schedule' };
    return { key: 'planned', label: 'Rencana', cls: 'is-planned', icon: 'shopping_bag' };
}
window.getShoppingStatusMeta = getShoppingStatusMeta;

function getShoppingBestPriceSummary(item) {
    const rawOpts = Array.isArray(item && item.priceOptions) ? item.priceOptions : [];
    const valid = rawOpts
        .map(o => ({
            id: o.id || '',
            store: String(o.store || '').trim(),
            label: String(o.label || '').trim(),
            price: Number(o.price) || 0
        }))
        .filter(o => o.price > 0 && (o.store || o.label));
    if (valid.length === 0) {
        return { count: 0, cheapest: null, priciest: null, savings: 0, optionsSorted: [] };
    }
    const sorted = [...valid].sort((a, b) => a.price - b.price);
    const cheapest = sorted[0];
    const priciest = sorted[sorted.length - 1];
    const savings = sorted.length >= 2 ? Math.max(0, priciest.price - cheapest.price) : 0;
    return { count: sorted.length, cheapest, priciest, savings, optionsSorted: sorted };
}
window.getShoppingBestPriceSummary = getShoppingBestPriceSummary;

function getShoppingEffectivePrice(item) {
    const st = normalizeShoppingStatus(item);
    if (st === 'purchased' && Number(item && item.actualPrice) > 0) {
        return Number(item.actualPrice);
    }
    return Number(item && item.estimatedPrice) || 0;
}
window.getShoppingEffectivePrice = getShoppingEffectivePrice;

window.setShoppingFilter = function (filterKey) {
    shoppingActiveFilter = filterKey || 'all';
    if (typeof document !== 'undefined') {
        document.querySelectorAll('#shopping-filter-bar .shopping-filter-chip').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-sfilter') === shoppingActiveFilter);
        });
    }
    renderShoppingList();
};

window.setShoppingSort = function (sortKey) {
    shoppingActiveSort = sortKey || 'priority';
    renderShoppingList();
};

function getShoppingDueStatus(item) {
    if (!item || !item.buyDate) {
        return { kind: 'none', daysDiff: 9999, badgeText: 'Belum dijadwalkan', pillClass: 'is-muted' };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = parseLocalDate(item.buyDate);
    target.setHours(0, 0, 0, 0);

    const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const formattedDate = target.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    const st = normalizeShoppingStatus(item);

    if (st === 'purchased') {
        return { kind: 'done', daysDiff: diffDays, badgeText: `Dibeli · ${formattedDate}`, pillClass: 'is-done' };
    }
    if (st === 'postponed') {
        return { kind: 'postponed', daysDiff: diffDays, badgeText: `Ditunda · ${formattedDate}`, pillClass: 'is-muted' };
    }
    if (diffDays < 0) {
        return { kind: 'overdue', daysDiff: diffDays, badgeText: `Lewat ${Math.abs(diffDays)} hari (${formattedDate})`, pillClass: 'is-overdue' };
    }
    if (diffDays === 0) {
        return { kind: 'today', daysDiff: 0, badgeText: `Beli Hari Ini! (${formattedDate})`, pillClass: 'is-today' };
    }
    if (diffDays === 1) {
        return { kind: 'soon', daysDiff: 1, badgeText: `Besok (${formattedDate})`, pillClass: 'is-upcoming' };
    }
    return { kind: 'upcoming', daysDiff: diffDays, badgeText: `${formattedDate} (${diffDays} hr lagi)`, pillClass: 'is-upcoming' };
}
window.getShoppingDueStatus = getShoppingDueStatus;

function buildShoppingReminderNotificationsPayload(items) {
    const notifications = [];
    const now = new Date();
    const todayStr = getLocalIsoDateString(now);

    (items || []).forEach((item, idx) => {
        const st = normalizeShoppingStatus(item);
        if (!item || st !== 'planned' || !item.reminderEnabled || !item.buyDate) return;
        const timeStr = item.reminderTime && /^\d{1,2}:\d{2}$/.test(item.reminderTime) ? item.reminderTime : '08:00';
        const [hh, mm] = timeStr.split(':').map(n => parseInt(n, 10));
        const d = parseLocalDate(item.buyDate);
        const scheduleDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number.isFinite(hh) ? hh : 8, Number.isFinite(mm) ? mm : 0, 0);

        // Jika dijadwalkan untuk hari ini tapi jam sudah lewat dalam hari yang sama, lewati schedule future kecuali masih di masa depan
        if (scheduleDate.getTime() <= now.getTime()) {
            if (item.buyDate === todayStr) return;
            return;
        }

        if (71000 + idx > 71099) return;
        notifications.push({
            id: 71000 + idx,
            title: `Pengingat Belanja: ${item.name}`,
            body: `Hari ini jadwal membeli ${item.name} (Estimasi ${formatCurrency(item.estimatedPrice)}).${item.notes ? ' Catatan: ' + item.notes : ''}`,
            channelId: 'shopping-reminders',
            smallIcon: 'ic_stat_icon',
            extra: { action: 'open_shopping', itemId: item.id },
            schedule: { at: scheduleDate, allowWhileIdle: true }
        });
    });

    return notifications;
}
window.buildShoppingReminderNotificationsPayload = buildShoppingReminderNotificationsPayload;

async function syncShoppingReminders() {
    const notifications = buildShoppingReminderNotificationsPayload(state.shoppingList);
    if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
        try {
            const { LocalNotifications } = window.Capacitor.Plugins;
            const cancelList = [];
            for (let id = 71000; id <= 71099; id++) cancelList.push({ id });
            try { await LocalNotifications.cancel({ notifications: cancelList }); } catch (e) { }

            if (notifications.length > 0 && window.__appBootCompleted !== false) {
                const perm = await LocalNotifications.checkPermissions();
                if (perm.display !== 'granted') await LocalNotifications.requestPermissions();
                await LocalNotifications.schedule({ notifications });
            }
        } catch (err) {
            console.warn('syncShoppingReminders error:', err);
        }
    }
    return notifications;
}
window.syncShoppingReminders = syncShoppingReminders;

async function checkShoppingReminders(forceToast = false) {
    const todayStr = getLocalIsoDateString(new Date());
    const dueTodayItems = (state.shoppingList || []).filter(item =>
        !item.isPurchased && item.buyDate && item.buyDate <= todayStr
    );
    if (dueTodayItems.length === 0) return;

    const unnotified = dueTodayItems.filter(item => item.reminderEnabled !== false && item.lastNotifiedDate !== todayStr);
    if (unnotified.length === 0 && !forceToast) return;

    const firstNames = (unnotified.length > 0 ? unnotified : dueTodayItems).slice(0, 2).map(x => x.name).join(', ');
    const countText = (unnotified.length > 0 ? unnotified : dueTodayItems).length;
    const msg = countText > 2
        ? `${firstNames} & ${countText - 2} barang lainnya harus dibeli hari ini!`
        : `${firstNames} dijadwalkan untuk dibeli hari ini!`;

    if (unnotified.length > 0) {
        if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
            try {
                const { LocalNotifications } = window.Capacitor.Plugins;
                await LocalNotifications.schedule({
                    notifications: [{
                        id: 71099,
                        title: 'Waktunya Belanja Hari Ini!',
                        body: msg,
                        channelId: 'shopping-reminders',
                        smallIcon: 'ic_stat_icon',
                        extra: { action: 'open_shopping' },
                        schedule: { at: new Date(Date.now() + 600) }
                    }]
                });
            } catch (e) { }
        } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try { new Notification('Waktunya Belanja Hari Ini!', { body: msg }); } catch (e) { }
        }

        unnotified.forEach(item => { item.lastNotifiedDate = todayStr; });
        try { localStorage.setItem('cashflow_shopping', JSON.stringify(state.shoppingList)); } catch (e) { }
    }

    if (typeof showToast === 'function' && (unnotified.length > 0 || forceToast)) {
        showToast(`🛒 Pengingat Belanja: ${msg}`, 'info');
    }
}
window.checkShoppingReminders = checkShoppingReminders;

function renderShoppingList() {
    const list = document.getElementById('shopping-list');
    const elTotal = document.getElementById('shopping-total');
    const elCount = document.getElementById('shopping-count-label');
    const dueBanner = document.getElementById('shopping-due-banner');
    const dueBannerText = document.getElementById('shopping-due-banner-text');
    const kpiUrgent = document.getElementById('shopping-kpi-urgent');
    const kpiPurchased = document.getElementById('shopping-kpi-purchased');
    const kpiSavings = document.getElementById('shopping-kpi-savings');
    const visibleCountEl = document.getElementById('shopping-visible-count');
    const checkoutLblEl = document.getElementById('shopping-checkout-label');
    if (!list) return;

    let totalEstimasiAktif = 0;
    let totalPurchased = 0;
    let purchasedCount = 0;
    let unpurchasedCount = 0;
    let urgentDueCount = 0;
    let urgentPriorityCount = 0;
    let totalSavings = 0;

    (state.shoppingList || []).forEach(s => {
        const st = normalizeShoppingStatus(s);
        const prio = normalizeShoppingPriority(s.priority);
        const effPrice = getShoppingEffectivePrice(s);
        const cmp = getShoppingBestPriceSummary(s);
        if (st !== 'purchased') {
            totalEstimasiAktif += effPrice;
            unpurchasedCount++;
            if (prio === 'high') urgentPriorityCount++;
            totalSavings += cmp.savings;
            if (st === 'planned') {
                const due = getShoppingDueStatus(s);
                if (due.kind === 'today' || due.kind === 'overdue') urgentDueCount++;
            }
        } else {
            purchasedCount++;
            totalPurchased += effPrice;
        }
    });

    if (elTotal) elTotal.textContent = formatCurrency(totalEstimasiAktif);
    if (elCount) elCount.textContent = `${unpurchasedCount} belum dibeli · Total ${state.shoppingList.length} item`;
    if (kpiUrgent) kpiUrgent.textContent = String(urgentPriorityCount);
    if (kpiPurchased) kpiPurchased.textContent = formatCurrency(totalPurchased);
    if (kpiSavings) kpiSavings.textContent = formatCurrency(totalSavings);
    if (checkoutLblEl) {
        checkoutLblEl.textContent = purchasedCount > 0
            ? `Catat Pengeluaran (${purchasedCount} item · ${formatCurrency(totalPurchased)})`
            : 'Catat sebagai Pengeluaran';
    }

    if (dueBanner && dueBannerText) {
        if (urgentDueCount > 0) {
            dueBanner.style.display = 'flex';
            dueBannerText.textContent = `Ada ${urgentDueCount} barang yang jadwal belinya hari ini atau sudah lewat!`;
        } else {
            dueBanner.style.display = 'none';
        }
    }

    if ((state.shoppingList || []).length === 0) {
        if (visibleCountEl) visibleCountEl.textContent = '0 item ditampilkan';
        list.innerHTML = emptyState('shopping_cart', 'Daftar belanja kosong');
        return;
    }

    const filtered = (state.shoppingList || []).filter(s => {
        const st = normalizeShoppingStatus(s);
        const prio = normalizeShoppingPriority(s.priority);
        if (shoppingActiveFilter === 'all') return true;
        if (shoppingActiveFilter === 'purchased') return st === 'purchased';
        if (shoppingActiveFilter === 'postponed') return st === 'postponed';
        return st !== 'purchased' && prio === shoppingActiveFilter;
    });

    const sortedItems = [...filtered].sort((a, b) => {
        const stA = normalizeShoppingStatus(a);
        const stB = normalizeShoppingStatus(b);
        const statusRank = (st) => (st === 'planned' ? 0 : (st === 'postponed' ? 1 : 2));
        if (shoppingActiveFilter !== 'purchased' && statusRank(stA) !== statusRank(stB)) {
            return statusRank(stA) - statusRank(stB);
        }
        if (shoppingActiveSort === 'date') {
            return getShoppingDueStatus(a).daysDiff - getShoppingDueStatus(b).daysDiff;
        }
        if (shoppingActiveSort === 'price_desc') {
            return getShoppingEffectivePrice(b) - getShoppingEffectivePrice(a);
        }
        if (shoppingActiveSort === 'price_asc') {
            return getShoppingEffectivePrice(a) - getShoppingEffectivePrice(b);
        }
        const pa = getShoppingPriorityMeta(a.priority).rank;
        const pb = getShoppingPriorityMeta(b.priority).rank;
        if (pa !== pb) return pa - pb;
        return getShoppingDueStatus(a).daysDiff - getShoppingDueStatus(b).daysDiff;
    });

    if (visibleCountEl) visibleCountEl.textContent = `${sortedItems.length} item ditampilkan`;

    if (sortedItems.length === 0) {
        list.innerHTML = emptyState('filter_list_off', 'Tidak ada item di filter ini');
        return;
    }

    list.innerHTML = sortedItems.map(s => {
        const due = getShoppingDueStatus(s);
        const st = normalizeShoppingStatus(s);
        const prioMeta = getShoppingPriorityMeta(s.priority);
        const statusMeta = getShoppingStatusMeta(st);
        const effPrice = getShoppingEffectivePrice(s);
        const cmp = getShoppingBestPriceSummary(s);
        const isPurchased = st === 'purchased';
        const remTimeBadge = s.reminderEnabled && s.buyDate && st === 'planned'
            ? `<span class="shopping-rem-time"><span class="material-symbols-outlined">alarm</span>${escapeHTML(s.reminderTime || '08:00')}</span>`
            : '';

        const priceDiffNote = isPurchased && Number(s.actualPrice) > 0 && Number(s.actualPrice) !== Number(s.estimatedPrice)
            ? `<span class="shopping-price-est-strike">${formatCurrency(s.estimatedPrice)}</span>`
            : '';

        let cmpBlockHtml = '';
        if (cmp.count > 0) {
            const optsHtml = cmp.optionsSorted.slice(0, 3).map((opt, idx) => {
                const isBest = idx === 0 && cmp.count >= 2;
                const nameTxt = [opt.store, opt.label].filter(Boolean).join(' · ') || `Opsi ${idx + 1}`;
                return `
                    <div class="shopping-cmp-row ${isBest ? 'is-best' : ''}">
                        <span class="shopping-cmp-store">${isBest ? '✓ ' : ''}${escapeHTML(nameTxt)}</span>
                        <strong class="shopping-cmp-price tabular-nums">${formatCurrency(opt.price)}</strong>
                    </div>
                `;
            }).join('');
            const canApplyBest = cmp.cheapest && Math.round(cmp.cheapest.price) !== Math.round(Number(s.estimatedPrice) || 0) && !isPurchased;
            cmpBlockHtml = `
                <div class="shopping-cmp-inline">
                    <div class="shopping-cmp-inline-head">
                        <span>Perbandingan Harga (${cmp.count} opsi)</span>
                        ${cmp.savings > 0 ? `<span class="shopping-cmp-save-tag">Hemat ${formatCurrency(cmp.savings)}</span>` : ''}
                    </div>
                    ${optsHtml}
                    <div class="shopping-cmp-actions">
                        ${canApplyBest ? `<button type="button" class="shopping-inline-btn is-emerald" onclick="applyCheapestShoppingPrice('${escapeJsAttrArg(s.id)}')">Pakai Termurah</button>` : ''}
                        <button type="button" class="shopping-inline-btn" onclick="sendShoppingItemToPriceCompare('${escapeJsAttrArg(s.id)}')">Bandingkan Ukuran</button>
                    </div>
                </div>
            `;
        }

        const prioStripeCls = isPurchased ? '' : `prio-${prioMeta.key}`;
        const dueCls = due.kind === 'overdue' && st === 'planned' ? 'is-overdue' : (due.kind === 'today' && st === 'planned' ? 'is-today' : '');

        return `
            <div class="shopping-item shopping-card-pro glass-card ${isPurchased ? 'purchased' : ''} ${prioStripeCls} ${dueCls}">
                <div class="shopping-card-top">
                    <input type="checkbox" class="shopping-checkbox" style="margin-top:2px;" ${isPurchased ? 'checked' : ''} onchange="toggleShoppingItem('${escapeJsAttrArg(s.id)}')" aria-label="Tandai ${escapeHTML(s.name)}">
                    <div class="shopping-card-main">
                        <div class="shopping-card-title-row">
                            <h4 class="shopping-card-title" style="text-decoration:${isPurchased ? 'line-through' : 'none'};">${escapeHTML(s.name)}</h4>
                            <span class="shopping-prio-badge ${prioMeta.cls}">${escapeHTML(prioMeta.label)}</span>
                        </div>
                        <div class="shopping-card-price-row">
                            <strong class="shopping-card-price tabular-nums">${formatCurrency(effPrice)}</strong>
                            ${priceDiffNote}
                            ${s.notes ? `<span class="shopping-card-note">· ${escapeHTML(s.notes)}</span>` : ''}
                        </div>
                        <div class="shopping-due-meta">
                            <span class="shopping-due-pill ${due.pillClass}">
                                <span class="material-symbols-outlined">event</span>
                                <span>${escapeHTML(due.badgeText)}</span>
                            </span>
                            ${remTimeBadge}
                        </div>
                    </div>
                    <div class="shopping-card-tools">
                        <button type="button" class="tx-edit-btn" onclick="editShoppingItem('${escapeJsAttrArg(s.id)}')" aria-label="Edit item">
                            <span class="material-symbols-outlined">edit</span>
                        </button>
                        <button type="button" class="tx-delete-btn" onclick="deleteShoppingItem('${escapeJsAttrArg(s.id)}')" aria-label="Hapus item">
                            <span class="material-symbols-outlined">delete</span>
                        </button>
                    </div>
                </div>
                <div class="shopping-status-row">
                    <span class="shopping-status-lbl">Status:</span>
                    <button type="button" class="shopping-status-chip is-planned ${st === 'planned' ? 'active' : ''}" onclick="setShoppingItemStatus('${escapeJsAttrArg(s.id)}','planned')">Rencana</button>
                    <button type="button" class="shopping-status-chip is-postponed ${st === 'postponed' ? 'active' : ''}" onclick="setShoppingItemStatus('${escapeJsAttrArg(s.id)}','postponed')">Ditunda</button>
                    <button type="button" class="shopping-status-chip is-purchased ${st === 'purchased' ? 'active' : ''}" onclick="setShoppingItemStatus('${escapeJsAttrArg(s.id)}','purchased')">Dibeli</button>
                </div>
                ${cmpBlockHtml}
            </div>
        `;
    }).join('');

    applyStagger(list);
}

window.setShoppingDatePreset = function (preset) {
    const input = document.getElementById('shopping-buy-date');
    if (!input) return;
    const d = new Date();
    if (preset === 'tomorrow') {
        d.setDate(d.getDate() + 1);
    } else if (preset === 'weekend') {
        const day = d.getDay(); // 0=Min, 6=Sab
        const daysUntilSat = day === 6 ? 7 : (6 - day);
        d.setDate(d.getDate() + daysUntilSat);
    } else if (preset === 'nextmonth') {
        d.setMonth(d.getMonth() + 1, 1);
    }
    input.value = getLocalIsoDateString(d);
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.toggleShoppingReminderSwitch = function () {
    const chk = document.getElementById('shopping-reminder-enabled');
    const sw = document.getElementById('shopping-reminder-switch');
    const timeGroup = document.getElementById('shopping-reminder-time-group');
    if (!chk) return;
    chk.checked = !chk.checked;
    if (sw) sw.classList.toggle('active', chk.checked);
    if (timeGroup) timeGroup.style.display = chk.checked ? 'flex' : 'none';
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

let shoppingDraftPriceOptions = [];

window.setShoppingFormPriority = function (prio) {
    const val = normalizeShoppingPriority(prio);
    const inp = document.getElementById('shopping-priority-input');
    if (inp) inp.value = val;
    document.querySelectorAll('#shopping-priority-group .shopping-seg-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-priority') === val);
    });
};

window.setShoppingFormStatus = function (st) {
    const val = (st === 'purchased' || st === 'postponed') ? st : 'planned';
    const inp = document.getElementById('shopping-status-input');
    if (inp) inp.value = val;
    document.querySelectorAll('#shopping-status-group .shopping-seg-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-status') === val);
    });
};

function renderShoppingPriceOptionRows() {
    const container = document.getElementById('shopping-price-options-container');
    const summaryEl = document.getElementById('shopping-price-cmp-summary');
    if (!container) return;

    if (shoppingDraftPriceOptions.length === 0) {
        container.innerHTML = `<div class="shopping-price-opt-empty">Belum ada perbandingan harga. Tekan "+ Opsi" untuk mencatat harga dari toko lain.</div>`;
        if (summaryEl) summaryEl.style.display = 'none';
        return;
    }

    const validPrices = shoppingDraftPriceOptions.map(o => Number(o.price) || 0).filter(p => p > 0);
    const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : 0;
    const maxPrice = validPrices.length > 0 ? Math.max(...validPrices) : 0;

    container.innerHTML = shoppingDraftPriceOptions.map((opt, idx) => {
        const pVal = Number(opt.price) || 0;
        const isBest = validPrices.length >= 2 && pVal > 0 && pVal === minPrice;
        return `
            <div class="shopping-price-opt-row ${isBest ? 'is-best' : ''}">
                <input type="text" class="shopping-opt-store" placeholder="Toko / Varian" value="${escapeHTML(opt.store || '')}" oninput="updateShoppingPriceOptionField(${idx}, 'store', this.value)">
                <input type="tel" class="shopping-opt-price" inputmode="numeric" placeholder="Harga" value="${pVal > 0 ? formatNumberWithDots(pVal) : ''}" oninput="formatInputCurrency(this); updateShoppingPriceOptionField(${idx}, 'price', this.value);">
                <button type="button" class="shopping-opt-use" onclick="useShoppingPriceOption(${idx})" title="Pakai sebagai estimasi">Pakai</button>
                <button type="button" class="shopping-opt-del" onclick="removeShoppingPriceOptionRow(${idx})" aria-label="Hapus opsi harga">×</button>
            </div>
        `;
    }).join('');

    if (summaryEl) {
        if (validPrices.length >= 2 && maxPrice > minPrice) {
            summaryEl.style.display = 'block';
            summaryEl.textContent = `Opsi termurah: ${formatCurrency(minPrice)} · Hemat ${formatCurrency(maxPrice - minPrice)} dibanding harga tertinggi.`;
        } else {
            summaryEl.style.display = 'none';
        }
    }
}

window.addShoppingPriceOptionRow = function (preset = null) {
    shoppingDraftPriceOptions.push({
        id: 'po_' + Date.now() + '_' + shoppingDraftPriceOptions.length,
        store: preset && preset.store ? preset.store : '',
        label: preset && preset.label ? preset.label : '',
        price: preset && Number(preset.price) > 0 ? Number(preset.price) : 0
    });
    renderShoppingPriceOptionRows();
};

window.updateShoppingPriceOptionField = function (idx, field, value) {
    if (!shoppingDraftPriceOptions[idx]) return;
    if (field === 'price') {
        shoppingDraftPriceOptions[idx].price = parseFormattedInput(value);
        const summaryEl = document.getElementById('shopping-price-cmp-summary');
        const valid = shoppingDraftPriceOptions.map(o => Number(o.price) || 0).filter(p => p > 0);
        if (summaryEl) {
            if (valid.length >= 2 && Math.max(...valid) > Math.min(...valid)) {
                summaryEl.style.display = 'block';
                summaryEl.textContent = `Opsi termurah: ${formatCurrency(Math.min(...valid))} · Hemat ${formatCurrency(Math.max(...valid) - Math.min(...valid))} dibanding harga tertinggi.`;
            } else {
                summaryEl.style.display = 'none';
            }
        }
    } else {
        shoppingDraftPriceOptions[idx][field] = String(value || '');
    }
};

window.useShoppingPriceOption = function (idx) {
    const opt = shoppingDraftPriceOptions[idx];
    if (!opt || !(Number(opt.price) > 0)) return;
    const priceEl = document.getElementById('shopping-price');
    if (priceEl) priceEl.value = formatNumberWithDots(opt.price);
    showToast(`Harga diupdate ke ${formatCurrency(opt.price)} (${opt.store || 'opsi terpilih'})`, 'info');
};

window.removeShoppingPriceOptionRow = function (idx) {
    shoppingDraftPriceOptions.splice(idx, 1);
    renderShoppingPriceOptionRows();
};

window.applyCheapestShoppingPrice = function (itemId) {
    const item = (state.shoppingList || []).find(s => s.id === itemId);
    if (!item) return;
    const cmp = getShoppingBestPriceSummary(item);
    if (!cmp.cheapest) return;
    item.estimatedPrice = cmp.cheapest.price;
    saveData(`Estimasi "${item.name}" diubah ke opsi termurah (${formatCurrency(cmp.cheapest.price)}).`, 'success');
};

window.setShoppingItemStatus = function (id, nextStatus) {
    const item = (state.shoppingList || []).find(s => s.id === id);
    if (!item) return;
    const validStatus = (nextStatus === 'purchased' || nextStatus === 'postponed') ? nextStatus : 'planned';
    item.status = validStatus;
    item.isPurchased = validStatus === 'purchased';
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    saveData();
    syncShoppingReminders();
};

window.sendShoppingItemToPriceCompare = function (itemId) {
    const item = (state.shoppingList || []).find(s => s.id === itemId);
    if (!item) return;
    if (typeof window.openPriceCompareWithShoppingItem === 'function') {
        window.openPriceCompareWithShoppingItem(item);
    }
    if (typeof app !== 'undefined' && typeof app.switchTab === 'function') {
        app.switchTab('price-compare');
    }
};

window.openShoppingModal = function () {
    const form = document.getElementById('shopping-form');
    if (form) form.reset();
    const editIdEl = document.getElementById('shopping-edit-id');
    if (editIdEl) editIdEl.value = '';
    const titleEl = document.getElementById('shopping-modal-title');
    if (titleEl) titleEl.textContent = 'Tambah Item Belanja';
    const submitEl = document.getElementById('shopping-submit-text');
    if (submitEl) submitEl.textContent = 'Simpan Item Belanja';

    setShoppingFormPriority('medium');
    setShoppingFormStatus('planned');
    const actEl = document.getElementById('shopping-actual-price');
    if (actEl) actEl.value = '';
    shoppingDraftPriceOptions = [];
    renderShoppingPriceOptionRows();

    const dateEl = document.getElementById('shopping-buy-date');
    if (dateEl) dateEl.value = getLocalIsoDateString(new Date());

    const chk = document.getElementById('shopping-reminder-enabled');
    const sw = document.getElementById('shopping-reminder-switch');
    const timeGroup = document.getElementById('shopping-reminder-time-group');
    const timeEl = document.getElementById('shopping-reminder-time');
    if (chk) chk.checked = true;
    if (sw) sw.classList.add('active');
    if (timeGroup) timeGroup.style.display = 'flex';
    if (timeEl) timeEl.value = '08:00';

    openModal('shopping-modal');
};

window.editShoppingItem = function (id) {
    const item = state.shoppingList.find(s => s.id === id);
    if (!item) return;

    const editIdEl = document.getElementById('shopping-edit-id');
    if (editIdEl) editIdEl.value = item.id;
    const titleEl = document.getElementById('shopping-modal-title');
    if (titleEl) titleEl.textContent = 'Edit Item Belanja';
    const submitEl = document.getElementById('shopping-submit-text');
    if (submitEl) submitEl.textContent = 'Simpan Perubahan';

    document.getElementById('shopping-name').value = item.name || '';
    document.getElementById('shopping-price').value = formatNumberWithDots(item.estimatedPrice || 0);
    const actEl = document.getElementById('shopping-actual-price');
    if (actEl) actEl.value = Number(item.actualPrice) > 0 ? formatNumberWithDots(item.actualPrice) : '';

    setShoppingFormPriority(item.priority || 'medium');
    setShoppingFormStatus(normalizeShoppingStatus(item));

    shoppingDraftPriceOptions = Array.isArray(item.priceOptions)
        ? item.priceOptions.map(o => ({ id: o.id || '', store: o.store || '', label: o.label || '', price: Number(o.price) || 0 }))
        : [];
    renderShoppingPriceOptionRows();

    const dateEl = document.getElementById('shopping-buy-date');
    if (dateEl) dateEl.value = item.buyDate || getLocalIsoDateString(new Date());
    const notesEl = document.getElementById('shopping-notes');
    if (notesEl) notesEl.value = item.notes || '';

    const remOn = item.reminderEnabled !== false;
    const chk = document.getElementById('shopping-reminder-enabled');
    const sw = document.getElementById('shopping-reminder-switch');
    const timeGroup = document.getElementById('shopping-reminder-time-group');
    const timeEl = document.getElementById('shopping-reminder-time');
    if (chk) chk.checked = remOn;
    if (sw) sw.classList.toggle('active', remOn);
    if (timeGroup) timeGroup.style.display = remOn ? 'flex' : 'none';
    if (timeEl) timeEl.value = item.reminderTime || '08:00';

    openModal('shopping-modal');
};

window.toggleShoppingItem = function (id) {
    const item = state.shoppingList.find(s => s.id === id);
    if (item) {
        const nextPurchased = !item.isPurchased;
        item.isPurchased = nextPurchased;
        item.status = nextPurchased ? 'purchased' : 'planned';
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
        saveData();
        syncShoppingReminders();
    }
};

window.deleteShoppingItem = async function (id) {
    const item = state.shoppingList.find(s => s.id === id);
    if (item) {
        const ok = await showAppConfirm({
            title: 'Hapus Item Belanja',
            message: `Hapus "${item.name}" dari daftar belanja?`,
            confirmText: 'Hapus',
            tone: 'danger',
            icon: 'delete'
        });
        if (!ok) return;
    }
    state.shoppingList = state.shoppingList.filter(s => s.id !== id);
    saveData('Item dihapus dari daftar belanja.', 'info');
    syncShoppingReminders();
};

window.checkoutShoppingList = function () {
    const purchasedItems = state.shoppingList.filter(s => normalizeShoppingStatus(s) === 'purchased');
    if (purchasedItems.length === 0) {
        showToast('Pilih setidaknya satu barang yang sudah dibeli.', 'warning');
        return;
    }

    const total = purchasedItems.reduce((sum, item) => sum + getShoppingEffectivePrice(item), 0);
    const itemNames = purchasedItems.map(s => s.name).join(', ');
    const defaultWalletId = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || 'w_default';

    // Validasi Anti-Minus
    const walletBal = getWalletBalance(defaultWalletId).balance;
    if (total > walletBal) {
        const wName = state.wallets.find(w => w.id === defaultWalletId)?.name || 'Dompet Utama';
        showToast(`Checkout ditolak: Saldo "${wName}" tidak mencukupi! Sisa: ${formatCurrency(walletBal)}, Total: ${formatCurrency(total)}.`, 'danger');
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
        return;
    }

    const checkoutTx = {
        id: Date.now().toString(),
        type: 'expense',
        amount: total,
        category: 'Belanja',
        note: `Belanja Bulanan: ${itemNames}`,
        date: new Date().toISOString().split('T')[0],
        walletId: defaultWalletId,
        createdAt: new Date().toISOString()
    };
    state.transactions.push(checkoutTx);

    state.shoppingList = state.shoppingList.filter(s => !s.isPurchased);
    saveData('Berhasil dicatat sebagai pengeluaran!', 'success');
    if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(checkoutTx);
}

window.fireConfetti = function () {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.success();
    if (typeof confetti !== 'undefined') {
        const duration = 3 * 1000;
        const animationEnd = Date.now() + duration;
        // Aurora colors for confetti
        const auroraColors = ['#7C3AED', '#EC4899', '#06B6D4', '#10B981', '#FBBF24', '#A78BFA'];
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 9999, colors: auroraColors };

        function randomInRange(min, max) { return Math.random() * (max - min) + min; }

        const interval = setInterval(function () {
            const timeLeft = animationEnd - Date.now();
            if (timeLeft <= 0) return clearInterval(interval);
            const particleCount = 50 * (timeLeft / duration);
            confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
            confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
        }, 250);

        showToast('🏆 Tantangan selesai! Luar biasa!', 'success');
    }
}

let activeHealthPeriodMode = 'smart';

window.toggleHealthGuide = function () {
    const card = document.getElementById('health-guide-card');
    const body = document.getElementById('health-guide-body');
    const btn = document.getElementById('health-guide-btn');
    const btnText = document.getElementById('health-guide-btn-text');
    if (!body) return;
    const isOpening = body.style.display === 'none' || body.style.display === '';
    body.style.display = isOpening ? 'block' : 'none';
    if (card) {
        card.style.display = isOpening ? 'block' : 'none';
        card.classList.toggle('is-open', isOpening);
    }
    if (btn) {
        btn.setAttribute('aria-expanded', isOpening ? 'true' : 'false');
        btn.classList.toggle('is-active', isOpening);
    }
    if (btnText) btnText.textContent = isOpening ? 'Tutup Panduan' : 'Panduan';
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.setHealthReportPeriod = function (mode) {
    activeHealthPeriodMode = (mode === 'month') ? 'month' : 'smart';
    document.querySelectorAll('.health-period-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.period === activeHealthPeriodMode);
    });
    renderHealthReport();
};

function isOpeningBalanceHealthTx(tx) {
    if (!tx) return false;
    const idStr = String(tx.id || '');
    const cat = String(tx.category || '').trim();
    const note = String(tx.note || '').trim();
    return idStr.startsWith('onb_bal_') || /^saldo\s*awal$/i.test(cat) || /saldo\s*awal/i.test(note);
}

function isLiquidHealthAsset(asset) {
    if (typeof resolveAssetLiquidity === 'function') {
        return resolveAssetLiquidity(asset) === 'liquid';
    }
    const cat = resolveAssetCategory(asset);
    return cat !== 'Properti';
}

function computeFinancialHealthSnapshot(periodMode = activeHealthPeriodMode) {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const curYm = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const dayOfMonth = now.getDate();

    const monthlyBuckets = {};
    let totalOperatingTxCount = 0;
    let hasOpeningBalanceOnly = false;

    (state.transactions || []).forEach(tx => {
        if (!tx || tx.isTransfer || tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return;
        const amt = Math.max(0, Number(tx.amount) || 0);
        if (amt <= 0) return;

        if (tx.type === 'income' && isOpeningBalanceHealthTx(tx)) {
            hasOpeningBalanceOnly = true;
            return;
        }

        const txDate = parseLocalDate(tx.date);
        const ym = `${txDate.getFullYear()}-${String(txDate.getMonth() + 1).padStart(2, '0')}`;
        if (!monthlyBuckets[ym]) monthlyBuckets[ym] = { income: 0, expense: 0 };
        if (tx.type === 'income') monthlyBuckets[ym].income += amt;
        else monthlyBuckets[ym].expense += amt;
        totalOperatingTxCount++;
    });

    const curBucket = monthlyBuckets[curYm] || { income: 0, expense: 0 };
    const sortedActiveYms = Object.keys(monthlyBuckets).sort().reverse();
    const last3ActiveYms = sortedActiveYms.slice(0, 3);
    const priorYms = sortedActiveYms.filter(ym => ym < curYm).slice(0, 3);

    let effectiveIncome = curBucket.income;
    let effectiveVariableExpense = curBucket.expense;
    let usedMultiMonthBaseline = false;

    if (periodMode !== 'month' && priorYms.length > 0) {
        const activeCount = Math.max(1, last3ActiveYms.length);
        const sum3Inc = last3ActiveYms.reduce((s, ym) => s + monthlyBuckets[ym].income, 0);
        const sum3Exp = last3ActiveYms.reduce((s, ym) => s + monthlyBuckets[ym].expense, 0);
        // At early days of the month or when current month hasn't logged payroll yet, use 3-month rolling baseline
        if (dayOfMonth <= 15 || curBucket.income === 0 || curBucket.expense === 0) {
            effectiveIncome = sum3Inc / activeCount;
            effectiveVariableExpense = sum3Exp / activeCount;
            usedMultiMonthBaseline = true;
        } else {
            effectiveIncome = (curBucket.income * 0.5) + ((sum3Inc / activeCount) * 0.5);
            effectiveVariableExpense = (curBucket.expense * 0.5) + ((sum3Exp / activeCount) * 0.5);
            usedMultiMonthBaseline = true;
        }
    }

    // Dompet & Kas + Aset Likuid vs Total Aset
    let totalWalletBalance = 0;
    if (typeof computeWalletBalancesMap === 'function') {
        const balMap = computeWalletBalancesMap();
        (state.wallets || []).forEach(w => {
            totalWalletBalance += Math.max(0, Number(balMap[w.id]?.balance) || 0);
        });
    } else {
        (state.wallets || []).forEach(w => {
            totalWalletBalance += Math.max(0, Number(getWalletBalance(w.id)?.balance) || 0);
        });
    }

    let totalAssets = 0;
    let liquidAssets = 0;
    (state.assets || []).forEach(a => {
        const val = Math.max(0, Number(a.value) || 0);
        totalAssets += val;
        if (isLiquidHealthAsset(a)) liquidAssets += val;
    });
    const totalLiquidReserve = totalWalletBalance + liquidAssets;

    // Tagihan Bulanan
    let totalAllBills = 0;
    let unpaidBills = 0;
    (state.bills || []).forEach(b => {
        const amt = Math.max(0, Number(b.amount) || 0);
        totalAllBills += amt;
        if (!b.paid) unpaidBills += amt;
    });

    // Hutang & Piutang Aktif (state.debts)
    let activePayableDebt = 0;
    let activeReceivables = 0;
    let monthlyDebtCommitment = 0;
    (state.debts || []).forEach(d => {
        const remaining = Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0));
        if (remaining <= 0) return;
        if (d.type === 'payable') {
            activePayableDebt += remaining;
            if (d.scheme === 'installment' && Number(d.installmentsCount) > 1) {
                monthlyDebtCommitment += Math.min(remaining, (Number(d.amount) || 0) / Number(d.installmentsCount));
            } else if (!d.dueDate || String(d.dueDate).slice(0, 7) <= curYm) {
                monthlyDebtCommitment += remaining;
            }
        } else if (d.type === 'receivable') {
            activeReceivables += remaining;
        }
    });

    const totalObligations = unpaidBills + activePayableDebt;
    const grossWealth = totalWalletBalance + totalAssets + activeReceivables;
    const netWorth = grossWealth - totalObligations;

    // Total outflow bulanan yang relevan untuk tabungan & burn rate (hindari pembagi = 1)
    const monthlyCommittedOutflow = effectiveVariableExpense + unpaidBills + Math.min(monthlyDebtCommitment, activePayableDebt);
    const totalExpenseThisMonth = effectiveVariableExpense + unpaidBills;

    const monthlyBurnRaw = monthlyCommittedOutflow > 0
        ? monthlyCommittedOutflow
        : (totalAllBills > 0 ? totalAllBills : 0);

    // 1. Rasio Tabungan (%)
    const savingsTarget = Math.max(10, Math.min(50, Number(state.profile?.savingsTargetPct) || 20));
    let rasioTabungan = 0;
    if (effectiveIncome > 0) {
        rasioTabungan = ((effectiveIncome - monthlyCommittedOutflow) / effectiveIncome) * 100;
    } else if (monthlyCommittedOutflow > 0) {
        rasioTabungan = -100;
    }
    rasioTabungan = Math.max(-100, Math.min(100, rasioTabungan));
    const tabunganRatio = rasioTabungan >= savingsTarget
        ? 1
        : (rasioTabungan > 0 ? rasioTabungan / savingsTarget : 0);

    // 2. Ketahanan Dana Darurat Likuid (bulan)
    const rasioLikuiditas = monthlyBurnRaw > 0 ? (totalLiquidReserve / monthlyBurnRaw) : null;
    let likuiditasRatio = 0;
    if (rasioLikuiditas !== null) {
        if (rasioLikuiditas >= 6) likuiditasRatio = 1;
        else if (rasioLikuiditas >= 3) likuiditasRatio = 0.65 + ((rasioLikuiditas - 3) / 3) * 0.35;
        else if (rasioLikuiditas >= 1) likuiditasRatio = 0.25 + ((rasioLikuiditas - 1) / 2) * 0.40;
        else if (rasioLikuiditas > 0) likuiditasRatio = rasioLikuiditas * 0.25;
    } else if (totalLiquidReserve > 0) {
        likuiditasRatio = 0.7;
    }

    // 3. Rasio Beban Tagihan & Cicilan vs Pemasukan (%)
    const monthlyServiceLoad = totalAllBills + monthlyDebtCommitment;
    const rasioBebanTagihan = effectiveIncome > 0
        ? (monthlyServiceLoad / effectiveIncome) * 100
        : (monthlyServiceLoad > 0 ? 100 : 0);
    let bebanRatio = 0;
    if (effectiveIncome === 0 && monthlyServiceLoad === 0) {
        bebanRatio = totalLiquidReserve > 0 ? 0.65 : 0.25;
    } else if (effectiveIncome === 0 && monthlyServiceLoad > 0) {
        bebanRatio = 0;
    } else if (rasioBebanTagihan <= 20) {
        if (rasioTabungan >= 10 || (totalLiquidReserve > 0 && (rasioLikuiditas === null || rasioLikuiditas >= 1))) {
            bebanRatio = 1;
        } else if (rasioTabungan > 0) {
            bebanRatio = 0.55 + ((rasioTabungan / 10) * 0.45);
        } else {
            // Tanpa cicilan tidak otomatis bernilai sempurna bila seluruh uang masuk habis tanpa cadangan
            bebanRatio = 0.20;
        }
    } else if (rasioBebanTagihan <= 30) {
        const base = 0.8 + ((30 - rasioBebanTagihan) / 10) * 0.2;
        bebanRatio = (rasioTabungan <= 0 && totalLiquidReserve <= 0) ? Math.min(base, 0.20) : base;
    } else if (rasioBebanTagihan <= 40) {
        bebanRatio = ((40 - rasioBebanTagihan) / 10) * 0.8;
    }

    // 4. Kewajiban Belum Lunas (Tagihan + Hutang Aktif) vs Total Kekayaan (%)
    const rasioKewajiban = grossWealth > 0
        ? (totalObligations / grossWealth) * 100
        : (totalObligations > 0 ? 100 : 0);
    let kewajibanRatio = 0;
    if (grossWealth === 0 && totalObligations === 0) {
        kewajibanRatio = (effectiveIncome > 0 && rasioTabungan <= 0) ? 0.05 : 0.25;
    } else if (rasioKewajiban <= 0) {
        kewajibanRatio = (effectiveIncome > 0 && rasioTabungan <= 0) ? 0.55 : 1;
    } else if (rasioKewajiban <= 15) {
        kewajibanRatio = 1 - ((rasioKewajiban / 15) * 0.25);
    } else if (rasioKewajiban <= 35) {
        kewajibanRatio = 0.75 - (((rasioKewajiban - 15) / 20) * 0.45);
    } else if (rasioKewajiban <= 50) {
        kewajibanRatio = 0.30 - (((rasioKewajiban - 35) / 15) * 0.30);
    }

    // 5. Disiplin Anggaran Bulanan (jika ada state.budgets)
    const budgets = Array.isArray(state.budgets) ? state.budgets : [];
    const hasBudgets = budgets.length > 0;
    let budgetCompliancePct = null;
    let overBudgetCategories = [];
    let overBudgetExcessSum = 0;
    let budgetRatio = 0;

    if (hasBudgets && typeof getMonthlySpentByCategory === 'function') {
        const spentMap = getMonthlySpentByCategory(curYm);
        let budgetScoreSum = 0;
        let compliantCount = 0;
        budgets.forEach(b => {
            const limit = Math.max(0, Number(b.limitAmount) || 0);
            if (limit <= 0) return;
            const spent = spentMap[String(b.category || '').trim().toLowerCase()] || 0;
            const pct = (spent / limit) * 100;
            if (pct <= 100) {
                compliantCount++;
                budgetScoreSum += pct <= (Number(b.alertThreshold) || 80) ? 1 : 0.75;
            } else {
                overBudgetCategories.push(b.category);
                overBudgetExcessSum += Math.min(100, pct - 100);
                budgetScoreSum += Math.max(0, 1 - ((pct - 100) / 100));
            }
        });
        const validBudgets = budgets.filter(b => Number(b.limitAmount) > 0).length || 1;
        budgetRatio = budgetScoreSum / validBudgets;
        // Jika total pengeluaran menghabiskan 100%+ pemasukan, kepatuhan kategori tidak boleh memberi poin besar
        if (effectiveIncome > 0 && monthlyCommittedOutflow >= effectiveIncome) {
            budgetRatio = Math.min(budgetRatio, 0.20);
        }
        budgetCompliancePct = Math.round((compliantCount / validBudgets) * 100);
    }

    const weights = hasBudgets
        ? { tabungan: 25, likuiditas: 25, beban: 20, kewajiban: 15, anggaran: 15 }
        : { tabungan: 30, likuiditas: 30, beban: 20, kewajiban: 20, anggaran: 0 };

    const skorTabungan = tabunganRatio * weights.tabungan;
    const skorLikuiditas = likuiditasRatio * weights.likuiditas;
    const skorBebanTagihan = bebanRatio * weights.beban;
    const skorKewajiban = kewajibanRatio * weights.kewajiban;
    const skorAnggaran = budgetRatio * weights.anggaran;

    const positiveScore = skorTabungan + skorLikuiditas + skorBebanTagihan + skorKewajiban + skorAnggaran;

    // 6. Penalti Risiko & Beban Berlebih (dapat mendorong skor ke zona NEGATIF sampai -100)
    let penaltiBeban = 0;
    if (effectiveIncome > 0 && rasioBebanTagihan > 40) {
        penaltiBeban = Math.min(55, ((rasioBebanTagihan - 40) / 80) * 55);
    } else if (effectiveIncome === 0 && monthlyServiceLoad > 0) {
        const reserveMonthsForLoad = totalLiquidReserve > 0 ? (totalLiquidReserve / monthlyServiceLoad) : 0;
        if (reserveMonthsForLoad < 3) {
            penaltiBeban = totalLiquidReserve <= 0 ? 45 : (45 * (1 - (reserveMonthsForLoad / 3)));
        }
    }

    let penaltiDefisit = 0;
    if (effectiveIncome > 0 && rasioTabungan < 0) {
        penaltiDefisit = Math.min(45, (Math.abs(rasioTabungan) / 100) * 45);
    } else if (effectiveIncome === 0 && monthlyCommittedOutflow > 0) {
        penaltiDefisit = totalLiquidReserve <= 0 ? 35 : 8;
    }

    let penaltiKewajiban = 0;
    if (totalObligations > grossWealth) {
        const netDebtRatio = grossWealth > 0 ? Math.min(2, (totalObligations - grossWealth) / grossWealth) : 1.5;
        penaltiKewajiban = Math.min(45, 18 + (netDebtRatio * 18));
    } else if (rasioKewajiban > 50) {
        penaltiKewajiban = Math.min(18, ((rasioKewajiban - 50) / 50) * 18);
    }

    let penaltiAnggaran = 0;
    if (overBudgetCategories.length > 0 && overBudgetExcessSum > 0) {
        penaltiAnggaran = Math.min(15, (overBudgetExcessSum / Math.max(1, overBudgetCategories.length)) * 0.25);
    }

    const totalPenalty = penaltiBeban + penaltiDefisit + penaltiKewajiban + penaltiAnggaran;

    const hasData = totalOperatingTxCount > 0 || totalWalletBalance > 0 || totalAssets > 0 || totalAllBills > 0 || activePayableDebt > 0 || activeReceivables > 0;
    let score = hasData
        ? Math.round(positiveScore - totalPenalty)
        : 0;

    // Guard kondisi tepat impas (100% pemasukan habis, Rp 0 tabungan, Rp 0 dana darurat) tidak boleh terlihat "aman"
    if (hasData && effectiveIncome > 0 && rasioTabungan <= 0 && totalLiquidReserve <= 0 && totalPenalty === 0) {
        score = Math.min(score, 12);
    }
    if (isNaN(score)) score = 0;
    score = Math.min(100, Math.max(-100, score));

    return {
        hasData,
        usedMultiMonthBaseline,
        hasOpeningBalanceOnly,
        effectiveIncome,
        effectiveVariableExpense,
        totalExpenseThisMonth,
        totalWalletBalance,
        totalAssets,
        liquidAssets,
        totalLiquidReserve,
        totalAllBills,
        unpaidBills,
        activePayableDebt,
        activeReceivables,
        totalObligations,
        grossWealth,
        netWorth,
        monthlyBurnRaw,
        monthlyServiceLoad,
        savingsTarget,
        rasioTabungan,
        rasioLikuiditas,
        rasioBebanTagihan,
        rasioKewajiban,
        hasBudgets,
        budgetCompliancePct,
        overBudgetCategories,
        weights,
        skorTabungan,
        skorLikuiditas,
        skorBebanTagihan,
        skorKewajiban,
        skorAnggaran,
        positiveScore,
        penaltiBeban,
        penaltiDefisit,
        penaltiKewajiban,
        penaltiAnggaran,
        totalPenalty,
        score
    };
}
window.computeFinancialHealthSnapshot = computeFinancialHealthSnapshot;

function renderHealthReport() {
    const fmtRp = (n) => (typeof formatCurrency === 'function' ? formatCurrency(n) : ('Rp ' + Number(n).toLocaleString('id-ID')));
    const el = (id) => document.getElementById(id);

    const h = computeFinancialHealthSnapshot(activeHealthPeriodMode);

    document.querySelectorAll('.health-period-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.period === activeHealthPeriodMode);
    });

    if (el('health-score-period-sub')) {
        el('health-score-period-sub').textContent = h.usedMultiMonthBaseline
            ? 'Rata-rata Kondisi Keuangan 3 Bulan'
            : 'Kondisi Keuangan Bulan Ini';
    }
    if (el('health-networth-val')) {
        el('health-networth-val').textContent = (h.netWorth < 0 ? '-' : '') + fmtRp(Math.abs(h.netWorth));
        el('health-networth-val').style.color = h.netWorth < 0 ? '#EF4444' : 'var(--text-primary)';
    }
    if (el('health-accuracy-pill')) {
        el('health-accuracy-pill').textContent = h.hasBudgets ? '5 Aspek Utama' : '4 Aspek Utama';
    }

    // Cashflow Summary
    if (el('health-cf-income-label')) {
        el('health-cf-income-label').textContent = h.usedMultiMonthBaseline ? 'Rata-rata Uang Masuk/Bln' : 'Uang Masuk Rutin';
    }
    if (el('health-cf-expense-label')) {
        el('health-cf-expense-label').textContent = h.usedMultiMonthBaseline ? 'Rata-rata Pengeluaran/Bln' : 'Pengeluaran Bulan Ini';
    }
    if (el('health-cf-income')) el('health-cf-income').textContent = fmtRp(Math.round(h.effectiveIncome));
    if (el('health-cf-expense')) el('health-cf-expense').textContent = fmtRp(Math.round(h.effectiveVariableExpense));
    if (el('health-cf-bills')) el('health-cf-bills').textContent = fmtRp(Math.round(h.totalObligations));
    if (el('health-cf-assets')) el('health-cf-assets').textContent = fmtRp(Math.round(h.totalLiquidReserve));
    if (el('savings-target-text')) el('savings-target-text').textContent = `Ideal: minimal ${h.savingsTarget}% uang masuk`;

    // Score Display (-100 s.d. +100)
    let label = '', tierText = '', color = '', emoji = '';
    if (!h.hasData) {
        label = 'Belum Ada Data'; tierText = 'Mulai catat pemasukan & pengeluaran'; color = 'var(--text-muted)'; emoji = '';
    } else if (h.score >= 80) {
        label = 'Sangat Aman'; tierText = 'Taraf: Finansial Kokoh & Seimbang'; color = '#10B981'; emoji = ' ✨';
    } else if (h.score >= 60) {
        label = 'Cukup Sehat'; tierText = 'Taraf: Terkendali & Produktif'; color = '#34D399'; emoji = ' 👍';
    } else if (h.score >= 40) {
        label = 'Perlu Perhatian'; tierText = 'Taraf: Cukup tapi Rentan guncangan'; color = '#F59E0B'; emoji = ' ⚠️';
    } else if (h.score >= 15) {
        label = 'Mulai Waspada'; tierText = 'Taraf: Bantalan Kas Masih Tipis'; color = '#F97316'; emoji = ' 🔶';
    } else if (h.score >= 0) {
        label = 'Kritis'; tierText = 'Taraf: Tanpa Sisa / Tepat di Tepi Minus'; color = '#EF4444'; emoji = ' 🚨';
    } else if (h.score >= -39) {
        label = 'Terbebani / Defisit'; tierText = 'Taraf: Skor Minus — Beban/Defisit Melebihi Daya Tahan'; color = '#DC2626'; emoji = ' 🔴';
    } else {
        label = 'Bahaya Hutang'; tierText = 'Taraf: Skor Minus Berat — Risiko Gagal Bayar Tinggi'; color = '#B91C1C'; emoji = ' 🆘';
    }

    if (el('health-score-value')) {
        el('health-score-value').textContent = h.hasData ? h.score : '—';
        el('health-score-value').style.color = color;
    }
    if (el('health-score-label')) {
        el('health-score-label').textContent = label + emoji;
        el('health-score-label').style.color = color;
    }
    if (el('health-score-tier')) {
        el('health-score-tier').textContent = tierText;
        el('health-score-tier').style.color = h.score < 0 ? '#FCA5A5' : 'var(--text-secondary)';
    }
    if (el('health-progress-fill')) {
        const fillEl = el('health-progress-fill');
        if (!h.hasData) {
            fillEl.style.left = '50%';
            fillEl.style.width = '0%';
            fillEl.classList.remove('is-negative');
        } else if (h.score < 0) {
            const negWidth = Math.min(50, (Math.abs(h.score) / 100) * 50);
            fillEl.style.left = (50 - negWidth) + '%';
            fillEl.style.width = negWidth + '%';
            fillEl.classList.add('is-negative');
        } else {
            const posWidth = Math.min(50, (h.score / 100) * 50);
            fillEl.style.left = '50%';
            fillEl.style.width = posWidth + '%';
            fillEl.classList.remove('is-negative');
        }
    }

    function setMetric(valId, badgeId, text, level) {
        if (el(valId)) {
            el(valId).textContent = text;
            const metricColors = { good: '#10B981', fair: '#F59E0B', warn: '#F97316', bad: '#EF4444', neutral: 'var(--text-secondary)' };
            el(valId).style.color = metricColors[level] || 'var(--text-primary)';
        }
        if (el(badgeId)) {
            const labels = { good: 'Aman', fair: 'Cukup', warn: 'Waspada', bad: 'Kurang', neutral: 'Belum Diisi' };
            el(badgeId).textContent = labels[level] || '—';
            el(badgeId).className = 'health-metric-badge ' + level;
        }
    }

    const savingsLevel = h.effectiveIncome <= 0 && h.monthlyBurnRaw === 0
        ? 'neutral'
        : (h.rasioTabungan >= h.savingsTarget ? 'good' : h.rasioTabungan >= 10 ? 'fair' : h.rasioTabungan >= 0 ? 'warn' : 'bad');
    setMetric('savings-rate-val', 'savings-badge', `${h.rasioTabungan.toFixed(1)}%`, savingsLevel);

    const liqText = h.rasioLikuiditas !== null
        ? `${h.rasioLikuiditas.toFixed(1)} bln`
        : (h.totalLiquidReserve > 0 ? 'Aman (beban 0)' : '0 bln');
    const liqLevel = h.rasioLikuiditas === null
        ? (h.totalLiquidReserve > 0 ? 'fair' : 'neutral')
        : (h.rasioLikuiditas >= 6 ? 'good' : h.rasioLikuiditas >= 3 ? 'fair' : h.rasioLikuiditas >= 1 ? 'warn' : 'bad');
    setMetric('liquidity-ratio-val', 'liquidity-badge', liqText, liqLevel);

    const billLevel = h.effectiveIncome === 0 && h.monthlyServiceLoad === 0
        ? 'neutral'
        : (h.rasioBebanTagihan <= 30 ? 'good' : h.rasioBebanTagihan <= 50 ? 'fair' : h.rasioBebanTagihan <= 70 ? 'warn' : 'bad');
    setMetric('debt-service-val', 'bills-badge', `${h.rasioBebanTagihan.toFixed(1)}%`, billLevel);

    const oblLevel = h.grossWealth === 0 && h.totalObligations === 0
        ? 'neutral'
        : (h.rasioKewajiban <= 10 ? 'good' : h.rasioKewajiban <= 30 ? 'fair' : h.rasioKewajiban <= 50 ? 'warn' : 'bad');
    setMetric('debt-ratio-val', 'obligation-badge', `${h.rasioKewajiban.toFixed(1)}%`, oblLevel);

    const bdgLevel = !h.hasBudgets
        ? 'neutral'
        : (h.overBudgetCategories.length === 0 && h.budgetCompliancePct === 100 ? 'good' : h.budgetCompliancePct >= 70 ? 'fair' : h.budgetCompliancePct >= 40 ? 'warn' : 'bad');
    setMetric(
        'budget-discipline-val',
        'budget-discipline-badge',
        h.hasBudgets ? `${h.budgetCompliancePct}% patuh` : 'Belum dibuat',
        bdgLevel
    );
    if (el('budget-discipline-target')) {
        el('budget-discipline-target').textContent = h.hasBudgets
            ? (h.overBudgetCategories.length > 0
                ? `Melebihi batas di: ${h.overBudgetCategories.slice(0, 2).join(', ')}`
                : 'Semua belanja masih di bawah batas bulanan')
            : 'Buat Anggaran Bulanan agar penilaian makin lengkap';
    }

    // Render breakdown per aspek + penalti transparan
    const breakdownEl = el('health-pillar-breakdown');
    if (breakdownEl) {
        const pillars = [
            { name: 'Sisa Uang Ditabung', pts: h.skorTabungan, max: h.weights.tabungan },
            { name: 'Cadangan Dana Darurat', pts: h.skorLikuiditas, max: h.weights.likuiditas },
            { name: 'Cicilan & Tagihan', pts: h.skorBebanTagihan, max: h.weights.beban },
            { name: 'Hutang vs Total Harta', pts: h.skorKewajiban, max: h.weights.kewajiban }
        ];
        if (h.hasBudgets) {
            pillars.push({ name: 'Kepatuhan Anggaran', pts: h.skorAnggaran, max: h.weights.anggaran });
        }
        let htmlBreak = pillars.map(p => {
            const fill = p.max > 0 ? Math.min(100, Math.round((p.pts / p.max) * 100)) : 0;
            return `
                <div class="health-pillar-row">
                    <div class="health-pillar-head">
                        <span>${escapeHTML(p.name)}</span>
                        <strong>+${Math.round(p.pts)} / ${p.max}</strong>
                    </div>
                    <div class="health-pillar-bar"><div class="health-pillar-fill" style="width:${fill}%;"></div></div>
                </div>
            `;
        }).join('');

        const penalties = [];
        if (h.penaltiBeban > 0.5) penalties.push({ name: 'Penalti Beban Tagihan Terlalu Tinggi', pts: h.penaltiBeban, max: 55 });
        if (h.penaltiDefisit > 0.5) penalties.push({ name: 'Penalti Defisit Arus Kas', pts: h.penaltiDefisit, max: 45 });
        if (h.penaltiKewajiban > 0.5) penalties.push({ name: 'Penalti Hutang Melebihi Harta / Kekayaan', pts: h.penaltiKewajiban, max: 45 });
        if (h.penaltiAnggaran > 0.5) penalties.push({ name: 'Penalti Belanja Melebihi Anggaran', pts: h.penaltiAnggaran, max: 15 });

        if (penalties.length > 0) {
            htmlBreak += `<div class="health-penalty-divider">Faktor Pengurang Skor (Beban &amp; Risiko)</div>`;
            htmlBreak += penalties.map(pn => {
                const fill = pn.max > 0 ? Math.min(100, Math.round((pn.pts / pn.max) * 100)) : 0;
                return `
                    <div class="health-pillar-row is-penalty">
                        <div class="health-pillar-head">
                            <span>${escapeHTML(pn.name)}</span>
                            <strong style="color:#EF4444;">-${Math.round(pn.pts)}</strong>
                        </div>
                        <div class="health-pillar-bar"><div class="health-pillar-fill is-penalty" style="width:${fill}%;"></div></div>
                    </div>
                `;
            }).join('');
        }
        if (h.hasData) {
            const posTotal = Math.round(h.positiveScore || 0);
            const penTotal = Math.round(h.totalPenalty || 0);
            htmlBreak += `
                <div class="health-score-equation">
                    <span>Total Skor (${posTotal} positif${penTotal > 0 ? ` − ${penTotal} penalti` : ''})</span>
                    <strong style="color:${h.score < 0 ? '#EF4444' : 'var(--text-primary)'};">${h.score} / 100</strong>
                </div>
            `;
        }
        breakdownEl.innerHTML = htmlBreak;
    }

    // Actionable Advice
    let advice = '';
    if (!h.hasData) {
        advice = 'Catat beberapa pemasukan, pengeluaran, tabungan, atau tagihan supaya kami bisa memberi gambaran taraf keuangan yang akurat untuk Anda.';
    } else {
        const notes = [];
        if (h.hasOpeningBalanceOnly && h.effectiveIncome <= 0) {
            notes.push('Catatan: Saldo awal Anda tetap dihitung sebagai tabungan siap pakai, bukan gaji bulanan baru.');
        }
        if (h.score < 0 && h.penaltiBeban >= h.penaltiDefisit) {
            notes.push(`🆘 Skor Anda masuk area minus (${h.score}) karena beban tagihan & cicilan terlalu berat (${h.rasioBebanTagihan.toFixed(0)}% dari pemasukan). Segera prioritaskan pelunasan atau restrukturisasi cicilan agar beban turun di bawah 30%.`);
        } else if (h.score < 0) {
            notes.push(`🔴 Skor Anda minus (${h.score}) karena pengeluaran & kewajiban sudah melampaui daya tahan kas dan harta Anda. Hentikan pengeluaran tidak mendesak dan fokus kembalikan arus kas menjadi positif.`);
        } else if (h.overBudgetCategories.length > 0) {
            notes.push(`🚨 Belanja Anda di kategori ${h.overBudgetCategories.join(', ')} sudah melewati batas bulan ini. Coba rem dulu pengeluaran di pos tersebut.`);
        } else if (h.rasioTabungan < 0) {
            notes.push(`Pengeluaran bulan ini lebih besar dari uang masuk (${Math.abs(h.rasioTabungan).toFixed(1)}% selisih kurang). Coba cek ulang pos belanja rutin agar tabungan Anda tetap aman.`);
        } else if (h.effectiveIncome > 0 && h.rasioTabungan <= 0 && h.totalLiquidReserve <= 0) {
            const targetSaveAmt = fmtRp(Math.round(h.effectiveIncome * (h.savingsTarget / 100)));
            notes.push(`Seluruh uang masuk (${fmtRp(Math.round(h.effectiveIncome))}) habis terpakai bulan ini (sisa 0% & dana darurat Rp 0), sehingga skor berada di taraf Kritis (${h.score}) tepat di ambang angka minus. Sisihkan minimal ${h.savingsTarget}% (${targetSaveAmt}) di awal gajian agar skor cepat membaik.`);
        } else if (h.rasioLikuiditas !== null && h.rasioLikuiditas < 6 && h.monthlyBurnRaw > 0) {
            const shortfall = Math.max(0, (h.monthlyBurnRaw * 6) - h.totalLiquidReserve);
            notes.push(`Dana darurat Anda saat ini cukup untuk sekitar ${h.rasioLikuiditas.toFixed(1)} bulan kebutuhan. Coba tambah sekitar ${fmtRp(Math.round(shortfall))} lagi pelan-pelan hingga aman 6 bulan.`);
        } else if (h.rasioBebanTagihan > 30) {
            notes.push(`Porsi tagihan dan cicilan Anda sudah menyentuh ${h.rasioBebanTagihan.toFixed(1)}% dari pemasukan (idealnya di bawah 30%). Prioritaskan pelunasan cicilan terlebih dulu.`);
        } else if (h.rasioKewajiban > 30) {
            notes.push(`Total hutang dan tagihan belum lunas masih sekitar ${h.rasioKewajiban.toFixed(1)}% dari total harta Anda (${fmtRp(Math.round(h.totalObligations))}).`);
        } else if (h.score >= 80) {
            notes.push(`Keuangan Anda sedang sangat sehat! Total kekayaan bersih mencapai ${fmtRp(Math.round(h.netWorth))} dengan sisa ditabung ${h.rasioTabungan.toFixed(1)}%. Pertahankan terus!`);
        } else {
            notes.push(`Nilai kondisi keuangan Anda saat ini ${h.score}/100. Coba sisihkan tabungan mendekati ${h.savingsTarget}% per bulan agar makin aman.`);
        }
        if (!h.hasBudgets) {
            notes.push('Tips: Coba buat Anggaran Bulanan di Dashboard supaya pengeluaran lebih gampang dipantau.');
        }
        if (typeof getPrimaryGoalPlaybook === 'function') {
            const pb = getPrimaryGoalPlaybook(state?.profile?.primaryGoal || 'control_spending');
            if (pb && pb.tips && pb.tips[0]) {
                notes.push(`Fokus (${pb.shortLabel} — ${pb.tips[0].term}): ${pb.tips[0].text}`);
            }
        }
        advice = notes.join(' ');
    }
    if (el('health-advice-text')) el('health-advice-text').textContent = advice;
}


// --- Event Listeners ---
function setupEventListeners() {
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', toggleTheme);
    }

    // Global delegated listener for live dot-currency formatting & strict numeric-only sanitization
    document.addEventListener('beforeinput', (e) => {
        const target = e.target;
        if (!target || !target.tagName || target.tagName !== 'INPUT') return;
        if (e.data && (target.classList.contains('currency-input') || target.id === 'wallet-account-number' || target.id === 'bill-due-date' || target.id === 'challenge-target' || target.id === 'debt-installments-count')) {
            if (/[^0-9.]/.test(e.data)) {
                e.preventDefault();
            }
        }
    });

    document.addEventListener('input', (e) => {
        const target = e.target;
        if (!target) return;
        if (target.classList && target.classList.contains('currency-input')) {
            formatInputCurrency(target);
        } else if (target.id === 'wallet-account-number' || target.id === 'bill-due-date' || target.id === 'challenge-target' || target.id === 'debt-installments-count') {
            const digitsOnly = String(target.value || '').replace(/\D/g, '');
            if (target.value !== digitsOnly) target.value = digitsOnly;
        }
    });

    // Balance visibility toggle
    const balanceToggle = document.getElementById('balance-toggle-btn');
    if (balanceToggle) balanceToggle.addEventListener('click', toggleBalanceVisibility);

    // Sidebar handlers (global openSidebar/closeSidebar/openSettingsModal defined at top level; bind overlay click here)
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    if (sidebarOverlay) sidebarOverlay.addEventListener('click', window.closeSidebar);

    window.handleNotificationClick = function () {
        if (typeof checkBillReminders === 'function') checkBillReminders();
        app.switchTab('bills');
    };

    // Nav clicks
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            if (item.dataset.target) {
                app.switchTab(item.dataset.target);
            }
        });
    });

    // Other modals (reset to Add mode when opened)
    const addBillBtn = document.getElementById('add-bill-btn');
    if (addBillBtn) {
        addBillBtn.addEventListener('click', openBillModal);
    }

    const addAssetBtn = document.getElementById('add-asset-btn');
    if (addAssetBtn) {
        addAssetBtn.addEventListener('click', openAssetModal);
    }

    // Handle transaction type toggle to swap chips
    document.querySelectorAll('input[name="type"]').forEach(radio => {
        radio.addEventListener('change', (e) => updateCategoryChips(e.target.value));
    });

    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modalEl = e.currentTarget?.closest?.('.modal') || e.target?.closest?.('.modal');
            if (modalEl && modalEl.id) closeModal(modalEl.id);
        });
    });

    // Backdrop click dismiss for open modals
    document.addEventListener('click', (e) => {
        if (e.target && e.target.classList && e.target.classList.contains('modal') && e.target.classList.contains('active')) {
            closeModal(e.target.id);
        }
    });

    // Escape key dismiss for active dock or modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const fabDock = document.getElementById('fab-quick-dock');
            if (fabDock && fabDock.classList.contains('active')) {
                if (typeof closeFabQuickDock === 'function') closeFabQuickDock();
                return;
            }
            const activeModal = document.querySelector('.modal.active');
            if (activeModal) {
                closeModal(activeModal.id);
            }
        }
    });

    // Forms
    document.getElementById('transaction-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const type = document.querySelector('input[name="type"]:checked').value;
        const walletSelect = document.getElementById('tx-wallet');
        const walletId = walletSelect ? walletSelect.value : (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id);
        const parsedAmount = parseFormattedInput(document.getElementById('amount').value);
        if (parsedAmount <= 0) {
            showToast('Masukkan nominal transaksi yang valid', 'warning');
            return;
        }

        const editId = document.getElementById('tx-edit-id')?.value || '';
        const categoryVal = document.getElementById('category').value.trim() || (type === 'income' ? 'Pemasukan' : 'Pengeluaran');
        const dateVal = document.getElementById('date').value || new Date().toISOString().split('T')[0];
        const noteVal = (document.getElementById('tx-note')?.value || '').trim();

        // Validasi Anti-Minus: Pastikan pengeluaran tidak melebihi sisa uang di dompet
        if (type === 'expense') {
            let currentBalance = getWalletBalance(walletId).balance;
            if (editId) {
                const oldTx = state.transactions.find(t => t.id === editId);
                if (oldTx && oldTx.type === 'expense' && oldTx.walletId === walletId) {
                    currentBalance += Number(oldTx.amount);
                }
            }
            if (parsedAmount > currentBalance) {
                const targetWallet = state.wallets.find(w => w.id === walletId) || { name: 'Dompet' };
                showToast(`Transaksi ditolak: Saldo "${targetWallet.name}" tidak mencukupi! Sisa saldo: ${formatCurrency(currentBalance)}, sedangkan pengeluaran: ${formatCurrency(parsedAmount)}.`, 'danger');
                if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
                return;
            }
        }

        const saveRecurringFlag = !!(document.getElementById('tx-recurring-enabled')?.checked);
        const recMode = document.getElementById('tx-recurring-mode')?.value || 'shortcut';
        const recFreq = document.getElementById('tx-recurring-freq')?.value || 'monthly';

        closeModal('transaction-modal');
        e.target.reset();
        if (document.getElementById('tx-edit-id')) document.getElementById('tx-edit-id').value = '';
        if (typeof resetTxRecurringToggle === 'function') resetTxRecurringToggle(false);

        if (editId) {
            const existingTx = state.transactions.find(t => t.id === editId);
            if (existingTx) {
                existingTx.type = type;
                existingTx.amount = parsedAmount;
                existingTx.category = categoryVal;
                existingTx.date = dateVal;
                existingTx.walletId = walletId;
                existingTx.note = noteVal;
                if (saveRecurringFlag && typeof registerRecurringHabitRule === 'function') {
                    registerRecurringHabitRule({ type, amount: parsedAmount, category: categoryVal, note: noteVal, walletId, mode: recMode, frequency: recFreq, baseDate: dateVal });
                }
                saveData('Transaksi berhasil diperbarui!', 'success', false, { deferHeavy: true });
                if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(existingTx);
            } else {
                const newEditTx = {
                    id: editId,
                    type,
                    amount: parsedAmount,
                    category: categoryVal,
                    date: dateVal,
                    note: noteVal,
                    walletId,
                    createdAt: new Date().toISOString()
                };
                state.transactions.push(newEditTx);
                if (saveRecurringFlag && typeof registerRecurringHabitRule === 'function') {
                    registerRecurringHabitRule({ type, amount: parsedAmount, category: categoryVal, note: noteVal, walletId, mode: recMode, frequency: recFreq, baseDate: dateVal });
                }
                saveData('Transaksi berhasil disimpan!', 'success', false, { deferHeavy: true });
                if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(newEditTx);
            }
        } else {
            const tx = {
                id: Date.now().toString(),
                type,
                amount: parsedAmount,
                category: categoryVal,
                date: dateVal,
                note: noteVal,
                walletId: walletId,
                createdAt: new Date().toISOString()
            };
            state.transactions.push(tx);
            if (saveRecurringFlag && typeof registerRecurringHabitRule === 'function') {
                registerRecurringHabitRule({ type, amount: parsedAmount, category: categoryVal, note: noteVal, walletId, mode: recMode, frequency: recFreq, baseDate: dateVal });
            }
            const typeLabel = t(type === 'income' ? 'income' : 'expense');
            saveData(`${typeLabel} ${saveRecurringFlag ? '+ Kebiasaan Berulang ' : ''}berhasil disimpan!`, 'success', false, { deferHeavy: true });
            if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(tx);
        }
    });

    document.getElementById('bill-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const parsedAmount = parseFormattedInput(document.getElementById('bill-amount').value);
        const parsedDue = parseInt(document.getElementById('bill-due-date').value, 10) || 1;
        if (parsedAmount <= 0) {
            showToast('Masukkan nominal tagihan yang valid', 'warning');
            return;
        }
        const editId = document.getElementById('bill-edit-id')?.value || '';
        const nameVal = document.getElementById('bill-name').value.trim() || 'Tagihan';
        const dueVal = Math.max(1, Math.min(31, parsedDue));

        if (editId) {
            const bill = state.bills.find(b => b.id === editId);
            if (bill) {
                bill.name = nameVal;
                bill.amount = parsedAmount;
                bill.dueDate = dueVal;
                saveData('Tagihan berhasil diperbarui!', 'success');
            }
        } else {
            const bill = {
                id: Date.now().toString(),
                name: nameVal,
                amount: parsedAmount,
                dueDate: dueVal,
                paid: false
            };
            state.bills.push(bill);
            saveData('Tagihan berhasil ditambahkan!', 'success');
        }
        closeModal('bill-modal');
        e.target.reset();
        if (document.getElementById('bill-edit-id')) document.getElementById('bill-edit-id').value = '';
    });

    document.getElementById('asset-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const parsedVal = parseFormattedInput(document.getElementById('asset-value').value);
        if (parsedVal < 0) {
            showToast('Nilai aset tidak boleh negatif', 'warning');
            return;
        }
        const editId = document.getElementById('asset-edit-id')?.value || '';
        const nameVal = document.getElementById('asset-name').value.trim() || 'Aset';
        const catVal = document.getElementById('asset-category')?.value || 'Tabungan';
        const notesVal = document.getElementById('asset-notes')?.value.trim() || '';
        const rawLiq = document.getElementById('asset-liquidity')?.value;
        const liquidityVal = (rawLiq === 'liquid' || rawLiq === 'illiquid')
            ? rawLiq
            : (typeof resolveAssetLiquidity === 'function' ? resolveAssetLiquidity({ name: nameVal, category: catVal, notes: notesVal }) : 'liquid');
        const todayStr = getLocalIsoDateString(new Date());

        if (editId) {
            const asset = state.assets.find(a => a.id === editId);
            if (asset) {
                asset.name = nameVal;
                asset.value = parsedVal;
                asset.category = catVal;
                asset.liquidity = liquidityVal;
                asset.notes = notesVal;
                asset.updatedAt = todayStr;
                saveData('Aset berhasil diperbarui!', 'success');
            }
        } else {
            const asset = {
                id: Date.now().toString(),
                name: nameVal,
                value: parsedVal,
                category: catVal,
                liquidity: liquidityVal,
                notes: notesVal,
                updatedAt: todayStr
            };
            state.assets.push(asset);
            saveData('Aset berhasil ditambahkan!', 'success');
        }
        closeModal('asset-modal');
        e.target.reset();
        if (document.getElementById('asset-edit-id')) document.getElementById('asset-edit-id').value = '';
    });

    document.getElementById('challenge-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('challenge-id').value;
        const title = document.getElementById('challenge-title').value;
        const desc = document.getElementById('challenge-desc').value;
        const target = Number(document.getElementById('challenge-target').value);

        if (id) {
            const c = state.challenges.find(c => c.id === id);
            if (c) { c.title = title; c.desc = desc; c.target = target; }
            saveData('Tantangan berhasil diperbarui!', 'info');
        } else {
            state.challenges.push({ id: 'c' + Date.now(), title, desc, target, current: 0, status: 'active' });
            saveData('Tantangan baru ditambahkan!', 'success');
        }

        closeModal('challenge-modal');
        e.target.reset();
    });

    document.getElementById('shopping-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const editId = document.getElementById('shopping-edit-id')?.value || '';
        const name = document.getElementById('shopping-name').value.trim() || 'Item Belanja';
        const estimatedPrice = parseFormattedInput(document.getElementById('shopping-price').value);
        const actualRaw = parseFormattedInput(document.getElementById('shopping-actual-price')?.value || '0');
        const actualPrice = actualRaw > 0 ? actualRaw : null;
        const priority = normalizeShoppingPriority(document.getElementById('shopping-priority-input')?.value || 'medium');
        const rawStatus = document.getElementById('shopping-status-input')?.value || 'planned';
        const status = (rawStatus === 'purchased' || rawStatus === 'postponed') ? rawStatus : 'planned';
        const isPurchased = status === 'purchased';
        const buyDate = document.getElementById('shopping-buy-date')?.value || getLocalIsoDateString(new Date());
        const reminderEnabled = !!(document.getElementById('shopping-reminder-enabled')?.checked);
        const reminderTime = document.getElementById('shopping-reminder-time')?.value || '08:00';
        const notes = document.getElementById('shopping-notes')?.value.trim() || '';
        const priceOptions = shoppingDraftPriceOptions
            .map(o => ({
                id: o.id || ('po_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
                store: String(o.store || '').trim(),
                label: String(o.label || '').trim(),
                price: Number(o.price) || 0
            }))
            .filter(o => o.price > 0 && (o.store || o.label));

        if (editId) {
            const item = state.shoppingList.find(s => s.id === editId);
            if (item) {
                item.name = name;
                item.estimatedPrice = estimatedPrice;
                item.actualPrice = actualPrice;
                item.priority = priority;
                item.status = status;
                item.isPurchased = isPurchased;
                item.priceOptions = priceOptions;
                item.buyDate = buyDate;
                item.reminderEnabled = reminderEnabled;
                item.reminderTime = reminderTime;
                item.notes = notes;
                item.lastNotifiedDate = null;
                saveData(`'${name}' berhasil diperbarui!`, 'success');
            }
        } else {
            state.shoppingList.push({
                id: 's' + Date.now(),
                name,
                estimatedPrice,
                actualPrice,
                priority,
                status,
                priceOptions,
                buyDate,
                reminderEnabled,
                reminderTime,
                notes,
                isPurchased,
                lastNotifiedDate: null
            });
            saveData(`'${name}' ditambahkan ke daftar belanja!`, 'success');
        }

        shoppingDraftPriceOptions = [];
        syncShoppingReminders();
        closeModal('shopping-modal');
        e.target.reset();
        if (document.getElementById('shopping-edit-id')) document.getElementById('shopping-edit-id').value = '';
    });

    // Debt & Receivable Form Submits
    const debtForm = document.getElementById('debt-form');
    if (debtForm) {
        debtForm.addEventListener('submit', handleDebtSubmit);
    }

    const debtPayForm = document.getElementById('debt-pay-form');
    if (debtPayForm) {
        debtPayForm.addEventListener('submit', handleDebtPaymentSubmit);
    }

    const profileForm = document.getElementById('profile-form');
    if (profileForm) {
        profileForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!state.profile || typeof state.profile !== 'object') state.profile = {};
            state.profile.name = document.getElementById('profile-name')?.value.trim() || 'Pengguna';
            const rawSavPct = parseInt(document.getElementById('profile-savings-target')?.value || state.profile.savingsTargetPct || 20, 10);
            state.profile.savingsTargetPct = isNaN(rawSavPct) ? 20 : Math.min(50, Math.max(10, rawSavPct));
            const goalVal = document.getElementById('profile-primary-goal')?.value;
            if (goalVal) state.profile.primaryGoal = goalVal;

            delete state.profile.bio;
            delete state.profile.email;
            delete state.profile.goal;
            delete state.profile.occupation;
            if (window.tempAvatarToSave !== undefined) {
                state.profile.avatar = window.tempAvatarToSave;
            }
            saveData('Profil & preferensi finansial disimpan!', 'success', true);
            closeModal('profile-modal');
        });
    }
}

window.resetProfileAvatar = function () {
    window.tempAvatarToSave = '';
    updateAvatarPreview('');
    const camIn = document.getElementById('profile-camera-input');
    const fileIn = document.getElementById('avatar-upload');
    if (camIn) camIn.value = '';
    if (fileIn) fileIn.value = '';
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function renderProfileGoalPlaybook(goalKey) {
    const pbEl = document.getElementById('profile-goal-playbook');
    if (!pbEl || typeof renderPrimaryGoalPlaybookHTML !== 'function') return;
    pbEl.innerHTML = renderPrimaryGoalPlaybookHTML(goalKey, { mode: 'profile' });
}

window.selectProfileGoal = function (goalKey) {
    const val = goalKey || 'control_spending';
    const hiddenEl = document.getElementById('profile-primary-goal');
    if (hiddenEl) hiddenEl.value = val;
    document.querySelectorAll('#profile-goal-grid .profile-goal-chip').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-pgoal') === val);
    });
    renderProfileGoalPlaybook(val);
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.selectProfileSavingsPct = function (pct) {
    const num = Math.min(50, Math.max(10, parseInt(pct, 10) || 20));
    const hiddenEl = document.getElementById('profile-savings-target');
    if (hiddenEl) hiddenEl.value = String(num);
    const badgeEl = document.getElementById('profile-savings-badge');
    if (badgeEl) badgeEl.textContent = `${num}% / bln`;
    document.querySelectorAll('#profile-savings-pills .profile-sav-pill').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.getAttribute('data-sav'), 10) === num);
    });
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function renderProfileLiveSummary() {
    const metaEl = document.getElementById('profile-sum-meta');
    const nwEl = document.getElementById('profile-sum-networth');
    const accEl = document.getElementById('profile-sum-accounts');
    const scoreEl = document.getElementById('profile-sum-score');
    const tierEl = document.getElementById('profile-sum-tier');

    if (metaEl) metaEl.textContent = 'Data lokal';

    if (typeof computeFinancialHealthSnapshot === 'function') {
        const snap = computeFinancialHealthSnapshot(typeof activeHealthPeriodMode !== 'undefined' ? activeHealthPeriodMode : 'smart');
        if (nwEl) {
            nwEl.textContent = (typeof formatBalanceDisplay === 'function')
                ? (snap.netWorth < 0 && (typeof balanceVisible === 'undefined' || balanceVisible)
                    ? ('-' + formatBalanceDisplay(Math.abs(snap.netWorth)))
                    : formatBalanceDisplay(snap.netWorth))
                : formatCurrency(snap.netWorth);
            nwEl.style.color = snap.netWorth < 0 ? '#EF4444' : 'var(--text-primary)';
        }
        if (accEl) {
            accEl.textContent = `${(state.wallets || []).length} Dompet · ${(state.assets || []).length} Aset`;
        }
        if (scoreEl) {
            scoreEl.textContent = snap.hasData ? `${snap.score} / 100` : '—';
            scoreEl.style.color = !snap.hasData ? 'var(--text-secondary)'
                : (snap.score >= 60 ? '#10B981' : snap.score >= 15 ? '#F59E0B' : '#EF4444');
        }
        if (tierEl) {
            tierEl.textContent = !snap.hasData
                ? 'Ketuk untuk diagnosa'
                : (snap.score >= 80 ? 'Sangat Aman · Ketuk detail'
                    : snap.score >= 60 ? 'Cukup Sehat · Ketuk detail'
                        : snap.score >= 40 ? 'Perlu Perhatian'
                            : snap.score >= 15 ? 'Mulai Waspada'
                                : snap.score >= 0 ? 'Kritis'
                                    : 'Terbebani / Minus');
        }
    }
}

window.openProfileModal = function () {
    if (!state.profile || typeof state.profile !== 'object') {
        state.profile = { name: 'Pengguna', avatar: '', paydayDate: 1, savingsTargetPct: 20, primaryGoal: 'control_spending' };
    }
    delete state.profile.bio;
    delete state.profile.email;
    delete state.profile.goal;
    delete state.profile.occupation;

    const nameEl = document.getElementById('profile-name');
    if (nameEl) nameEl.value = state.profile.name || '';

    const cardName = document.getElementById('profile-card-name');
    if (cardName) cardName.textContent = state.profile.name || 'Pengguna';

    window.selectProfileGoal(state.profile.primaryGoal || 'control_spending');
    window.selectProfileSavingsPct(state.profile.savingsTargetPct || 20);
    renderProfileLiveSummary();

    window.tempAvatarToSave = state.profile.avatar || '';
    updateAvatarPreview(window.tempAvatarToSave);

    openModal('profile-modal');
};

window.selectPresetAvatar = function (src) {
    window.tempAvatarToSave = src;
    updateAvatarPreview(src);
}

window.handleAvatarUpload = function (event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = function () {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const MAX_WIDTH = 200;
            const MAX_HEIGHT = 200;
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > MAX_WIDTH) {
                    height *= MAX_WIDTH / width;
                    width = MAX_WIDTH;
                }
            } else {
                if (height > MAX_HEIGHT) {
                    width *= MAX_HEIGHT / height;
                    height = MAX_HEIGHT;
                }
            }
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);

            const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
            window.tempAvatarToSave = dataUrl;
            updateAvatarPreview(dataUrl);
        }
        img.src = e.target.result;
    }
    reader.readAsDataURL(file);
}

function updateAvatarPreview(src) {
    document.querySelectorAll('.preset-avatar').forEach(el => {
        el.style.border = (el.src === src) ? '2px solid var(--primary-color)' : '2px solid transparent';
    });

    const cardImg = document.getElementById('profile-card-avatar');
    const cardIcon = document.getElementById('profile-card-avatar-icon');
    if (src) {
        if (cardImg) { cardImg.src = src; cardImg.style.display = 'block'; }
        if (cardIcon) cardIcon.style.display = 'none';
    } else {
        if (cardImg) cardImg.style.display = 'none';
        if (cardIcon) cardIcon.style.display = 'block';
    }
}

// --- Native & PWA Notifications ---
async function requestNotificationPermission() {
    // 1. Coba via Capacitor LocalNotifications jika berjalan di platform native Android
    if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
        try {
            const { LocalNotifications } = window.Capacitor.Plugins;
            const status = await LocalNotifications.checkPermissions();
            if (status.display !== 'granted') {
                const req = await LocalNotifications.requestPermissions();
                if (req.display === 'granted') {
                    checkBillReminders();
                }
            } else {
                checkBillReminders();
            }
        } catch (e) {
            console.warn('LocalNotifications check failed:', e);
        }
    }
    // 2. Web Notification API fallback (untuk browser desktop / PWA)
    else if ('Notification' in window) {
        if (Notification.permission === 'default') {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    console.log('Notification permission granted.');
                    checkBillReminders();
                }
            });
        }
    }
}

async function checkBillReminders() {
    const today = new Date();
    const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    let stateChanged = false;

    for (const bill of state.bills) {
        // Lewati jika sudah lunas atau sudah dinotifikasi untuk bulan berjalan
        if (bill.paid || bill.lastNotifiedMonth === currentMonthKey) continue;

        const dueInfo = getBillDueInfo(bill);

        // Notify jika jatuh tempo <= 3 hari atau hari ini atau overdue
        if (dueInfo.isUrgent || dueInfo.isOverdue) {
            let bodyText = '';
            if (dueInfo.daysLeft === 0) {
                bodyText = `Hari ini jatuh tempo! Tagihan ${bill.name} sebesar ${formatCurrency(bill.amount)}.`;
            } else if (dueInfo.isOverdue) {
                bodyText = `Tagihan ${bill.name} sebesar ${formatCurrency(bill.amount)} telah lewat jatuh tempo ${Math.abs(dueInfo.daysLeft)} hari!`;
            } else {
                bodyText = `Tagihan ${bill.name} sebesar ${formatCurrency(bill.amount)} jatuh tempo dalam ${dueInfo.daysLeft} hari.`;
            }

            const notifTitle = `Pengingat Tagihan: ${bill.name}`;

            // 1. Prioritas Native: Capacitor LocalNotifications (berbunyi di Android Shade)
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('LocalNotifications')) {
                try {
                    const { LocalNotifications } = window.Capacitor.Plugins;
                    const notifId = Math.abs(parseInt(bill.id.slice(-6), 10)) || Math.floor(Math.random() * 100000);
                    await LocalNotifications.schedule({
                        notifications: [{
                            id: notifId,
                            title: notifTitle,
                            body: bodyText,
                            channelId: 'bill-reminders',
                            smallIcon: 'ic_stat_icon',
                            schedule: { at: new Date(Date.now() + 500) }
                        }]
                    });
                    bill.lastNotifiedMonth = currentMonthKey;
                    bill.notified = true;
                    stateChanged = true;
                    continue;
                } catch (e) {
                    console.warn('Native local notification dispatch error:', e);
                }
            }

            // 2. Prioritas Fallback 1: Service Worker PWA
            if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
                try {
                    const reg = await navigator.serviceWorker.ready;
                    if (reg && reg.showNotification) {
                        await reg.showNotification(notifTitle, {
                            body: bodyText,
                            icon: './icon-192.png',
                            badge: './icon-192.png',
                            tag: `bill-${bill.id}-${currentMonthKey}`,
                            vibrate: [200, 100, 200, 100, 200],
                            requireInteraction: true
                        });
                        bill.lastNotifiedMonth = currentMonthKey;
                        bill.notified = true;
                        stateChanged = true;
                        continue;
                    }
                } catch (swErr) { }
            }

            // 3. Prioritas Fallback 2: Standard Web Notification
            if ('Notification' in window && Notification.permission === 'granted') {
                try {
                    new Notification(notifTitle, {
                        body: bodyText,
                        icon: './icon-192.png'
                    });
                    bill.lastNotifiedMonth = currentMonthKey;
                    bill.notified = true;
                    stateChanged = true;
                } catch (nErr) { }
            }
        }
    }

    if (stateChanged) {
        saveData();
    }
}

window.loadGridAvatars = function () {
    if (!window.AVATARS_GRID_BASE64) return;

    const img = new Image();
    img.onload = function () {
        const container = document.getElementById('preset-avatars-container');
        if (!container) return;

        container.innerHTML = ''; // Clear container

        // The grid is exactly 3 columns by 3 rows
        const cols = 3;
        const rows = 3;
        const avatarWidth = img.width / cols;
        const avatarHeight = img.height / rows;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const canvas = document.createElement('canvas');
                // Target size for preset avatars (high enough resolution for crispness)
                canvas.width = 200;
                canvas.height = 200;
                const ctx = canvas.getContext('2d');

                // Extract just this specific cell of the grid
                ctx.drawImage(img, c * avatarWidth, r * avatarHeight, avatarWidth, avatarHeight, 0, 0, canvas.width, canvas.height);

                // Convert to base64
                const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

                // Create image element for preset container
                const imgEl = document.createElement('img');
                imgEl.src = dataUrl;
                imgEl.className = 'preset-avatar';
                imgEl.style.width = '40px';
                imgEl.style.height = '40px';
                imgEl.style.borderRadius = '50%';
                imgEl.style.cursor = 'pointer';
                imgEl.style.border = '2px solid transparent';
                imgEl.onclick = function () {
                    window.selectPresetAvatar(dataUrl);
                };

                container.appendChild(imgEl);
            }
        }
    }
    img.src = window.AVATARS_GRID_BASE64;
}

