// =====================================================================
//  VOICE NOTE — Dual-Engine Speech-to-Text (Android Native + Web Speech)
// =====================================================================

let voiceHistory = JSON.parse(localStorage.getItem('cashflow_voice_history') || '[]');
let voiceRecognition = null;
let voiceIsRecording = false;
let voiceUsingNativeBridge = false;
let voiceTimerInterval = null;
let voiceTimerSeconds = 0;
let voiceParsedData = null;
let voiceFinalTranscript = '';
let voiceInterimTranscript = '';

function initVoiceNote() {
    renderVoiceHistory();
    populateVoiceWalletSelect();
    const seen = localStorage.getItem('cashflow_voice_tutorial_seen') === '1';
    const card = document.getElementById('voice-onboarding-card');
    if (card) card.style.display = seen ? 'none' : 'block';
}
window.initVoiceNote = initVoiceNote;

function populateVoiceWalletSelect() {
    const sel = document.getElementById('voice-edit-wallet');
    if (!sel || !Array.isArray(state.wallets)) return;
    const prev = sel.value;
    sel.innerHTML = state.wallets.map(w =>
        `<option value="${w.id}">${escapeHTML(w.name)}</option>`
    ).join('');
    if (prev && state.wallets.some(w => w.id === prev)) {
        sel.value = prev;
    } else {
        const def = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id;
        if (def) sel.value = def;
    }
}

window.dismissVoiceOnboarding = function () {
    localStorage.setItem('cashflow_voice_tutorial_seen', '1');
    const card = document.getElementById('voice-onboarding-card');
    if (card) card.style.display = 'none';
};

window.openVoiceTutorialModal = function () {
    openModal('voice-tutorial-modal');
};

window.toggleVoiceManualInput = function () {
    const box = document.getElementById('voice-manual-box');
    if (!box) return;
    const willShow = box.style.display === 'none' || !box.style.display;
    box.style.display = willShow ? 'block' : 'none';
    if (willShow) {
        setTimeout(() => document.getElementById('voice-manual-text-input')?.focus(), 80);
    }
};

window.parseManualVoiceInput = function () {
    const input = document.getElementById('voice-manual-text-input');
    const text = (input?.value || '').trim();
    if (!text) {
        showToast('Ketik kalimat transaksi terlebih dahulu.', 'warning');
        return;
    }
    showVoiceTranscriptAndParse(text);
};

window.tryVoiceExample = function (phrase) {
    const text = String(phrase || '').trim();
    if (!text) return;
    showVoiceTranscriptAndParse(text);
    const manualInput = document.getElementById('voice-manual-text-input');
    if (manualInput) manualInput.value = text;
    const card = document.getElementById('voice-transcript-card');
    if (card && typeof card.scrollIntoView === 'function') {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    showToast('Simulasi berhasil! Periksa hasil deteksi di bawah.', 'info');
};

window.reparseVoiceTranscript = function () {
    const el = document.getElementById('voice-transcript-text');
    const text = (el?.textContent || '').trim();
    if (!text) {
        showToast('Teks transkrip kosong.', 'warning');
        return;
    }
    parseVoiceText(text);
    showToast('Teks berhasil dianalisa ulang.', 'info');
};

function showVoiceTranscriptAndParse(text) {
    const transcriptCard = document.getElementById('voice-transcript-card');
    const transcriptText = document.getElementById('voice-transcript-text');
    if (transcriptText) {
        transcriptText.innerHTML = `<span class="voice-final-text">${escapeHTML(text)}</span>`;
    }
    if (transcriptCard) transcriptCard.style.display = 'block';
    parseVoiceText(text);
}

function setVoiceStatusUI(recording, statusText, instructionText) {
    voiceIsRecording = recording;
    const recordBtn = document.getElementById('voice-record-btn');
    const recordIcon = document.getElementById('voice-record-icon');
    const instruction = document.getElementById('voice-instruction');
    const waveBars = document.getElementById('voice-wave-bars');
    const statusBadge = document.getElementById('voice-status-badge');
    const statusTextEl = document.getElementById('voice-status-text');

    if (recordBtn) recordBtn.classList.toggle('recording', recording);
    if (recordIcon) recordIcon.textContent = recording ? 'stop' : 'mic';
    if (waveBars) {
        waveBars.classList.toggle('active', recording);
        if (!recording) {
            waveBars.querySelectorAll('span').forEach(s => { s.style.height = ''; });
        }
    }
    if (statusBadge) statusBadge.classList.toggle('is-recording', recording);
    if (statusTextEl) statusTextEl.textContent = statusText || (recording ? 'Mendengarkan...' : 'Mikrofon Siap');
    if (instruction) instruction.textContent = instructionText || (recording ? 'Sedang merekam... Ketuk untuk berhenti' : 'Ketuk mikrofon untuk mulai berbicara');
}

// ---- Bind voice buttons ----
document.addEventListener('DOMContentLoaded', () => {
    const recordBtn = document.getElementById('voice-record-btn');
    const saveBtn = document.getElementById('voice-save-btn');
    const editBtn = document.getElementById('voice-edit-btn');
    const retryBtn = document.getElementById('voice-retry-btn');
    const manualInput = document.getElementById('voice-manual-text-input');

    if (recordBtn) recordBtn.addEventListener('click', toggleVoiceRecording);
    if (saveBtn) saveBtn.addEventListener('click', saveVoiceTransaction);
    if (editBtn) editBtn.addEventListener('click', editVoiceManual);
    if (retryBtn) retryBtn.addEventListener('click', retryVoice);
    if (manualInput) {
        manualInput.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
                ev.preventDefault();
                parseManualVoiceInput();
            }
        });
    }
});

// ---- Native Android Speech Bridge Event Receiver ----
window.onAndroidVoiceEvent = function (ev) {
    if (!ev || !ev.type) return;
    const transcriptCard = document.getElementById('voice-transcript-card');
    const transcriptText = document.getElementById('voice-transcript-text');

    if (ev.type === 'ready') {
        voiceFinalTranscript = '';
        voiceInterimTranscript = '';
        setVoiceStatusUI(true, 'Mendengarkan...', 'Silakan bicara sekarang... Ketuk Stop jika selesai');
        if (transcriptCard) transcriptCard.style.display = 'none';
        startVoiceTimer();
    } else if (ev.type === 'rms') {
        const bars = document.querySelectorAll('#voice-wave-bars span');
        if (bars.length && voiceIsRecording) {
            const lvl = Math.max(0.1, Math.min(1, Number(ev.level) || 0.2));
            bars.forEach((b, idx) => {
                const waveOffset = Math.sin((Date.now() / 120) + idx * 0.7) * 0.35 + 0.65;
                b.style.height = `${Math.round(8 + lvl * waveOffset * 32)}px`;
            });
        }
    } else if (ev.type === 'partial') {
        voiceInterimTranscript = ev.text || '';
        if (transcriptText) {
            transcriptText.innerHTML = `<span class="voice-interim-text">${escapeHTML(voiceInterimTranscript)}</span>`;
        }
        if (transcriptCard && voiceInterimTranscript) transcriptCard.style.display = 'block';
    } else if (ev.type === 'processing') {
        setVoiceStatusUI(true, 'Memproses...', 'Mengenali ucapan Anda...');
    } else if (ev.type === 'final') {
        voiceFinalTranscript = (ev.text || '').trim();
        voiceInterimTranscript = '';
        if (voiceFinalTranscript) {
            showVoiceTranscriptAndParse(voiceFinalTranscript);
        }
    } else if (ev.type === 'error') {
        const code = ev.code || 'unknown';
        if (code === 'permission_denied') {
            showToast('Izin mikrofon ditolak. Aktifkan izin Mikrofon di Pengaturan HP atau gunakan mode Ketik Teks.', 'error');
        } else if (code === 'no_match' || code === 'timeout') {
            if (!voiceFinalTranscript && voiceInterimTranscript.trim()) {
                showVoiceTranscriptAndParse(voiceInterimTranscript.trim());
            } else {
                showToast('Suara kurang jelas terdengar. Coba bicara lebih dekat atau gunakan Ketik Teks.', 'warning');
            }
        } else if (code === 'network') {
            showToast('Koneksi pengenalan suara terganggu. Anda tetap dapat memakai mode Ketik Teks.', 'warning');
        } else if (code === 'unavailable') {
            showToast('Layanan pengenalan suara Google tidak tersedia di perangkat ini. Gunakan Ketik Teks.', 'warning');
            const box = document.getElementById('voice-manual-box');
            if (box) box.style.display = 'block';
        }
    } else if (ev.type === 'end') {
        voiceUsingNativeBridge = false;
        setVoiceStatusUI(false, 'Mikrofon Siap', 'Ketuk mikrofon untuk mulai berbicara');
        stopVoiceTimer();
        if (!voiceFinalTranscript && voiceInterimTranscript.trim()) {
            const fallback = voiceInterimTranscript.trim();
            voiceInterimTranscript = '';
            showVoiceTranscriptAndParse(fallback);
        }
    }
};

function toggleVoiceRecording() {
    if (voiceIsRecording) {
        stopVoiceRecording();
    } else {
        startVoiceRecording();
    }
}

function startVoiceRecording() {
    // 1. Prioritaskan Native Android SpeechRecognizer Bridge bila berjalan di APK Android
    if (window.AndroidVoiceBridge && typeof window.AndroidVoiceBridge.startListening === 'function') {
        try {
            if (window.AndroidVoiceBridge.isSupported()) {
                voiceUsingNativeBridge = true;
                voiceFinalTranscript = '';
                voiceInterimTranscript = '';
                if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
                window.AndroidVoiceBridge.startListening('id-ID');
                return;
            }
        } catch (err) {
            console.warn('Native voice fallback to Web Speech:', err);
        }
    }

    // 2. Fallback Web Speech API untuk Browser / PWA
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        showToast('Mikrofon suara tidak didukung di perangkat ini. Gunakan mode "Ketik Teks".', 'warning');
        const box = document.getElementById('voice-manual-box');
        if (box) box.style.display = 'block';
        return;
    }

    voiceUsingNativeBridge = false;
    voiceRecognition = new SpeechRecognition();
    voiceRecognition.lang = 'id-ID';
    voiceRecognition.interimResults = true;
    voiceRecognition.continuous = true;
    voiceRecognition.maxAlternatives = 1;

    const transcriptCard = document.getElementById('voice-transcript-card');
    voiceFinalTranscript = '';
    voiceInterimTranscript = '';

    voiceRecognition.onstart = () => {
        setVoiceStatusUI(true, 'Mendengarkan...', 'Sedang merekam... Ketuk untuk berhenti');
        if (transcriptCard) transcriptCard.style.display = 'none';
        startVoiceTimer();
    };

    voiceRecognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
                voiceFinalTranscript += event.results[i][0].transcript + ' ';
            } else {
                interim += event.results[i][0].transcript;
            }
        }
        voiceInterimTranscript = interim;
        const transcriptText = document.getElementById('voice-transcript-text');
        if (transcriptText) {
            transcriptText.innerHTML = `
                <span class="voice-final-text">${escapeHTML(voiceFinalTranscript)}</span>
                <span class="voice-interim-text">${escapeHTML(interim)}</span>`;
        }
        if (transcriptCard) transcriptCard.style.display = 'block';
    };

    voiceRecognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
            showToast('Izin mikrofon ditolak. Aktifkan di pengaturan atau gunakan "Ketik Teks".', 'error');
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
            showToast('Kendala suara: ' + event.error, 'error');
        }
        stopVoiceRecording();
    };

    voiceRecognition.onend = () => {
        setVoiceStatusUI(false, 'Mikrofon Siap', 'Ketuk mikrofon untuk mulai berbicara');
        stopVoiceTimer();

        const combined = (voiceFinalTranscript + ' ' + voiceInterimTranscript).trim();
        if (combined) {
            showVoiceTranscriptAndParse(combined);
        }
    };

    try {
        voiceRecognition.start();
    } catch (e) {
        showToast('Gagal memulai perekaman suara. Gunakan mode "Ketik Teks".', 'error');
        const box = document.getElementById('voice-manual-box');
        if (box) box.style.display = 'block';
    }
}

function stopVoiceRecording() {
    if (voiceUsingNativeBridge && window.AndroidVoiceBridge && typeof window.AndroidVoiceBridge.stopListening === 'function') {
        try {
            window.AndroidVoiceBridge.stopListening();
        } catch (e) { }
        return;
    }
    if (voiceRecognition) {
        try {
            voiceRecognition.stop();
        } catch (e) { }
    }
}

function startVoiceTimer() {
    stopVoiceTimer();
    voiceTimerSeconds = 0;
    const timerEl = document.getElementById('voice-timer');
    if (timerEl) timerEl.textContent = '00:00';
    voiceTimerInterval = setInterval(() => {
        voiceTimerSeconds++;
        const mins = Math.floor(voiceTimerSeconds / 60).toString().padStart(2, '0');
        const secs = (voiceTimerSeconds % 60).toString().padStart(2, '0');
        if (timerEl) timerEl.textContent = `${mins}:${secs}`;
    }, 1000);
}

function stopVoiceTimer() {
    if (voiceTimerInterval) {
        clearInterval(voiceTimerInterval);
        voiceTimerInterval = null;
    }
}

/**
 * Parser pintar untuk mengekstraksi nominal uang dari ucapan lisan Bahasa Indonesia
 * Mendukung kombinasi angka-kata ("50 ribu", "2.5 juta", "100k"), frasa pecahan ("dua setengah juta", "sejuta setengah"),
 * slang ("goceng", "ceban", "goban", "gopek"), nominal numerik mandiri ("25.000"),
 * serta kata angka hirarkis penuh ("seratus lima puluh ribu").
 * @param {string} text
 * @returns {number}
 */
function parseIndonesianSpokenAmount(text) {
    if (!text) return 0;
    const lower = text.toLowerCase()
        .replace(/rp\.?\s*/g, '')
        .replace(/\brebu\b/g, 'ribu')
        .replace(/\bjeti\b/g, 'juta')
        .trim();

    // 0. Istilah nominal populer Bahasa Indonesia
    const slangValues = {
        'goceng': 5000, 'ceban': 10000, 'noban': 20000, 'goban': 50000,
        'seceng': 1000, 'gopek': 500, 'cepek': 100
    };
    let slangSum = 0;
    for (const [word, val] of Object.entries(slangValues)) {
        const re = new RegExp(`\\b${word}\\b`, 'g');
        const matches = lower.match(re);
        if (matches) slangSum += matches.length * val;
    }

    // 1. Pola kombinasi angka + kata pengali ("50 ribu", "2.5 juta", "1.500k", "100 rb", "5 jt")
    const comboRegex = /(\d+(?:[.,]\d+)?)\s*(ribu|rb|k|juta|jt|miliar|milyar|m)\b/gi;
    const comboMatches = [...lower.matchAll(comboRegex)];
    if (comboMatches.length > 0) {
        let totalCombo = 0;
        for (const m of comboMatches) {
            let rawNum = m[1];
            // Tangani "1.500k" sebagai 1500, sedangkan "2.5jt" / "2,5jt" sebagai 2.5
            if (/^\d{1,3}\.\d{3}$/.test(rawNum)) {
                rawNum = rawNum.replace('.', '');
            } else {
                rawNum = rawNum.replace(',', '.');
            }
            let num = parseFloat(rawNum);
            const unit = m[2].toLowerCase();
            if (['ribu', 'rb', 'k'].includes(unit)) num *= 1000;
            else if (['juta', 'jt'].includes(unit)) num *= 1000000;
            else if (['miliar', 'milyar', 'm'].includes(unit)) num *= 1000000000;
            totalCombo += num;
        }
        if (totalCombo + slangSum > 0) return Math.round(totalCombo + slangSum);
    }

    // 2. Angka numerik mandiri tanpa kata pengali (misal: "25000", "50.000", "1.500.000")
    const numericRegex = /\b(?:\d{1,3}(?:[.,]\d{3})+|\d{3,})\b/g;
    const numericMatches = lower.match(numericRegex);
    if (numericMatches && numericMatches.length > 0) {
        let maxVal = 0;
        for (const n of numericMatches) {
            const clean = n.replace(/[.,]/g, '');
            const val = parseInt(clean, 10);
            if (!isNaN(val) && val > maxVal) {
                maxVal = val;
            }
        }
        if (maxVal >= 100) return maxVal + slangSum;
    }

    // 3. Parser Kata Angka Penuh Bahasa Indonesia (termasuk pola "setengah")
    const baseWords = {
        'nol': 0, 'satu': 1, 'se': 1, 'dua': 2, 'tiga': 3, 'empat': 4,
        'lima': 5, 'enam': 6, 'tujuh': 7, 'delapan': 8, 'sembilan': 9
    };

    const tokens = lower.split(/[\s,.-]+/).filter(Boolean);
    let total = 0;
    let currentScaleVal = 0;
    let currentUnit = 0;
    let lastMultiplier = 0;

    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];

        if (t === 'setengah') {
            const next = tokens[i + 1] || '';
            if (['ribu', 'rb', 'juta', 'jt', 'miliar', 'milyar', 'ratus', 'puluh'].includes(next)) {
                // Pola: "dua setengah juta", "satu setengah ribu", "setengah juta"
                currentUnit = (currentUnit > 0 ? currentUnit : 0) + 0.5;
            } else if (lastMultiplier > 0) {
                // Pola: "sejuta setengah", "seribu setengah", "seratus setengah"
                total += 0.5 * lastMultiplier;
                lastMultiplier = 0;
            } else {
                currentUnit = (currentUnit > 0 ? currentUnit : 0) + 0.5;
            }
        } else if (t === 'sebelas') {
            currentScaleVal += 11;
            currentUnit = 0;
            lastMultiplier = 0;
        } else if (t === 'sepuluh') {
            currentScaleVal += 10;
            currentUnit = 0;
            lastMultiplier = 0;
        } else if (t === 'seratus') {
            currentScaleVal += 100;
            currentUnit = 0;
            lastMultiplier = 100;
        } else if (t === 'seribu') {
            total += (currentScaleVal > 0 ? currentScaleVal : 1) * 1000;
            currentScaleVal = 0;
            currentUnit = 0;
            lastMultiplier = 1000;
        } else if (t === 'sejuta') {
            total += (currentScaleVal > 0 ? currentScaleVal : 1) * 1000000;
            currentScaleVal = 0;
            currentUnit = 0;
            lastMultiplier = 1000000;
        } else if (baseWords[t] !== undefined) {
            currentUnit = baseWords[t];
        } else if (t === 'belas') {
            currentScaleVal += currentUnit + 10;
            currentUnit = 0;
            lastMultiplier = 0;
        } else if (t === 'puluh') {
            currentScaleVal += (currentUnit > 0 ? currentUnit : 1) * 10;
            currentUnit = 0;
            lastMultiplier = 10;
        } else if (t === 'ratus') {
            currentScaleVal += (currentUnit > 0 ? currentUnit : 1) * 100;
            currentUnit = 0;
            lastMultiplier = 100;
        } else if (['ribu', 'rb'].includes(t)) {
            currentScaleVal += currentUnit;
            currentUnit = 0;
            total += (currentScaleVal > 0 ? currentScaleVal : 1) * 1000;
            currentScaleVal = 0;
            lastMultiplier = 1000;
        } else if (['juta', 'jt'].includes(t)) {
            currentScaleVal += currentUnit;
            currentUnit = 0;
            total += (currentScaleVal > 0 ? currentScaleVal : 1) * 1000000;
            currentScaleVal = 0;
            lastMultiplier = 1000000;
        } else if (['miliar', 'milyar'].includes(t)) {
            currentScaleVal += currentUnit;
            currentUnit = 0;
            total += (currentScaleVal > 0 ? currentScaleVal : 1) * 1000000000;
            currentScaleVal = 0;
            lastMultiplier = 1000000000;
        }
    }

    currentScaleVal += currentUnit;
    total += currentScaleVal + slangSum;

    return Math.round(total);
}
window.parseIndonesianSpokenAmount = parseIndonesianSpokenAmount;

