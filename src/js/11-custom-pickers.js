// =====================================================================
//  JAGASAKU CUSTOM IN-APP PICKERS (Zero OS-Default Select/Date/Time UI)
// =====================================================================

const JagaSakuPickers = (() => {
    const MONTHS_ID = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const MONTHS_SHORT_ID = [
        'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
        'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
    ];
    const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

    const SKIP_SELECT_IDS = new Set(['converter-from', 'converter-to']);
    const WALLET_SELECT_IDS = new Set([
        'tx-wallet', 'transfer-from', 'transfer-to', 'debt-wallet', 'pay-wallet',
        'tx-wallet-filter', 'statement-wallet-filter', 'scan-wallet-select',
        'scan-result-wallet-select', 'scan-live-wallet-select', 'voice-edit-wallet',
        'le-fund-wallet'
    ]);

    const enhancedMap = new WeakMap();
    let isInitialized = false;
    let activeSelectTarget = null;
    let activeDateTarget = null;
    let activeDateMode = 'date'; // 'date' | 'month'
    let calViewYear = new Date().getFullYear();
    let calViewMonth = new Date().getMonth();
    let activeTimeTarget = null;
    let timeSelHour = 8;
    let timeSelMinute = 0;

    function isDomSupported() {
        return typeof document !== 'undefined' && typeof HTMLElement !== 'undefined';
    }

    function esc(str) {
        if (typeof escapeHTML === 'function') return escapeHTML(str);
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function dispatchChange(el) {
        if (!el || typeof el.dispatchEvent !== 'function') return;
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    }

    function resolveLabel(el, fallback) {
        if (!el) return fallback || 'Pilih';
        if (el.id) {
            const lbl = document.querySelector(`label[for="${el.id}"]`);
            if (lbl) {
                const txt = String(lbl.textContent || '').replace(/\s+/g, ' ').trim();
                if (txt) return txt;
            }
        }
        const aria = el.getAttribute && el.getAttribute('aria-label');
        if (aria) return aria.trim();
        return fallback || 'Pilih';
    }

    function formatIsoDateLabel(iso) {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
        const parts = iso.split('-').map(Number);
        const y = parts[0];
        const m = parts[1] - 1;
        const d = parts[2];
        if (m < 0 || m > 11 || d < 1 || d > 31) return iso;
        return `${String(d).padStart(2, '0')} ${MONTHS_SHORT_ID[m]} ${y}`;
    }

    function formatIsoMonthLabel(ym) {
        if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '';
        const parts = ym.split('-').map(Number);
        const y = parts[0];
        const m = parts[1] - 1;
        if (m < 0 || m > 11) return ym;
        return `${MONTHS_ID[m]} ${y}`;
    }

    function todayIsoLocal() {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    function shiftIsoDays(baseIso, deltaDays) {
        const d = /^\d{4}-\d{2}-\d{2}$/.test(baseIso || '')
            ? new Date(Number(baseIso.slice(0, 4)), Number(baseIso.slice(5, 7)) - 1, Number(baseIso.slice(8, 10)))
            : new Date();
        d.setDate(d.getDate() + deltaDays);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function getSelectVariant(el) {
        if (!el) return 'default';
        if (el.id === 'tx-wallet-filter') return 'wallet-filter';
        if (el.id === 'transfer-from' || el.id === 'transfer-to') return 'transfer-route';
        if (el.id === 'monthly-eval-month' || el.id === 'monthly-eval-year') return 'monthly-eval';
        if (el.id === 'statement-wallet-filter') return 'journal-wallet';
        if (el.id === 'scan-live-wallet-select') return 'scan-live';
        if (el.id === 'ec-item-unit') return 'ec-unit';
        if (el.id === 'debt-installments-freq') return 'compact';
        return 'default';
    }

    function getDateVariant(el) {
        if (!el) return 'default';
        const type = String(el.getAttribute('type') || el.type || 'date').toLowerCase();
        if (type === 'month' || el.id === 'tx-month-filter') return 'month-filter';
        if (type === 'time') {
            return el.id === 'tx-rem-new-time' ? 'rem-time' : 'time-field';
        }
        return 'default';
    }

    function syncWrapperVisibility(el, wrap) {
        if (!el || !wrap) return;
        const disp = el.style ? el.style.display : '';
        if (disp === 'none') {
            wrap.style.display = 'none';
        } else {
            wrap.style.display = '';
        }
        if (el.style && el.style.marginTop) {
            wrap.style.marginTop = el.style.marginTop;
        } else {
            wrap.style.marginTop = '';
        }
        const trigger = wrap.querySelector('.jgs-picker-trigger');
        if (trigger) {
            trigger.disabled = !!el.disabled;
        }
    }

    function hookProperty(el, propName, proto, onAfterSet) {
        const desc = Object.getOwnPropertyDescriptor(proto, propName);
        if (!desc || !desc.get || !desc.set) return;
        try {
            Object.defineProperty(el, propName, {
                configurable: true,
                enumerable: true,
                get() {
                    return desc.get.call(this);
                },
                set(val) {
                    desc.set.call(this, val);
                    onAfterSet();
                }
            });
        } catch (e) { }
    }

    function syncSelectTrigger(el) {
        const info = enhancedMap.get(el);
        if (!info) return;
        syncWrapperVisibility(el, info.wrap);
        const options = Array.from(el.options || []);
        const selectedOpt = options[el.selectedIndex] || options.find(o => o.value === el.value) || options[0];
        let label = selectedOpt ? String(selectedOpt.textContent || '').trim() : 'Pilih...';
        if (label.startsWith('--') && label.endsWith('--')) {
            label = label.replace(/^--\s*|\s*--$/g, '');
        }
        const textSpan = info.trigger.querySelector('.jgs-picker-text');
        if (textSpan) {
            textSpan.textContent = label || 'Pilih...';
            textSpan.classList.toggle('is-placeholder', !selectedOpt || (selectedOpt.value === '' && WALLET_SELECT_IDS.has(el.id)));
        }
    }

    function syncDateOrTimeTrigger(el) {
        const info = enhancedMap.get(el);
        if (!info) return;
        syncWrapperVisibility(el, info.wrap);
        const type = info.nativeType;
        const val = String(el.value || '').trim();
        let text = '';
        let isPlaceholder = false;
        if (type === 'date') {
            text = formatIsoDateLabel(val);
            if (!text) {
                text = el.required ? 'Pilih tanggal' : 'Opsional';
                isPlaceholder = true;
            }
        } else if (type === 'month') {
            text = formatIsoMonthLabel(val);
            if (!text) {
                text = 'Semua Bulan';
                isPlaceholder = true;
            }
        } else if (type === 'time') {
            text = val || '08:00';
        }
        const textSpan = info.trigger.querySelector('.jgs-picker-text');
        if (textSpan) {
            textSpan.textContent = text;
            textSpan.classList.toggle('is-placeholder', isPlaceholder);
        }
    }

    function enhanceSelect(el) {
        if (!el || enhancedMap.has(el) || SKIP_SELECT_IDS.has(el.id)) return;
        if (el.closest && el.closest('#jgs-select-sheet, #jgs-date-sheet, #jgs-time-sheet')) return;
        const parent = el.parentNode;
        if (!parent) return;

        const variant = getSelectVariant(el);
        const wrap = document.createElement('div');
        wrap.className = `jgs-picker-wrap jgs-select-wrap is-${variant}`;

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = `jgs-picker-trigger jgs-select-trigger is-${variant}`;
        trigger.setAttribute('aria-haspopup', 'listbox');
        if (el.id) trigger.dataset.forControl = el.id;

        const textSpan = document.createElement('span');
        textSpan.className = 'jgs-picker-text';

        const iconSpan = document.createElement('span');
        iconSpan.className = 'material-symbols-outlined jgs-picker-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.textContent = 'expand_more';

        trigger.appendChild(textSpan);
        trigger.appendChild(iconSpan);

        parent.insertBefore(wrap, el);
        wrap.appendChild(el);
        wrap.appendChild(trigger);

        el.classList.add('jgs-native-proxy');
        el.setAttribute('tabindex', '-1');
        el.setAttribute('aria-hidden', 'true');

        enhancedMap.set(el, { kind: 'select', nativeType: 'select', wrap, trigger });

        if (typeof HTMLSelectElement !== 'undefined') {
            hookProperty(el, 'value', HTMLSelectElement.prototype, () => syncSelectTrigger(el));
            hookProperty(el, 'selectedIndex', HTMLSelectElement.prototype, () => syncSelectTrigger(el));
        }

        if (typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => syncSelectTrigger(el));
            obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'disabled'] });
        }

        el.addEventListener('change', () => syncSelectTrigger(el));
        trigger.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (el.disabled) return;
            openSelect(el);
        });

        syncSelectTrigger(el);
    }

    function enhanceDateOrTimeInput(el) {
        if (!el || enhancedMap.has(el)) return;
        const rawType = String(el.getAttribute('type') || el.type || '').toLowerCase();
        if (rawType !== 'date' && rawType !== 'month' && rawType !== 'time') return;
        const parent = el.parentNode;
        if (!parent) return;

        const variant = getDateVariant(el);
        const wrap = document.createElement('div');
        wrap.className = `jgs-picker-wrap jgs-date-wrap is-${variant}`;

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = `jgs-picker-trigger jgs-date-trigger is-${variant}`;
        if (el.id) trigger.dataset.forControl = el.id;

        const textSpan = document.createElement('span');
        textSpan.className = 'jgs-picker-text';

        const iconSpan = document.createElement('span');
        iconSpan.className = 'material-symbols-outlined jgs-picker-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.textContent = rawType === 'time' ? 'schedule' : 'calendar_month';

        trigger.appendChild(textSpan);
        trigger.appendChild(iconSpan);

        parent.insertBefore(wrap, el);
        wrap.appendChild(el);
        wrap.appendChild(trigger);

        el.classList.add('jgs-native-proxy');
        el.setAttribute('tabindex', '-1');
        el.setAttribute('aria-hidden', 'true');
        el.readOnly = true;

        enhancedMap.set(el, { kind: 'datetime', nativeType: rawType, wrap, trigger });

        if (typeof HTMLInputElement !== 'undefined') {
            hookProperty(el, 'value', HTMLInputElement.prototype, () => syncDateOrTimeTrigger(el));
            hookProperty(el, 'valueAsDate', HTMLInputElement.prototype, () => syncDateOrTimeTrigger(el));
        }

        if (typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => syncDateOrTimeTrigger(el));
            obs.observe(el, { attributes: true, attributeFilter: ['style', 'disabled', 'required'] });
        }

        el.addEventListener('change', () => syncDateOrTimeTrigger(el));
        trigger.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (el.disabled) return;
            if (rawType === 'time') openTime(el);
            else openDateOrMonth(el, rawType);
        });

        syncDateOrTimeTrigger(el);
    }

    // ---- Custom Select Sheet ----
    function openSelect(el) {
        if (!el || !isDomSupported()) return;
        if (typeof JagaSakuNumpad !== 'undefined') JagaSakuNumpad.close(true);
        activeSelectTarget = el;

        const overlay = document.getElementById('jgs-select-overlay');
        const sheet = document.getElementById('jgs-select-sheet');
        const titleEl = document.getElementById('jgs-select-title');
        const searchWrap = document.getElementById('jgs-select-search-wrap');
        const searchInput = document.getElementById('jgs-select-search');
        if (!overlay || !sheet) return;

        if (titleEl) {
            const fallback = WALLET_SELECT_IDS.has(el.id) ? 'Pilih Dompet' : 'Pilih Opsi';
            titleEl.textContent = resolveLabel(el, fallback);
        }

        const options = Array.from(el.options || []);
        const showSearch = options.length >= 9 && el.id !== 'monthly-eval-month';
        if (searchWrap) searchWrap.style.display = showSearch ? 'flex' : 'none';
        if (searchInput) searchInput.value = '';

        renderSelectOptions('');
        overlay.classList.add('active');
        sheet.classList.add('active');
        sheet.setAttribute('aria-hidden', 'false');
        if (typeof scheduleLightHaptic === 'function') scheduleLightHaptic();
    }

    function renderSelectOptions(query) {
        const listEl = document.getElementById('jgs-select-list');
        if (!listEl || !activeSelectTarget) return;

        const q = String(query || '').trim().toLowerCase();
        const isWalletSelect = WALLET_SELECT_IDS.has(activeSelectTarget.id);
        const currentVal = activeSelectTarget.value;
        const wallets = (typeof state !== 'undefined' && Array.isArray(state.wallets)) ? state.wallets : [];

        const items = Array.from(activeSelectTarget.options || []).map((opt, index) => ({
            value: opt.value,
            text: String(opt.textContent || '').trim(),
            disabled: opt.disabled,
            index
        })).filter(it => !q || it.text.toLowerCase().includes(q));

        if (items.length === 0) {
            listEl.innerHTML = `<div class="jgs-select-empty">Tidak ada pilihan yang cocok.</div>`;
            return;
        }

        listEl.innerHTML = items.map(it => {
            const isSelected = it.value === currentVal;
            const matchedWallet = isWalletSelect ? wallets.find(w => w.id === it.value) : null;

            let leftVisual = '';
            let mainTitle = it.text;
            let subMeta = '';
            let rightMeta = '';

            if (matchedWallet) {
                const wColor = sanitizeHexColor(matchedWallet.color, '#5889FA');
                const wTypeMeta = (typeof getWalletTypeMeta === 'function')
                    ? getWalletTypeMeta(matchedWallet)
                    : { label: 'Dompet', icon: 'wallet' };
                const wIcon = esc(matchedWallet.icon || wTypeMeta.icon || 'wallet');
                leftVisual = `<span class="jgs-opt-wallet-icon" style="background:${wColor};"><span class="material-symbols-outlined">${wIcon}</span></span>`;
                mainTitle = matchedWallet.name;
                subMeta = `${wTypeMeta.label}${matchedWallet.isDefault ? ' · Utama' : ''}`;
                if (typeof getWalletBalance === 'function' && typeof formatBalanceDisplay === 'function') {
                    const bal = getWalletBalance(matchedWallet.id).balance;
                    rightMeta = `<span class="jgs-opt-balance tabular-nums">${esc(formatBalanceDisplay(bal))}</span>`;
                }
            } else if (isWalletSelect && (it.value === '' || it.value === 'all')) {
                const isAll = it.value === 'all';
                mainTitle = it.text.replace(/^--\s*|\s*--$/g, '').trim();
                leftVisual = `<span class="jgs-opt-neutral-icon"><span class="material-symbols-outlined">${isAll ? 'apps' : 'money_off'}</span></span>`;
                subMeta = isAll ? 'Gabungan seluruh akun' : 'Catat tanpa mengubah saldo dompet';
            }

            return `
                <button type="button" class="jgs-select-opt ${isSelected ? 'is-selected' : ''}" data-opt-value="${esc(it.value)}" data-opt-index="${it.index}" ${it.disabled ? 'disabled' : ''}>
                    ${leftVisual}
                    <span class="jgs-opt-copy">
                        <span class="jgs-opt-title">${esc(mainTitle)}</span>
                        ${subMeta ? `<span class="jgs-opt-sub">${esc(subMeta)}</span>` : ''}
                    </span>
                    ${rightMeta}
                    <span class="material-symbols-outlined jgs-opt-check" aria-hidden="true">${isSelected ? 'check_circle' : 'radio_button_unchecked'}</span>
                </button>
            `;
        }).join('');
    }

    function closeSelect() {
        const overlay = document.getElementById('jgs-select-overlay');
        const sheet = document.getElementById('jgs-select-sheet');
        if (overlay) overlay.classList.remove('active');
        if (sheet) {
            sheet.classList.remove('active');
            sheet.setAttribute('aria-hidden', 'true');
        }
        activeSelectTarget = null;
    }

    function pickSelectOption(val, idx) {
        if (!activeSelectTarget) return;
        const target = activeSelectTarget;
        target.value = val;
        if (target.value !== val && typeof idx === 'number' && target.options[idx]) {
            target.selectedIndex = idx;
        }
        syncSelectTrigger(target);
        closeSelect();
        dispatchChange(target);
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.selection();
    }

    // ---- Custom Date & Month Calendar Sheet ----
    function openDateOrMonth(el, mode = 'date') {
        if (!el || !isDomSupported()) return;
        if (typeof JagaSakuNumpad !== 'undefined') JagaSakuNumpad.close(true);
        activeDateTarget = el;
        activeDateMode = mode;

        const overlay = document.getElementById('jgs-date-overlay');
        const sheet = document.getElementById('jgs-date-sheet');
        const titleEl = document.getElementById('jgs-date-title');
        const quickRow = document.getElementById('jgs-date-quick-row');
        const clearBtn = document.getElementById('jgs-date-clear-btn');
        if (!overlay || !sheet) return;

        if (titleEl) {
            titleEl.textContent = resolveLabel(el, mode === 'month' ? 'Pilih Bulan' : 'Pilih Tanggal');
        }

        const val = String(el.value || '').trim();
        const now = new Date();
        if (mode === 'month') {
            if (/^\d{4}-\d{2}$/.test(val)) {
                calViewYear = Number(val.slice(0, 4));
                calViewMonth = Number(val.slice(5, 7)) - 1;
            } else {
                calViewYear = now.getFullYear();
                calViewMonth = now.getMonth();
            }
            if (quickRow) quickRow.style.display = 'none';
            if (clearBtn) {
                clearBtn.style.display = 'inline-flex';
                clearBtn.textContent = 'Semua Bulan';
            }
        } else {
            if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                calViewYear = Number(val.slice(0, 4));
                calViewMonth = Number(val.slice(5, 7)) - 1;
            } else {
                calViewYear = now.getFullYear();
                calViewMonth = now.getMonth();
            }
            if (quickRow) quickRow.style.display = 'flex';
            if (clearBtn) {
                clearBtn.style.display = el.required ? 'none' : 'inline-flex';
                clearBtn.textContent = 'Kosongkan';
            }
        }

        renderDateSheetBody();
        overlay.classList.add('active');
        sheet.classList.add('active');
        sheet.setAttribute('aria-hidden', 'false');
        if (typeof scheduleLightHaptic === 'function') scheduleLightHaptic();
    }

    function renderDateSheetBody() {
        const headerLabel = document.getElementById('jgs-cal-period-label');
        const weekdaysEl = document.getElementById('jgs-cal-weekdays');
        const gridEl = document.getElementById('jgs-cal-grid');
        if (!headerLabel || !weekdaysEl || !gridEl || !activeDateTarget) return;

        if (activeDateMode === 'month') {
            headerLabel.textContent = String(calViewYear);
            weekdaysEl.style.display = 'none';
            gridEl.className = 'jgs-cal-grid is-month-grid';
            const currentVal = String(activeDateTarget.value || '').trim();
            const nowYm = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
            gridEl.innerHTML = MONTHS_SHORT_ID.map((mName, mIdx) => {
                const ym = `${calViewYear}-${String(mIdx + 1).padStart(2, '0')}`;
                const isSelected = currentVal === ym;
                const isToday = nowYm === ym;
                return `<button type="button" class="jgs-cal-month-btn ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}" data-pick-ym="${ym}">${mName}</button>`;
            }).join('');
            return;
        }

        headerLabel.textContent = `${MONTHS_ID[calViewMonth]} ${calViewYear}`;
        weekdaysEl.style.display = 'grid';
        weekdaysEl.innerHTML = WEEKDAYS_ID.map(w => `<span>${w}</span>`).join('');
        gridEl.className = 'jgs-cal-grid is-day-grid';

        const firstDay = new Date(calViewYear, calViewMonth, 1).getDay(); // 0=Sun..6=Sat
        const leadingBlanks = (firstDay + 6) % 7; // Monday-first
        const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
        const selectedVal = String(activeDateTarget.value || '').trim();
        const todayStr = todayIsoLocal();

        let cells = '';
        for (let i = 0; i < leadingBlanks; i++) {
            cells += '<span class="jgs-cal-cell is-empty" aria-hidden="true"></span>';
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const iso = `${calViewYear}-${String(calViewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isSelected = iso === selectedVal;
            const isToday = iso === todayStr;
            cells += `<button type="button" class="jgs-cal-cell ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}" data-pick-date="${iso}">${day}</button>`;
        }
        gridEl.innerHTML = cells;
    }

    function stepCalPeriod(delta) {
        if (activeDateMode === 'month') {
            calViewYear += delta;
        } else {
            calViewMonth += delta;
            if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; }
            else if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; }
        }
        renderDateSheetBody();
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    }

    function applyPickedDateOrMonth(val) {
        if (!activeDateTarget) return;
        const target = activeDateTarget;
        target.value = val;
        syncDateOrTimeTrigger(target);
        closeDateOrMonth();
        dispatchChange(target);
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.selection();
    }

    function closeDateOrMonth() {
        const overlay = document.getElementById('jgs-date-overlay');
        const sheet = document.getElementById('jgs-date-sheet');
        if (overlay) overlay.classList.remove('active');
        if (sheet) {
            sheet.classList.remove('active');
            sheet.setAttribute('aria-hidden', 'true');
        }
        activeDateTarget = null;
    }

    // ---- Custom Time Sheet ----
    function openTime(el) {
        if (!el || !isDomSupported()) return;
        if (typeof JagaSakuNumpad !== 'undefined') JagaSakuNumpad.close(true);
        activeTimeTarget = el;

        const raw = String(el.value || '08:00').trim();
        const m = /^(\d{1,2}):(\d{2})$/.exec(raw);
        timeSelHour = m ? Math.min(23, Math.max(0, Number(m[1]))) : 8;
        timeSelMinute = m ? Math.min(59, Math.max(0, Number(m[2]))) : 0;

        const overlay = document.getElementById('jgs-time-overlay');
        const sheet = document.getElementById('jgs-time-sheet');
        const titleEl = document.getElementById('jgs-time-title');
        if (!overlay || !sheet) return;

        if (titleEl) titleEl.textContent = resolveLabel(el, 'Pilih Jam');
        renderTimeSheetBody();
        overlay.classList.add('active');
        sheet.classList.add('active');
        sheet.setAttribute('aria-hidden', 'false');
        if (typeof scheduleLightHaptic === 'function') scheduleLightHaptic();
    }

    function renderTimeSheetBody() {
        const displayEl = document.getElementById('jgs-time-display');
        const hoursEl = document.getElementById('jgs-time-hours');
        const minsEl = document.getElementById('jgs-time-minutes');
        const hh = String(timeSelHour).padStart(2, '0');
        const mm = String(timeSelMinute).padStart(2, '0');
        if (displayEl) displayEl.textContent = `${hh}:${mm}`;

        if (hoursEl) {
            let hHtml = '';
            for (let h = 0; h < 24; h++) {
                hHtml += `<button type="button" class="jgs-time-cell ${h === timeSelHour ? 'is-selected' : ''}" data-pick-hour="${h}">${String(h).padStart(2, '0')}</button>`;
            }
            hoursEl.innerHTML = hHtml;
        }
        if (minsEl) {
            let mHtml = '';
            for (let m = 0; m < 60; m += 5) {
                mHtml += `<button type="button" class="jgs-time-cell ${m === timeSelMinute ? 'is-selected' : ''}" data-pick-minute="${m}">${String(m).padStart(2, '0')}</button>`;
            }
            minsEl.innerHTML = mHtml;
        }
    }

    function applyPickedTime(customVal = null) {
        if (!activeTimeTarget) return;
        const target = activeTimeTarget;
        const val = customVal || `${String(timeSelHour).padStart(2, '0')}:${String(timeSelMinute).padStart(2, '0')}`;
        target.value = val;
        syncDateOrTimeTrigger(target);
        closeTime();
        dispatchChange(target);
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.selection();
    }

    function closeTime() {
        const overlay = document.getElementById('jgs-time-overlay');
        const sheet = document.getElementById('jgs-time-sheet');
        if (overlay) overlay.classList.remove('active');
        if (sheet) {
            sheet.classList.remove('active');
            sheet.setAttribute('aria-hidden', 'true');
        }
        activeTimeTarget = null;
    }

    function syncAllIn(container = null) {
        if (!isDomSupported()) return;
        const root = container || document;
        if (!root.querySelectorAll) return;
        root.querySelectorAll('select').forEach(sel => {
            if (!enhancedMap.has(sel)) enhanceSelect(sel);
            else syncSelectTrigger(sel);
        });
        root.querySelectorAll('input[type="date"], input[type="month"], input[type="time"]').forEach(inp => {
            if (!enhancedMap.has(inp)) enhanceDateOrTimeInput(inp);
            else syncDateOrTimeTrigger(inp);
        });
    }

    function sync(target) {
        const el = typeof target === 'string' ? document.getElementById(target) : target;
        if (!el) return;
        const info = enhancedMap.get(el);
        if (!info) return;
        if (info.kind === 'select') syncSelectTrigger(el);
        else syncDateOrTimeTrigger(el);
    }

    function hasClass(el, cls) {
        return Boolean(el && el.classList && typeof el.classList.contains === 'function' && el.classList.contains(cls));
    }

    function closeAnyActive() {
        let closed = false;
        if (hasClass(document.getElementById('jgs-select-sheet'), 'active')) {
            closeSelect();
            closed = true;
        }
        if (hasClass(document.getElementById('jgs-date-sheet'), 'active')) {
            closeDateOrMonth();
            closed = true;
        }
        if (hasClass(document.getElementById('jgs-time-sheet'), 'active')) {
            closeTime();
            closed = true;
        }
        return closed;
    }

    function bindSheetEvents() {
        const selOverlay = document.getElementById('jgs-select-overlay');
        const selClose = document.getElementById('jgs-select-close');
        const selSearch = document.getElementById('jgs-select-search');
        const selList = document.getElementById('jgs-select-list');
        if (selOverlay) selOverlay.addEventListener('click', closeSelect);
        if (selClose) selClose.addEventListener('click', closeSelect);
        if (selSearch) selSearch.addEventListener('input', (e) => renderSelectOptions(e.target.value));
        if (selList) {
            selList.addEventListener('click', (e) => {
                const btn = e.target?.closest ? e.target.closest('.jgs-select-opt') : null;
                if (!btn || btn.disabled) return;
                pickSelectOption(btn.getAttribute('data-opt-value') || '', Number(btn.getAttribute('data-opt-index')));
            });
        }

        const dateOverlay = document.getElementById('jgs-date-overlay');
        const dateClose = document.getElementById('jgs-date-close');
        const calPrev = document.getElementById('jgs-cal-prev');
        const calNext = document.getElementById('jgs-cal-next');
        const calGrid = document.getElementById('jgs-cal-grid');
        const quickRow = document.getElementById('jgs-date-quick-row');
        const clearBtn = document.getElementById('jgs-date-clear-btn');
        if (dateOverlay) dateOverlay.addEventListener('click', closeDateOrMonth);
        if (dateClose) dateClose.addEventListener('click', closeDateOrMonth);
        if (calPrev) calPrev.addEventListener('click', () => stepCalPeriod(-1));
        if (calNext) calNext.addEventListener('click', () => stepCalPeriod(1));
        if (calGrid) {
            calGrid.addEventListener('click', (e) => {
                const dayBtn = e.target?.closest ? e.target.closest('[data-pick-date]') : null;
                if (dayBtn) {
                    applyPickedDateOrMonth(dayBtn.getAttribute('data-pick-date'));
                    return;
                }
                const monthBtn = e.target?.closest ? e.target.closest('[data-pick-ym]') : null;
                if (monthBtn) {
                    applyPickedDateOrMonth(monthBtn.getAttribute('data-pick-ym'));
                }
            });
        }
        if (quickRow) {
            quickRow.addEventListener('click', (e) => {
                const btn = e.target?.closest ? e.target.closest('[data-date-preset]') : null;
                if (!btn) return;
                const p = btn.getAttribute('data-date-preset');
                const today = todayIsoLocal();
                if (p === 'today') applyPickedDateOrMonth(today);
                else if (p === 'yesterday') applyPickedDateOrMonth(shiftIsoDays(today, -1));
                else if (p === 'tomorrow') applyPickedDateOrMonth(shiftIsoDays(today, 1));
            });
        }
        if (clearBtn) {
            clearBtn.addEventListener('click', () => applyPickedDateOrMonth(''));
        }

        const timeOverlay = document.getElementById('jgs-time-overlay');
        const timeClose = document.getElementById('jgs-time-close');
        const timeSheet = document.getElementById('jgs-time-sheet');
        const timeApply = document.getElementById('jgs-time-apply-btn');
        if (timeOverlay) timeOverlay.addEventListener('click', closeTime);
        if (timeClose) timeClose.addEventListener('click', closeTime);
        if (timeApply) timeApply.addEventListener('click', () => applyPickedTime());
        if (timeSheet) {
            timeSheet.addEventListener('click', (e) => {
                const presetBtn = e.target?.closest ? e.target.closest('[data-time-preset]') : null;
                if (presetBtn) {
                    applyPickedTime(presetBtn.getAttribute('data-time-preset'));
                    return;
                }
                const hBtn = e.target?.closest ? e.target.closest('[data-pick-hour]') : null;
                if (hBtn) {
                    timeSelHour = Number(hBtn.getAttribute('data-pick-hour'));
                    renderTimeSheetBody();
                    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
                    return;
                }
                const mBtn = e.target?.closest ? e.target.closest('[data-pick-minute]') : null;
                if (mBtn) {
                    timeSelMinute = Number(mBtn.getAttribute('data-pick-minute'));
                    renderTimeSheetBody();
                    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
                }
            });
        }

        document.addEventListener('click', (e) => {
            const lbl = e.target?.closest ? e.target.closest('label[for]') : null;
            if (!lbl) return;
            const targetId = lbl.getAttribute('for');
            if (!targetId) return;
            const ctrl = document.getElementById(targetId);
            const info = ctrl ? enhancedMap.get(ctrl) : null;
            if (!info) return;
            e.preventDefault();
            info.trigger.click();
        });

        document.addEventListener('reset', (e) => {
            const form = e.target;
            if (!form) return;
            const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
            raf(() => syncAllIn(form));
        }, true);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (closeAnyActive()) {
                    e.stopPropagation();
                }
            }
        }, true);
    }

    function init() {
        if (!isDomSupported() || isInitialized) return;
        isInitialized = true;
        syncAllIn(document);
        bindSheetEvents();
    }

    return {
        init,
        sync,
        syncAll: () => syncAllIn(document),
        syncAllIn,
        openSelect,
        closeSelect,
        openDateOrMonth,
        closeDateOrMonth,
        openTime,
        closeTime,
        closeAnyActive,
        isEnhanced: (el) => enhancedMap.has(el)
    };
})();
window.JagaSakuPickers = JagaSakuPickers;
