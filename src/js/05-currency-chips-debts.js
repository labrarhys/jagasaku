// --- Currency Converter — Premium Edition ---

// ---- Currency metadata: code -> { cc: ISO2 country code, name } ----
const CURRENCY_META = {
    AED: { cc: 'ae', name: 'Dirham Emirat' },
    AFN: { cc: 'af', name: 'Afghani' },
    ALL: { cc: 'al', name: 'Lek Albania' },
    AMD: { cc: 'am', name: 'Dram Armenia' },
    ANG: { cc: 'an', name: 'Guilder Antilles' },
    AOA: { cc: 'ao', name: 'Kwanza Angola' },
    ARS: { cc: 'ar', name: 'Peso Argentina' },
    AUD: { cc: 'au', name: 'Dollar Australia' },
    AWG: { cc: 'aw', name: 'Florin Aruba' },
    AZN: { cc: 'az', name: 'Manat Azerbaijan' },
    BAM: { cc: 'ba', name: 'Mark Bosnia' },
    BBD: { cc: 'bb', name: 'Dollar Barbados' },
    BDT: { cc: 'bd', name: 'Taka Bangladesh' },
    BGN: { cc: 'bg', name: 'Lev Bulgaria' },
    BHD: { cc: 'bh', name: 'Dinar Bahrain' },
    BMD: { cc: 'bm', name: 'Dollar Bermuda' },
    BND: { cc: 'bn', name: 'Dollar Brunei' },
    BOB: { cc: 'bo', name: 'Boliviano Bolivia' },
    BRL: { cc: 'br', name: 'Real Brazil' },
    BSD: { cc: 'bs', name: 'Dollar Bahama' },
    BTN: { cc: 'bt', name: 'Ngultrum Bhutan' },
    BWP: { cc: 'bw', name: 'Pula Botswana' },
    BYN: { cc: 'by', name: 'Rubel Belarus' },
    BZD: { cc: 'bz', name: 'Dollar Belize' },
    CAD: { cc: 'ca', name: 'Dollar Kanada' },
    CHF: { cc: 'ch', name: 'Franc Swiss' },
    CLP: { cc: 'cl', name: 'Peso Chile' },
    CNY: { cc: 'cn', name: 'Yuan China' },
    COP: { cc: 'co', name: 'Peso Kolombia' },
    CRC: { cc: 'cr', name: 'Colon Kosta Rika' },
    CUP: { cc: 'cu', name: 'Peso Kuba' },
    CVE: { cc: 'cv', name: 'Escudo Tanjung Verde' },
    CZK: { cc: 'cz', name: 'Koruna Ceko' },
    DJF: { cc: 'dj', name: 'Franc Djibouti' },
    DKK: { cc: 'dk', name: 'Krone Denmark' },
    DOP: { cc: 'do', name: 'Peso Dominika' },
    DZD: { cc: 'dz', name: 'Dinar Aljazair' },
    EGP: { cc: 'eg', name: 'Pound Mesir' },
    ERN: { cc: 'er', name: 'Nakfa Eritrea' },
    ETB: { cc: 'et', name: 'Birr Ethiopia' },
    EUR: { cc: 'eu', name: 'Euro' },
    FJD: { cc: 'fj', name: 'Dollar Fiji' },
    FKP: { cc: 'fk', name: 'Pound Falkland' },
    GBP: { cc: 'gb', name: 'Pound Sterling' },
    GEL: { cc: 'ge', name: 'Lari Georgia' },
    GHS: { cc: 'gh', name: 'Cedi Ghana' },
    GIP: { cc: 'gi', name: 'Pound Gibraltar' },
    GMD: { cc: 'gm', name: 'Dalasi Gambia' },
    GTQ: { cc: 'gt', name: 'Quetzal Guatemala' },
    GYD: { cc: 'gy', name: 'Dollar Guyana' },
    HKD: { cc: 'hk', name: 'Dollar HK' },
    HNL: { cc: 'hn', name: 'Lempira Honduras' },
    HRK: { cc: 'hr', name: 'Kuna Kroasia' },
    HTG: { cc: 'ht', name: 'Gourde Haiti' },
    HUF: { cc: 'hu', name: 'Forint Hungaria' },
    IDR: { cc: 'id', name: 'Rupiah' },
    ILS: { cc: 'il', name: 'Shekel Israel' },
    INR: { cc: 'in', name: 'Rupee India' },
    IQD: { cc: 'iq', name: 'Dinar Irak' },
    IRR: { cc: 'ir', name: 'Rial Iran' },
    ISK: { cc: 'is', name: 'Krona Islandia' },
    JMD: { cc: 'jm', name: 'Dollar Jamaika' },
    JOD: { cc: 'jo', name: 'Dinar Yordania' },
    JPY: { cc: 'jp', name: 'Yen Jepang' },
    KES: { cc: 'ke', name: 'Shilling Kenya' },
    KGS: { cc: 'kg', name: 'Som Kirgistan' },
    KHR: { cc: 'kh', name: 'Riel Kamboja' },
    KRW: { cc: 'kr', name: 'Won Korea' },
    KWD: { cc: 'kw', name: 'Dinar Kuwait' },
    KYD: { cc: 'ky', name: 'Dollar Cayman' },
    KZT: { cc: 'kz', name: 'Tenge Kazakhstan' },
    LAK: { cc: 'la', name: 'Kip Laos' },
    LBP: { cc: 'lb', name: 'Pound Lebanon' },
    LKR: { cc: 'lk', name: 'Rupee Sri Lanka' },
    LRD: { cc: 'lr', name: 'Dollar Liberia' },
    LSL: { cc: 'ls', name: 'Loti Lesotho' },
    LYD: { cc: 'ly', name: 'Dinar Libya' },
    MAD: { cc: 'ma', name: 'Dirham Maroko' },
    MDL: { cc: 'md', name: 'Leu Moldova' },
    MKD: { cc: 'mk', name: 'Denar Makedonia' },
    MMK: { cc: 'mm', name: 'Kyat Myanmar' },
    MNT: { cc: 'mn', name: 'Tugrik Mongolia' },
    MOP: { cc: 'mo', name: 'Pataca Makau' },
    MRU: { cc: 'mr', name: 'Ouguiya Mauritania' },
    MUR: { cc: 'mu', name: 'Rupee Mauritius' },
    MVR: { cc: 'mv', name: 'Rufiyaa Maladewa' },
    MWK: { cc: 'mw', name: 'Kwacha Malawi' },
    MXN: { cc: 'mx', name: 'Peso Meksiko' },
    MYR: { cc: 'my', name: 'Ringgit Malaysia' },
    MZN: { cc: 'mz', name: 'Metical Mozambik' },
    NAD: { cc: 'na', name: 'Dollar Namibia' },
    NGN: { cc: 'ng', name: 'Naira Nigeria' },
    NIO: { cc: 'ni', name: 'Cordoba Nikaragua' },
    NOK: { cc: 'no', name: 'Krone Norwegia' },
    NPR: { cc: 'np', name: 'Rupee Nepal' },
    NZD: { cc: 'nz', name: 'Dollar NZ' },
    OMR: { cc: 'om', name: 'Rial Oman' },
    PAB: { cc: 'pa', name: 'Balboa Panama' },
    PEN: { cc: 'pe', name: 'Sol Peru' },
    PGK: { cc: 'pg', name: 'Kina PNG' },
    PHP: { cc: 'ph', name: 'Peso Filipina' },
    PKR: { cc: 'pk', name: 'Rupee Pakistan' },
    PLN: { cc: 'pl', name: 'Zloty Polandia' },
    PYG: { cc: 'py', name: 'Guarani Paraguay' },
    QAR: { cc: 'qa', name: 'Riyal Qatar' },
    RON: { cc: 'ro', name: 'Leu Rumania' },
    RSD: { cc: 'rs', name: 'Dinar Serbia' },
    RUB: { cc: 'ru', name: 'Rubel Rusia' },
    RWF: { cc: 'rw', name: 'Franc Rwanda' },
    SAR: { cc: 'sa', name: 'Riyal Saudi' },
    SCR: { cc: 'sc', name: 'Rupee Seychelles' },
    SDG: { cc: 'sd', name: 'Pound Sudan' },
    SEK: { cc: 'se', name: 'Krona Swedia' },
    SGD: { cc: 'sg', name: 'Dollar Singapura' },
    SOS: { cc: 'so', name: 'Shilling Somalia' },
    SRD: { cc: 'sr', name: 'Dollar Suriname' },
    STN: { cc: 'st', name: 'Dobra Sao Tome' },
    SYP: { cc: 'sy', name: 'Pound Suriah' },
    SZL: { cc: 'sz', name: 'Lilangeni Eswatini' },
    THB: { cc: 'th', name: 'Baht Thailand' },
    TJS: { cc: 'tj', name: 'Somoni Tajikistan' },
    TMT: { cc: 'tm', name: 'Manat Turkmenistan' },
    TND: { cc: 'tn', name: 'Dinar Tunisia' },
    TOP: { cc: 'to', name: 'Paanga Tonga' },
    TRY: { cc: 'tr', name: 'Lira Turki' },
    TTD: { cc: 'tt', name: 'Dollar Trinidad' },
    TWD: { cc: 'tw', name: 'Dollar Taiwan' },
    TZS: { cc: 'tz', name: 'Shilling Tanzania' },
    UAH: { cc: 'ua', name: 'Hryvnia Ukraina' },
    UGX: { cc: 'ug', name: 'Shilling Uganda' },
    USD: { cc: 'us', name: 'Dollar AS' },
    UYU: { cc: 'uy', name: 'Peso Uruguay' },
    UZS: { cc: 'uz', name: 'Som Uzbekistan' },
    VES: { cc: 've', name: 'Bolivar Venezuela' },
    VND: { cc: 'vn', name: 'Dong Vietnam' },
    VUV: { cc: 'vu', name: 'Vatu Vanuatu' },
    WST: { cc: 'ws', name: 'Tala Samoa' },
    XAF: { cc: 'cm', name: 'Franc CFA Afrika' },
    XCD: { cc: 'ag', name: 'Dollar Karibia' },
    XOF: { cc: 'sn', name: 'Franc CFA Barat' },
    YER: { cc: 'ye', name: 'Rial Yaman' },
    ZAR: { cc: 'za', name: 'Rand Afrika Selatan' },
    ZMW: { cc: 'zm', name: 'Kwacha Zambia' },
    ZWL: { cc: 'zw', name: 'Dollar Zimbabwe' },
};