// ---- Parse voice text into transaction data (Type, Amount, Category, Wallet, Note) ----
function parseVoiceText(text) {
    const lower = (text || '').toLowerCase();
    const defaultWalletId = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id || '';
    voiceParsedData = {
        type: 'expense',
        amount: 0,
        category: '',
        walletId: defaultWalletId,
        note: ''
    };

    const selectedType = document.querySelector('input[name="voice-type"]:checked')?.value || 'auto';

    if (selectedType === 'auto') {
        if (/pemasukan|masuk|terima|gaji|bonus|dapat|pendapatan|hasil|untung|omzet|thr|dividen|komisi|dikasih/.test(lower)) {
            voiceParsedData.type = 'income';
        } else {
            voiceParsedData.type = 'expense';
        }
    } else {
        voiceParsedData.type = selectedType;
    }

    // Ekstraksi nominal
    voiceParsedData.amount = parseIndonesianSpokenAmount(text);

    // Deteksi Dompet dari ucapan ("pakai BCA", "lewat GoPay", "dari Tunai")
    if (Array.isArray(state.wallets) && state.wallets.length > 0) {
        const sortedWallets = [...state.wallets].sort((a, b) => (b.name || '').length - (a.name || '').length);
        for (const w of sortedWallets) {
            const wLower = (w.name || '').toLowerCase().trim();
            if (wLower && lower.includes(wLower)) {
                voiceParsedData.walletId = w.id;
                break;
            }
        }
    }

    // Deteksi kategori diperluas
    const categoryKeywords = {
        'makan': 'Makan & Minum', 'minum': 'Makan & Minum', 'sarapan': 'Makan & Minum', 'siang': 'Makan & Minum',
        'malam': 'Makan & Minum', 'jajan': 'Makan & Minum', 'kopi': 'Makan & Minum', 'nasi': 'Makan & Minum',
        'resto': 'Makan & Minum', 'bakso': 'Makan & Minum', 'mie': 'Makan & Minum', 'snack': 'Makan & Minum',
        'transportasi': 'Transportasi', 'bensin': 'Transportasi', 'ojek': 'Transportasi',
        'ojol': 'Transportasi', 'grab': 'Transportasi', 'gojek': 'Transportasi', 'parkir': 'Transportasi',
        'taxi': 'Transportasi', 'taksi': 'Transportasi', 'kereta': 'Transportasi', 'tol': 'Transportasi',
        'belanja': 'Belanja', 'beli': 'Belanja', 'baju': 'Belanja', 'sepatu': 'Belanja',
        'pasar': 'Belanja', 'indomaret': 'Belanja', 'alfamart': 'Belanja', 'skincare': 'Belanja',
        'tagihan': 'Tagihan', 'listrik': 'Tagihan', 'air': 'Tagihan', 'pdam': 'Tagihan',
        'internet': 'Tagihan', 'wifi': 'Tagihan', 'pulsa': 'Tagihan', 'kuota': 'Tagihan',
        'cicilan': 'Tagihan', 'bpjs': 'Tagihan', 'token': 'Tagihan',
        'hiburan': 'Hiburan', 'nonton': 'Hiburan', 'film': 'Hiburan', 'game': 'Hiburan', 'liburan': 'Hiburan',
        'gaji': 'Gaji', 'gajian': 'Gaji', 'bonus': 'Bonus', 'thr': 'Bonus',
        'usaha': 'Hasil Usaha', 'jualan': 'Hasil Usaha', 'omzet': 'Hasil Usaha', 'hadiah': 'Hadiah',
        'investasi': 'Investasi', 'saham': 'Investasi', 'reksadana': 'Investasi', 'dividen': 'Investasi',
        'sedekah': 'Sedekah', 'infaq': 'Sedekah', 'zakat': 'Sedekah', 'donasi': 'Sedekah',
        'transfer': 'Transfer', 'kirim': 'Transfer',
        'obat': 'Kesehatan', 'dokter': 'Kesehatan', 'rumah sakit': 'Kesehatan', 'apotek': 'Kesehatan', 'klinik': 'Kesehatan',
        'sekolah': 'Pendidikan', 'kuliah': 'Pendidikan', 'kursus': 'Pendidikan', 'buku': 'Pendidikan',
        'sewa': 'Sewa', 'kos': 'Sewa', 'kontrakan': 'Sewa',
        'laundry': 'Perawatan', 'cuci': 'Perawatan', 'potong rambut': 'Perawatan'
    };

    for (const [keyword, cat] of Object.entries(categoryKeywords)) {
        if (lower.includes(keyword)) {
            voiceParsedData.category = cat;
            break;
        }
    }

    if (!voiceParsedData.category) {
        voiceParsedData.category = voiceParsedData.type === 'income' ? 'Pemasukan Lainnya' : 'Pengeluaran Lainnya';
    }

    // Ringkasan catatan otomatis
    voiceParsedData.note = String(text || '').trim().slice(0, 80);

    // Sync ke UI kartu hasil + input edit langsung
    renderVoiceParsedToUI();
}
window.parseVoiceText = parseVoiceText;

function renderVoiceParsedToUI() {
    if (!voiceParsedData) return;
    const parsedResult = document.getElementById('voice-parsed-result');
    const parsedType = document.getElementById('voice-parsed-type');
    const parsedAmount = document.getElementById('voice-parsed-amount');
    const parsedCategory = document.getElementById('voice-parsed-category');

    if (parsedType) {
        parsedType.textContent = voiceParsedData.type === 'income' ? '📥 Pemasukan' : '📤 Pengeluaran';
        parsedType.className = 'voice-parsed-value ' + voiceParsedData.type;
    }
    if (parsedAmount) parsedAmount.textContent = formatCurrency(voiceParsedData.amount);
    if (parsedCategory) parsedCategory.textContent = voiceParsedData.category;

    const incPill = document.getElementById('voice-edit-type-income');
    const expPill = document.getElementById('voice-edit-type-expense');
    if (incPill) incPill.classList.toggle('active', voiceParsedData.type === 'income');
    if (incPill) incPill.classList.add('is-income');
    if (expPill) expPill.classList.toggle('active', voiceParsedData.type !== 'income');

    const amtEl = document.getElementById('voice-edit-amount');
    if (amtEl) amtEl.value = voiceParsedData.amount > 0 ? formatNumberWithDots(voiceParsedData.amount) : '';

    const catEl = document.getElementById('voice-edit-category');
    if (catEl) catEl.value = voiceParsedData.category || '';

    populateVoiceWalletSelect();
    const walEl = document.getElementById('voice-edit-wallet');
    if (walEl && voiceParsedData.walletId) walEl.value = voiceParsedData.walletId;

    const noteEl = document.getElementById('voice-edit-note');
    if (noteEl) noteEl.value = voiceParsedData.note || '';

    if (parsedResult) parsedResult.style.display = 'block';
}

window.setVoiceParsedType = function (type) {
    if (!voiceParsedData) voiceParsedData = { type: 'expense', amount: 0, category: '', walletId: '', note: '' };
    voiceParsedData.type = type === 'income' ? 'income' : 'expense';
    renderVoiceParsedToUI();
};

window.syncVoiceEditFields = function () {
    if (!voiceParsedData) return;
    const amtEl = document.getElementById('voice-edit-amount');
    const catEl = document.getElementById('voice-edit-category');
    const walEl = document.getElementById('voice-edit-wallet');
    const noteEl = document.getElementById('voice-edit-note');

    if (amtEl) voiceParsedData.amount = parseFormattedInput(amtEl.value);
    if (catEl) voiceParsedData.category = catEl.value.trim() || (voiceParsedData.type === 'income' ? 'Pemasukan Lainnya' : 'Pengeluaran Lainnya');
    if (walEl) voiceParsedData.walletId = walEl.value;
    if (noteEl) voiceParsedData.note = noteEl.value.trim();

    const parsedAmount = document.getElementById('voice-parsed-amount');
    const parsedCategory = document.getElementById('voice-parsed-category');
    if (parsedAmount) parsedAmount.textContent = formatCurrency(voiceParsedData.amount);
    if (parsedCategory) parsedCategory.textContent = voiceParsedData.category;
};

function saveVoiceTransaction() {
    syncVoiceEditFields();
    if (!voiceParsedData || voiceParsedData.amount <= 0) {
        showToast('Nominal tidak valid. Isi nominal pada kolom Nominal atau analisa ulang.', 'warning');
        return;
    }

    const chosenWalletId = voiceParsedData.walletId || state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id;

    // Validasi Anti-Minus
    if (voiceParsedData.type === 'expense') {
        const currentBal = getWalletBalance(chosenWalletId).balance;
        if (voiceParsedData.amount > currentBal) {
            const wName = state.wallets.find(w => w.id === chosenWalletId)?.name || 'Dompet';
            showToast(`Simpan voice note ditolak: Saldo "${wName}" tidak mencukupi! Sisa: ${formatCurrency(currentBal)}, Pengeluaran: ${formatCurrency(voiceParsedData.amount)}.`, 'danger');
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationError();
            return;
        }
    }

    const tx = {
        id: Date.now().toString(),
        type: voiceParsedData.type,
        amount: voiceParsedData.amount,
        category: voiceParsedData.category,
        note: voiceParsedData.note || '',
        date: new Date().toISOString().split('T')[0],
        source: 'voice',
        walletId: chosenWalletId,
        createdAt: new Date().toISOString()
    };

    state.transactions.push(tx);
    saveData(`${voiceParsedData.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} berhasil dicatat dari suara!`, 'success');
    if (typeof checkBudgetAlertAfterExpense === 'function') checkBudgetAlertAfterExpense(tx);

    // Add to voice history
    const transcriptText = document.getElementById('voice-transcript-text');
    voiceHistory.unshift({
        id: Date.now().toString(),
        date: new Date().toISOString(),
        transcript: transcriptText ? transcriptText.textContent.trim() : '',
        type: voiceParsedData.type,
        amount: voiceParsedData.amount,
        category: voiceParsedData.category,
        walletId: chosenWalletId
    });
    if (voiceHistory.length > 30) voiceHistory.pop();
    localStorage.setItem('cashflow_voice_history', JSON.stringify(voiceHistory));

    renderVoiceHistory();
    retryVoice();
}

function editVoiceManual() {
    syncVoiceEditFields();
    if (voiceParsedData) {
        if (voiceParsedData.type === 'income') {
            document.getElementById('type-income').checked = true;
        } else {
            document.getElementById('type-expense').checked = true;
        }
        updateCategoryChips(voiceParsedData.type);
        document.getElementById('amount').value = voiceParsedData.amount > 0 ? formatNumberWithDots(voiceParsedData.amount) : '';
        document.getElementById('category').value = voiceParsedData.category;
        document.getElementById('date').value = new Date().toISOString().split('T')[0];
        const walletSelect = document.getElementById('tx-wallet');
        if (walletSelect && voiceParsedData.walletId) walletSelect.value = voiceParsedData.walletId;
        const noteEl = document.getElementById('tx-note');
        if (noteEl) noteEl.value = voiceParsedData.note || '';
    }
    openModal('transaction-modal');
    retryVoice();
}

function retryVoice() {
    const transcriptCard = document.getElementById('voice-transcript-card');
    const parsedResult = document.getElementById('voice-parsed-result');
    const timerEl = document.getElementById('voice-timer');

    if (transcriptCard) transcriptCard.style.display = 'none';
    if (parsedResult) parsedResult.style.display = 'none';
    if (timerEl) timerEl.textContent = '00:00';
    voiceParsedData = null;
    voiceFinalTranscript = '';
    voiceInterimTranscript = '';
    voiceTimerSeconds = 0;
}

function renderVoiceHistory() {
    const list = document.getElementById('voice-history-list');
    const clearBtn = document.getElementById('clear-voice-history-btn');
    if (!list) return;

    if (clearBtn) {
        clearBtn.style.display = voiceHistory.length > 0 ? 'inline-flex' : 'none';
    }

    if (!voiceHistory.length) {
        list.innerHTML = emptyState(
            'mic',
            'Belum Ada Catatan Suara',
            'Gunakan suara Anda untuk mencatat transaksi secepat kilat.',
            '<button type="button" class="launchpad-btn" onclick="document.getElementById(\'voice-record-btn\')?.click()"><span class="material-symbols-outlined">mic</span> Rekam Suara</button>'
        );
        return;
    }

    list.innerHTML = voiceHistory.map((entry, idx) => {
        const d = new Date(entry.date);
        const dateStr = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
        const timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const typeIcon = entry.type === 'income' ? 'arrow_downward' : 'arrow_upward';
        const typeClass = entry.type === 'income' ? 'income' : 'expense';
        const walletName = state.wallets.find(w => w.id === entry.walletId)?.name || '';

        return `
        <div class="voice-history-card glass-card" style="display:flex; align-items:center; gap:10px;">
            <div class="voice-history-icon ${typeClass}">
                <span class="material-symbols-outlined">${typeIcon}</span>
            </div>
            <div class="voice-history-info" style="flex:1; min-width:0;">
                <span class="voice-history-category">${escapeHTML(entry.category)}${walletName ? ` · ${escapeHTML(walletName)}` : ''}</span>
                <span class="voice-history-date">${dateStr} · ${timeStr}</span>
                <span class="voice-history-transcript">${entry.transcript ? escapeHTML(entry.transcript.substring(0, 60)) : ''}</span>
            </div>
            <span class="voice-history-amount ${typeClass}">${formatCurrency(entry.amount)}</span>
            <button class="tx-delete-btn" onclick="deleteVoiceHistoryItem(${idx})" aria-label="Hapus riwayat suara" style="flex-shrink:0;">
                <span class="material-symbols-outlined">delete</span>
            </button>
        </div>`;
    }).join('');
}