const POPULAR_CURRENCIES = ['USD', 'EUR', 'JPY', 'GBP', 'SGD', 'MYR', 'CNY', 'AUD', 'SAR', 'KRW'];
const FLAG_CDN = 'https://flagcdn.com';

// Built-in offline baseline rates relative to 1 USD (high precision across all major currencies)
const OFFLINE_BASELINE_RATES_FROM_USD = {
    USD: 1,
    IDR: 16250,
    EUR: 0.923,
    SGD: 1.343,
    JPY: 153.3,
    GBP: 0.789,
    AUD: 1.54,
    CNY: 7.22,
    MYR: 4.45,
    SAR: 3.75,
    KRW: 1389,
    THB: 34.2,
    HKD: 7.77,
    TWD: 32.18,
    CHF: 0.883,
    CAD: 1.39,
    NZD: 1.68,
    INR: 84.6,
    PHP: 58.0,
    VND: 25390
};

function getCurrencyCC(code) { return (CURRENCY_META[code] || {}).cc || ''; }
function getCurrencyName(code) { return (CURRENCY_META[code] || {}).name || code; }

// Returns an <img> tag when online or crisp badge offline (zero broken images offline)
function getCurrencyFlagImg(code, cls = 'conv-flag-img') {
    const cc = getCurrencyCC(code);
    const isOffline = (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (!cc || isOffline) return `<span class="conv-flag-fallback">${code.slice(0, 2)}</span>`;
    return `<img class="${cls}" src="${FLAG_CDN}/32x24/${cc}.png" alt="${code}" loading="lazy" onerror="this.outerHTML='<span class=conv-flag-fallback>${code.slice(0, 2)}</span>'">`;
}

function formatRatesTimestamp(tsMs) {
    const d = new Date(Number(tsMs) || Date.now());
    if (isNaN(d.getTime())) return 'Tersimpan';
    const datePart = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    const timePart = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    return `${datePart}, ${timePart}`;
}

let currencyRates = JSON.parse(localStorage.getItem('cashflow_currency_rates')) || null;
let currencyLastUpdated = localStorage.getItem('cashflow_currency_updated') || '';
let convPickerTarget = 'from'; // 'from' or 'to'
let convPickerAllItems = []; // for search

// ---- Set status bar state ----
function setConverterStatus(state, text) {
    const dot = document.getElementById('conv-status-dot');
    const statusText = document.getElementById('converter-status');
    const refreshBtn = document.getElementById('refresh-rates-btn');
    const icon = document.getElementById('conv-refresh-icon');
    if (!dot || !statusText) return;
    dot.className = 'conv-status-dot ' + state;
    statusText.textContent = text;
    if (refreshBtn && icon) {
        if (state === 'loading') { refreshBtn.classList.add('spinning'); }
        else { refreshBtn.classList.remove('spinning'); }
    }
}

// ---- Update all "from" currency button UI ----
function updateFromUI(code) {
    const flagImg = getCurrencyFlagImg(code);
    const name = getCurrencyName(code);
    const el = (id) => document.getElementById(id);
    if (el('conv-from-flag')) el('conv-from-flag').innerHTML = flagImg;
    if (el('conv-from-code')) el('conv-from-code').textContent = code;
    if (el('conv-from-name')) el('conv-from-name').textContent = name;
    if (el('conv-from-flag-badge')) el('conv-from-flag-badge').innerHTML = flagImg;
    if (el('conv-from-code-badge')) el('conv-from-code-badge').textContent = code;
    if (el('converter-from')) el('converter-from').value = code;
}

function updateToUI(code) {
    const flagImg = getCurrencyFlagImg(code);
    const name = getCurrencyName(code);
    const el = (id) => document.getElementById(id);
    if (el('conv-to-flag')) el('conv-to-flag').innerHTML = flagImg;
    if (el('conv-to-code')) el('conv-to-code').textContent = code;
    if (el('conv-to-name')) el('conv-to-name').textContent = name;
    if (el('converter-to')) el('converter-to').value = code;
}

// ---- Populate native hidden selects & custom UIs ----
function populateCurrencySelects(rates, fromSelect, toSelect) {
    const currentFrom = fromSelect.value || 'USD';
    const currentTo = toSelect.value || 'IDR';
    const currencies = Object.keys(rates).sort();

    let opts = '';
    currencies.forEach(c => { opts += `<option value="${c}">${c}</option>`; });
    fromSelect.innerHTML = opts;
    toSelect.innerHTML = opts;

    const resolvedFrom = rates[currentFrom] ? currentFrom : (rates['USD'] ? 'USD' : 'IDR');
    const resolvedTo = rates[currentTo] ? currentTo : (rates['IDR'] ? 'IDR' : 'USD');
    fromSelect.value = resolvedFrom;
    toSelect.value = resolvedTo;

    updateFromUI(resolvedFrom);
    updateToUI(resolvedTo);
    renderPopularRates();
}

// ---- Main fetch function ----
function isLegacyLowPrecisionIdrRates(rates) {
    return !!(rates && Number(rates.IDR) === 1 && Number(rates.USD) > 0 && Number(rates.USD) < 0.001);
}

async function fetchUsdRatesFromProviders() {
    const endpoints = [
        'https://open.er-api.com/v6/latest/USD',
        'https://api.exchangerate-api.com/v4/latest/USD'
    ];
    let lastErr = null;
    for (const url of endpoints) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const data = await response.json();
            if (data && data.rates && data.rates.IDR) {
                return data.rates;
            }
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr || new Error('Rates unavailable');
}

window.fetchCurrencyRates = async function (forceRefresh = false) {
    const fromSelect = document.getElementById('converter-from');
    const toSelect = document.getElementById('converter-to');
    const now = new Date().getTime();
    const lastUpdate = parseInt(currencyLastUpdated) || 0;
    const savedBase = localStorage.getItem('cashflow_currency_base') || '';
    const isImpreciseLegacy = isLegacyLowPrecisionIdrRates(currencyRates) || (currencyRates && savedBase !== 'USD');
    const isOnline = (typeof navigator === 'undefined' || navigator.onLine !== false);
    const isCacheValid = currencyRates && (now - lastUpdate < 24 * 60 * 60 * 1000) && (!isImpreciseLegacy || !isOnline);

    if (isCacheValid && !forceRefresh) {
        populateCurrencySelects(currencyRates, fromSelect, toSelect);
        window.calculateCurrency();
        setConverterStatus('online', `Cache valid · Diperbarui ${formatRatesTimestamp(lastUpdate)}`);
        return;
    }

    setConverterStatus('loading', 'Mengambil kurs terbaru...');
    try {
        currencyRates = await fetchUsdRatesFromProviders();
        currencyLastUpdated = now.toString();
        localStorage.setItem('cashflow_currency_rates', JSON.stringify(currencyRates));
        localStorage.setItem('cashflow_currency_updated', currencyLastUpdated);
        localStorage.setItem('cashflow_currency_base', 'USD');
        populateCurrencySelects(currencyRates, fromSelect, toSelect);
        window.calculateCurrency();
        setConverterStatus('online', `Kurs live · Diperbarui ${formatRatesTimestamp(now)}`);
    } catch (err) {
        console.warn('Currency fetch offline/unavailable, using fallback:', err);
        if (currencyRates) {
            populateCurrencySelects(currencyRates, fromSelect, toSelect);
            window.calculateCurrency();
            const labelTs = lastUpdate ? formatRatesTimestamp(lastUpdate) : 'data tersimpan';
            setConverterStatus('offline', `Mode Offline · Kurs terakhir (${labelTs})`);
        } else {
            currencyRates = { ...OFFLINE_BASELINE_RATES_FROM_USD };
            populateCurrencySelects(currencyRates, fromSelect, toSelect);
            window.calculateCurrency();
            setConverterStatus('offline', 'Mode Offline · Kurs referensi lokal (belum sinkron live)');
        }
    }
};

// ---- Calculate & display result ----
function syncConverterPresetPills(amountNum) {
    document.querySelectorAll('.conv-preset-btn').forEach(btn => {
        btn.classList.toggle('active', parseFloat(btn.textContent) === amountNum);
    });
}

window.setConverterPresetAmount = function (val) {
    const input = document.getElementById('converter-amount');
    if (input) {
        input.value = val;
        syncConverterPresetPills(Number(val));
        window.calculateCurrency();
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    }
};

window.calculateCurrency = function () {
    if (!currencyRates) return;
    const amountEl = document.getElementById('converter-amount');
    const fromEl = document.getElementById('converter-from');
    const toEl = document.getElementById('converter-to');
    const resultEl = document.getElementById('converter-result');
    const rateEl = document.getElementById('conv-rate-label');
    if (!amountEl || !fromEl || !toEl || !resultEl || !rateEl) return;

    const amount = parseFloat(amountEl.value) || 0;
    syncConverterPresetPills(amount);
    const from = fromEl.value;
    const to = toEl.value;
    if (!currencyRates[from] || !currencyRates[to]) return;

    const amountInBase = amount / currencyRates[from];
    const converted = amountInBase * currencyRates[to];
    try {
        if (to === 'IDR') {
            resultEl.textContent = 'Rp ' + Math.round(converted).toLocaleString('id-ID');
        } else {
            resultEl.textContent = new Intl.NumberFormat('en-US', {
                style: 'currency', currency: to, maximumFractionDigits: (converted >= 100 ? 2 : 4)
            }).format(converted);
        }
    } catch (e) {
        resultEl.textContent = converted.toFixed(2) + ' ' + to;
    }

    // Show 1 unit rate
    const rate1 = currencyRates[to] / currencyRates[from];
    rateEl.textContent = `1 ${from} = ${rate1 >= 1 ? rate1.toLocaleString('id-ID', { maximumFractionDigits: 4 }) : rate1.toPrecision(4)} ${to}`;

    // Estimasi Harga Jual ke Bank (< Kurs Tengah) vs Harga Beli dari Bank (> Kurs Tengah)
    const buyEl = document.getElementById('spread-buy-val');
    const sellEl = document.getElementById('spread-sell-val');
    const buyLbl = document.getElementById('spread-buy-label');
    const sellLbl = document.getElementById('spread-sell-label');
    const buySub = document.getElementById('spread-buy-sub');
    const sellSub = document.getElementById('spread-sell-sub');
    if (buyEl && sellEl) {
        const formatMoneyUnit = (val, code) => {
            if (code === 'IDR') return 'Rp ' + Math.round(val).toLocaleString('id-ID');
            try {
                return new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: code,
                    maximumFractionDigits: (val >= 100 ? 2 : 4)
                }).format(val);
            } catch (err) {
                return val.toFixed(2) + ' ' + code;
            }
        };

        if (from === to) {
            if (buyLbl) buyLbl.textContent = 'Jual ke Bank';
            if (sellLbl) sellLbl.textContent = 'Beli dari Bank';
            buyEl.textContent = formatMoneyUnit(converted, to);
            sellEl.textContent = formatMoneyUnit(converted, to);
            if (buySub) buySub.textContent = 'Mata uang sama (0%)';
            if (sellSub) sellSub.textContent = 'Mata uang sama (0%)';
        } else if (from === 'IDR' && to !== 'IDR') {
            // Pengguna memegang IDR dan mengonversi ke valas (to):
            // Tampilkan kurs 1 unit valas dalam IDR agar Jual ke Bank selalu < Beli dari Bank
            const unitRateInIdr = currencyRates['IDR'] / currencyRates[to];
            const sellToBankUnit = unitRateInIdr * 0.985;
            const buyFromBankUnit = unitRateInIdr * 1.015;
            const netForeignBought = converted / 1.015;
            if (buyLbl) buyLbl.textContent = `Jual 1 ${to} ke Bank`;
            if (sellLbl) sellLbl.textContent = `Beli 1 ${to} dari Bank`;
            buyEl.textContent = formatMoneyUnit(sellToBankUnit, 'IDR');
            sellEl.textContent = formatMoneyUnit(buyFromBankUnit, 'IDR');
            if (buySub) buySub.textContent = 'Kurs beli bank (-1.5%)';
            if (sellSub) sellSub.textContent = amount > 0 ? `Dapat ≈ ${formatMoneyUnit(netForeignBought, to)}` : 'Kurs jual bank (+1.5%)';
        } else {
            // Valas -> IDR atau Valas -> Valas:
            // Jual ke bank = penerima dapat lebih rendah (-1.5%); Beli dari bank = pembeli bayar lebih tinggi (+1.5%)
            const sellToBankVal = converted * 0.985;
            const buyFromBankVal = converted * 1.015;
            if (buyLbl) buyLbl.textContent = 'Jual ke Bank';
            if (sellLbl) sellLbl.textContent = 'Beli dari Bank';
            buyEl.textContent = formatMoneyUnit(sellToBankVal, to);
            sellEl.textContent = formatMoneyUnit(buyFromBankVal, to);
            if (buySub) buySub.textContent = 'Anda terima lebih rendah (-1.5%)';
            if (sellSub) sellSub.textContent = 'Harga beli dari bank (+1.5%)';
        }
    }
};