window.deleteVoiceHistoryItem = async function (idx) {
    if (idx < 0 || idx >= voiceHistory.length) return;
    const ok = await showAppConfirm({
        title: 'Hapus Rekaman Suara',
        message: 'Hapus riwayat rekaman suara ini?',
        confirmText: 'Hapus',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;
    voiceHistory.splice(idx, 1);
    try {
        localStorage.setItem('cashflow_voice_history', JSON.stringify(voiceHistory));
    } catch (e) { }
    renderVoiceHistory();
    showToast('Riwayat voice note dihapus.', 'info');
};

window.clearAllVoiceHistory = async function () {
    if (voiceHistory.length === 0) return;
    const ok = await showAppConfirm({
        title: 'Bersihkan Riwayat Suara',
        message: 'Yakin ingin menghapus seluruh riwayat rekaman suara?',
        confirmText: 'Hapus Semua',
        tone: 'danger',
        icon: 'delete_sweep'
    });
    if (!ok) return;
    voiceHistory = [];
    try {
        localStorage.setItem('cashflow_voice_history', JSON.stringify(voiceHistory));
    } catch (e) { }
    renderVoiceHistory();
    showToast('Seluruh riwayat voice note berhasil dibersihkan.', 'info');
};

// =====================================================================
//  WALLET SYSTEM — Multi-Wallet Management
// =====================================================================

/**
 * Calculate balance for a specific wallet
 * @param {string} walletId
 * @param {object} [opts] - Optional filters: { month, year }
 * @returns {{ income: number, expense: number, balance: number }}
 */
function getWalletBalance(walletId, opts = {}) {
    let income = 0, expense = 0;
    state.transactions.forEach(tx => {
        if (tx.walletId !== walletId) return;
        if (opts.month !== undefined && opts.year !== undefined) {
            const d = parseLocalDate(tx.date);
            if (d.getMonth() !== opts.month || d.getFullYear() !== opts.year) return;
        }
        if (tx.type === 'income') income += Number(tx.amount);
        else expense += Number(tx.amount);
    });
    return { income, expense, balance: income - expense };
}

/**
 * Helper untuk menggelapkan / menerangkan warna hex untuk gradien kartu
 */
function adjustColor(hex, percent) {
    if (!hex || hex[0] !== '#') return '#072061';
    let num = parseInt(hex.slice(1), 16);
    if (isNaN(num)) return '#072061';
    let r = (num >> 16) + Math.round(255 * (percent / 100));
    let g = ((num >> 8) & 0x00FF) + Math.round(255 * (percent / 100));
    let b = (num & 0x0000FF) + Math.round(255 * (percent / 100));
    r = Math.min(255, Math.max(0, r));
    g = Math.min(255, Math.max(0, g));
    b = Math.min(255, Math.max(0, b));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function getWalletCardGradient(colorHex) {
    const safeColor = sanitizeHexColor(colorHex, '#072061');
    const hex = safeColor.toUpperCase();
    if (!hex || hex === '#072061') {
        return 'linear-gradient(135deg, #072061 0%, #113BA4 56%, #2558D9 100%)';
    }
    const paletteMap = {
        '#6366F1': 'linear-gradient(135deg, #3730A3 0%, #4F46E5 56%, #6366F1 100%)',
        '#10B981': 'linear-gradient(135deg, #065F46 0%, #059669 56%, #10B981 100%)',
        '#F59E0B': 'linear-gradient(135deg, #92400E 0%, #B45309 56%, #D97706 100%)',
        '#EC4899': 'linear-gradient(135deg, #831843 0%, #BE185D 56%, #DB2777 100%)',
        '#06B6D4': 'linear-gradient(135deg, #155E75 0%, #0E7490 56%, #0891B2 100%)',
        '#EF4444': 'linear-gradient(135deg, #7F1D1D 0%, #B91C1C 56%, #DC2626 100%)',
        '#8B5CF6': 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 56%, #7C3AED 100%)',
        '#F97316': 'linear-gradient(135deg, #9A3412 0%, #C2410C 56%, #EA580C 100%)'
    };
    if (paletteMap[hex]) return paletteMap[hex];
    const deep = adjustColor(safeColor, -28);
    const bright = adjustColor(safeColor, 14);
    return `linear-gradient(135deg, ${deep} 0%, ${safeColor} 56%, ${bright} 100%)`;
}

function formatCardNumber(w) {
    if (w.accountNumber && w.accountNumber.trim()) {
        const digits = w.accountNumber.trim().replace(/\s+/g, '');
        if (digits.length >= 8) {
            const first4 = digits.slice(0, 4);
            const last4 = digits.slice(-4);
            return `<span>${first4}</span><span>••••</span><span>••••</span><span>${last4}</span>`;
        }
        return `<span>••••</span><span>••••</span><span>••••</span><span>${digits.slice(-4).padStart(4, '0')}</span>`;
    }
    const maskedNum = (w.id || '5678').slice(-4).padStart(4, '0');
    return `<span>••••</span><span>••••</span><span>••••</span><span>${maskedNum}</span>`;
}

/**
 * Render wallet carousel on dashboard
 * Menampilkan kartu rekening & dompet sesuai warna pilihan dompet dengan kilau putih minimal.
 */
function renderWalletCarousel() {
    const container = document.getElementById('wallet-carousel');
    if (!container) return;

    if (!state.wallets || state.wallets.length === 0) {
        state.wallets = [{ ...DEFAULT_WALLET }];
    }

    const hasDefault = state.wallets.some(w => w.isDefault);
    if (!hasDefault && state.wallets.length > 0) {
        state.wallets[0].isDefault = true;
    }

    const sortedWallets = [...state.wallets].sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));

    let html = sortedWallets.map(w => {
        const allTime = getWalletBalance(w.id);
        const cardGradient = getWalletCardGradient(w.color);
        const accentColor = sanitizeHexColor(w.color, '#5889FA');
        const typeMeta = (typeof getWalletTypeMeta === 'function')
            ? getWalletTypeMeta(w)
            : { key: 'cash', label: 'Tunai', shortBadge: 'TUNAI', cardSubLabel: 'Dompet Tunai', icon: 'wallet' };
        const walletIconName = escapeHTML(w.icon || typeMeta.icon || 'wallet');
        const defaultBadge = w.isDefault
            ? `<span class="virtual-card-chip-tag is-primary-wallet"><span class="vc-primary-dot"></span>Utama · ${escapeHTML(typeMeta.shortBadge)}</span>`
            : `<span class="virtual-card-chip-tag"><span class="vc-wallet-accent-dot" style="background:${accentColor};"></span>${escapeHTML(typeMeta.shortBadge)}</span>`;

        return `
        <div class="exec-virtual-card ${w.isDefault ? 'is-default' : ''}" onclick="app.switchTab('wallets')" style="background:${cardGradient};" role="button" aria-label="Dompet ${escapeHTML(w.name)}">
            <div class="virtual-card-top">
                <div class="virtual-card-left-badges">
                    <div class="emv-chip" title="EMV Smart Chip">
                        <div class="chip-line horizontal"></div>
                        <div class="chip-line vertical"></div>
                    </div>
                    <span class="vc-type-icon-pill" title="${escapeHTML(typeMeta.label)}" aria-hidden="true">
                        <span class="material-symbols-outlined">${walletIconName}</span>
                    </span>
                </div>
                <div class="virtual-card-brand">
                    ${defaultBadge}
                </div>
            </div>
            <div class="virtual-card-number">
                ${formatCardNumber(w)}
            </div>
            <div class="virtual-card-bottom">
                <div class="virtual-card-col">
                    <span class="vc-sub-label">${escapeHTML(typeMeta.cardSubLabel)}</span>
                    <span class="vc-holder-name">${escapeHTML(w.name)}</span>
                </div>
                <div class="virtual-card-col text-right">
                    <span class="vc-sub-label">Saldo Aktif</span>
                    <span class="vc-balance-text">${formatBalanceDisplay(allTime.balance)}</span>
                </div>
            </div>
        </div>`;
    }).join('');

    html += `
    <div class="exec-virtual-card exec-virtual-card--add" onclick="openWalletModal()" role="button" aria-label="Tambah dompet baru">
        <div class="vc-add-medallion">
            <span class="material-symbols-outlined" style="font-size:24px;">add</span>
        </div>
        <span class="vc-add-title">Tambah Rekening / Dompet</span>
        <span class="vc-add-sub">Akun bank, e-wallet, atau kas</span>
    </div>`;

    container.innerHTML = html;
}

// ============================================================
// --- WALLET MANAGEMENT & SELECTORS ---
// ============================================================

async function copyWalletAccountNumber(walletId, triggerBtn = null) {
    const wallet = state.wallets.find(w => w.id === walletId);
    if (!wallet) return;
    const rawNumber = String(wallet.accountNumber || '').trim();
    if (!rawNumber) {
        editWallet(wallet.id, true);
        showToast('Tambahkan nomor rekening terlebih dahulu.', 'info');
        return;
    }

    let copied = false;
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(rawNumber);
            copied = true;
        }
    } catch (e) { }

    if (!copied && typeof document !== 'undefined' && document.body) {
        try {
            const ta = document.createElement('textarea');
            ta.value = rawNumber;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            document.body.removeChild(ta);
        } catch (e) { }
    }

    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    if (triggerBtn) {
        const prevHtml = triggerBtn.innerHTML;
        triggerBtn.classList.add('is-copied');
        triggerBtn.innerHTML = '<span class="material-symbols-outlined">check</span><span>Tersalin</span>';
        setTimeout(() => {
            triggerBtn.classList.remove('is-copied');
            triggerBtn.innerHTML = prevHtml;
        }, 1800);
    }
    showToast(`Nomor rekening ${wallet.name} disalin: ${rawNumber}`, 'success');
}
window.copyWalletAccountNumber = copyWalletAccountNumber;

/**
 * Render wallets management page
 */
function renderWalletsPage() {
    const list = document.getElementById('wallets-list');
    const totalEl = document.getElementById('wallets-total-balance');
    if (!list) return;

    let grandTotal = 0;
    state.wallets.forEach(w => {
        const bal = getWalletBalance(w.id);
        grandTotal += bal.balance;
    });

    if (totalEl) totalEl.textContent = formatBalanceDisplay(grandTotal);

    if (state.wallets.length === 0) {
        list.innerHTML = emptyState('account_balance_wallet', 'Belum ada dompet');
        return;
    }

    const now = new Date();

    list.innerHTML = state.wallets.map(w => {
        const allTime = getWalletBalance(w.id);
        const monthStats = getWalletBalance(w.id, { month: now.getMonth(), year: now.getFullYear() });
        const txCount = state.transactions.filter(tx => tx.walletId === w.id).length;
        const accNumber = String(w.accountNumber || '').trim();
        const typeMeta = (typeof getWalletTypeMeta === 'function')
            ? getWalletTypeMeta(w)
            : { label: 'Tunai', icon: 'wallet' };
        const walletIconName = escapeHTML(w.icon || typeMeta.icon || 'wallet');
        return `
        <div class="wallet-list-item ${w.isDefault ? 'is-primary-card' : ''}">
            <div class="wallet-card-header">
                <div class="wallet-list-icon" style="background:${sanitizeHexColor(w.color, '#5889FA')};">
                    <span class="material-symbols-outlined">${walletIconName}</span>
                </div>
                <div class="wallet-list-title-wrap">
                    <div class="wallet-list-name-row">
                        <span class="wallet-list-name">${escapeHTML(w.name)}</span>
                        ${w.isDefault ? '<span class="wallet-list-badge is-primary"><span class="material-symbols-outlined" style="font-size:11px;">workspace_premium</span>Utama</span>' : ''}
                        <span class="wallet-list-type-pill">${escapeHTML(typeMeta.label)}</span>
                    </div>
                    <span class="wallet-list-tx-count">${txCount} transaksi</span>
                </div>
                <div class="wallet-list-balance-wrap">
                    <span class="wallet-list-balance">${formatBalanceDisplay(allTime.balance)}</span>
                </div>
            </div>

            <div class="wallet-account-strip">
                ${accNumber ? `
                    <div class="wallet-account-pill">
                        <span class="material-symbols-outlined wallet-acc-icon">credit_card</span>
                        <span class="wallet-acc-label">No. Rek:</span>
                        <span class="wallet-acc-val">${escapeHTML(accNumber)}</span>
                    </div>
                    <button type="button" class="wallet-copy-btn" onclick="event.stopPropagation(); copyWalletAccountNumber('${escapeJsAttrArg(w.id)}', this)" aria-label="Salin nomor rekening ${escapeHTML(w.name)}">
                        <span class="material-symbols-outlined">content_copy</span>
                        <span>Salin</span>
                    </button>
                ` : `
                    <button type="button" class="wallet-add-acc-btn" onclick="event.stopPropagation(); editWallet('${escapeJsAttrArg(w.id)}', true)">
                        <span class="material-symbols-outlined">add_card</span>
                        <span>Tambah Nomor Rekening</span>
                    </button>
                `}
            </div>

            <div class="wallet-card-footer">
                <div class="wallet-list-sub">
                    <span class="wl-stat income">
                        <span class="material-symbols-outlined">arrow_downward</span>
                        ${formatCurrency(monthStats.income)}
                    </span>
                    <span class="wl-stat expense">
                        <span class="material-symbols-outlined">arrow_upward</span>
                        ${formatCurrency(monthStats.expense)}
                    </span>
                </div>
                <div class="wallet-list-actions">
                    ${!w.isDefault ? `<button type="button" class="icon-btn" onclick="event.stopPropagation(); setDefaultWallet('${escapeJsAttrArg(w.id)}')" aria-label="Set default" title="Jadikan Dompet Utama"><span class="material-symbols-outlined">star</span></button>` : ''}
                    <button type="button" class="icon-btn" onclick="event.stopPropagation(); editWallet('${escapeJsAttrArg(w.id)}')" aria-label="Edit dompet" title="Edit"><span class="material-symbols-outlined">edit</span></button>
                    ${!w.isDefault ? `<button type="button" class="icon-btn is-danger" onclick="event.stopPropagation(); deleteWallet('${escapeJsAttrArg(w.id)}')" aria-label="Hapus dompet" title="Hapus"><span class="material-symbols-outlined">delete</span></button>` : ''}
                </div>
            </div>
        </div>`;
    }).join('');

    applyStagger(list);
}

/**
 * Populate wallet select dropdowns (transaction modal, transfer modal, scan OCR)
 */
function populateWalletSelectors() {
    const txWalletSelect = document.getElementById('tx-wallet');
    const transferFrom = document.getElementById('transfer-from');
    const transferTo = document.getElementById('transfer-to');
    const scanLiveSelect = document.getElementById('scan-live-wallet-select');
    const scanPageSelect = document.getElementById('scan-wallet-select');
    const scanResultSelect = document.getElementById('scan-result-wallet-select');
    const balMap = (typeof computeWalletBalancesMap === 'function') ? computeWalletBalancesMap() : null;

    const options = state.wallets.map(w => {
        const bal = balMap ? (balMap[w.id]?.balance || 0) : getWalletBalance(w.id).balance;
        return `<option value="${w.id}" data-balance="${bal}">${escapeHTML(w.name)} (${formatCurrency(bal)})</option>`;
    }).join('');
    const compactOptions = state.wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('');

    if (txWalletSelect) txWalletSelect.innerHTML = options;
    if (transferFrom) transferFrom.innerHTML = options;
    if (transferTo) {
        transferTo.innerHTML = options;
        if (state.wallets.length > 1) {
            transferTo.selectedIndex = 1;
        }
    }

    const activeScanWallet = typeof getSelectedScanWalletId === 'function' ? getSelectedScanWalletId() : (state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id);
    if (scanLiveSelect) {
        scanLiveSelect.innerHTML = compactOptions;
        if (activeScanWallet) scanLiveSelect.value = activeScanWallet;
    }
    if (scanPageSelect) {
        scanPageSelect.innerHTML = options;
        if (activeScanWallet) scanPageSelect.value = activeScanWallet;
    }
    if (scanResultSelect) {
        scanResultSelect.innerHTML = options;
        if (activeScanWallet) scanResultSelect.value = activeScanWallet;
    }
    if (typeof syncScanLiveControls === 'function') syncScanLiveControls();
    const txFilterWallet = document.getElementById('tx-wallet-filter');
    if (txFilterWallet) {
        const prevFilter = txFilterWallet.value || 'all';
        txFilterWallet.innerHTML = '<option value="all">Semua Dompet</option>' +
            state.wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('');
        if (prevFilter === 'all' || state.wallets.some(w => w.id === prevFilter)) {
            txFilterWallet.value = prevFilter;
        }
    }
    if (typeof populateVoiceWalletSelect === 'function') populateVoiceWalletSelect();
    updateTransferBalancePreview();
}

/**
 * Tukar pilihan dompet asal dan tujuan
 */
function swapTransferWallets() {
    const fromSelect = document.getElementById('transfer-from');
    const toSelect = document.getElementById('transfer-to');
    if (!fromSelect || !toSelect) return;
    const temp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = temp;
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    updateTransferBalancePreview();
}
window.swapTransferWallets = swapTransferWallets;

/**
 * Update real-time balance preview in transfer modal
 */