window.copyConverterResult = async function () {
    const resultEl = document.getElementById('converter-result');
    const rateEl = document.getElementById('conv-rate-label');
    const textVal = (resultEl?.textContent || '').trim();
    if (!textVal || textVal === '—') return;
    const payload = rateEl?.textContent ? `${textVal} (${rateEl.textContent})` : textVal;
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(payload);
        }
        if (typeof showToast === 'function') showToast(`Disalin: ${textVal}`, 'success');
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    } catch (e) {
        if (typeof showToast === 'function') showToast(payload, 'info');
    }
};

// Triggered when hidden native select changes (unused, but kept as safety)
window.onNativeSelectChange = function (which) {
    if (which === 'from') updateFromUI(document.getElementById('converter-from').value);
    else updateToUI(document.getElementById('converter-to').value);
    window.calculateCurrency();
};

// ---- Swap currencies ----
window.swapCurrencies = function () {
    const fromSelect = document.getElementById('converter-from');
    const toSelect = document.getElementById('converter-to');
    const fromCol = document.querySelector('.conv-currency-col:first-child');
    const toCol = document.querySelector('.conv-currency-col:last-child');

    const temp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = temp;

    updateFromUI(fromSelect.value);
    updateToUI(toSelect.value);

    // Animate
    if (fromCol && toCol) {
        fromCol.classList.remove('anim-from', 'anim-to');
        toCol.classList.remove('anim-from', 'anim-to');
        void fromCol.offsetWidth;
        fromCol.classList.add('anim-from');
        toCol.classList.add('anim-to');
        fromCol.addEventListener('animationend', () => fromCol.classList.remove('anim-from'), { once: true });
        toCol.addEventListener('animationend', () => toCol.classList.remove('anim-to'), { once: true });
    }
    window.calculateCurrency();
};

// ---- Popular rates strip ----
function renderPopularRates() {
    if (!currencyRates) return;
    const grid = document.getElementById('conv-popular-grid');
    const baseEl = document.getElementById('conv-popular-base');
    if (!grid) return;

    const fromCode = document.getElementById('converter-from').value || 'IDR';
    if (baseEl) baseEl.textContent = `(vs ${fromCode})`;

    grid.innerHTML = POPULAR_CURRENCIES
        .filter(c => c !== fromCode && currencyRates[c])
        .slice(0, 8)
        .map(c => {
            const rate = currencyRates[c] / currencyRates[fromCode];
            const rateStr = rate >= 1
                ? rate.toLocaleString('en-US', { maximumFractionDigits: 4 })
                : rate.toPrecision(4);
            return `<div class="conv-popular-chip" onclick="selectPopularCurrency('${c}')">
                <div class="conv-popular-chip-flag">${getCurrencyFlagImg(c, 'conv-flag-img conv-flag-popular')}</div>
                <div class="conv-popular-chip-info">
                    <div class="conv-popular-chip-code">${c}</div>
                    <div class="conv-popular-chip-rate">1 ${fromCode} = ${rateStr}</div>
                </div>
            </div>`;
        }).join('');
}

window.selectPopularCurrency = function (code) {
    const toSelect = document.getElementById('converter-to');
    toSelect.value = code;
    updateToUI(code);
    window.calculateCurrency();
    renderPopularRates();
};

// ---- Currency picker modal ----
window.openCurrencyPicker = function (target) {
    convPickerTarget = target;
    const panel = document.getElementById('conv-picker-panel');
    const overlay = document.getElementById('conv-picker-overlay');
    const title = document.getElementById('conv-picker-title');
    const search = document.getElementById('conv-picker-search');
    if (!panel || !overlay) return;

    title.textContent = target === 'from' ? 'Pilih Mata Uang Asal' : 'Pilih Mata Uang Tujuan';
    if (search) search.value = '';
    renderPickerList('');
    overlay.classList.add('open');
    panel.classList.add('open');
    if (search) setTimeout(() => search.focus(), 350);
};

window.closeCurrencyPicker = function () {
    const panel = document.getElementById('conv-picker-panel');
    const overlay = document.getElementById('conv-picker-overlay');
    if (panel) panel.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
};

function renderPickerList(query) {
    const list = document.getElementById('conv-picker-list');
    if (!list) return;
    const activeCode = convPickerTarget === 'from'
        ? document.getElementById('converter-from').value
        : document.getElementById('converter-to').value;

    const q = query.toLowerCase();
    const codes = currencyRates ? Object.keys(currencyRates).sort() : Object.keys(CURRENCY_META).sort();

    const filtered = codes.filter(c => {
        const meta = CURRENCY_META[c] || {};
        return !q || c.toLowerCase().includes(q) || (meta.name || '').toLowerCase().includes(q);
    });

    list.innerHTML = filtered.map(c => {
        const flagImg = getCurrencyFlagImg(c, 'conv-flag-img conv-flag-picker');
        const name = getCurrencyName(c);
        const isActive = c === activeCode;
        return `<div class="conv-picker-item${isActive ? ' active' : ''}" onclick="selectPickerCurrency('${c}')">
            <div class="conv-picker-item-flag">${flagImg}</div>
            <div class="conv-picker-item-info">
                <div class="conv-picker-item-code">${c}</div>
                <div class="conv-picker-item-name">${name}</div>
            </div>
            ${isActive ? '<span class="material-symbols-outlined conv-picker-item-check">check_circle</span>' : ''}
        </div>`;
    }).join('');
}

window.filterCurrencyPicker = function (query) { renderPickerList(query); };

window.selectPickerCurrency = function (code) {
    const fromSelect = document.getElementById('converter-from');
    const toSelect = document.getElementById('converter-to');
    if (convPickerTarget === 'from') {
        fromSelect.value = code;
        updateFromUI(code);
    } else {
        toSelect.value = code;
        updateToUI(code);
    }
    window.calculateCurrency();
    renderPopularRates();
    window.closeCurrencyPicker();
};

// --- Category Chips Management (Elegant In-Context Add & Delete) ---
let categoryEditMode = {
    transaction: false,
    bills: false,
    assets: false
};