function updateTransferBalancePreview() {
    const fromSelect = document.getElementById('transfer-from');
    const toSelect = document.getElementById('transfer-to');
    const amountInput = document.getElementById('transfer-amount');
    const feeInput = document.getElementById('transfer-fee');
    const fromEl = document.getElementById('preview-from-balance');
    const toEl = document.getElementById('preview-to-balance');
    if (!fromSelect || !toSelect || !fromEl || !toEl) return;

    const fromId = fromSelect.value;
    const toId = toSelect.value;
    const amount = parseFormattedInput(amountInput?.value);
    const fee = parseFormattedInput(feeInput?.value);

    const fromWallet = state.wallets.find(w => w.id === fromId);
    const toWallet = state.wallets.find(w => w.id === toId);
    if (!fromWallet || !toWallet) {
        fromEl.textContent = '-';
        toEl.textContent = '-';
        return;
    }

    const fromCurrent = getWalletBalance(fromId).balance;
    const toCurrent = getWalletBalance(toId).balance;

    const totalDeduction = amount + fee;
    const fromAfter = fromCurrent - totalDeduction;
    const toAfter = toCurrent + amount;

    fromEl.innerHTML = `${formatCurrency(fromCurrent)} &rarr; <span style="font-weight:700; color:${fromAfter < 0 ? '#EF4444' : 'var(--text-primary)'}">${formatCurrency(fromAfter)}</span>`;
    toEl.innerHTML = `${formatCurrency(toCurrent)} &rarr; <span style="font-weight:700; color:#10B981;">${formatCurrency(toAfter)}</span>`;
}
window.updateTransferBalancePreview = updateTransferBalancePreview;

function syncWalletDefaultSwitchUI() {
    const chk = document.getElementById('wallet-is-default');
    const sw = document.getElementById('wallet-default-switch');
    const card = document.getElementById('wallet-default-toggle-card');
    const isOn = !!(chk && chk.checked);
    if (sw) sw.classList.toggle('active', isOn);
    if (card) {
        card.classList.toggle('is-active', isOn);
        card.setAttribute('aria-checked', isOn ? 'true' : 'false');
    }
    updateWalletModalPreview();
}

window.toggleWalletDefaultSwitch = function () {
    const chk = document.getElementById('wallet-is-default');
    if (!chk) return;
    chk.checked = !chk.checked;
    syncWalletDefaultSwitchUI();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.selectWalletModalType = function (wType, silent = false) {
    const typeMeta = (typeof getWalletTypeMeta === 'function')
        ? getWalletTypeMeta(wType || 'cash')
        : { key: 'cash', shortBadge: 'TUNAI', icon: 'wallet' };
    const typeInput = document.getElementById('wallet-type-input');
    if (typeInput) typeInput.value = typeMeta.key;
    document.querySelectorAll('#wallet-type-picker .wallet-type-opt').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.wtype === typeMeta.key);
    });
    updateWalletModalPreview();
    if (!silent && typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function updateWalletModalPreview() {
    const card = document.getElementById('wallet-live-preview-card');
    const nameEl = document.getElementById('wallet-preview-name');
    const accEl = document.getElementById('wallet-preview-acc');
    const iconEl = document.getElementById('wallet-preview-icon');
    const typeBadgeEl = document.getElementById('wallet-preview-type-badge');
    const defBadgeEl = document.getElementById('wallet-preview-default-badge');

    const rawName = (document.getElementById('wallet-name')?.value || '').trim();
    const rawAcc = (document.getElementById('wallet-account-number')?.value || '').trim();
    const wType = document.getElementById('wallet-type-input')?.value || 'cash';
    const typeMeta = (typeof getWalletTypeMeta === 'function')
        ? getWalletTypeMeta(wType)
        : { label: 'Tunai', shortBadge: 'TUNAI', icon: 'wallet' };
    const activeIcon = typeMeta.icon || 'wallet';
    const activeColor = document.querySelector('#wallet-color-picker .wallet-color-opt.active')?.dataset.color || '#6366F1';
    const isDef = !!(document.getElementById('wallet-is-default')?.checked);

    if (card) card.style.background = getWalletCardGradient(activeColor);
    if (nameEl) nameEl.textContent = rawName || `${typeMeta.label} Baru`;
    if (accEl) accEl.textContent = rawAcc ? `No. Rek / Akun: ${rawAcc}` : `${typeMeta.label} · Siap digunakan`;
    if (iconEl) iconEl.textContent = activeIcon;
    if (typeBadgeEl) typeBadgeEl.textContent = typeMeta.shortBadge;
    if (defBadgeEl) defBadgeEl.style.display = isDef ? 'inline-flex' : 'none';
}
window.updateWalletModalPreview = updateWalletModalPreview;

/**
 * Open wallet modal (for create or edit)
 */
function openWalletModal(editId = null) {
    const title = document.getElementById('wallet-modal-title');
    const sub = document.getElementById('wallet-modal-subtitle');
    const submitTxt = document.getElementById('wallet-submit-text');
    const editIdInput = document.getElementById('wallet-edit-id');
    const nameInput = document.getElementById('wallet-name');
    const accInput = document.getElementById('wallet-account-number');
    const defaultCheck = document.getElementById('wallet-is-default');

    if (editId) {
        const wallet = state.wallets.find(w => w.id === editId);
        if (!wallet) return;
        if (title) title.textContent = 'Edit Dompet';
        if (sub) sub.textContent = 'Perbarui detail, jenis, atau tampilan dompet';
        if (submitTxt) submitTxt.textContent = 'Perbarui Dompet';
        editIdInput.value = editId;
        nameInput.value = wallet.name;
        if (accInput) accInput.value = wallet.accountNumber || '';
        if (defaultCheck) defaultCheck.checked = wallet.isDefault || false;

        const resolvedType = (typeof resolveWalletType === 'function') ? resolveWalletType(wallet) : 'cash';
        window.selectWalletModalType(resolvedType, true);

        const colorBtns = Array.from(document.querySelectorAll('#wallet-color-picker .wallet-color-opt'));
        let hasColorMatch = false;
        colorBtns.forEach(btn => {
            const match = btn.dataset.color === wallet.color;
            if (match) hasColorMatch = true;
            btn.classList.toggle('active', match);
        });
        if (!hasColorMatch && colorBtns[0]) colorBtns[0].classList.add('active');
    } else {
        if (title) title.textContent = 'Tambah Dompet';
        if (sub) sub.textContent = 'Atur akun tunai, rekening bank, atau e-wallet';
        if (submitTxt) submitTxt.textContent = 'Simpan Dompet';
        editIdInput.value = '';
        nameInput.value = '';
        if (accInput) accInput.value = '';
        if (defaultCheck) defaultCheck.checked = (state.wallets.length === 0);

        document.querySelectorAll('#wallet-color-picker .wallet-color-opt').forEach((btn, i) => {
            btn.classList.toggle('active', i === 0);
        });
        window.selectWalletModalType('cash', true);
    }

    syncWalletDefaultSwitchUI();
    const scrollArea = document.querySelector('#wallet-modal .wallet-form-scroll-area');
    if (scrollArea) scrollArea.scrollTop = 0;
    openModal('wallet-modal');
}

window.openWalletModal = openWalletModal;

/**
 * Open transfer modal (Tambah Baru)
 */
function openTransferModal() {
    populateWalletSelectors();
    if (state.wallets.length < 2) {
        showToast('Minimal 2 dompet untuk transfer. Buat dompet baru dulu.', 'warning');
        return;
    }
    const editIdInput = document.getElementById('transfer-edit-id');
    if (editIdInput) editIdInput.value = '';
    const title = document.getElementById('transfer-modal-title');
    if (title) title.textContent = 'Transfer Antar Dompet';
    const submitText = document.getElementById('transfer-submit-text');
    if (submitText) submitText.textContent = 'Transfer Sekarang';

    document.getElementById('transfer-amount').value = '';
    const feeInput = document.getElementById('transfer-fee');
    if (feeInput) feeInput.value = '';
    const noteInput = document.getElementById('transfer-note');
    if (noteInput) noteInput.value = '';
    const dateInput = document.getElementById('transfer-date');
    if (dateInput) dateInput.valueAsDate = new Date();

    updateTransferBalancePreview();
    openModal('transfer-modal');
}

window.openTransferModal = openTransferModal;

/**
 * Open transfer modal in edit mode
 */
function openTransferModalForEdit(tx) {
    populateWalletSelectors();
    const editIdInput = document.getElementById('transfer-edit-id');
    if (editIdInput) editIdInput.value = tx.id;
    const title = document.getElementById('transfer-modal-title');
    if (title) title.textContent = 'Edit Transfer Antar Dompet';
    const submitText = document.getElementById('transfer-submit-text');
    if (submitText) submitText.textContent = 'Perbarui Transfer';

    const pairTx = state.transactions.find(t => t.id === tx.transferPairId);
    const outTx = tx.type === 'expense' ? tx : pairTx;
    const inTx = tx.type === 'income' ? tx : pairTx;

    const fromSelect = document.getElementById('transfer-from');
    const toSelect = document.getElementById('transfer-to');
    if (fromSelect && outTx) fromSelect.value = outTx.walletId;
    if (toSelect && inTx) toSelect.value = inTx.walletId;

    document.getElementById('transfer-amount').value = formatNumberWithDots(tx.amount || 0);
    const feeInput = document.getElementById('transfer-fee');
    if (feeInput) feeInput.value = (outTx && outTx.transferFeeAmount) ? formatNumberWithDots(outTx.transferFeeAmount) : '';
    const noteInput = document.getElementById('transfer-note');
    if (noteInput) noteInput.value = tx.note || '';
    const dateInput = document.getElementById('transfer-date');
    if (dateInput) dateInput.value = tx.date || new Date().toISOString().split('T')[0];

    updateTransferBalancePreview();
    openModal('transfer-modal');
}

window.openTransferModalForEdit = openTransferModalForEdit;

/**
 * Edit wallet
 */
function editWallet(id, focusAccount = false) {
    openWalletModal(id);
    if (focusAccount) {
        setTimeout(() => {
            const accInput = document.getElementById('wallet-account-number');
            if (accInput) accInput.focus();
        }, 220);
    }
}

window.editWallet = editWallet;

/**
 * Delete wallet (moves transactions to default wallet first)
 */
async function deleteWallet(id) {
    const wallet = state.wallets.find(w => w.id === id);
    if (!wallet) return;
    if (wallet.isDefault) {
        showToast('Tidak bisa menghapus dompet utama', 'warning');
        return;
    }

    const txCount = state.transactions.filter(tx => tx.walletId === id).length;
    const confirmMsg = txCount > 0
        ? `Hapus "${wallet.name}"? ${txCount} transaksi akan dipindah ke dompet utama.`
        : `Hapus "${wallet.name}"?`;

    const ok = await showAppConfirm({
        title: 'Hapus Dompet',
        message: confirmMsg,
        confirmText: 'Hapus Dompet',
        tone: 'danger',
        icon: 'delete'
    });
    if (!ok) return;

    // Move transactions to default wallet
    const defaultId = state.wallets.find(w => w.isDefault)?.id || state.wallets[0]?.id;
    state.transactions.forEach(tx => {
        if (tx.walletId === id) tx.walletId = defaultId;
    });

    // Remove wallet
    state.wallets = state.wallets.filter(w => w.id !== id);
    saveData(`"${wallet.name}" berhasil dihapus`, 'success');
}

window.deleteWallet = deleteWallet;

/**
 * Set a wallet as the default
 */
function setDefaultWallet(id) {
    state.wallets.forEach(w => {
        w.isDefault = (w.id === id);
    });
    const wallet = state.wallets.find(w => w.id === id);
    saveData(`"${wallet.name}" dijadikan dompet utama`, 'success');
}

window.setDefaultWallet = setDefaultWallet;

// ---- Bind wallet color picker and form ----
document.addEventListener('DOMContentLoaded', () => {
    // Color picker
    document.querySelectorAll('#wallet-color-picker .wallet-color-opt').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#wallet-color-picker .wallet-color-opt').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            updateWalletModalPreview();
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
        });
    });

    // Wallet default toggle keyboard access
    const defToggleCard = document.getElementById('wallet-default-toggle-card');
    if (defToggleCard) {
        defToggleCard.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                window.toggleWalletDefaultSwitch();
            }
        });
    }

    // Wallet form submit
    const walletForm = document.getElementById('wallet-form');
    if (walletForm) {
        walletForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const editId = document.getElementById('wallet-edit-id').value;
            const name = document.getElementById('wallet-name').value.trim();
            const accountNumber = document.getElementById('wallet-account-number')?.value.trim() || '';
            const walletType = document.getElementById('wallet-type-input')?.value || 'cash';
            const typeMeta = (typeof getWalletTypeMeta === 'function')
                ? getWalletTypeMeta(walletType)
                : { icon: 'wallet' };
            const icon = typeMeta.icon || 'wallet';
            const color = document.querySelector('#wallet-color-picker .wallet-color-opt.active')?.dataset.color || '#6366F1';
            const isDefault = document.getElementById('wallet-is-default')?.checked || false;

            if (!name) {
                showToast('Masukkan nama dompet', 'warning');
                return;
            }

            if (isDefault) {
                state.wallets.forEach(w => { w.isDefault = false; });
            }

            const safeWalletColor = sanitizeHexColor(color, '#5889FA');
            if (editId) {
                // Edit existing
                const wallet = state.wallets.find(w => w.id === editId);
                if (wallet) {
                    wallet.name = name;
                    wallet.accountNumber = accountNumber;
                    wallet.walletType = walletType;
                    wallet.icon = icon;
                    wallet.color = safeWalletColor;
                    if (isDefault) wallet.isDefault = true;
                    saveData(`"${name}" berhasil diperbarui`, 'success');
                }
            } else {
                // Create new
                const newWallet = {
                    id: 'w_' + Date.now().toString(),
                    name: name,
                    accountNumber: accountNumber,
                    walletType: walletType,
                    icon: icon,
                    color: safeWalletColor,
                    isDefault: isDefault || (state.wallets.length === 0)
                };
                state.wallets.push(newWallet);
                saveData(`Dompet "${name}" berhasil dibuat!`, 'success');
            }

            closeModal('wallet-modal');
            walletForm.reset();
        });
    }

    // Transfer form submit (Logika Transfer Komprehensif & Atomik)
    const transferForm = document.getElementById('transfer-form');
    if (transferForm) {
        transferForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const editId = document.getElementById('transfer-edit-id')?.value;
            const fromId = document.getElementById('transfer-from').value;
            const toId = document.getElementById('transfer-to').value;
            const amount = parseFormattedInput(document.getElementById('transfer-amount').value);
            const fee = parseFormattedInput(document.getElementById('transfer-fee')?.value);
            const date = document.getElementById('transfer-date')?.value || new Date().toISOString().split('T')[0];
            const note = document.getElementById('transfer-note')?.value.trim();

            if (fromId === toId) {
                showToast('Pilih dompet tujuan yang berbeda dengan dompet sumber', 'warning');
                return;
            }
            if (!amount || amount <= 0) {
                showToast('Masukkan nominal transfer yang valid', 'warning');
                return;
            }

            const fromWallet = state.wallets.find(w => w.id === fromId);
            const toWallet = state.wallets.find(w => w.id === toId);
            if (!fromWallet || !toWallet) return;

            // Check sufficient balance
            let currentFromBalance = getWalletBalance(fromId).balance;
            if (editId) {
                const oldTx = state.transactions.find(t => t.id === editId);
                const oldPair = oldTx ? state.transactions.find(t => t.id === oldTx.transferPairId) : null;
                const oldOut = oldTx?.type === 'expense' ? oldTx : oldPair;
                if (oldOut && oldOut.walletId === fromId) {
                    currentFromBalance += Number(oldOut.amount) + Number(oldOut.transferFeeAmount || 0);
                }
            }

            const totalRequired = amount + fee;
            if (currentFromBalance < totalRequired) {
                showToast(`Saldo ${fromWallet.name} tidak cukup (${formatCurrency(currentFromBalance)} vs ${formatCurrency(totalRequired)})`, 'warning');
                return;
            }

            if (editId) {
                // Bersihkan pasangan transaksi transfer lama secara atomik
                const oldTx = state.transactions.find(t => t.id === editId);
                const pairId = oldTx?.transferPairId;
                const feeId = oldTx?.transferFeeId;
                state.transactions = state.transactions.filter(t =>
                    t.id !== editId &&
                    t.id !== pairId &&
                    (!feeId || t.id !== feeId) &&
                    t.transferPairId !== editId
                );
            }

            const transferSessionId = 'trf_' + Date.now().toString();
            const outId = transferSessionId + '_out';
            const inId = transferSessionId + '_in';
            const feeId = fee > 0 ? (transferSessionId + '_fee') : null;

            // 1. Pengeluaran dari dompet sumber (Internal transfer)
            state.transactions.push({
                id: outId,
                type: 'expense',
                amount: amount,
                category: `Transfer ke ${toWallet.name}`,
                date: date,
                walletId: fromId,
                source: 'transfer',
                isTransfer: true,
                isInternalTransfer: true,
                transferPairId: inId,
                transferFeeId: feeId,
                transferFeeAmount: fee,
                note: note || `Transfer saldo ke ${toWallet.name}`
            });

            // 2. Pemasukan ke dompet tujuan (Internal transfer)
            state.transactions.push({
                id: inId,
                type: 'income',
                amount: amount,
                category: `Transfer dari ${fromWallet.name}`,
                date: date,
                walletId: toId,
                source: 'transfer',
                isTransfer: true,
                isInternalTransfer: true,
                transferPairId: outId,
                transferFeeId: feeId,
                transferFeeAmount: fee,
                note: note || `Transfer saldo dari ${fromWallet.name}`
            });

            // 3. Biaya admin transfer (Pengeluaran riil eksternal, jika ada)
            if (fee > 0) {
                state.transactions.push({
                    id: feeId,
                    type: 'expense',
                    amount: fee,
                    category: 'Biaya Admin Transfer',
                    date: date,
                    walletId: fromId,
                    source: 'transfer_fee',
                    isTransfer: true,
                    isInternalTransfer: false, // Tercatat sebagai beban pengeluaran riil
                    transferPairId: outId,
                    note: `Biaya transfer dari ${fromWallet.name} ke ${toWallet.name}`
                });
            }

            saveData(editId ? 'Transfer berhasil diperbarui!' : `Transfer ${formatCurrency(amount)} ke "${toWallet.name}" berhasil!`, 'success');
            closeModal('transfer-modal');
            transferForm.reset();
        });
    }
});