window.toggleCategoryEditMode = function (type) {
    categoryEditMode[type] = !categoryEditMode[type];
    const isEdit = categoryEditMode[type];

    const btnMap = {
        transaction: 'btn-manage-tx-chips',
        bills: 'btn-manage-bill-chips',
        assets: 'btn-manage-asset-chips'
    };
    const btn = document.getElementById(btnMap[type]);
    if (btn) {
        btn.classList.toggle('active', isEdit);
        const textSpan = btn.querySelector('.manage-text');
        if (textSpan) textSpan.textContent = isEdit ? 'Selesai' : 'Kelola';
    }

    if (type === 'transaction') {
        const isIncome = document.getElementById('type-income')?.checked;
        updateCategoryChips(isIncome ? 'income' : 'expense');
    } else {
        renderStaticChips();
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.confirmDeleteCategoryChip = async function (typeKey, catName) {
    const ok = await showAppConfirm({
        title: 'Hapus Pilihan Cepat',
        message: `Hapus opsi "${catName}" dari daftar pilihan cepat?`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (ok) {
        deleteCategoryChip(typeKey, catName);
    }
};

window.deleteCategoryChip = function (typeKey, catName) {
    if (state.settings && state.settings.chips && state.settings.chips[typeKey]) {
        state.settings.chips[typeKey] = state.settings.chips[typeKey].filter(c => c !== catName);
        saveSettings();
        showToast(`Opsi "${catName}" berhasil dihapus`, 'info');
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationSuccess();

        if (typeKey === 'income' || typeKey === 'expense') {
            updateCategoryChips(typeKey);
        } else {
            renderStaticChips();
        }
    }
};

function createChipButtonHTML(cat, typeKey, inputTargetId, isEditMode) {
    const escaped = escapeHTML(cat);
    const safeJsCat = escapeJsAttrArg(cat);
    const safeJsType = escapeJsAttrArg(typeKey);
    const safeJsTarget = escapeJsAttrArg(inputTargetId);
    if (isEditMode) {
        return `<button type="button" class="chip delete-mode" onclick="deleteCategoryChip('${safeJsType}', '${safeJsCat}')">
            ${escaped}
            <span class="chip-del-badge">✕</span>
        </button>`;
    }
    return `<button type="button" class="chip" 
        onclick="const _t=document.getElementById('${safeJsTarget}');if(_t){_t.value='${safeJsCat}';_t.dispatchEvent(new Event('input',{bubbles:true}));}"
        oncontextmenu="event.preventDefault(); confirmDeleteCategoryChip('${safeJsType}', '${safeJsCat}')"
        data-longpress="true"
        title="Klik untuk memilih · Tahan/Klik kanan untuk menghapus">${escaped}</button>`;
}

function updateCategoryChips(type) {
    const container = document.getElementById('category-chips');
    if (!container) return;

    const arr = (state.settings && state.settings.chips && state.settings.chips[type]) ? state.settings.chips[type] : [];
    const isEdit = !!categoryEditMode.transaction;
    const signature = `${type}:${isEdit ? '1' : '0'}:${arr.join('|')}`;
    if (container.dataset && container.dataset.renderedSig === signature && container.innerHTML) {
        return;
    }

    container.innerHTML = arr.map(cat => createChipButtonHTML(cat, type, 'category', isEdit)).join('');
    if (container.dataset) container.dataset.renderedSig = signature;
}
window.updateCategoryChips = updateCategoryChips;

// In-Context Category Adding via (+) Button (In-App Dialog JagaSaku)
window.promptAddCategory = async function (targetType) {
    let typeKey = 'expense';
    let promptTitle = 'Kategori Pengeluaran Baru';
    let promptMsg = 'Masukkan nama kategori pengeluaran baru untuk pilihan cepat.';
    let placeholder = 'Contoh: Kopi, Kesehatan, Bensin...';

    if (targetType === 'transaction') {
        const isIncome = document.getElementById('type-income')?.checked;
        typeKey = isIncome ? 'income' : 'expense';
        promptTitle = isIncome ? 'Kategori Pemasukan Baru' : 'Kategori Pengeluaran Baru';
        promptMsg = isIncome ? 'Masukkan nama sumber pemasukan baru.' : 'Masukkan nama kategori pengeluaran baru.';
        placeholder = isIncome ? 'Contoh: Freelance, Dividen, Komisi' : 'Contoh: Kopi, Kesehatan, Tagihan';
    } else if (targetType === 'bills') {
        typeKey = 'bills';
        promptTitle = 'Opsi Tagihan Baru';
        promptMsg = 'Tambahkan nama penyedia atau tagihan rutin baru.';
        placeholder = 'Contoh: Indihome, Cicilan Rumah, Pajak';
    } else if (targetType === 'assets') {
        typeKey = 'assets';
        promptTitle = 'Opsi Jenis Aset Baru';
        promptMsg = 'Tambahkan jenis instrumen aset atau investasi baru.';
        placeholder = 'Contoh: Obligasi Negara, Crypto, Tanah';
    }

    const val = await showAppPrompt({
        title: promptTitle,
        message: promptMsg,
        placeholder,
        confirmText: 'Tambahkan',
        icon: 'add_circle'
    });
    if (val && val.trim()) {
        const cleaned = val.trim();
        if (!state.settings) state.settings = {};
        if (!state.settings.chips) state.settings.chips = {};
        if (!state.settings.chips[typeKey]) state.settings.chips[typeKey] = [];

        if (!state.settings.chips[typeKey].includes(cleaned)) {
            state.settings.chips[typeKey].push(cleaned);
            saveSettings();
            showToast(`"${cleaned}" berhasil ditambahkan!`, 'success');
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
        }

        // Auto select/fill input value
        if (targetType === 'transaction') {
            const catInput = document.getElementById('category');
            if (catInput) catInput.value = cleaned;
            updateCategoryChips(typeKey);
        } else if (targetType === 'bills') {
            const billInput = document.getElementById('bill-name');
            if (billInput) billInput.value = cleaned;
            renderStaticChips();
        } else if (targetType === 'assets') {
            const assetInput = document.getElementById('asset-name');
            if (assetInput) assetInput.value = cleaned;
            renderStaticChips();
        }
    }
};

// ==========================================================================
// MODUL HUTANG & PIUTANG (DEBTS & RECEIVABLES)
// ==========================================================================
let currentDebtFilter = 'all';

function saveDebtsToStorage() {
    try {
        localStorage.setItem('cashflow_debts', JSON.stringify(state.debts));
    } catch (e) {
        console.warn('Gagal menyimpan debts ke localStorage:', e);
    }
}

window.filterDebtList = function (filter) {
    currentDebtFilter = filter;
    document.querySelectorAll('.debt-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.filter === filter);
    });
    renderDebts();
};

function getPersonAvatarInfo(name) {
    const clean = (name || 'Pengguna').trim();
    const parts = clean.split(/\s+/);
    let initials = '';
    if (parts.length >= 2) {
        initials = (parts[0][0] + parts[1][0]).toUpperCase();
    } else {
        initials = clean.substring(0, 2).toUpperCase();
    }
    const gradients = [
        'linear-gradient(135deg, #3B82F6, #1D4ED8)',
        'linear-gradient(135deg, #10B981, #047857)',
        'linear-gradient(135deg, #8B5CF6, #6D28D9)',
        'linear-gradient(135deg, #F59E0B, #B45309)',
        'linear-gradient(135deg, #EC4899, #BE185D)',
        'linear-gradient(135deg, #06B6D4, #0E7490)'
    ];
    let hash = 0;
    for (let i = 0; i < clean.length; i++) hash = clean.charCodeAt(i) + ((hash << 5) - hash);
    const grad = gradients[Math.abs(hash) % gradients.length];
    return { initials, gradient: grad };
}

window.renderDebts = function () {
    const list = document.getElementById('debts-list');
    if (!list) return;

    if (!Array.isArray(state.debts)) state.debts = [];

    // 1. Hitung Ringkasan Piutang, Hutang, dan Saldo Bersih
    let totalReceivable = 0;
    let totalPayable = 0;

    state.debts.forEach(d => {
        const remaining = Math.max(0, (d.amount || 0) - (d.paidAmount || 0));
        if (remaining > 0) {
            if (d.type === 'receivable') {
                totalReceivable += remaining;
            } else if (d.type === 'payable') {
                totalPayable += remaining;
            }
        }
    });

    const netBalance = totalReceivable - totalPayable;

    const elRec = document.getElementById('debt-summary-receivable');
    const elPay = document.getElementById('debt-summary-payable');
    const elNet = document.getElementById('debt-summary-net');

    if (elRec) elRec.textContent = formatCurrency(totalReceivable);
    if (elPay) elPay.textContent = formatCurrency(totalPayable);
    if (elNet) {
        if (netBalance > 0) {
            elNet.style.color = '#10B981';
            elNet.textContent = '+ ' + formatCurrency(netBalance);
        } else if (netBalance < 0) {
            elNet.style.color = '#EF4444';
            elNet.textContent = '- ' + formatCurrency(Math.abs(netBalance));
        } else {
            elNet.style.color = 'var(--text-secondary)';
            elNet.textContent = 'Rp 0';
        }
    }

    // 2. Filter item
    let filtered = [...state.debts];
    if (currentDebtFilter === 'receivable') {
        filtered = filtered.filter(d => d.type === 'receivable' && (d.amount - (d.paidAmount || 0)) > 0);
    } else if (currentDebtFilter === 'payable') {
        filtered = filtered.filter(d => d.type === 'payable' && (d.amount - (d.paidAmount || 0)) > 0);
    } else if (currentDebtFilter === 'settled') {
        filtered = filtered.filter(d => (d.amount - (d.paidAmount || 0)) <= 0 || d.status === 'settled');
    }

    // Urutkan: yang aktif & belum lunas di atas, kemudian berdasarkan tanggal terbaru
    filtered.sort((a, b) => {
        const aRem = Math.max(0, a.amount - (a.paidAmount || 0));
        const bRem = Math.max(0, b.amount - (b.paidAmount || 0));
        if ((aRem > 0) !== (bRem > 0)) return aRem > 0 ? -1 : 1;
        return new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0);
    });

    if (filtered.length === 0) {
        let msg = 'Belum ada catatan hutang atau piutang';
        if (currentDebtFilter === 'receivable') msg = 'Tidak ada catatan piutang aktif';
        else if (currentDebtFilter === 'payable') msg = 'Tidak ada catatan hutang aktif';
        else if (currentDebtFilter === 'settled') msg = 'Belum ada catatan yang lunas';
        list.innerHTML = emptyState('handshake', msg);
        return;
    }

    list.innerHTML = filtered.map(d => {
        const remaining = Math.max(0, (d.amount || 0) - (d.paidAmount || 0));
        const isSettled = remaining <= 0 || d.status === 'settled';
        const percent = d.amount > 0 ? Math.min(100, Math.round(((d.paidAmount || 0) / d.amount) * 100)) : 0;
        const isReceivable = d.type === 'receivable';

        let badgeClass = isSettled ? 'settled' : (isReceivable ? 'receivable' : 'payable');
        let badgeLabel = isSettled ? 'Lunas' : (isReceivable ? 'Piutang' : 'Hutang');

        // Avatar info
        const avInfo = getPersonAvatarInfo(d.person);

        // Due date notice
        let dueNotice = '';
        if (!isSettled && d.dueDate) {
            const today = new Date().toISOString().split('T')[0];
            if (d.dueDate < today) {
                dueNotice = `<span style="font-size:0.75rem; color:#EF4444; font-weight:700;">Lewat tempo: ${d.dueDate}</span>`;
            } else {
                dueNotice = `<span style="font-size:0.75rem; color:var(--text-secondary);">Tempo: ${d.dueDate}</span>`;
            }
        }

        // Wallet info if recorded
        const walletObj = d.walletId ? state.wallets.find(w => w.id === d.walletId) : null;
        const walletBadge = walletObj ? `<span style="font-size:0.7rem; background:rgba(88,137,250,0.1); color:var(--accent-azure); padding:2px 6px; border-radius:6px; font-weight:600;">👛 ${escapeHTML(walletObj.name)}</span>` : '';

        // Skema cicilan badge
        const schemeBadge = d.scheme === 'installment'
            ? `<span style="font-size:0.7rem; background:rgba(16,185,129,0.1); color:#10B981; padding:2px 6px; border-radius:6px; font-weight:600;">🔄 Cicilan (${d.installmentsCount || 'Bertahap'})</span>`
            : '';

        // Payment count & Installment summary
        const paymentsList = Array.isArray(d.payments) ? d.payments : [];
        const payCountText = paymentsList.length > 0 ? `${paymentsList.length}x angsuran` : '';

        // Installment dots visualization
        let installmentDotsHTML = '';
        if (d.scheme === 'installment' && d.installmentsCount > 1) {
            const totalTerms = Math.min(12, parseInt(d.installmentsCount, 10) || 1);
            const paidTerms = Math.min(totalTerms, paymentsList.length);
            let dots = '';
            for (let i = 0; i < totalTerms; i++) {
                const isFilled = i < paidTerms;
                const isCompleted = isSettled;
                dots += `<span class="installment-dot ${isCompleted ? 'completed' : (isFilled ? 'filled' : '')}"></span>`;
            }
            installmentDotsHTML = `
            <div style="display:flex; align-items:center; gap:6px; font-size:0.72rem; color:var(--text-secondary); margin-top:2px;">
                <span>Termin: ${paidTerms}/${totalTerms}</span>
                <div class="installment-dots-container">${dots}</div>
            </div>`;
        }

        // Render installment ledger rows
        let historyLedgerHTML = '';
        if (paymentsList.length > 0) {
            const ledgerRows = paymentsList.map((p, pIdx) => {
                const w = p.walletId ? state.wallets.find(x => x.id === p.walletId) : null;
                const wName = w ? `👛 ${escapeHTML(w.name)}` : 'Manual';
                return `
                <div class="debt-history-row">
                    <div>
                        <strong>Cicilan ke-${pIdx + 1}</strong> · <span style="color:var(--text-muted);">${p.date || '-'}</span>
                        ${p.notes ? `<div style="color:var(--text-secondary); font-size:0.7rem;">💬 ${escapeHTML(p.notes)}</div>` : ''}
                    </div>
                    <div style="text-align:right;">
                        <strong style="color:${isReceivable ? '#10B981' : '#EF4444'};">${formatCurrency(p.amount)}</strong>
                        <div style="font-size:0.68rem; color:var(--text-muted);">${wName}</div>
                    </div>
                </div>`;
            }).join('');

            historyLedgerHTML = `
            <div id="debt-history-${d.id}" class="debt-history-container" style="display:none;">
                <div style="font-size:0.75rem; font-weight:700; color:var(--text-secondary); margin-bottom:4px; display:flex; justify-content:space-between;">
                    <span>Buku Angsuran Pembayaran</span>
                    <span>Total Masuk: ${formatCurrency(d.paidAmount || 0)}</span>
                </div>
                ${ledgerRows}
            </div>`;
        }

        return `
        <div class="glass-card ledger-card-premium ${badgeClass}">
            <div class="debt-card-header">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div class="ledger-avatar" style="background:${avInfo.gradient};">
                        ${avInfo.initials}
                    </div>
                    <div>
                        <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px; flex-wrap:wrap;">
                            <span class="debt-badge ${badgeClass}">${badgeLabel}</span>
                            ${schemeBadge}
                            ${walletBadge}
                        </div>
                        <h4 style="margin:0; font-size:1.05rem; font-weight:800; color:var(--text-primary); letter-spacing:-0.02em;">${escapeHTML(d.person)}</h4>
                    </div>
                </div>
                <div style="text-align:right;">
                    <div style="font-size:1.15rem; font-weight:800; letter-spacing:-0.02em; color:${isSettled ? 'var(--text-muted)' : (isReceivable ? '#10B981' : '#EF4444')};">
                        ${formatCurrency(isSettled ? d.amount : remaining)}
                    </div>
                    <div style="font-size:0.72rem; color:var(--text-secondary);">
                        ${isSettled ? 'Total Lunas' : `Sisa dari ${formatCurrency(d.amount)}`}
                    </div>
                </div>
            </div>

            <!-- Progress bar jika belum lunas atau cicilan berjalan -->
            ${!isSettled || paymentsList.length > 0 ? `
            <div style="margin-top:2px;">
                <div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--text-secondary); margin-bottom:2px;">
                    <span>Terbayar: ${formatCurrency(d.paidAmount || 0)} (${percent}%)</span>
                    <span>${payCountText}</span>
                </div>
                <div class="debt-progress-container">
                    <div class="debt-progress-bar ${isReceivable ? 'receivable' : 'payable'}" style="width:${percent}%;"></div>
                </div>
                ${installmentDotsHTML}
            </div>` : ''}

            <!-- Meta info: tanggal & catatan -->
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; color:var(--text-secondary); margin-top:2px;">
                <span>Mulai: ${d.date || '-'}</span>
                ${dueNotice}
            </div>

            ${d.notes ? `<div style="font-size:0.78rem; color:var(--text-secondary); background:rgba(0,0,0,0.03); padding:6px 10px; border-radius:8px; margin-top:2px;">💬 ${escapeHTML(d.notes)}</div>` : ''}

            <!-- Expandable History Toggle Button -->
            ${paymentsList.length > 0 ? `
            <button type="button" class="debt-history-toggle" id="debt-hist-btn-${escapeHTML(d.id)}" onclick="toggleDebtHistory('${escapeJsAttrArg(d.id)}')">
                <span class="material-symbols-outlined" style="font-size:16px;">expand_more</span> Lihat Riwayat Cicilan (${paymentsList.length}x)
            </button>
            ${historyLedgerHTML}
            ` : ''}

            <!-- Action buttons (Symmetrical Primary & Secondary Groups) -->
            <div class="debt-actions">
                <div class="debt-actions-group">
                    ${!isSettled ? `
                    <button type="button" class="debt-btn-sm btn-pay" onclick="openDebtPaymentModal('${escapeJsAttrArg(d.id)}')">
                        <span class="material-symbols-outlined" style="font-size:16px;">payments</span> Bayar / Cicil
                    </button>
                    <button type="button" class="debt-btn-sm" onclick="settleDebtQuick('${escapeJsAttrArg(d.id)}')" title="Tandai langsung lunas">
                        <span class="material-symbols-outlined" style="font-size:16px; color:#10B981;">check_circle</span> Lunas
                    </button>` : ''}
                </div>
                <div class="debt-actions-group">
                    <button type="button" class="debt-btn-sm" onclick="copyDebtSummary('${escapeJsAttrArg(d.id)}')" title="Salin bukti kuitansi untuk dikirim via WA">
                        <span class="material-symbols-outlined" style="font-size:16px; color:var(--accent-azure);">share</span> Kuitansi
                    </button>
                    <button type="button" class="debt-btn-sm" onclick="openDebtModal('${escapeJsAttrArg(d.id)}')" title="Edit" aria-label="Edit catatan">
                        <span class="material-symbols-outlined" style="font-size:16px;">edit</span>
                    </button>
                    <button type="button" class="debt-btn-sm" onclick="deleteDebtItem('${escapeJsAttrArg(d.id)}')" title="Hapus" aria-label="Hapus catatan" style="color:#EF4444;">
                        <span class="material-symbols-outlined" style="font-size:16px;">delete</span>
                    </button>
                </div>
            </div>
        </div>`;
    }).join('');

    applyStagger(list);
};

window.toggleDebtHistory = function (debtId) {
    const histEl = document.getElementById(`debt-history-${debtId}`);
    const btn = document.getElementById(`debt-hist-btn-${debtId}`);
    if (!histEl) return;
    const isHidden = histEl.style.display === 'none';
    histEl.style.display = isHidden ? 'flex' : 'none';
    if (btn) {
        btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:16px;">${isHidden ? 'expand_less' : 'expand_more'}</span> ${isHidden ? 'Sembunyikan Riwayat' : 'Lihat Riwayat Cicilan'}`;
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.copyDebtSummary = function (debtId) {
    const d = state.debts.find(item => item.id === debtId);
    if (!d) return;
    const remaining = Math.max(0, (d.amount || 0) - (d.paidAmount || 0));
    const isReceivable = d.type === 'receivable';
    const title = isReceivable ? 'CATATAN PIUTANG' : 'CATATAN HUTANG';
    const partyLabel = isReceivable ? 'Pihak Berhutang' : 'Pemberi Pinjaman';
    const statusLabel = remaining <= 0 ? 'LUNAS ✓' : 'BELUM LUNAS';

    let text = `📋 *${title} - JagaSaku*\n`;
    text += `👤 ${partyLabel}: ${d.person}\n`;
    text += `💰 Total Pokok: ${formatCurrency(d.amount)}\n`;
    text += `💳 Total Terbayar: ${formatCurrency(d.paidAmount || 0)}\n`;
    text += `⚖️ Sisa Kewajiban: ${formatCurrency(remaining)}\n`;
    text += `📅 Tanggal Pinjam: ${d.date || '-'}\n`;
    if (d.dueDate) text += `⏰ Jatuh Tempo: ${d.dueDate}\n`;
    text += `📌 Status: ${statusLabel}\n`;

    const paymentsList = Array.isArray(d.payments) ? d.payments : [];
    if (paymentsList.length > 0) {
        text += `\n*Riwayat Angsuran:*\n`;
        paymentsList.forEach((p, idx) => {
            text += `${idx + 1}. ${p.date || '-'}: ${formatCurrency(p.amount)} ${p.notes ? `(${p.notes})` : ''}\n`;
        });
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
            showToast('Rincian kuitansi disalin ke clipboard!', 'success');
        }).catch(() => copyFallbackText(text));
    } else {
        copyFallbackText(text);
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationSuccess();
};

function copyFallbackText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
        document.execCommand('copy');
        showToast('Rincian kuitansi disalin!', 'success');
    } catch (e) {
        showAppPrompt({
            title: 'Salin Kuitansi Catatan',
            message: 'Salin teks catatan di bawah ini:',
            defaultValue: text,
            confirmText: 'Tutup',
            icon: 'content_copy'
        });
    }
    document.body.removeChild(ta);
}

window.syncDebtModalSegmentedUI = function () {
    const selectedType = document.querySelector('input[name="debt-type"]:checked')?.value || 'receivable';
    document.querySelectorAll('#debt-form .debt-seg-card[data-debt-type]').forEach(card => {
        card.classList.toggle('is-selected', card.dataset.debtType === selectedType);
    });
    const selectedScheme = document.querySelector('input[name="debt-scheme"]:checked')?.value || 'lump_sum';
    document.querySelectorAll('#debt-form .debt-seg-card[data-debt-scheme]').forEach(card => {
        card.classList.toggle('is-selected', card.dataset.debtScheme === selectedScheme);
    });
};

window.toggleDebtInstallmentFields = function () {
    const isInstallment = document.querySelector('input[name="debt-scheme"]:checked')?.value === 'installment';
    const configEl = document.getElementById('debt-installment-config');
    if (configEl) configEl.style.display = isInstallment ? 'block' : 'none';
    window.syncDebtModalSegmentedUI();
    updateInstallmentEstimate();
};

window.updateInstallmentEstimate = function () {
    const isInstallment = document.querySelector('input[name="debt-scheme"]:checked')?.value === 'installment';
    const previewEl = document.getElementById('debt-installment-preview');
    if (!previewEl || !isInstallment) return;
    const amount = parseFormattedInput(document.getElementById('debt-amount')?.value);
    const count = parseInt(document.getElementById('debt-installments-count')?.value, 10) || 1;
    const freq = document.getElementById('debt-installments-freq')?.value || 'monthly';
    const freqLabels = { monthly: '/bulan', weekly: '/minggu', flexible: '/termin' };

    if (amount > 0 && count > 1) {
        const estPerTerm = Math.round(amount / count);
        previewEl.innerHTML = `Estimasi angsuran: <strong style="color:var(--accent-azure);">${formatCurrency(estPerTerm)}</strong> ${freqLabels[freq] || ''} (${count}x cicilan)`;
    } else {
        previewEl.textContent = 'Masukkan estimasi jumlah cicilan (contoh: 4) untuk melihat simulasi.';
    }
};