// =====================================================================
//  ANALYTICS — Advanced Trend Analytics
//  Filters: 1 day, 1 week, 1 month, 3 months, 6 months, 1 year
// =====================================================================

let currentAnalyticsRange = '1m';
let analyticsTrendChart = null;
let analyticsCategoryChart = null;
let analyticsBreakdownChart = null;

/**
 * Get start date for a given range code
 */
function getAnalyticsStartDate(range) {
    const now = new Date();
    now.setHours(23, 59, 59, 999);
    const start = new Date(now);

    switch (range) {
        case '1d': start.setDate(start.getDate() - 1); break;
        case '1w': start.setDate(start.getDate() - 7); break;
        case '1m': start.setMonth(start.getMonth() - 1); break;
        case '3m': start.setMonth(start.getMonth() - 3); break;
        case '6m': start.setMonth(start.getMonth() - 6); break;
        case '1y': start.setFullYear(start.getFullYear() - 1); break;
    }
    start.setHours(0, 0, 0, 0);
    return start;
}

/**
 * Get range label for display
 */
function getRangeLabel(range) {
    const labels = { '1d': '1 Hari Terakhir', '1w': '7 Hari Terakhir', '1m': '1 Bulan Terakhir', '3m': '3 Bulan Terakhir', '6m': '6 Bulan Terakhir', '1y': '1 Tahun Terakhir' };
    return labels[range] || range;
}

/**
 * Set analytics time range and re-render
 */
function setAnalyticsRange(range) {
    currentAnalyticsRange = range;
    // Update chip active state
    document.querySelectorAll('.analytics-chip').forEach(chip => {
        chip.classList.toggle('active', chip.dataset.range === range);
    });
    renderAnalytics();
}

window.setAnalyticsRange = setAnalyticsRange;

/**
 * Filter transactions by date range
 */