window.quickSetPayAmount = function (pct) {
    const debtId = document.getElementById('pay-debt-id')?.value;
    const debt = state.debts.find(d => d.id === debtId);
    if (!debt) return;
    const remaining = Math.max(0, (debt.amount || 0) - (debt.paidAmount || 0));
    const targetAmt = Math.max(1, Math.round(remaining * pct));
    const payInput = document.getElementById('pay-amount');
    if (payInput) {
        payInput.value = formatNumberWithDots(targetAmt);
    }
    document.querySelectorAll('.btn-quick-pct').forEach(btn => {
        const text = btn.textContent;
        const matchesPct = (pct === 0.25 && text.includes('25')) ||
            (pct === 0.50 && text.includes('50')) ||
            (pct === 0.75 && text.includes('75')) ||
            (pct === 1.00 && text.includes('100'));
        btn.classList.toggle('active', matchesPct);
    });
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.populateDebtWalletSelect = function (selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.innerHTML = '<option value="">-- Jangan mutasi saldo dompet --</option>' +
        state.wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)} (${formatCurrency(getWalletBalance(w.id).balance)})</option>`).join('');
};

window.openDebtModal = function (editId = null) {
    populateDebtWalletSelect('debt-wallet');
    const form = document.getElementById('debt-form');
    if (form) form.reset();

    const titleEl = document.getElementById('debt-modal-title');
    const idInput = document.getElementById('debt-id');

    if (editId) {
        const d = state.debts.find(item => item.id === editId);
        if (!d) return;
        if (titleEl) titleEl.textContent = 'Edit Hutang / Piutang';
        if (idInput) idInput.value = d.id;

        const radio = document.querySelector(`input[name="debt-type"][value="${d.type}"]`);
        if (radio) radio.checked = true;

        document.getElementById('debt-person').value = d.person || '';
        document.getElementById('debt-amount').value = formatNumberWithDots(d.amount || 0);
        document.getElementById('debt-date').value = d.date || '';
        document.getElementById('debt-due-date').value = d.dueDate || '';
        document.getElementById('debt-wallet').value = d.walletId || '';
        document.getElementById('debt-notes').value = d.notes || '';

        // Skema cicilan
        const schemeRadio = document.querySelector(`input[name="debt-scheme"][value="${d.scheme || 'lump_sum'}"]`);
        if (schemeRadio) schemeRadio.checked = true;
        const configEl = document.getElementById('debt-installment-config');
        if (configEl) configEl.style.display = d.scheme === 'installment' ? 'block' : 'none';
        const countInput = document.getElementById('debt-installments-count');
        if (countInput) countInput.value = d.installmentsCount || '';
        const freqSelect = document.getElementById('debt-installments-freq');
        if (freqSelect) freqSelect.value = d.installmentsFreq || 'monthly';
        updateInstallmentEstimate();
    } else {
        if (titleEl) titleEl.textContent = 'Catat Hutang / Piutang';
        if (idInput) idInput.value = '';
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('debt-date').value = today;

        const schemeRadio = document.querySelector(`input[name="debt-scheme"][value="lump_sum"]`);
        if (schemeRadio) schemeRadio.checked = true;
        const configEl = document.getElementById('debt-installment-config');
        if (configEl) configEl.style.display = 'none';
        const countInput = document.getElementById('debt-installments-count');
        if (countInput) countInput.value = '';
        const freqSelect = document.getElementById('debt-installments-freq');
        if (freqSelect) freqSelect.value = 'monthly';
        updateInstallmentEstimate();
    }

    window.syncDebtModalSegmentedUI();
    openModal('debt-modal');
};

function handleDebtSubmit(e) {
    e.preventDefault();
    const idInput = document.getElementById('debt-id');
    const editId = idInput ? idInput.value : '';
    const type = document.querySelector('input[name="debt-type"]:checked')?.value || 'receivable';
    const person = document.getElementById('debt-person')?.value.trim();
    const amount = parseFormattedInput(document.getElementById('debt-amount')?.value);
    const date = document.getElementById('debt-date')?.value || new Date().toISOString().split('T')[0];
    const dueDate = document.getElementById('debt-due-date')?.value || '';
    const walletId = document.getElementById('debt-wallet')?.value || '';
    const notes = document.getElementById('debt-notes')?.value.trim() || '';

    const scheme = document.querySelector('input[name="debt-scheme"]:checked')?.value || 'lump_sum';
    const installmentsCount = parseInt(document.getElementById('debt-installments-count')?.value, 10) || 1;
    const installmentsFreq = document.getElementById('debt-installments-freq')?.value || 'monthly';

    if (!person) {
        showToast('Nama pihak terkait wajib diisi', 'warning');
        return;
    }
    if (amount <= 0) {
        showToast('Nominal harus lebih besar dari 0', 'warning');
        return;
    }

    // Jika pencatatan baru dan dompet dipilih:
    if (!editId && walletId) {
        if (type === 'receivable') {
            const currentBal = getWalletBalance(walletId).balance;
            if (amount > currentBal) {
                const w = state.wallets.find(x => x.id === walletId) || { name: 'Dompet' };
                showToast(`Pencatatan dibatalkan: Saldo "${w.name}" tidak mencukupi untuk meminjamkan uang (${formatCurrency(currentBal)} < ${formatCurrency(amount)}).`, 'danger');
                if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
                return;
            }
            state.transactions.push({
                id: Date.now().toString(),
                type: 'expense',
                amount: amount,
                category: 'Piutang: ' + person,
                date: date,
                walletId: walletId,
                createdAt: new Date().toISOString()
            });
        } else if (type === 'payable') {
            state.transactions.push({
                id: Date.now().toString(),
                type: 'income',
                amount: amount,
                category: 'Pinjaman: ' + person,
                date: date,
                walletId: walletId,
                createdAt: new Date().toISOString()
            });
        }
    }

    if (editId) {
        const item = state.debts.find(d => d.id === editId);
        if (item) {
            item.type = type;
            item.person = person;
            item.amount = amount;
            item.date = date;
            item.dueDate = dueDate;
            item.notes = notes;
            item.scheme = scheme;
            item.installmentsCount = scheme === 'installment' ? installmentsCount : 1;
            item.installmentsFreq = scheme === 'installment' ? installmentsFreq : 'monthly';
            if (item.paidAmount >= item.amount) item.status = 'settled';
            else item.status = 'active';
            showToast('Catatan berhasil diperbarui!', 'success');
        }
    } else {
        const newDebt = {
            id: 'debt_' + Date.now(),
            type,
            person,
            amount,
            paidAmount: 0,
            date,
            dueDate,
            walletId,
            notes,
            scheme,
            installmentsCount: scheme === 'installment' ? installmentsCount : 1,
            installmentsFreq: scheme === 'installment' ? installmentsFreq : 'monthly',
            status: 'active',
            payments: [],
            createdAt: new Date().toISOString()
        };
        state.debts.push(newDebt);
        showToast(type === 'receivable' ? 'Piutang berhasil dicatat!' : 'Hutang berhasil dicatat!', 'success');
    }

    saveDebtsToStorage();
    if (walletId) {
        saveData('', 'silent');
        if (createdPayTx && typeof checkBudgetAlertAfterExpense === 'function') {
            checkBudgetAlertAfterExpense(createdPayTx);
        }
    }
    closeModal('debt-modal');
    renderDebts();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}

window.openDebtPaymentModal = function (debtId) {
    const debt = state.debts.find(d => d.id === debtId);
    if (!debt) return;

    populateDebtWalletSelect('pay-wallet');
    const remaining = Math.max(0, (debt.amount || 0) - (debt.paidAmount || 0));

    document.getElementById('pay-debt-id').value = debt.id;
    document.getElementById('pay-target-name').textContent = `${debt.type === 'receivable' ? 'Piutang kepada' : 'Hutang kepada'}: ${debt.person}`;
    document.getElementById('pay-remaining-amount').textContent = formatCurrency(remaining);
    document.getElementById('pay-amount').value = formatNumberWithDots(remaining);
    document.getElementById('pay-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('pay-notes').value = '';

    openModal('debt-pay-modal');
};

function handleDebtPaymentSubmit(e) {
    e.preventDefault();
    const debtId = document.getElementById('pay-debt-id')?.value;
    const debt = state.debts.find(d => d.id === debtId);
    if (!debt) return;

    const payAmount = parseFormattedInput(document.getElementById('pay-amount')?.value);
    const payDate = document.getElementById('pay-date')?.value || new Date().toISOString().split('T')[0];
    const walletId = document.getElementById('pay-wallet')?.value || '';
    const payNotes = document.getElementById('pay-notes')?.value.trim() || '';

    const remaining = Math.max(0, (debt.amount || 0) - (debt.paidAmount || 0));

    if (payAmount <= 0) {
        showToast('Nominal pembayaran harus lebih besar dari 0', 'warning');
        return;
    }
    if (payAmount > remaining) {
        showToast(`Nominal pembayaran melebihi sisa kewajiban (${formatCurrency(remaining)})`, 'warning');
        return;
    }

    // Jika dompet dipilih untuk sinkronisasi saldo:
    let createdPayTx = null;
    if (walletId) {
        if (debt.type === 'payable') {
            const currentBal = getWalletBalance(walletId).balance;
            if (payAmount > currentBal) {
                const w = state.wallets.find(x => x.id === walletId) || { name: 'Dompet' };
                showToast(`Pembayaran ditolak: Saldo "${w.name}" tidak mencukupi (${formatCurrency(currentBal)} < ${formatCurrency(payAmount)}).`, 'danger');
                if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
                return;
            }
            createdPayTx = {
                id: Date.now().toString(),
                type: 'expense',
                amount: payAmount,
                category: 'Pelunasan Hutang: ' + debt.person,
                date: payDate,
                walletId: walletId,
                createdAt: new Date().toISOString()
            };
            state.transactions.push(createdPayTx);
        } else if (debt.type === 'receivable') {
            state.transactions.push({
                id: Date.now().toString(),
                type: 'income',
                amount: payAmount,
                category: 'Pelunasan Piutang: ' + debt.person,
                date: payDate,
                walletId: walletId,
                createdAt: new Date().toISOString()
            });
        }
    }

    if (!Array.isArray(debt.payments)) debt.payments = [];
    debt.payments.push({
        id: 'pay_' + Date.now(),
        amount: payAmount,
        date: payDate,
        walletId,
        notes: payNotes,
        createdAt: new Date().toISOString()
    });

    debt.paidAmount = (debt.paidAmount || 0) + payAmount;
    if (debt.paidAmount >= debt.amount) {
        debt.status = 'settled';
        fireConfetti();
        showToast(`🎉 Hutang/Piutang dengan ${debt.person} telah lunas!`, 'success');
    } else {
        showToast(`Pembayaran ${formatCurrency(payAmount)} berhasil dicatat!`, 'success');
    }

    saveDebtsToStorage();
    if (walletId) {
        saveData('', 'silent');
        if (createdPayTx && typeof checkBudgetAlertAfterExpense === 'function') {
            checkBudgetAlertAfterExpense(createdPayTx);
        }
    }
    closeModal('debt-pay-modal');
    renderDebts();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}

window.settleDebtQuick = async function (debtId) {
    const debt = state.debts.find(d => d.id === debtId);
    if (!debt) return;
    const remaining = Math.max(0, (debt.amount || 0) - (debt.paidAmount || 0));
    if (remaining <= 0) {
        debt.status = 'settled';
        saveDebtsToStorage();
        renderDebts();
        return;
    }

    const ok = await showAppConfirm({
        title: 'Tandai Lunas Penuh?',
        message: `Tandai catatan dengan ${debt.person} lunas penuh (${formatCurrency(remaining)}) tanpa mutasi saldo dompet?`,
        confirmText: 'Tandai Lunas',
        tone: 'azure',
        danger: false,
        icon: 'check_circle'
    });
    if (ok) {
        if (!Array.isArray(debt.payments)) debt.payments = [];
        debt.payments.push({
            id: 'pay_' + Date.now(),
            amount: remaining,
            date: new Date().toISOString().split('T')[0],
            walletId: '',
            notes: 'Pelunasan Penuh Langsung',
            createdAt: new Date().toISOString()
        });
        debt.paidAmount = debt.amount;
        debt.status = 'settled';
        saveDebtsToStorage();
        fireConfetti();
        showToast(`🎉 Catatan dengan ${debt.person} ditandai lunas!`, 'success');
        renderDebts();
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    }
};

window.deleteDebtItem = async function (debtId) {
    const debt = state.debts.find(d => d.id === debtId);
    if (!debt) return;
    const ok = await showAppConfirm({
        title: 'Hapus Catatan',
        message: `Yakin ingin menghapus catatan "${debt.person}"? Tindakan ini tidak dapat dibatalkan.`,
        confirmText: 'Ya, Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (ok) {
        state.debts = state.debts.filter(d => d.id !== debtId);
        saveDebtsToStorage();
        renderDebts();
        showToast('Catatan berhasil dihapus', 'info');
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    }
};

// ============================================================
// --- SMART SPLIT BILL LOGIC ---
// ============================================================
// PRIMARY CURRENCY & OPTION A SMART CONVERSION LOGIC
// ============================================================
let pendingTargetCurrency = null;
let selectedCurrencyMode = 'convert';

function updateFormCurrencyLabels() {
    const curr = getActiveCurrency();
    document.querySelectorAll('.currency-symbol-label').forEach(el => {
        el.textContent = curr.symbol;
    });
    const shoppingPrice = document.getElementById('shopping-price');
    if (shoppingPrice) shoppingPrice.placeholder = `0`;
}
window.updateFormCurrencyLabels = updateFormCurrencyLabels;

function getExchangeRate(fromCode, toCode) {
    if (fromCode === toCode) return 1;
    let liveRates = (typeof currencyRates !== 'undefined' && currencyRates) ? currencyRates : null;
    if (!liveRates) {
        try {
            liveRates = JSON.parse(localStorage.getItem('cashflow_currency_rates'));
        } catch (e) { }
    }
    if (liveRates && liveRates[fromCode] !== undefined && liveRates[toCode] !== undefined) {
        const fromR = Number(liveRates[fromCode]) || 1;
        const toR = Number(liveRates[toCode]) || 1;
        if (fromR > 0) return toR / fromR;
    }
    const fromBase = FALLBACK_RATES_IDR[fromCode] || 1;
    const toBase = FALLBACK_RATES_IDR[toCode] || 1;
    return toBase / fromBase;
}
window.getExchangeRate = getExchangeRate;

function formatCurrencyWith(amount, curr) {
    const val = Number(amount) || 0;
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
window.formatCurrencyWith = formatCurrencyWith;

function renderCurrencyPickerList(query = '') {
    const container = document.getElementById('currency-list-container');
    if (!container) return;
    const activeCurr = getActiveCurrency();
    const q = (query || '').toLowerCase().trim();

    const list = Object.values(SUPPORTED_CURRENCIES).filter(c => {
        if (!q) return true;
        return c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q);
    });

    if (list.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:30px 10px; color:var(--text-secondary); font-size:0.85rem;">Mata uang tidak ditemukan</div>`;
        return;
    }

    container.innerHTML = list.map(c => {
        const isSelected = c.code === activeCurr.code;
        const sample = formatCurrencyWith(1500000, c);
        return `
            <div class="currency-item-card ${isSelected ? 'selected' : ''}" onclick="selectCurrencyTarget('${c.code}')" role="button" tabindex="0">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div class="currency-flag-circle">${c.flag}</div>
                    <div>
                        <div style="display:flex; align-items:center; gap:6px;">
                            <span class="currency-card-code">${c.code}</span>
                            <span class="badge" style="font-size:0.65rem; background:rgba(88,137,250,0.12); color:var(--accent-azure); padding:1px 6px; border-radius:6px;">${c.symbol}</span>
                        </div>
                        <span class="currency-card-name">${c.name}</span>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:10px;">
                    <span class="currency-card-preview">${sample}</span>
                    <span class="material-symbols-outlined currency-check-icon">check_circle</span>
                </div>
            </div>
        `;
    }).join('');
}
window.renderCurrencyPickerList = renderCurrencyPickerList;

function openCurrencyPickerModal() {
    const searchInput = document.getElementById('currency-search-input');
    if (searchInput) searchInput.value = '';
    renderCurrencyPickerList();
    openModal('currency-modal');
}
window.openCurrencyPickerModal = openCurrencyPickerModal;

function filterCurrencyList(val) {
    renderCurrencyPickerList(val);
}
window.filterCurrencyList = filterCurrencyList;

function selectCurrencyTarget(code) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const currentCode = (state.settings && state.settings.currency) ? state.settings.currency : 'IDR';
    if (code === currentCode) {
        closeModal('currency-modal');
        return;
    }
    pendingTargetCurrency = code;
    const oldCurr = SUPPORTED_CURRENCIES[currentCode] || SUPPORTED_CURRENCIES['IDR'];
    const newCurr = SUPPORTED_CURRENCIES[code] || SUPPORTED_CURRENCIES['IDR'];

    const subEl = document.getElementById('currency-confirm-subtitle');
    if (subEl) subEl.textContent = `Ubah dari ${oldCurr.code} (${oldCurr.symbol}) ke ${newCurr.code} (${newCurr.symbol})`;

    const rate = getExchangeRate(oldCurr.code, newCurr.code);
    const rateTextEl = document.getElementById('currency-rate-text');
    if (rateTextEl) {
        const formattedRate = rate < 0.01 ? rate.toFixed(6) : (rate < 1 ? rate.toFixed(4) : rate.toLocaleString('id-ID', { maximumFractionDigits: 2 }));
        rateTextEl.textContent = `1 ${oldCurr.code} = ${formattedRate} ${newCurr.code}`;
    }

    selectCurrencyOption('convert');
    openModal('currency-confirm-modal');
}
window.selectCurrencyTarget = selectCurrencyTarget;