function getFilteredTransactions(range) {
    const startDate = getAnalyticsStartDate(range);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    return state.transactions.filter(tx => {
        if (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return false;
        const d = parseLocalDate(tx.date);
        return d >= startDate && d <= endOfDay;
    });
}

// ============================================================
// --- EXECUTIVE MONTHLY EVALUATION & STATEMENT INVOICE ---
// ============================================================

let currentEvalMonth = new Date().getMonth();
let currentEvalYear = new Date().getFullYear();
let currentEvalStoryTab = 'diagnosis'; // 'diagnosis' | 'spending' | 'recommendation' | 'projection'
let currentStatementFilter = 'all'; // 'all' | 'expense' | 'income'
let lastEvalStats = null;

window.initMonthlyEvalSelectors = function () {
    const monthSelect = document.getElementById('monthly-eval-month');
    const yearSelect = document.getElementById('monthly-eval-year');
    if (monthSelect) monthSelect.value = currentEvalMonth;
    if (yearSelect) yearSelect.value = currentEvalYear;
};

window.onMonthlyEvalPeriodChange = function () {
    const monthSelect = document.getElementById('monthly-eval-month');
    const yearSelect = document.getElementById('monthly-eval-year');
    if (monthSelect) currentEvalMonth = parseInt(monthSelect.value, 10);
    if (yearSelect) currentEvalYear = parseInt(yearSelect.value, 10);
    renderMonthlyEvaluation();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.openMonthlyEvalPeriodPicker = function () {
    const monthSelect = document.getElementById('monthly-eval-month');
    if (monthSelect) {
        if (typeof JagaSakuPickers !== 'undefined' && typeof JagaSakuPickers.openSelect === 'function') {
            JagaSakuPickers.openSelect(monthSelect);
        } else {
            monthSelect.focus();
            try { monthSelect.showPicker(); } catch (e) { }
        }
    }
};

window.switchEvalStoryTab = function (tabName) {
    currentEvalStoryTab = tabName;
    document.querySelectorAll('.eval-story-chip').forEach(chip => {
        chip.classList.toggle('active', chip.getAttribute('data-tab') === tabName);
    });
    if (lastEvalStats) {
        renderEvalStoryContent(tabName, lastEvalStats);
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.selection();
};

function renderEvalStoryContent(tab, stats) {
    const box = document.getElementById('eval-story-content');
    if (!box) return;

    const {
        periodLabel, totalIncome, totalExpense, netCashflow, savingsRate,
        catMap, sortedCats, prevExpense, dailyBurnRate, projectedExpense,
        daysInMonth, daysElapsed
    } = stats;

    let html = '';

    if (totalIncome === 0 && totalExpense === 0) {
        html = `
            <div style="display:flex; align-items:center; gap:8px; color:var(--text-secondary);">
                <span class="material-symbols-outlined" style="font-size:24px; color:var(--accent-azure);">edit_note</span>
                <span>Belum ada catatan mutasi keuangan pada periode <strong>${periodLabel}</strong>. Catat transaksi pemasukan atau pengeluaran untuk mengaktifkan analisa personal interaktif ini.</span>
            </div>
        `;
        box.innerHTML = html;
        return;
    }

    if (tab === 'diagnosis') {
        const isBreakEven = netCashflow === 0 && totalIncome > 0;
        const runwayStatus = netCashflow > 0
            ? `<span style="color:#10B981; font-weight:700;">Surplus (${savingsRate}% tersimpan)</span>`
            : (isBreakEven
                ? `<span style="color:#D97706; font-weight:700;">Impas · Rp 0 sisa (0% tersimpan)</span>`
                : `<span style="color:#EF4444; font-weight:700;">Defisit Kas (${formatCurrency(Math.abs(netCashflow))})</span>`);

        let toneText = '';
        if (netCashflow > 0 && savingsRate >= 30) {
            toneText = `Kondisi keuangan Anda bulan ini berada pada <strong>posisi prima dan sangat sehat</strong>. Pemasukan Anda berhasil menutup seluruh kebutuhan sekaligus mengamankan cadangan tabungan sebesar <strong>${formatCurrency(netCashflow)}</strong>.`;
        } else if (netCashflow > 0 && savingsRate >= 15) {
            toneText = `Arus kas terpantau <strong>sehat dan surplus</strong> (${savingsRate}% tersimpan). Pertahankan disiplin belanja agar bantalan tabungan terus bertumbuh.`;
        } else if (netCashflow > 0) {
            toneText = `Arus kas masih <strong>surplus tipis</strong> sebesar <strong>${formatCurrency(netCashflow)}</strong> (${savingsRate}% tersimpan). Usahakan sisihkan minimal 20% uang masuk untuk tabungan.`;
        } else if (isBreakEven) {
            toneText = `<strong>Seluruh pemasukan bulan ini habis terpakai (impas 100%)</strong> tanpa menyisakan tabungan. Satu kebutuhan mendadak dapat langsung memicu defisit kas.`;
        } else {
            toneText = `Perhatian! Arus kas bulan ini mengalami <strong>tekanan defisit</strong>. Pengeluaran telah melampaui batas pemasukan. Diperlukan penyesuaian belanja pada sisa periode.`;
        }

        html = `
            <div style="margin-bottom:8px; line-height:1.55;">
                ${toneText}
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:rgba(0,0,0,0.03); padding:10px; border-radius:10px; margin-top:8px;">
                <div>
                    <div style="font-size:0.7rem; color:var(--text-secondary);">Status Bersih:</div>
                    <div style="font-size:0.88rem;">${runwayStatus}</div>
                </div>
                <div>
                    <div style="font-size:0.7rem; color:var(--text-secondary);">Laju Belanja Rata-Rata:</div>
                    <div style="font-size:0.88rem; font-weight:700;">${formatCurrency(Math.round(dailyBurnRate))}/hari</div>
                </div>
            </div>
        `;
    } else if (tab === 'spending') {
        if (sortedCats.length === 0) {
            html = `<div>Tidak ada pos pengeluaran yang tercatat pada periode ini.</div>`;
        } else {
            const topCat = sortedCats[0];
            const topPct = totalExpense > 0 ? Math.round((topCat[1] / totalExpense) * 100) : 0;
            html = `
                <div style="margin-bottom:10px; line-height:1.55;">
                    Pengeluaran terbesar Anda terpusat pada kategori <strong>${escapeHTML(topCat[0])}</strong> sebesar <strong>${formatCurrency(topCat[1])}</strong> (${topPct}% dari total belanja).
                </div>
                <div style="display:flex; flex-direction:column; gap:6px;">
            `;
            sortedCats.slice(0, 3).forEach((item, idx) => {
                const pct = totalExpense > 0 ? Math.round((item[1] / totalExpense) * 100) : 0;
                html += `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 0; border-bottom:1px dashed var(--border-color); font-size:0.78rem;">
                        <span>${idx + 1}. ${escapeHTML(item[0])} <span style="color:var(--text-secondary); font-size:0.72rem;">(${pct}%)</span></span>
                        <strong style="font-variant-numeric:tabular-nums;">${formatCurrency(item[1])}</strong>
                    </div>
                `;
            });
            html += `</div>`;
        }
    } else if (tab === 'recommendation') {
        if (netCashflow > 0) {
            const safeInvest = Math.round(netCashflow * 0.4);
            html = `
                <div style="margin-bottom:8px; line-height:1.55;">
                    💡 <strong>Langkah Finansial Cerdas:</strong>
                </div>
                <ul style="margin:0; padding-left:18px; line-height:1.6; font-size:0.8rem;">
                    <li>Amankan surplus <strong>${formatCurrency(safeInvest)}</strong> (40% sisa kas) langsung ke rekening dana darurat atau tabungan.</li>
                    <li>Pertahankan batas belanja harian maksimum di angka <strong>${formatCurrency(Math.round(dailyBurnRate * 1.05))}/hari</strong> hingga akhir bulan.</li>
                    <li>Evaluasi pengeluaran di kategori <strong>${sortedCats[0] ? escapeHTML(sortedCats[0][0]) : 'terbesar'}</strong> untuk memperbesar rasio tabungan bulan depan.</li>
                </ul>
            `;
        } else if (netCashflow === 0 && totalIncome > 0) {
            const targetReserve = Math.round(totalIncome * 0.2);
            html = `
                <div style="margin-bottom:8px; line-height:1.55;">
                    ⚠️ <strong>Saran Agar Tidak Habis 100%:</strong>
                </div>
                <ul style="margin:0; padding-left:18px; line-height:1.6; font-size:0.8rem;">
                    <li>Pasang target sisihkan <strong>${formatCurrency(targetReserve)}</strong> (20% dari uang masuk) langsung di awal saat menerima gaji berikutnya.</li>
                    <li>Evaluasi &amp; kurangi 10–15% pada pos terbesar Anda (<strong>${sortedCats[0] ? escapeHTML(sortedCats[0][0]) : 'Belanja'}</strong>) untuk menciptakan ruang tabungan.</li>
                    <li>Aktifkan <strong>Anggaran Bulanan</strong> agar JagaSaku memberi alarm sebelum sisa kas menyentuh Rp 0.</li>
                </ul>
            `;
        } else {
            const excess = Math.abs(netCashflow);
            html = `
                <div style="margin-bottom:8px; line-height:1.55;">
                    🚨 <strong>Tindakan Pemulihan Segera:</strong>
                </div>
                <ul style="margin:0; padding-left:18px; line-height:1.6; font-size:0.8rem;">
                    <li>Arus kas minus <strong>${formatCurrency(excess)}</strong>. Terapkan jeda 48 jam sebelum melakukan pembelian non-primer.</li>
                    <li>Pangkas pengeluaran pada pos <strong>${sortedCats[0] ? escapeHTML(sortedCats[0][0]) : 'Lain-lain'}</strong> sebesar minimal 15%.</li>
                    <li>Batasi sisa belanja harian di angka maksimal <strong>${formatCurrency(Math.max(20000, Math.round(dailyBurnRate * 0.7)))}/hari</strong> untuk menekan pelebaran defisit.</li>
                </ul>
            `;
        }
    } else if (tab === 'projection') {
        const isCurrentMonth = (currentEvalMonth === new Date().getMonth() && currentEvalYear === new Date().getFullYear());
        const daysRemaining = isCurrentMonth ? Math.max(0, daysInMonth - daysElapsed) : 0;
        const projectedNet = totalIncome - projectedExpense;

        html = `
            <div style="margin-bottom:8px; line-height:1.55;">
                ${isCurrentMonth
                ? `Dengan sisa <strong>${daysRemaining} hari</strong> di bulan ini dan rata-rata pengeluaran <strong>${formatCurrency(Math.round(dailyBurnRate))}/hari</strong>, estimasi total belanja tutup bulan diproyeksikan mencapai <strong>${formatCurrency(Math.round(projectedExpense))}</strong>.`
                : `Periode ini telah ditutup dengan total realisasi belanja sebesar <strong>${formatCurrency(totalExpense)}</strong> dan rata-rata harian <strong>${formatCurrency(Math.round(dailyBurnRate))}/hari</strong>.`
            }
            </div>
            <div style="background:rgba(88,137,250,0.08); border-left:3px solid var(--accent-azure); padding:8px 12px; border-radius:8px; font-size:0.78rem;">
                ${projectedNet >= 0
                ? `🎯 Proyeksi sisa kas tutup bulan: <strong style="color:#10B981;">+${formatCurrency(projectedNet)}</strong>. Target surplus aman terkendali!`
                : `⚠️ Potensi defisit tutup bulan: <strong style="color:#EF4444;">${formatCurrency(projectedNet)}</strong>. Waspadai pengeluaran tidak terduga!`
            }
            </div>
        `;
    }

    box.innerHTML = html;
}

window.renderMonthlyEvaluation = function () {
    const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    const targetMonth = currentEvalMonth;
    const targetYear = currentEvalYear;
    const periodLabel = `${monthNames[targetMonth]} ${targetYear}`;

    let totalIncome = 0;
    let totalExpense = 0;
    const catMap = {};

    state.transactions.forEach(tx => {
        if (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return;
        const d = parseLocalDate(tx.date);
        if (d.getMonth() === targetMonth && d.getFullYear() === targetYear) {
            const amt = Number(tx.amount) || 0;
            if (tx.type === 'income') {
                totalIncome += amt;
            } else if (tx.type === 'expense') {
                totalExpense += amt;
                const cat = tx.category || 'Lain-lain';
                catMap[cat] = (catMap[cat] || 0) + amt;
            }
        }
    });

    const netCashflow = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.max(0, Math.round((netCashflow / totalIncome) * 100)) : 0;

    let badgeText = 'Belum Ada Data';
    let badgeClass = 'stabil';
    let badgeEmoji = '🧭';

    if (totalIncome === 0 && totalExpense === 0) {
        badgeText = 'Belum Ada Data';
        badgeClass = 'stabil';
        badgeEmoji = '🧭';
    } else if (netCashflow > 0 && savingsRate >= 35) {
        badgeText = 'Kondisi Prima';
        badgeClass = 'prima';
        badgeEmoji = '💎';
    } else if (netCashflow > 0 && savingsRate >= 20) {
        badgeText = 'Kondisi Stabil';
        badgeClass = 'prima';
        badgeEmoji = '🚀';
    } else if (netCashflow > 0) {
        badgeText = 'Surplus Tipis';
        badgeClass = 'waspada';
        badgeEmoji = '⚡';
    } else if (netCashflow === 0 && totalIncome > 0) {
        badgeText = 'Kas Impas (0% Sisa)';
        badgeClass = 'waspada';
        badgeEmoji = '⚠️';
    } else {
        badgeText = 'Alarm Defisit';
        badgeClass = 'defisit';
        badgeEmoji = '🚨';
    }

    const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

    // Prev month comparison
    let prevMonth = targetMonth - 1;
    let prevYear = targetYear;
    if (prevMonth < 0) {
        prevMonth = 11;
        prevYear -= 1;
    }
    let prevExpense = 0;
    state.transactions.forEach(tx => {
        if (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return;
        const d = parseLocalDate(tx.date);
        if (d.getMonth() === prevMonth && d.getFullYear() === prevYear && tx.type === 'expense') {
            prevExpense += Number(tx.amount) || 0;
        }
    });

    // Daily calculations
    const now = new Date();
    const isCurrentMonth = (targetMonth === now.getMonth() && targetYear === now.getFullYear());
    const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const daysElapsed = isCurrentMonth ? Math.min(now.getDate(), daysInMonth) : daysInMonth;
    const dailyBurnRate = daysElapsed > 0 ? (totalExpense / daysElapsed) : 0;
    const projectedExpense = dailyBurnRate * daysInMonth;

    lastEvalStats = {
        targetMonth, targetYear, periodLabel,
        totalIncome, totalExpense, netCashflow, savingsRate,
        catMap, sortedCats, prevExpense,
        daysInMonth, daysElapsed, dailyBurnRate, projectedExpense
    };

    // Update DOM Elements (3 Metrik Perilaku Belanja Insight tanpa duplikasi Kesehatan Keuangan)
    const badgeEl = document.getElementById('eval-health-badge');
    const badgeEmojiEl = document.getElementById('eval-health-emoji');
    const badgeTextEl = document.getElementById('eval-health-badge-text');
    const headlineEl = document.getElementById('eval-headline-story');
    const burnEl = document.getElementById('eval-daily-burn');
    const momEl = document.getElementById('eval-mom-trend');
    const topCatEl = document.getElementById('eval-top-category');

    if (badgeEl && badgeTextEl) {
        badgeEl.className = `eval-health-badge ${badgeClass}`;
        if (badgeEmojiEl) badgeEmojiEl.textContent = badgeEmoji;
        badgeTextEl.textContent = badgeText;
    }

    if (headlineEl) {
        if (totalIncome === 0 && totalExpense === 0) {
            headlineEl.innerHTML = `Selamat datang di evaluasi <strong>${periodLabel}</strong>! Belum ada mutasi kas tercatat. Mulai input transaksi Anda untuk mengaktifkan pemantauan otomatis.`;
        } else if (netCashflow > 0 && savingsRate >= 20) {
            headlineEl.innerHTML = `✨ Pola belanja di <strong>${periodLabel}</strong> terkelola dengan baik! Laju belanja rata-rata <strong>${formatCurrency(Math.round(dailyBurnRate))}/hari</strong> dengan sisa kas tetap positif (${savingsRate}%).`;
        } else if (netCashflow > 0) {
            headlineEl.innerHTML = `⚡ Arus kas <strong>${periodLabel}</strong> masih positif tipis (sisa <strong>${formatCurrency(netCashflow)}</strong> / ${savingsRate}%). Atur pos terbesar Anda agar tabungan mendekati 20%.`;
        } else if (netCashflow === 0 && totalIncome > 0) {
            headlineEl.innerHTML = `⚠️ Seluruh uang masuk di <strong>${periodLabel}</strong> (<strong>${formatCurrency(totalIncome)}</strong>) habis terpakai (sisa <strong>Rp 0</strong>) dengan laju belanja <strong>${formatCurrency(Math.round(dailyBurnRate))}/hari</strong>.`;
        } else {
            headlineEl.innerHTML = `⚠️ Pola pengeluaran <strong>${periodLabel}</strong> melampaui pemasukan dengan laju <strong>${formatCurrency(Math.round(dailyBurnRate))}/hari</strong>. Tinjau pos terboros di bawah ini.`;
        }
    }

    if (burnEl) {
        burnEl.textContent = formatCurrency(Math.round(dailyBurnRate));
        burnEl.style.color = 'var(--accent-azure)';
    }
    if (momEl) {
        if (prevExpense === 0 && totalExpense === 0) {
            momEl.textContent = '-';
            momEl.style.color = 'var(--text-secondary)';
        } else if (prevExpense === 0) {
            momEl.textContent = 'Data Baru';
            momEl.style.color = 'var(--accent-azure)';
        } else {
            const momPct = Math.round(((totalExpense - prevExpense) / prevExpense) * 100);
            if (momPct < 0) {
                momEl.textContent = `▼ ${Math.abs(momPct)}%`;
                momEl.style.color = '#10B981';
            } else if (momPct > 0) {
                momEl.textContent = `▲ +${momPct}%`;
                momEl.style.color = '#EF4444';
            } else {
                momEl.textContent = '0% (Stabil)';
                momEl.style.color = 'var(--accent-azure)';
            }
        }
    }
    if (topCatEl) {
        if (sortedCats.length > 0 && totalExpense > 0) {
            const topName = sortedCats[0][0];
            const topPct = Math.round((sortedCats[0][1] / totalExpense) * 100);
            const shortName = topName.length > 12 ? topName.slice(0, 11) + '…' : topName;
            topCatEl.textContent = `${shortName} (${topPct}%)`;
            topCatEl.style.color = '#F59E0B';
        } else {
            topCatEl.textContent = '-';
            topCatEl.style.color = 'var(--text-secondary)';
        }
    }

    renderEvalStoryContent(currentEvalStoryTab, lastEvalStats);
};

// ============================================================
// JURNAL KAS & DOKUMEN AUDIT JAGASAKU (PILIHAN 1)
// ============================================================

let currentStatementWallet = 'all';
let currentStatementSearch = '';

function getStatementCategoryEmoji(categoryName, txType) {
    if (!categoryName) return txType === 'income' ? '💵' : '💸';
    const cat = categoryName.toLowerCase();
    if (cat.includes('kopi') || cat.includes('cafe') || cat.includes('kafe') || cat.includes('matcha') || cat.includes('boba')) return '☕';
    if (cat.includes('makan') || cat.includes('minum') || cat.includes('kuliner') || cat.includes('food') || cat.includes('resto') || cat.includes('warung') || cat.includes('jajan')) return '🍽️';
    if (cat.includes('belanja') || cat.includes('market') || cat.includes('supermarket') || cat.includes('mall') || cat.includes('sembako') || cat.includes('mart')) return '🛍️';
    if (cat.includes('transport') || cat.includes('bensin') || cat.includes('bbm') || cat.includes('ojek') || cat.includes('grab') || cat.includes('gojek') || cat.includes('parkir') || cat.includes('tol')) return '🚗';
    if (cat.includes('gaji') || cat.includes('salary') || cat.includes('upah') || cat.includes('income') || cat.includes('freelance') || cat.includes('usaha')) return '💼';
    if (cat.includes('listrik') || cat.includes('air') || cat.includes('wifi') || cat.includes('internet') || cat.includes('tagihan') || cat.includes('pln') || cat.includes('pulsa') || cat.includes('kuota')) return '⚡';
    if (cat.includes('sehat') || cat.includes('obat') || cat.includes('apotek') || cat.includes('dokter') || cat.includes('klinik') || cat.includes('rumah sakit')) return '🏥';
    if (cat.includes('libur') || cat.includes('hotel') || cat.includes('wisata') || cat.includes('travel') || cat.includes('tiket')) return '✈️';
    if (cat.includes('hiburan') || cat.includes('game') || cat.includes('nonton') || cat.includes('bioskop') || cat.includes('rekreasi') || cat.includes('netflix')) return '🎮';
    if (cat.includes('pendidikan') || cat.includes('kursus') || cat.includes('buku') || cat.includes('sekolah') || cat.includes('kuliah')) return '🎓';
    if (cat.includes('invest') || cat.includes('saham') || cat.includes('reksadana') || cat.includes('crypto') || cat.includes('emas') || cat.includes('tabung')) return '📈';
    if (cat.includes('transfer') || cat.includes('kirim')) return '🔁';
    if (cat.includes('sedekah') || cat.includes('donasi') || cat.includes('zakat') || cat.includes('infaq')) return '🤲';
    if (cat.includes('hadiah') || cat.includes('gift') || cat.includes('bonus') || cat.includes('cashback') || cat.includes('refund')) return '🎁';
    if (cat.includes('rumah') || cat.includes('sewa') || cat.includes('kos') || cat.includes('kontrak')) return '🏠';
    if (cat.includes('olahraga') || cat.includes('gym') || cat.includes('fitness')) return '🏋️';
    return txType === 'income' ? '💵' : '💸';
}
window.getStatementCategoryEmoji = getStatementCategoryEmoji;

function getWalletMetaById(walletId) {
    if (!walletId || !state.wallets) return { name: 'Dompet Utama', color: '#5889FA' };
    const w = state.wallets.find(x => x.id === walletId);
    return w ? { name: w.name, color: sanitizeHexColor(w.color, '#5889FA') } : { name: 'Dompet Utama', color: '#5889FA' };
}

function populateStatementWalletDropdown() {
    const sel = document.getElementById('statement-wallet-filter');
    if (!sel) return;
    const prevVal = currentStatementWallet || 'all';
    sel.innerHTML = `<option value="all">Semua Dompet</option>` + (state.wallets || []).map(w =>
        `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`
    ).join('');
    const stillExists = prevVal === 'all' || (state.wallets || []).some(w => w.id === prevVal);
    currentStatementWallet = stillExists ? prevVal : 'all';
    sel.value = currentStatementWallet;
}

window.filterStatementWallet = function (walletId) {
    currentStatementWallet = walletId || 'all';
    renderMonthlyStatementLedger();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.selection();
};

window.filterStatementSearch = function (query) {
    currentStatementSearch = String(query || '').trim().toLowerCase();
    renderMonthlyStatementLedger();
};

window.filterStatementLedger = function (filterType) {
    currentStatementFilter = filterType;
    document.querySelectorAll('.statement-filter-pill').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-filter') === filterType);
    });
    renderMonthlyStatementLedger();
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.selection();
};

function sortTransactionsNewestFirst(list) {
    const idxMap = new Map();
    (state.transactions || []).forEach((tx, idx) => idxMap.set(tx, idx));
    return [...(list || [])].sort((a, b) => {
        const dateCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
        if (dateCmp !== 0) return dateCmp;
        const ca = a?.createdAt ? Date.parse(a.createdAt) : NaN;
        const cb = b?.createdAt ? Date.parse(b.createdAt) : NaN;
        if (Number.isFinite(cb) && Number.isFinite(ca) && cb !== ca) return cb - ca;
        const na = Number(a?.id);
        const nb = Number(b?.id);
        if (Number.isFinite(nb) && Number.isFinite(na) && nb !== na) return nb - na;
        const ia = idxMap.has(a) ? idxMap.get(a) : -1;
        const ib = idxMap.has(b) ? idxMap.get(b) : -1;
        if (ib !== ia) return ib - ia;
        return String(b?.id || '').localeCompare(String(a?.id || ''));
    });
}
window.sortTransactionsNewestFirst = sortTransactionsNewestFirst;

function getMonthlyStatementAuditData() {
    const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const targetMonth = currentEvalMonth;
    const targetYear = currentEvalYear;
    const periodLabel = `${monthNames[targetMonth]} ${targetYear}`;

    let periodTxs = (state.transactions || []).filter(tx => {
        if (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return false;
        const d = parseLocalDate(tx.date);
        return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    });

    if (currentStatementWallet && currentStatementWallet !== 'all') {
        periodTxs = periodTxs.filter(t => (t.walletId || 'w_default') === currentStatementWallet);
    }

    let scopeIncome = 0;
    let scopeExpense = 0;
    periodTxs.forEach(tx => {
        const amt = Number(tx.amount) || 0;
        if (tx.type === 'income') scopeIncome += amt;
        else scopeExpense += amt;
    });
    const scopeNet = scopeIncome - scopeExpense;

    let visibleTxs = periodTxs;
    if (currentStatementFilter === 'expense') {
        visibleTxs = visibleTxs.filter(t => t.type === 'expense');
    } else if (currentStatementFilter === 'income') {
        visibleTxs = visibleTxs.filter(t => t.type === 'income');
    }

    if (currentStatementSearch) {
        visibleTxs = visibleTxs.filter(t => {
            const hay = `${t.category || ''} ${t.note || ''} ${getWalletMetaById(t.walletId).name}`.toLowerCase();
            return hay.includes(currentStatementSearch);
        });
    }

    visibleTxs = sortTransactionsNewestFirst(visibleTxs);

    const dateGroups = {};
    visibleTxs.forEach(tx => {
        const dStr = tx.date;
        if (!dateGroups[dStr]) dateGroups[dStr] = [];
        dateGroups[dStr].push(tx);
    });
    const sortedDates = Object.keys(dateGroups).sort((a, b) => b.localeCompare(a));

    const walletLabel = currentStatementWallet && currentStatementWallet !== 'all'
        ? getWalletMetaById(currentStatementWallet).name
        : 'Semua Dompet';

    return {
        periodLabel,
        walletLabel,
        periodTxs,
        visibleTxs,
        dateGroups,
        sortedDates,
        scopeIncome,
        scopeExpense,
        scopeNet
    };
}

window.renderMonthlyStatementLedger = function () {
    const container = document.getElementById('statement-ledger-content');
    const audit = getMonthlyStatementAuditData();

    const elInc = document.getElementById('statement-total-income');
    const elExp = document.getElementById('statement-total-expense');
    const elBal = document.getElementById('statement-hero-net-balance');
    if (elInc) elInc.textContent = formatCurrency(audit.scopeIncome);
    if (elExp) elExp.textContent = formatCurrency(audit.scopeExpense);
    if (elBal) {
        elBal.textContent = (audit.scopeNet < 0 ? '- ' : '+ ') + formatCurrency(Math.abs(audit.scopeNet));
        elBal.style.color = audit.scopeNet < 0 ? 'var(--danger-color)' : 'var(--success-color)';
    }

    if (!container) return;

    if (audit.visibleTxs.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding:36px 16px; color:var(--text-secondary);">
                <div style="font-size:2.3rem; line-height:1; margin-bottom:10px;" aria-hidden="true">📓</div>
                <div style="font-size:0.86rem; font-weight:700;">Tidak ada entri jurnal kas</div>
                <div style="font-size:0.75rem; margin-top:4px;">Belum ada mutasi transaksi yang cocok pada filter periode ini.</div>
            </div>
        `;
        return;
    }

    let html = '';

    audit.sortedDates.forEach(dateStr => {
        const dayTxs = audit.dateGroups[dateStr];
        let daySubtotal = 0;
        dayTxs.forEach(t => {
            const amt = Number(t.amount) || 0;
            daySubtotal += (t.type === 'income' ? amt : -amt);
        });

        const dObj = parseLocalDate(dateStr);
        const dayLabel = dObj.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });

        const daySubtotalEmoji = daySubtotal < 0 ? '🔴' : '🟢';
        const daySubtotalText = (daySubtotal < 0 ? '- ' : '+ ') + formatCurrency(Math.abs(daySubtotal));
        const daySubtotalColor = daySubtotal < 0 ? 'var(--danger-color)' : 'var(--success-color)';

        html += `
            <div class="statement-date-group-header">
                <span>📅 ${dayLabel}</span>
                <span class="statement-date-subtotal" style="color:${daySubtotalColor};">${daySubtotalEmoji} ${daySubtotalText}</span>
            </div>
        `;

        dayTxs.forEach(t => {
            const isExp = t.type === 'expense';
            const emojiGlyph = getStatementCategoryEmoji(t.category, t.type);
            const wMeta = getWalletMetaById(t.walletId);
            const rawNote = (t.note || '').trim();
            const sourceTag = t.source === 'scan'
                ? '📸 Scan Struk'
                : (t.source === 'voice' ? '🎙️ Suara' : (t.recurringRuleId ? '🔁 Rutin' : ''));
            const formattedAmount = (isExp ? '- ' : '+ ') + formatCurrency(t.amount);
            const amountClass = isExp ? 'expense' : 'income';

            html += `
                <div class="journal-entry-row">
                    <div class="journal-entry-icon ${isExp ? 'is-expense' : 'is-income'}">
                        <span class="journal-emoji-glyph" aria-hidden="true">${emojiGlyph}</span>
                    </div>
                    <div class="statement-item-details">
                        <div class="statement-item-category">${escapeHTML(t.category || (isExp ? 'Pengeluaran' : 'Pemasukan'))}</div>
                        <div class="journal-entry-meta">
                            <span class="journal-wallet-tag">
                                <span class="journal-wallet-dot" style="background:${sanitizeHexColor(wMeta.color, '#5889FA')};"></span>
                                ${escapeHTML(wMeta.name)}
                            </span>
                            ${sourceTag ? `<span class="journal-source-badge">${sourceTag}</span>` : ''}
                        </div>
                        ${rawNote ? `<div class="journal-entry-note">${escapeHTML(rawNote)}</div>` : ''}
                    </div>
                    <div class="statement-item-amount ${amountClass}">
                        ${formattedAmount}
                    </div>
                </div>
            `;
        });
    });

    container.innerHTML = html;
};

window.openMonthlyInvoiceModal = function () {
    const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const periodLabel = `${monthNames[currentEvalMonth]} ${currentEvalYear}`;

    const elTime = document.getElementById('statement-last-update-time');
    if (elTime) {
        const now = new Date();
        const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        elTime.textContent = `Dicatat lokal • Update ${timeStr}`;
    }

    const elSub = document.getElementById('statement-brand-subtitle');
    if (elSub) {
        elSub.textContent = periodLabel;
    }

    currentStatementFilter = 'all';
    currentStatementWallet = 'all';
    currentStatementSearch = '';
    const searchEl = document.getElementById('statement-search-input');
    if (searchEl) searchEl.value = '';

    populateStatementWalletDropdown();
    document.querySelectorAll('.statement-filter-pill').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-filter') === 'all');
    });

    renderMonthlyStatementLedger();

    openModal('monthly-invoice-modal');
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

function sanitizePdfAscii(str) {
    return String(str || '')
        .replace(/[\u00A0\u202F]/g, ' ')
        .replace(/[^\x20-\x7E]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

function escapePdfString(str) {
    return sanitizePdfAscii(str)
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');
}

function buildJournalPrintableHtml(audit) {
    const safeAudit = audit || getMonthlyStatementAuditData();
    const userName = escapeHTML(state.profile?.name || 'Pengguna JagaSaku');
    const generatedAt = new Date().toLocaleString('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const netPrefix = safeAudit.scopeNet < 0 ? '- ' : '+ ';
    const netText = netPrefix + formatCurrency(Math.abs(safeAudit.scopeNet));

    let rowsHtml = '';
    if (safeAudit.sortedDates.length === 0) {
        rowsHtml = `<tr><td colspan="4" style="text-align:center; padding:24px; color:#64748b;">Tidak ada transaksi tercatat pada filter ini.</td></tr>`;
    } else {
        safeAudit.sortedDates.forEach(dateStr => {
            const dayTxs = safeAudit.dateGroups[dateStr];
            let daySub = 0;
            dayTxs.forEach(t => { daySub += (t.type === 'income' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0)); });
            const dObj = parseLocalDate(dateStr);
            const dayLabel = dObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            const subTxt = (daySub < 0 ? '- ' : '+ ') + formatCurrency(Math.abs(daySub));
            rowsHtml += `<tr class="date-row"><td colspan="3">${escapeHTML(dayLabel)}</td><td class="amt ${daySub < 0 ? 'exp' : 'inc'}">${escapeHTML(subTxt)}</td></tr>`;

            dayTxs.forEach(t => {
                const isExp = t.type === 'expense';
                const wName = getWalletMetaById(t.walletId).name;
                const src = t.source === 'scan' ? 'Scan Struk' : (t.source === 'voice' ? 'Suara' : (t.recurringRuleId ? 'Rutin' : 'Manual'));
                const note = (t.note || '').trim();
                const amtTxt = (isExp ? '- ' : '+ ') + formatCurrency(t.amount);
                rowsHtml += `<tr>
                    <td><div class="cat">${escapeHTML(t.category || (isExp ? 'Pengeluaran' : 'Pemasukan'))}</div>${note ? `<div class="note">${escapeHTML(note)}</div>` : ''}</td>
                    <td>${escapeHTML(wName)}</td>
                    <td><span class="src">${escapeHTML(src)}</span></td>
                    <td class="amt ${isExp ? 'exp' : 'inc'}">${escapeHTML(amtTxt)}</td>
                </tr>`;
            });
        });
    }

    return `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>JagaSaku - Jurnal Kas ${escapeHTML(safeAudit.periodLabel)}</title><style>
@page { size: A4 portrait; margin: 14mm; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 11px; line-height: 1.45; }
.hdr { background: #072061; color: #ffffff; padding: 14px 18px; border-radius: 10px; display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
.hdr h1 { margin: 0 0 3px; font-size: 16px; letter-spacing: 0.02em; }
.hdr p { margin: 0; font-size: 10.5px; color: #cbd5e1; }
.sum { display: table; width: 100%; border-collapse: separate; border-spacing: 8px 0; margin: 0 -8px 12px; }
.sum-cell { display: table-cell; width: 33.33%; border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 12px; background: #f8fafc; }
.sum-lbl { font-size: 9.5px; color: #475569; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px; }
.sum-val { font-size: 13px; font-weight: 800; }
.inc { color: #15803d; } .exp { color: #b91c1c; }
table.ledger { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; }
table.ledger th { background: #eff6ff; color: #072061; font-size: 10px; text-transform: uppercase; padding: 8px 10px; text-align: left; border-bottom: 1.5px solid #93c5fd; }
table.ledger th.amt { text-align: right; }
table.ledger td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
tr.date-row td { background: #f1f5f9; font-weight: 800; color: #1e293b; border-top: 1.5px solid #cbd5e1; }
td.amt { text-align: right; font-weight: 800; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cat { font-weight: 700; color: #0f172a; }
.note { font-size: 9.5px; color: #64748b; margin-top: 2px; }
.src { display: inline-block; padding: 1px 6px; border-radius: 999px; background: #e0f2fe; color: #0369a1; font-size: 9.5px; font-weight: 700; }
.ftr { margin-top: 12px; font-size: 9.5px; color: #64748b; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
</style></head><body>
<div class="hdr"><div><h1>JAGASAKU · JURNAL KAS &amp; AUDIT</h1><p>Pemilik: ${userName} &bull; Periode: ${escapeHTML(safeAudit.periodLabel)} &bull; Dompet: ${escapeHTML(safeAudit.walletLabel)}</p></div><div style="text-align:right;"><p>Urutan: Terbaru &rarr; Lama</p><p>Dicetak: ${escapeHTML(generatedAt)}</p></div></div>
<div class="sum"><div class="sum-cell"><span class="sum-lbl">Total Masuk</span><span class="sum-val inc">${escapeHTML(formatCurrency(safeAudit.scopeIncome))}</span></div><div class="sum-cell"><span class="sum-lbl">Total Keluar</span><span class="sum-val exp">${escapeHTML(formatCurrency(safeAudit.scopeExpense))}</span></div><div class="sum-cell"><span class="sum-lbl">Selisih Periode</span><span class="sum-val ${safeAudit.scopeNet < 0 ? 'exp' : 'inc'}">${escapeHTML(netText)}</span></div></div>
<table class="ledger"><thead><tr><th>Kategori &amp; Catatan</th><th>Dompet</th><th>Sumber</th><th class="amt">Nominal</th></tr></thead><tbody>${rowsHtml}</tbody></table>
<div class="ftr">Dokumen Jurnal Kas Resmi JagaSaku &bull; Disimpan Data lokal di Perangkat Pengguna.</div>
</body></html>`;
}
window.buildJournalPrintableHtml = buildJournalPrintableHtml;

function buildJournalPdfBytes(audit) {
    const safeAudit = audit || getMonthlyStatementAuditData();
    const rows = [];
    rows.push({ kind: 'summary', inc: formatCurrency(safeAudit.scopeIncome), exp: formatCurrency(safeAudit.scopeExpense), net: (safeAudit.scopeNet < 0 ? '- ' : '+ ') + formatCurrency(Math.abs(safeAudit.scopeNet)) });
    safeAudit.sortedDates.forEach(dateStr => {
        const dayTxs = safeAudit.dateGroups[dateStr];
        let daySub = 0;
        dayTxs.forEach(t => { daySub += (t.type === 'income' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0)); });
        const dObj = parseLocalDate(dateStr);
        const dayLabel = dObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        rows.push({ kind: 'date', label: dayLabel, sub: (daySub < 0 ? '- ' : '+ ') + formatCurrency(Math.abs(daySub)) });
        dayTxs.forEach(t => {
            const isExp = t.type === 'expense';
            const wName = getWalletMetaById(t.walletId).name;
            const src = t.source === 'scan' ? 'Scan' : (t.source === 'voice' ? 'Suara' : (t.recurringRuleId ? 'Rutin' : 'Manual'));
            const note = (t.note || '').trim();
            rows.push({
                kind: 'tx',
                title: (t.category || (isExp ? 'Pengeluaran' : 'Pemasukan')).slice(0, 34),
                meta: `${wName} | ${src}${note ? ' | ' + note : ''}`.slice(0, 56),
                amt: (isExp ? '- ' : '+ ') + formatCurrency(t.amount),
                isExp
            });
        });
    });

    const pages = [];
    let currentOps = [];
    let y = 708;
    const pushPageHeader = (pageNum) => {
        currentOps = [
            '0.027 0.125 0.380 rg 36 764 523 52 re f',
            'BT /F2 13 Tf 1 1 1 rg 48 796 Td (JAGASAKU - JURNAL KAS & AUDIT) Tj ET',
            `BT /F1 9 Tf 0.85 0.91 1 rg 48 779 Td (${escapePdfString(`Periode: ${safeAudit.periodLabel} | Dompet: ${safeAudit.walletLabel} | Urutan Terbaru -> Lama | Hal ${pageNum}`)}) Tj ET`,
            '0 0 0 rg'
        ];
        y = 742;
    };
    pushPageHeader(1);

    const flushPage = () => {
        currentOps.push('0.75 0.80 0.88 RG 0.6 w 36 36 m 559 36 l S');
        currentOps.push('BT /F1 8 Tf 0.40 0.45 0.55 rg 36 24 Td (Dokumen Jurnal Kas Resmi JagaSaku - Tersimpan lokal & privat) Tj ET');
        pages.push(currentOps.join('\n'));
    };

    rows.forEach(row => {
        const needed = row.kind === 'summary' ? 48 : (row.kind === 'date' ? 24 : 26);
        if (y - needed < 54) {
            flushPage();
            pushPageHeader(pages.length + 1);
        }
        if (row.kind === 'summary') {
            currentOps.push('0.95 0.97 1 rg 36 ' + (y - 36) + ' 523 36 re f 0.80 0.86 0.95 RG 0.8 w 36 ' + (y - 36) + ' 523 36 re S');
            currentOps.push(`BT /F2 9 Tf 0.08 0.48 0.24 rg 48 ${y - 16} Td (Masuk: ${escapePdfString(row.inc)}) Tj ET`);
            currentOps.push(`BT /F2 9 Tf 0.72 0.12 0.12 rg 224 ${y - 16} Td (Keluar: ${escapePdfString(row.exp)}) Tj ET`);
            currentOps.push(`BT /F2 9 Tf 0.05 0.15 0.38 rg 398 ${y - 16} Td (Selisih: ${escapePdfString(row.net)}) Tj ET`);
            currentOps.push(`BT /F1 8 Tf 0.35 0.42 0.52 rg 48 ${y - 30} Td (${escapePdfString('Total entri ditampilkan: ' + safeAudit.visibleTxs.length + ' transaksi')}) Tj ET`);
            y -= 48;
        } else if (row.kind === 'date') {
            currentOps.push(`0.93 0.95 0.98 rg 36 ${y - 17} 523 18 re f`);
            currentOps.push(`BT /F2 9.5 Tf 0.10 0.16 0.28 rg 44 ${y - 12} Td (${escapePdfString(row.label)}) Tj ET`);
            currentOps.push(`BT /F2 9.5 Tf 0.10 0.16 0.28 rg 438 ${y - 12} Td (${escapePdfString(row.sub)}) Tj ET`);
            y -= 23;
        } else {
            currentOps.push(`BT /F2 9 Tf 0.08 0.11 0.18 rg 44 ${y - 9} Td (${escapePdfString(row.title)}) Tj ET`);
            currentOps.push(`BT /F1 8 Tf 0.38 0.44 0.54 rg 44 ${y - 20} Td (${escapePdfString(row.meta)}) Tj ET`);
            const colRgb = row.isExp ? '0.75 0.14 0.14' : '0.08 0.50 0.24';
            currentOps.push(`BT /F2 9 Tf ${colRgb} rg 438 ${y - 11} Td (${escapePdfString(row.amt)}) Tj ET`);
            currentOps.push(`0.88 0.91 0.95 RG 0.5 w 36 ${y - 24} m 559 ${y - 24} l S`);
            y -= 27;
        }
    });
    flushPage();

    const objects = [
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
        null, // 2 0 obj (Pages) placeholder
        '3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
        '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n'
    ];
    const pageObjNums = [];
    pages.forEach((stream) => {
        const contentId = objects.length + 1;
        objects.push(`${contentId} 0 obj << /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`);
        const pageId = objects.length + 1;
        pageObjNums.push(pageId);
        objects.push(`${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`);
    });
    objects[1] = `2 0 obj << /Type /Pages /Kids [${pageObjNums.map(n => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >> endobj\n`;

    let pdfStr = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach((obj) => {
        offsets.push(pdfStr.length);
        pdfStr += obj;
    });
    const xrefPos = pdfStr.length;
    pdfStr += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
        pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdfStr += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

    const bytes = new Uint8Array(pdfStr.length);
    for (let i = 0; i < pdfStr.length; i++) {
        bytes[i] = pdfStr.charCodeAt(i) & 0xFF;
    }
    return bytes;
}
window.buildJournalPdfBytes = buildJournalPdfBytes;

function uint8ToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

window.exportMonthlyStatementPdf = function () {
    const audit = getMonthlyStatementAuditData();
    const pdfBytes = buildJournalPdfBytes(audit);
    const safePeriod = audit.periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `JagaSaku_Jurnal_Kas_${safePeriod}.pdf`;

    if (window.AndroidFileBridge && typeof window.AndroidFileBridge.saveFileToDownloads === 'function') {
        try {
            const b64 = uint8ToBase64(pdfBytes);
            const saveResRaw = window.AndroidFileBridge.saveFileToDownloads(filename, 'application/pdf', b64, true);
            const saveRes = JSON.parse(saveResRaw || '{}');
            if (typeof window.AndroidFileBridge.openExportFile === 'function') {
                window.AndroidFileBridge.openExportFile(filename, 'application/pdf', b64, true);
            }
            if (saveRes.success) {
                showToast(`PDF tersimpan ke ${saveRes.location || filename}`, 'success');
            } else {
                showToast(`PDF siap: ${filename}`, 'info');
            }
            if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationSuccess();
            return true;
        } catch (err) {
            console.warn('Native PDF export error:', err);
        }
    }

    try {
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1200);
        showToast(`PDF berhasil diunduh: ${filename}`, 'success');
        return true;
    } catch (e) {
        showToast('Gagal membuat file PDF', 'warning');
        return false;
    }
};

window.printMonthlyStatement = function () {
    const audit = getMonthlyStatementAuditData();
    const jobName = `JagaSaku_Jurnal_Kas_${audit.periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_')}`;

    if (window.AndroidFileBridge && typeof window.AndroidFileBridge.printHtmlDocument === 'function') {
        try {
            window.onAndroidPrintResult = (res) => {
                if (res && res.success === false) {
                    exportMonthlyStatementPdf();
                }
            };
            const htmlDoc = buildJournalPrintableHtml(audit);
            const resRaw = window.AndroidFileBridge.printHtmlDocument(htmlDoc, jobName);
            const res = JSON.parse(resRaw || '{}');
            if (!res.success) {
                exportMonthlyStatementPdf();
            } else if (typeof NativeHaptics !== 'undefined') {
                NativeHaptics.impactLight();
            }
            return;
        } catch (err) {
            exportMonthlyStatementPdf();
            return;
        }
    }

    if (typeof window.print === 'function') {
        window.print();
    } else {
        exportMonthlyStatementPdf();
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
};

window.copyMonthlyEvalSummary = function () {
    const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const targetMonth = currentEvalMonth;
    const targetYear = currentEvalYear;
    const periodLabel = `${monthNames[targetMonth]} ${targetYear}`;

    let totalIncome = 0;
    let totalExpense = 0;
    const catMap = {};

    state.transactions.forEach(tx => {
        if (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return;
        const d = parseLocalDate(tx.date);
        if (d.getMonth() === targetMonth && d.getFullYear() === targetYear) {
            const amt = Number(tx.amount) || 0;
            if (tx.type === 'income') totalIncome += amt;
            else if (tx.type === 'expense') {
                totalExpense += amt;
                const cat = tx.category || 'Lain-lain';
                catMap[cat] = (catMap[cat] || 0) + amt;
            }
        }
    });

    const net = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.max(0, Math.round((net / totalIncome) * 100)) : 0;
    const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 3);

    let text = `📊 *LAPORAN & NARASI KEUANGAN JAGASAKU*\n`;
    text += `🏦 *JagaSaku*\n`;
    text += `👤 Pengguna: *${state.profile?.name || 'Pengguna'}*\n`;
    text += `📅 Periode: *${periodLabel}*\n\n`;
    text += `💵 Total Pemasukan: ${formatCurrency(totalIncome)}\n`;
    text += `💸 Total Pengeluaran: ${formatCurrency(totalExpense)}\n`;
    text += `📈 Net Cashflow: *${(net >= 0 ? '+' : '') + formatCurrency(net)}* (${net >= 0 ? 'Surplus Sehat' : 'Defisit'})\n`;
    text += `🎯 Rasio Tabungan: *${savingsRate}%*\n\n`;

    if (sortedCats.length > 0) {
        text += `*Top 3 Pengeluaran Terbesar:*\n`;
        sortedCats.forEach((c, idx) => {
            text += `${idx + 1}. ${c[0]}: ${formatCurrency(c[1])}\n`;
        });
        text += `\n`;
    }
    text += `Laporan & rekening koran dihasilkan otomatis dari JagaSaku.`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
            showToast('Narasi evaluasi bulanan berhasil disalin!', 'success');
        }).catch(() => copyFallbackText(text));
    } else {
        copyFallbackText(text);
    }
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.notificationSuccess();
};

/**
 * Main analytics render function
 */
function renderAnalytics() {
    initMonthlyEvalSelectors();
    renderMonthlyEvaluation();

    const range = currentAnalyticsRange;
    const txs = getFilteredTransactions(range);

    renderAnalyticsSummary(txs, range);
    renderAnalyticsTrendChart(txs, range);
    renderAnalyticsCategoryChart(txs);
    renderAnalyticsBreakdownChart(txs, range);
    renderAnalyticsTopList(txs);
}

/**
 * Render summary stat cards
 */
function renderAnalyticsSummary(txs, range) {
    const container = document.getElementById('analytics-summary');
    if (!container) return;

    let totalIncome = 0, totalExpense = 0, txCount = 0;
    txs.forEach(tx => {
        if (tx.isInternalTransfer || (tx.source === 'transfer' && tx.transferPairId)) return;
        txCount++;
        if (tx.type === 'income') totalIncome += Number(tx.amount);
        else totalExpense += Number(tx.amount);
    });
    const balance = totalIncome - totalExpense;

    // Calculate daily average
    const startDate = getAnalyticsStartDate(range);
    const now = new Date();
    const days = Math.max(1, Math.ceil((now - startDate) / (1000 * 60 * 60 * 24)));
    const dailyAvg = totalExpense / days;

    container.innerHTML = `
        <div class="analytics-stat-card income">
            <div class="stat-label"><span aria-hidden="true">📥</span> Pemasukan</div>
            <span class="stat-value">${formatCurrency(totalIncome)}</span>
            <span class="stat-sub">${getRangeLabel(range)}</span>
        </div>
        <div class="analytics-stat-card expense">
            <div class="stat-label"><span aria-hidden="true">📤</span> Pengeluaran</div>
            <span class="stat-value">${formatCurrency(totalExpense)}</span>
            <span class="stat-sub">Rata-rata ${formatCurrency(Math.round(dailyAvg))}/hari</span>
        </div>
        <div class="analytics-stat-card balance">
            <div class="stat-label"><span aria-hidden="true">⚖️</span> Selisih</div>
            <span class="stat-value">${formatCurrency(balance)}</span>
            <span class="stat-sub">${balance >= 0 ? '🟢 Surplus' : '🔴 Defisit'}</span>
        </div>
        <div class="analytics-stat-card count">
            <div class="stat-label"><span aria-hidden="true">🧾</span> Transaksi</div>
            <span class="stat-value">${txCount}</span>
            <span class="stat-sub">Total ${days} hari</span>
        </div>
    `;
}

/**
 * Render trend line chart (income vs expense over time)
 */
function renderAnalyticsTrendChart(txs, range) {
    const ctx = document.getElementById('analyticsTrendChart');
    if (!ctx) return;

    const titleEl = document.getElementById('analytics-trend-title');
    if (titleEl) titleEl.textContent = `Tren ${getRangeLabel(range)}`;

    if (analyticsTrendChart) {
        try { analyticsTrendChart.destroy(); } catch (e) { }
    }
    if (typeof Chart === 'undefined') return;

    const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim();
    const secondaryColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim();
    const successColor = getComputedStyle(document.body).getPropertyValue('--success-color').trim();
    const dangerColor = getComputedStyle(document.body).getPropertyValue('--danger-color').trim();
    const borderColor = getComputedStyle(document.body).getPropertyValue('--surface-border').trim();

    // Build time buckets based on range
    const buckets = buildTimeBuckets(range);
    const incomeData = new Array(buckets.length).fill(0);
    const expenseData = new Array(buckets.length).fill(0);

    txs.forEach(tx => {
        const d = parseLocalDate(tx.date);
        const bucketIdx = findBucketIndex(d, buckets, range);
        if (bucketIdx >= 0) {
            if (tx.type === 'income') incomeData[bucketIdx] += Number(tx.amount);
            else expenseData[bucketIdx] += Number(tx.amount);
        }
    });

    const labels = buckets.map(b => b.label);

    analyticsTrendChart = new Chart(ctx.getContext('2d'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: 'Pemasukan',
                    data: incomeData,
                    borderColor: successColor,
                    backgroundColor: successColor + '20',
                    fill: true,
                    tension: 0.4,
                    pointRadius: range === '1d' ? 4 : 2,
                    pointHoverRadius: 6,
                    borderWidth: 2
                },
                {
                    label: 'Pengeluaran',
                    data: expenseData,
                    borderColor: dangerColor,
                    backgroundColor: dangerColor + '20',
                    fill: true,
                    tension: 0.4,
                    pointRadius: range === '1d' ? 4 : 2,
                    pointHoverRadius: 6,
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            scales: {
                y: {
                    ticks: { color: secondaryColor, font: { family: 'Outfit', size: 11 }, callback: v => formatCompact(v) },
                    grid: { color: borderColor }
                },
                x: {
                    ticks: { color: secondaryColor, font: { family: 'Outfit', size: 10 }, maxRotation: 45 },
                    grid: { display: false }
                }
            },
            plugins: {
                legend: { position: 'top', labels: { color: textColor, font: { family: 'Outfit' }, usePointStyle: true, pointStyle: 'circle' } },
                tooltip: {
                    callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}` }
                }
            }
        }
    });
}

/**
 * Render category doughnut chart
 */
function renderAnalyticsCategoryChart(txs) {
    const ctx = document.getElementById('analyticsCategoryChart');
    if (!ctx) return;

    if (analyticsCategoryChart) {
        try { analyticsCategoryChart.destroy(); } catch (e) { }
    }
    if (typeof Chart === 'undefined') return;

    const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim();
    const secondaryColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim();

    const categories = {};
    txs.filter(tx => tx.type === 'expense').forEach(tx => {
        categories[tx.category] = (categories[tx.category] || 0) + Number(tx.amount);
    });

    const sorted = Object.entries(categories).sort((a, b) => b[1] - a[1]);
    const labels = sorted.map(e => e[0]);
    const data = sorted.map(e => e[1]);
    const colors = ['#7C3AED', '#EC4899', '#06B6D4', '#10B981', '#F59E0B', '#F97316', '#EF4444', '#8B5CF6', '#6366F1', '#14B8A6'];

    if (data.length === 0) {
        analyticsCategoryChart = new Chart(ctx.getContext('2d'), {
            type: 'doughnut',
            data: { labels: ['Belum ada data'], datasets: [{ data: [1], backgroundColor: [secondaryColor] }] },
            options: { plugins: { legend: { display: false } }, responsive: true, maintainAspectRatio: false }
        });
        return;
    }

    analyticsCategoryChart = new Chart(ctx.getContext('2d'), {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data,
                backgroundColor: colors.slice(0, data.length),
                borderWidth: 0,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '55%',
            plugins: {
                legend: { position: 'right', labels: { color: textColor, font: { family: 'Outfit', size: 11 }, padding: 12 } },
                tooltip: {
                    callbacks: { label: (ctx) => `${ctx.label}: ${formatCurrency(ctx.parsed)}` }
                }
            }
        }
    });
}

/**
 * Render breakdown bar chart (daily or weekly averages)
 */
function renderAnalyticsBreakdownChart(txs, range) {
    const ctx = document.getElementById('analyticsBreakdownChart');
    if (!ctx) return;

    if (analyticsBreakdownChart) {
        try { analyticsBreakdownChart.destroy(); } catch (e) { }
    }
    if (typeof Chart === 'undefined') return;

    const titleEl = document.getElementById('analytics-breakdown-title');
    const secondaryColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim();
    const borderColor = getComputedStyle(document.body).getPropertyValue('--surface-border').trim();
    const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim();

    let labels, incomeData, expenseData;

    if (range === '1d' || range === '1w') {
        // Show by day of week
        if (titleEl) titleEl.textContent = 'Per Hari';
        const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        const dayIncome = new Array(7).fill(0);
        const dayExpense = new Array(7).fill(0);

        txs.forEach(tx => {
            const day = parseLocalDate(tx.date).getDay();
            if (tx.type === 'income') dayIncome[day] += Number(tx.amount);
            else dayExpense[day] += Number(tx.amount);
        });

        labels = dayNames;
        incomeData = dayIncome;
        expenseData = dayExpense;
    } else {
        // Show by week of month or month
        if (titleEl) titleEl.textContent = range === '1m' ? 'Per Minggu' : 'Per Bulan';
        const buckets = buildTimeBuckets(range);
        incomeData = new Array(buckets.length).fill(0);
        expenseData = new Array(buckets.length).fill(0);

        txs.forEach(tx => {
            const d = parseLocalDate(tx.date);
            const idx = findBucketIndex(d, buckets, range);
            if (idx >= 0) {
                if (tx.type === 'income') incomeData[idx] += Number(tx.amount);
                else expenseData[idx] += Number(tx.amount);
            }
        });

        labels = buckets.map(b => b.label);
    }

    const successColor = getComputedStyle(document.body).getPropertyValue('--success-color').trim();
    const dangerColor = getComputedStyle(document.body).getPropertyValue('--danger-color').trim();

    analyticsBreakdownChart = new Chart(ctx.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Pemasukan', data: incomeData, backgroundColor: successColor + 'CC', borderRadius: 4 },
                { label: 'Pengeluaran', data: expenseData, backgroundColor: dangerColor + 'CC', borderRadius: 4 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    ticks: { color: secondaryColor, font: { family: 'Outfit', size: 10 }, callback: v => formatCompact(v) },
                    grid: { color: borderColor }
                },
                x: {
                    ticks: { color: secondaryColor, font: { family: 'Outfit', size: 10 } },
                    grid: { display: false }
                }
            },
            plugins: {
                legend: { position: 'top', labels: { color: textColor, font: { family: 'Outfit' }, usePointStyle: true, pointStyle: 'rect' } },
                tooltip: {
                    callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}` }
                }
            }
        }
    });
}

/**
 * Render top categories list with progress bars
 */
function renderAnalyticsTopList(txs) {
    const container = document.getElementById('analytics-top-list');
    if (!container) return;

    const categories = {};
    txs.filter(tx => tx.type === 'expense').forEach(tx => {
        categories[tx.category] = (categories[tx.category] || 0) + Number(tx.amount);
    });

    const sorted = Object.entries(categories).sort((a, b) => b[1] - a[1]);
    const totalExpense = sorted.reduce((s, e) => s + e[1], 0);

    if (sorted.length === 0) {
        container.innerHTML = emptyState('category', 'Belum ada pengeluaran');
        return;
    }

    const maxAmount = sorted[0]?.[1] || 1;

    container.innerHTML = sorted.slice(0, 8).map(([cat, amount], i) => {
        const pct = totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0;
        const barWidth = Math.round((amount / maxAmount) * 100);
        const rankClass = i < 3 ? `rank-${i + 1}` : 'rank-other';
        const rankBadge = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : String(i + 1)));
        const catEmoji = getStatementCategoryEmoji(cat, 'expense');
        return `
        <div class="analytics-top-item">
            <span class="analytics-top-rank ${rankClass}">${rankBadge}</span>
            <div class="analytics-top-info">
                <span class="analytics-top-name">${catEmoji} ${escapeHTML(cat)}</span>
                <div class="analytics-top-bar-wrap">
                    <div class="analytics-top-bar" style="width:${barWidth}%;"></div>
                </div>
            </div>
            <span class="analytics-top-amount">${formatCurrency(amount)}<span class="analytics-top-pct">${pct}%</span></span>
        </div>`;
    }).join('');

    applyStagger(container);
}

// ============================================================
// ANALYTICS HELPERS
// ============================================================

/**
 * Build time buckets for chart labels based on range
 */
function buildTimeBuckets(range) {
    const now = new Date();
    const buckets = [];

    switch (range) {
        case '1d': {
            // 24 hours, grouped by 4-hour blocks
            for (let h = 0; h < 24; h += 4) {
                buckets.push({ label: `${String(h).padStart(2, '0')}:00`, start: h, end: h + 4 });
            }
            break;
        }
        case '1w': {
            // 7 days
            for (let i = 6; i >= 0; i--) {
                const d = new Date(now);
                d.setDate(d.getDate() - i);
                buckets.push({
                    label: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
                    date: new Date(d.getFullYear(), d.getMonth(), d.getDate())
                });
            }
            break;
        }
        case '1m': {
            // ~4 weeks
            for (let i = 3; i >= 0; i--) {
                const d = new Date(now);
                d.setDate(d.getDate() - (i * 7));
                const weekStart = new Date(d);
                const weekEnd = new Date(d);
                weekEnd.setDate(weekEnd.getDate() + 6);
                buckets.push({
                    label: `${weekStart.getDate()}/${weekStart.getMonth() + 1} - ${weekEnd.getDate()}/${weekEnd.getMonth() + 1}`,
                    start: weekStart,
                    end: weekEnd
                });
            }
            break;
        }
        case '3m': {
            // 3 months
            for (let i = 2; i >= 0; i--) {
                const d = new Date(now);
                d.setMonth(d.getMonth() - i);
                buckets.push({
                    label: d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }),
                    month: d.getMonth(),
                    year: d.getFullYear()
                });
            }
            break;
        }
        case '6m': {
            // 6 months
            for (let i = 5; i >= 0; i--) {
                const d = new Date(now);
                d.setMonth(d.getMonth() - i);
                buckets.push({
                    label: d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }),
                    month: d.getMonth(),
                    year: d.getFullYear()
                });
            }
            break;
        }
        case '1y': {
            // 12 months
            for (let i = 11; i >= 0; i--) {
                const d = new Date(now);
                d.setMonth(d.getMonth() - i);
                buckets.push({
                    label: d.toLocaleDateString('id-ID', { month: 'short' }),
                    month: d.getMonth(),
                    year: d.getFullYear()
                });
            }
            break;
        }
    }
    return buckets;
}

/**
 * Find which bucket a date falls into
 */
function findBucketIndex(date, buckets, range) {
    switch (range) {
        case '1d': {
            const h = date.getHours();
            return Math.floor(h / 4);
        }
        case '1w': {
            for (let i = 0; i < buckets.length; i++) {
                if (date.getFullYear() === buckets[i].date.getFullYear() &&
                    date.getMonth() === buckets[i].date.getMonth() &&
                    date.getDate() === buckets[i].date.getDate()) {
                    return i;
                }
            }
            return -1;
        }
        case '1m': {
            for (let i = 0; i < buckets.length; i++) {
                const s = buckets[i].start;
                const e = buckets[i].end;
                if (date >= new Date(s.getFullYear(), s.getMonth(), s.getDate()) &&
                    date <= new Date(e.getFullYear(), e.getMonth(), e.getDate(), 23, 59, 59)) {
                    return i;
                }
            }
            return -1;
        }
        case '3m':
        case '6m':
        case '1y': {
            for (let i = 0; i < buckets.length; i++) {
                if (date.getMonth() === buckets[i].month && date.getFullYear() === buckets[i].year) {
                    return i;
                }
            }
            return -1;
        }
    }
    return -1;
}

/**
 * Format number compactly (e.g., 1.5jt, 500rb)
 */
function formatCompact(value) {
    if (value >= 1000000) return (value / 1000000).toFixed(1) + 'jt';
    if (value >= 1000) return (value / 1000).toFixed(0) + 'rb';
    return value.toString();
}


// Quick Actions Carousel Scroll Sync (IMP-2026-11-JS-012)
function initQuickActionsCarousel() {
    const carousel = typeof document !== 'undefined' && document.getElementById ? document.getElementById('exec-quick-actions-carousel') : null;
    const dotsContainer = typeof document !== 'undefined' && document.getElementById ? document.getElementById('quick-actions-dots') : null;
    if (!carousel || !dotsContainer || typeof carousel.addEventListener !== 'function') return;

    carousel.addEventListener('scroll', () => {
        const maxScroll = carousel.scrollWidth - carousel.clientWidth;
        if (maxScroll <= 0) return;
        const progress = carousel.scrollLeft / maxScroll;
        const dots = dotsContainer.querySelectorAll('.carousel-dot');
        if (dots.length >= 2) {
            if (progress < 0.5) {
                dots[0].classList.add('active');
                dots[1].classList.remove('active');
            } else {
                dots[0].classList.remove('active');
                dots[1].classList.add('active');
            }
        }
    }, { passive: true });
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initQuickActionsCarousel);
    } else {
        initQuickActionsCarousel();
    }
}