function selectCurrencyOption(mode) {
    selectedCurrencyMode = mode;
    const optConvert = document.getElementById('curr-opt-convert');
    const optSymbol = document.getElementById('curr-opt-symbol');
    if (optConvert && optSymbol) {
        optConvert.classList.toggle('active', mode === 'convert');
        optSymbol.classList.toggle('active', mode === 'symbol_only');
        const rConvert = optConvert.querySelector('input[type="radio"]');
        const rSymbol = optSymbol.querySelector('input[type="radio"]');
        if (rConvert) rConvert.checked = (mode === 'convert');
        if (rSymbol) rSymbol.checked = (mode === 'symbol_only');
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
}
window.selectCurrencyOption = selectCurrencyOption;

function confirmApplyCurrencyChange() {
    if (!pendingTargetCurrency) {
        closeModal('currency-confirm-modal');
        return;
    }
    const oldCode = (state.settings && state.settings.currency) ? state.settings.currency : 'IDR';
    const newCode = pendingTargetCurrency;
    const newCurr = SUPPORTED_CURRENCIES[newCode] || SUPPORTED_CURRENCIES['IDR'];

    if (selectedCurrencyMode === 'convert' && oldCode !== newCode) {
        const factor = getExchangeRate(oldCode, newCode);
        const roundVal = (v) => {
            if (typeof v !== 'number' || isNaN(v)) return v;
            const multiplied = v * factor;
            return newCurr.fractionDigits === 0 ? Math.round(multiplied) : Math.round(multiplied * 100) / 100;
        };

        // 1. Wallets
        if (Array.isArray(state.wallets)) {
            state.wallets.forEach(w => {
                if (typeof w.balance === 'number') w.balance = roundVal(w.balance);
            });
        }
        // 2. Transactions
        if (Array.isArray(state.transactions)) {
            state.transactions.forEach(tx => {
                if (typeof tx.amount === 'number') tx.amount = roundVal(tx.amount);
                if (Array.isArray(tx.items)) {
                    tx.items.forEach(it => {
                        if (typeof it.amount === 'number') it.amount = roundVal(it.amount);
                        if (typeof it.unitPrice === 'number') it.unitPrice = roundVal(it.unitPrice);
                    });
                }
                if (typeof tx.transferFeeAmount === 'number') tx.transferFeeAmount = roundVal(tx.transferFeeAmount);
            });
        }
        // 3. Bills
        if (Array.isArray(state.bills)) {
            state.bills.forEach(b => {
                if (typeof b.amount === 'number') b.amount = roundVal(b.amount);
            });
        }
        // 4. Assets
        if (Array.isArray(state.assets)) {
            state.assets.forEach(a => {
                if (typeof a.value === 'number') a.value = roundVal(a.value);
            });
        }
        // 8. Life Events, Kebiasaan Berulang, & Financial Freedom Plan
        if (Array.isArray(state.lifeEvents)) {
            state.lifeEvents.forEach(ev => {
                if (typeof ev.targetAmount === 'number') ev.targetAmount = roundVal(ev.targetAmount);
                if (typeof ev.savedAmount === 'number') ev.savedAmount = roundVal(ev.savedAmount);
            });
        }
        if (Array.isArray(state.recurringRules)) {
            state.recurringRules.forEach(r => {
                if (typeof r.amount === 'number') r.amount = roundVal(r.amount);
            });
        }
        if (Array.isArray(state.expenseCycles)) {
            state.expenseCycles.forEach(c => {
                if (typeof c.amount === 'number') c.amount = roundVal(c.amount);
            });
        }
        if (Array.isArray(state.budgets)) {
            state.budgets.forEach(b => {
                if (typeof b.limitAmount === 'number') b.limitAmount = roundVal(b.limitAmount);
            });
        }
        if (state.financialFreedom && typeof state.financialFreedom === 'object') {
            ['monthlyExpense', 'productiveAssets', 'passiveIncome', 'monthlyContrib'].forEach(k => {
                if (typeof state.financialFreedom[k] === 'number') {
                    state.financialFreedom[k] = roundVal(state.financialFreedom[k]);
                }
            });
        }
    }

    // Save currency in state.settings
    state.settings = state.settings || {};
    state.settings.currency = newCode;
    saveSettings();
    saveData(`Mata uang utama diubah ke ${newCode} (${newCurr.symbol})!`, 'success');

    updateFormCurrencyLabels();
    renderSettingsView();
    closeModal('currency-confirm-modal');
    closeModal('currency-modal');
    pendingTargetCurrency = null;
}
window.confirmApplyCurrencyChange = confirmApplyCurrencyChange;

// ============================================================
// APP LANGUAGE (I18N) & REACTIVITY LOGIC
// ============================================================
function applyLanguage(langCode) {
    const lang = langCode || (state?.settings?.language || 'id');
    const langInfo = SUPPORTED_LANGUAGES[lang] || SUPPORTED_LANGUAGES['id'];

    // 1. Set HTML dir and lang attributes
    if (typeof document !== 'undefined') {
        if (langInfo.isRTL) {
            document.documentElement.setAttribute('dir', 'rtl');
        } else {
            document.documentElement.setAttribute('dir', 'ltr');
        }
        document.documentElement.setAttribute('lang', lang);

        // 2. Update data-i18n elements
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            const text = t(key, lang);
            if (text) el.textContent = text;
        });

        // 3. Update data-i18n-placeholder elements
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            const text = t(key, lang);
            if (text) el.placeholder = text;
        });

        // 4. Update Settings view language badge and subtitle
        const langBadge = document.getElementById('settings-language-badge');
        const langSub = document.getElementById('settings-language-sub');
        if (langBadge) langBadge.innerHTML = `${langInfo.flag} ${langInfo.nativeName}`;
        if (langSub) langSub.textContent = `${langInfo.name} ${lang === 'id' ? '(Default)' : ''}`;

        // 5. Refresh dynamic localized views (Greeting, Ticker, Date Groups, Charts, Settings, Active Tab)
        if (typeof updateGreeting === 'function') updateGreeting();
        if (typeof renderDashboardMotivationTicker === 'function') renderDashboardMotivationTicker(lang);
        if (typeof _initialLoadDone !== 'undefined' && _initialLoadDone) {
            if (typeof renderAll === 'function') renderAll();
            if (typeof renderSettingsView === 'function') renderSettingsView();
        }
    }
}
window.applyLanguage = applyLanguage;

function renderLanguagePickerList(query = '') {
    const container = document.getElementById('language-list-container');
    if (!container) return;
    const activeLang = getActiveLanguage();
    const q = (query || '').toLowerCase().trim();

    const list = Object.values(SUPPORTED_LANGUAGES).filter(l => {
        if (!q) return true;
        return l.code.toLowerCase().includes(q) || l.name.toLowerCase().includes(q) || l.nativeName.toLowerCase().includes(q);
    });

    if (list.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:30px 10px; color:var(--text-secondary); font-size:0.85rem;">${t('no_results')}</div>`;
        return;
    }

    container.innerHTML = list.map(l => {
        const isSelected = l.code === activeLang.code;
        return `
            <div class="language-item-card ${isSelected ? 'selected' : ''}" onclick="setAppLanguage('${l.code}')" role="button" tabindex="0">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div class="currency-flag-circle">${l.flag}</div>
                    <div>
                        <div style="display:flex; align-items:center; gap:6px;">
                            <span class="currency-card-code">${l.nativeName}</span>
                            ${l.code === 'id' ? '<span class="badge" style="font-size:0.65rem; background:rgba(16,185,129,0.15); color:#10B981; padding:1px 6px; border-radius:6px;">Default</span>' : ''}
                        </div>
                        <span class="currency-card-name">${l.name} (${l.code.toUpperCase()})</span>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:10px;">
                    <span class="material-symbols-outlined currency-check-icon">check_circle</span>
                </div>
            </div>
        `;
    }).join('');
}
window.renderLanguagePickerList = renderLanguagePickerList;

function openLanguagePickerModal() {
    const searchInput = document.getElementById('language-search-input');
    if (searchInput) searchInput.value = '';
    renderLanguagePickerList();
    openModal('language-modal');
}
window.openLanguagePickerModal = openLanguagePickerModal;

function filterLanguageList(val) {
    renderLanguagePickerList(val);
}
window.filterLanguageList = filterLanguageList;

function setAppLanguage(code) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const langInfo = SUPPORTED_LANGUAGES[code] || SUPPORTED_LANGUAGES['id'];
    state.settings = state.settings || {};
    state.settings.language = code;
    saveSettings();
    applyLanguage(code);
    renderSettingsView();
    closeModal('language-modal');
    showToast(t('toast_lang_changed', code), 'success');
}
window.setAppLanguage = setAppLanguage;

// --- Settings Logic ---
function saveSettings() {
    localStorage.setItem('cashflow_settings', JSON.stringify(state.settings));
    updateCategoryChips(document.getElementById('type-income').checked ? 'income' : 'expense');
    renderStaticChips();
}

window.deleteTx = async function (id) {
    const targetTx = state.transactions.find(t => t.id === id);
    if (!targetTx) return;

    const confirmMsg = targetTx.transferPairId
        ? 'Hapus transaksi transfer ini? Pasangan transaksi di dompet lain juga akan ikut dihapus.'
        : `Yakin ingin menghapus transaksi "${targetTx.category}" (${formatCurrency(targetTx.amount)})?`;
    const ok = await showAppConfirm({
        title: 'Hapus Transaksi',
        message: confirmMsg,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;

    // Bersihkan riwayat scan yang terhubung jika ada
    scanHistory = scanHistory.filter(e => e.id !== id);
    try {
        localStorage.setItem('cashflow_scan_history', JSON.stringify(scanHistory));
    } catch (e) { }

    if (targetTx.transferPairId || targetTx.isTransfer) {
        const pairId = targetTx.transferPairId;
        const feeId = targetTx.transferFeeId;
        state.transactions = state.transactions.filter(t =>
            t.id !== id &&
            t.id !== pairId &&
            (!feeId || t.id !== feeId) &&
            t.transferPairId !== id
        );
        saveData('Transaksi transfer dan seluruh rekening pasangannya berhasil dihapus.', 'info');
    } else {
        state.transactions = state.transactions.filter(t => t.id !== id);
        saveData('Transaksi dihapus.', 'info');
    }
}

window.deleteBill = async function (id) {
    const bill = state.bills.find(b => b.id === id);
    if (!bill) return;
    const ok = await showAppConfirm({
        title: 'Hapus Tagihan',
        message: `Hapus tagihan "${bill.name}" (${formatCurrency(bill.amount)})?`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    state.bills = state.bills.filter(b => b.id !== id);
    saveData('Tagihan dihapus.', 'info');
}

window.toggleBillPaid = function (id) {
    const bill = state.bills.find(b => b.id === id);
    if (bill) {
        bill.paid = !bill.paid;
        if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
        const now = new Date();
        const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        bill.paidMonth = bill.paid ? currentMonthKey : null;
        if (!bill.paid) {
            bill.notified = false;
        }
        const msg = bill.paid ? `${bill.name} ditandai lunas! ✓` : `${bill.name} dibatalkan.`;
        saveData(msg, bill.paid ? 'success' : 'info');
    }
}

window.deleteAsset = async function (id) {
    const asset = state.assets.find(a => a.id === id);
    if (!asset) return;
    const ok = await showAppConfirm({
        title: 'Hapus Aset',
        message: `Hapus aset "${asset.name}" (${formatCurrency(asset.value)}) dari portofolio?`,
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    state.assets = state.assets.filter(a => a.id !== id);
    saveData('Aset dihapus.', 'info');
}

