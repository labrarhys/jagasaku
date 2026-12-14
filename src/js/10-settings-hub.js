// ============================================================================
// 10. SETTINGS HUB (HELP/FAQ, CONTACT, SHARE, RATE APP, ABOUT, PRIVACY, LICENSES)
// ============================================================================

const JAGASAKU_APP_PACKAGE = 'com.cashflow.smartfinance';
const JAGASAKU_APP_VERSION = 'v2.4';
const JAGASAKU_APP_BUILD = 'Build 1.0';
const JAGASAKU_RATING_STORAGE_KEY = 'jagasaku_app_rating';
const JAGASAKU_CRASH_LOG_STORAGE_KEY = 'jagasaku_local_crash_logs';
const JAGASAKU_UPDATE_LAST_CHECK_KEY = 'jagasaku_update_last_check_ts';

/**
 * Konfigurasi terpusat identitas rilis Google Play Store, dukungan resmi,
 * dan tautan dokumen publik (selaras dengan berkas statis pada folder docs/).
 */
const JAGASAKU_LEGAL_CONFIG = {
    appName: 'JagaSaku',
    packageId: JAGASAKU_APP_PACKAGE,
    version: JAGASAKU_APP_VERSION,
    versionCode: 4,
    releaseVersionName: '1.0.3',
    build: JAGASAKU_APP_BUILD,
    developerName: 'LabRaRhys',
    supportEmail: 'labrarhys@gmail.com',
    domicile: 'Indonesia',
    githubUsername: 'labrarhys',
    githubRepoUrl: 'https://github.com/labrarhys/jagasaku',
    githubIssuesUrl: 'https://github.com/labrarhys/jagasaku/issues',
    githubNewIssueUrl: 'https://github.com/labrarhys/jagasaku/issues/new',
    githubPagesBaseUrl: 'https://labrarhys.github.io/jagasaku/',
    updateManifestUrl: 'https://labrarhys.github.io/jagasaku/version.json',
    downloadPageUrl: 'https://labrarhys.github.io/jagasaku/download.html',
    responseSlaId: 'Maks. 2 hari kerja (Senin–Jumat)',
    responseSlaEn: 'Max. 2 business days (Mon–Fri)',
    minAge: 13,
    effectiveDateId: '12 Desember 2026',
    effectiveDateEn: 'December 12, 2026',
    privacyPolicyUrl: 'https://labrarhys.github.io/jagasaku/privacy-policy.html',
    termsUrl: 'https://labrarhys.github.io/jagasaku/terms.html',
    supportUrl: 'https://labrarhys.github.io/jagasaku/support.html'
};

const SETTINGS_HUB_KEYS = ['help', 'contact', 'rate', 'about', 'privacy', 'licenses'];
const SETTINGS_LICENSE_TABS = ['eula', 'oss', 'assets'];

// ----------------------------------------------------------------------------
// Local Offline Crash & Error Logger (Zero Cloud / Privacy-Safe Diagnostics)
// ----------------------------------------------------------------------------
const JagaSakuDiagnostics = (function () {
    const MAX_LOGS = 10;
    let initialized = false;

    function getLogs() {
        try {
            const raw = localStorage.getItem(JAGASAKU_CRASH_LOG_STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function saveLogs(logs) {
        try {
            localStorage.setItem(JAGASAKU_CRASH_LOG_STORAGE_KEY, JSON.stringify(logs.slice(0, MAX_LOGS)));
            return true;
        } catch (e) {
            return false;
        }
    }

    function recordError(kind, message, source) {
        const cleanMsg = String(message || 'Unknown error').replace(/\s+/g, ' ').trim().slice(0, 200);
        const cleanSrc = String(source || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        const logs = getLogs();
        logs.unshift({
            ts: new Date().toISOString(),
            kind: String(kind || 'error'),
            message: cleanMsg,
            source: cleanSrc,
            version: `${JAGASAKU_APP_VERSION} (${JAGASAKU_APP_BUILD})`
        });
        saveLogs(logs);
    }

    function clearLogs() {
        try {
            localStorage.removeItem(JAGASAKU_CRASH_LOG_STORAGE_KEY);
        } catch (e) { }
    }

    function getDiagnosticSummary(isEn = false) {
        const logs = getLogs();
        if (logs.length === 0) {
            return isEn ? 'Local Crash Log: 0 errors recorded' : 'Log Error Lokal: 0 error tercatat';
        }
        const latest = logs[0];
        return isEn
            ? `Local Crash Log: ${logs.length} event(s) · Latest (${latest.ts.slice(0, 16)}): ${latest.message}`
            : `Log Error Lokal: ${logs.length} catatan · Terbaru (${latest.ts.slice(0, 16)}): ${latest.message}`;
    }

    function init() {
        if (initialized || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
        initialized = true;
        window.addEventListener('error', (ev) => {
            try {
                const src = ev.filename ? `${ev.filename.split('/').pop()}:${ev.lineno || 0}` : '';
                recordError('runtime', ev.message || 'Script error', src);
            } catch (e) { }
        });
        window.addEventListener('unhandledrejection', (ev) => {
            try {
                const reason = ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason || 'Promise rejection');
                recordError('promise', reason, 'async');
            } catch (e) { }
        });
    }

    init();

    return {
        init,
        getLogs,
        recordError,
        clearLogs,
        getDiagnosticSummary
    };
})();

const SETTINGS_HELP_FAQS = [
    {
        qId: 'Mengapa Transfer Antar Dompet tidak dihitung sebagai Pemasukan atau Pengeluaran?',
        qEn: 'Why are Wallet-to-Wallet Transfers excluded from Income & Expenses?',
        aId: 'Memindahkan uang antar dompet milik sendiri (mis. dari Rekening Bank ke Tunai) hanyalah perpindahan posisi kas, bukan penghasilan baru ataupun belanja. Oleh karena itu Activity Keuangan, Dashboard, dan Insights otomatis memisahkan mutasi Transfer dari total Pemasukan & Pengeluaran agar laporan arus kas tetap jujur, sementara saldo tiap dompet tetap bertambah/berkurang akurat.',
        aEn: 'Moving funds between your own wallets changes where money sits, not your actual income or spending. Activity, Dashboard, and Insights automatically exclude internal transfers from Income/Expense totals while updating each wallet balance accurately.'
    },
    {
        qId: 'Mengapa Saldo Awal tidak dihitung sebagai pemasukan rutin bulanan di Kesehatan Keuangan?',
        qEn: 'Why is Initial Balance not counted as monthly income in Financial Health?',
        aId: 'Saldo Awal adalah modal atau posisi kas yang sudah Anda miliki sebelum mulai mencatat di JagaSaku (ekuitas awal). Jika Saldo Awal dimasukkan sebagai Pemasukan (Income), maka Rasio Tabungan (Savings Ratio) dan pertumbuhan arus kas bulanan akan terlihat membengkak secara semu. Memisahkannya membuat skor kesehatan finansial jauh lebih akurat.',
        aEn: 'Initial Balance represents existing funds before tracking started (opening equity). Separating it from active Income prevents artificial inflation of your Savings Ratio and keeps monthly cash-flow analysis accurate.'
    },
    {
        qId: 'Bagaimana cara membaca skor Kesehatan Keuangan (-100 sampai +100)?',
        qEn: 'How do I interpret the Financial Health score (-100 to +100)?',
        aId: 'Skor menggunakan rentang bipolar -100 hingga +100 berdasarkan Rasio Tabungan bersih, ketahanan Dana Darurat (bulan biaya hidup), serta Rasio Beban Utang (Debt-to-Income). Rentang +60 s.d. +100 berarti Sehat Prima, +20 s.d. +59 Baik/Stabil, -19 s.d. +19 Perlu Perhatian, dan <= -20 menandakan kondisi defisit atau rasio kewajiban yang perlu segera dievaluasi.',
        aEn: 'The score spans -100 to +100 based on net Savings Rate, Emergency Fund runway in months, and Debt-to-Income burden. +60 to +100 is Optimal, +20 to +59 Stable, -19 to +19 Needs Attention, and <= -20 flags deficit/high obligation risk.'
    },
    {
        qId: 'Tips agar Scan Struk OCR terbaca akurat (termasuk PDF & struk thermal).',
        qEn: 'Tips for accurate OCR Receipt & PDF Statement scanning.',
        aId: 'Pastikan foto struk memiliki pencahayaan merata, posisi tegak lurus, tidak terlipat, dan teks total pembayaran terlihat utuh. Untuk mutasi rekening atau tagihan digital, gunakan berkas PDF asli agar dirender langsung secara lokal oleh Web Worker & PdfRenderer Android tanpa pernah mengunggah berkas ke server eksternal.',
        aEn: 'Ensure even lighting, straight framing, and clear visibility of the total amount. For bank e-statements, import the original PDF directly so it renders locally via offline Web Worker and Android PdfRenderer without uploading.'
    },
    {
        qId: 'Cara membedakan Aset Likuid vs Non-Likuid dan kegunaannya untuk Dana Darurat.',
        qEn: 'How to distinguish Liquid vs Non-Liquid assets for Emergency Funds.',
        aId: 'Aset Likuid (seperti tabungan darurat, deposito cair, atau reksa dana pasar uang) dapat dicairkan cepat dalam hitungan jam/hari tanpa potongan nilai besar sehingga dihitung dalam perhitungan Dana Darurat. Aset Non-Likuid (properti, kendaraan, emas jangka panjang) tetap tercatat menambah Total Kekayaan Bersih (Net Worth), namun tidak dianggap kas darurat siap pakai.',
        aEn: 'Liquid Assets (savings, time deposits, money market funds) convert quickly to cash and count toward Emergency Fund coverage. Non-Liquid Assets (property, vehicles, long-term holdings) grow Net Worth without overstating emergency cash readiness.'
    },
    {
        qId: 'Mengapa pengeluaran melebihi sisa dompet ditolak (proteksi anti-minus)?',
        qEn: 'Why are expenses exceeding wallet balance blocked (anti-minus protection)?',
        aId: 'Proteksi anti-minus menjaga agar saldo setiap dompet/rekening kas selalu mencerminkan kenyataan dan mencegah selisih pembukuan. Jika saldo kurang, Anda dapat mencatat pemasukan terlebih dahulu, melakukan Transfer Antar-Dompet dari dompet lain, atau memperbarui saldo awal dompet.',
        aEn: 'Anti-minus validation prevents unrealistic negative wallet balances and ledger drift. Top up income first, transfer funds from another wallet, or adjust your opening balance.'
    },
    {
        qId: 'Cara mencadangkan, memindahkan ke HP baru, atau menghapus semua data.',
        qEn: 'How to back up, move to a new device, or permanently delete data.',
        aId: 'Buka Pengaturan -> Backup & Restore JSON untuk mengunduh cadangan penuh seluruh data Anda (100% offline). Anda juga dapat mengekspor Spreadsheet (.xls) & CSV. Untuk menghapus seluruh data di perangkat secara permanen, gunakan menu Reset Data Pabrik di Pengaturan atau uninstall aplikasi.',
        aEn: 'Go to Settings -> Backup & Restore JSON to export a complete offline archive. You can also export .xls / .csv files, or permanently erase all device data via Factory Data Reset.'
    },
    {
        qId: 'Apakah JagaSaku terhubung ke rekening bank/e-wallet atau diawasi OJK?',
        qEn: 'Does JagaSaku connect to bank accounts or provide OJK-regulated financial services?',
        aId: 'Tidak. JagaSaku adalah aplikasi alat pencatatan keuangan pribadi yang berjalan secara offline di perangkat Anda. JagaSaku bukan bank, bukan dompet elektronik (e-wallet), tidak terhubung dengan rekening/kartu Anda, dan bukan penasihat keuangan berizin OJK.',
        aEn: 'No. JagaSaku is strictly a local personal bookkeeping utility. It is not a bank, e-wallet, payment gateway, or licensed financial advisor.'
    }
];

const SETTINGS_PRIVACY_ARTICLES = [
    {
        num: '01',
        titleId: 'Pengendali Data & Kepatuhan UU PDP No. 27/2022',
        titleEn: 'Data Controller & Indonesian PDP Law (UU No. 27/2022)',
        bodyId: `Kebijakan Privasi ini berlaku bagi aplikasi ${JAGASAKU_LEGAL_CONFIG.appName} (${JAGASAKU_LEGAL_CONFIG.packageId}) yang dikembangkan oleh ${JAGASAKU_LEGAL_CONFIG.developerName}. Seluruh pemrosesan data disusun sesuai prinsip transparansi, minimisasi data, dan kendali penuh pengguna sebagaimana diatur dalam UU Perlindungan Data Pribadi (UU PDP No. 27 Tahun 2022). Pertanyaan privasi dapat dikirimkan ke ${JAGASAKU_LEGAL_CONFIG.supportEmail}.`,
        bodyEn: `This Privacy Policy governs ${JAGASAKU_LEGAL_CONFIG.appName} (${JAGASAKU_LEGAL_CONFIG.packageId}) developed by ${JAGASAKU_LEGAL_CONFIG.developerName}, designed in line with data minimization and user-control principles under Indonesia's Personal Data Protection Law (UU No. 27/2022). Privacy inquiries: ${JAGASAKU_LEGAL_CONFIG.supportEmail}.`
    },
    {
        num: '02',
        titleId: 'Data Apa Saja yang Dikumpulkan & Diproses',
        titleEn: 'Data Processed Strictly on Device',
        bodyId: 'JagaSaku hanya memproses data yang Anda masukkan sendiri di perangkat: nama panggilan profil (opsional), catatan transaksi pemasukan/pengeluaran, dompet, anggaran, tagihan, daftar belanja, utang/piutang, aset, rencana hidup, serta Log Error Lokal (maks. 10 catatan diagnostik bila terjadi galat). JagaSaku TIDAK meminta alamat email login, kata sandi, NIK, PIN perbankan, maupun kredensial rekening bank/e-wallet.',
        bodyEn: 'JagaSaku only processes entries you create locally: optional display name, transaction logs, wallets, budgets, bills, shopping items, debts, assets, life plans, and optional local error snapshots (max 10 events). JagaSaku never asks for login email, passwords, national ID, or bank credentials.'
    },
    {
        num: '03',
        titleId: 'Lokasi Penyimpanan & Jangka Waktu Simpan',
        titleEn: 'Storage Location & Data Retention',
        bodyId: 'Seluruh data tersimpan 100% secara lokal di memori perangkat Anda menggunakan WebView localStorage dan basis data lokal IndexedDB (JagaSakuDB). Pengembang tidak memiliki server pusat yang menyimpan data keuangan Anda. Data disimpan selama Anda memakai aplikasi hingga Anda menghapus catatan tertentu, melakukan Reset Data Pabrik, atau menghapus (uninstall) aplikasi.',
        bodyEn: 'All records stay 100% on your device inside WebView localStorage and IndexedDB (JagaSakuDB) with no central cloud storage. Data remains retained only until you delete entries, trigger Factory Data Reset, or uninstall the app.'
    },
    {
        num: '04',
        titleId: 'Tujuan Pemakaian & Transparansi Akses Jaringan HTTPS',
        titleEn: 'Purpose of Use & HTTPS Network Transparency',
        bodyId: 'Data hanya dipakai di perangkat untuk pembukuan, grafik, kalkulator finansial edukatif, skor kesehatan keuangan, dan pengingat lokal. JagaSaku TIDAK menggunakan SDK iklan, Firebase Analytics, ataupun Crashlytics, tidak meminta login, dan mematikan Auto Backup cloud Android (allowBackup=false) agar data tidak keluar dari perangkat. Khusus fitur Konverter Valas saat dibuka online, aplikasi mengakses tabel kurs publik melalui HTTPS (open.er-api.com dan api.exchangerate-api.com) serta ikon bendera (flagcdn.com) tanpa mengirim data transaksi maupun identitas pengguna (lalu lintas HTTP tidak terenkripsi diblokir penuh oleh sistem).',
        bodyEn: 'Data stays strictly on-device for bookkeeping, charts, educational calculators, health scores, and local reminders. JagaSaku has zero ad SDKs, zero Firebase/Analytics, no login, and disables Android cloud Auto Backup (allowBackup=false). Only when opening the Currency Converter online does the app fetch public rates via HTTPS (open.er-api.com, api.exchangerate-api.com) and flag icons (flagcdn.com) without sending user or financial data (cleartext HTTP is strictly blocked).'
    },
    {
        num: '05',
        titleId: 'Izin Perangkat (Kamera/OCR, PDF, Mikrofon & Pengingat Lokal)',
        titleEn: 'Device Permissions (Camera/OCR, PDF, Microphone & Local Reminders)',
        bodyId: 'Izin Kamera dan berkas gambar/PDF hanya dipakai atas perintah Anda untuk Scan Struk OCR melalui mesin Web Worker Tesseract vendor offline dan Android PdfRenderer secara lokal tanpa mengunggah foto/PDF ke cloud. Izin Mikrofon hanya aktif saat Anda mengetuk Catat Suara: pengenalan ucapan memakai layanan Speech-to-Text bawaan sistem Android/browser (Android SpeechRecognizer / Web Speech API, misalnya Google Speech Services bila perangkat memproses ucapan secara daring) sehingga suara diproses sesaat (ephemeral) hanya menjadi teks transaksi — JagaSaku tidak menyimpan file audio maupun mengunggahnya ke server LabRaRhys, dan Mode Ketik Teks Manual selalu tersedia secara offline penuh. Pengingat belanja/tagihan menggunakan notifikasi lokal terjadwal non-eksak (allowWhileIdle) tanpa izin alarm eksak.',
        bodyEn: 'Camera and media/PDF permissions run strictly on-device using offline Tesseract Web Workers and Android PdfRenderer without uploading images or PDFs. Microphone runs only on explicit voice-note taps via the device OS/browser Speech-to-Text provider (Android SpeechRecognizer / Web Speech API, e.g., Google Speech Services when online) for ephemeral voice-to-text conversion; JagaSaku never records or stores audio and always offers offline manual typing. Reminders use local non-exact allowWhileIdle notifications.'
    },
    {
        num: '06',
        titleId: 'Keselarasan Formulir Data Safety & Fitur Finansial Play Console',
        titleEn: 'Google Play Data Safety & Financial Features Alignment',
        bodyId: 'Sesuai deklarasi Google Play Console: (1) Kategori Fitur Finansial adalah Support services -> Other (alat pencatatan keuangan & anggaran pribadi lokal; bukan bank, pinjaman, pembayaran, trading/kripto, asuransi, ataupun nasihat keuangan personal berizin OJK); (2) Data Safety: 0 iklan, akses penuh tanpa akun/login, serta tidak ada pengumpulan maupun pembagian data keuangan ke server pengembang (khusus fitur Catat Suara memakai Speech-to-Text sistem perangkat sesuai Pasal 05). Draf laporan bug ke labrarhys@gmail.com hanya dikirim secara sadar atas inisiatif Anda sendiri.',
        bodyEn: 'In alignment with Google Play Console declarations: (1) Financial Features fall under Support services -> Other (personal offline record-keeping & budgeting tool; no banking, loans, payments, trading/crypto, insurance, or personalized OJK financial advice); (2) Data Safety: no ads, full functionality without login, and zero financial data collected by or shared to developer servers (voice dictation invokes the OS speech service per Article 05).'
    },
    {
        num: '07',
        titleId: 'Batas Usia Pengguna (13 Tahun ke Atas)',
        titleEn: 'Age Requirement (13+ Years)',
        bodyId: `JagaSaku ditujukan bagi pengguna berusia minimal ${JAGASAKU_LEGAL_CONFIG.minAge} tahun ke atas sebagai sarana edukasi dan pencatatan keuangan pribadi. Pengguna berusia 13–17 tahun wajib menggunakan aplikasi dengan persetujuan serta pengawasan orang tua atau wali. Aplikasi tidak menargetkan anak-anak di bawah usia 13 tahun.`,
        bodyEn: `JagaSaku is intended for users aged ${JAGASAKU_LEGAL_CONFIG.minAge} and older. Users aged 13–17 should use the app with parental or guardian consent. The app does not target children under 13.`
    },
    {
        num: '08',
        titleId: 'Hak Hapus Data & Disclaimer Non-Bank / Non-OJK',
        titleEn: 'Right to Delete Data & Non-Financial Institution Disclaimer',
        bodyId: `Anda berhak penuh mencadangkan (Backup JSON), mengekspor (.xls/.csv), atau menghapus permanen seluruh data kapan saja melalui menu Reset Data Pabrik di Pengaturan. PENTING: JagaSaku semata-mata adalah alat bantu pencatatan pribadi di perangkat — BUKAN bank, BUKAN layanan dompet elektronik/pembayaran, tidak terhubung dengan rekening bank Anda, dan BUKAN layanan penasihat keuangan yang diatur atau berizin OJK. Hubungi ${JAGASAKU_LEGAL_CONFIG.supportEmail} untuk bantuan privasi (estimasi respons ${JAGASAKU_LEGAL_CONFIG.responseSlaId}).`,
        bodyEn: `You may export JSON/XLS/CSV backups or permanently delete all data anytime via Factory Data Reset. DISCLAIMER: JagaSaku is solely a local recording tool — NOT a bank, e-wallet, or OJK-licensed financial advisor, and never connects directly to bank accounts. Support: ${JAGASAKU_LEGAL_CONFIG.supportEmail}.`
    }
];

const SETTINGS_OPEN_SOURCE_PACKAGES = [
    {
        name: '@capacitor/core, android & Plugins (v8.x)',
        detail: '@capacitor/app, camera, filesystem, haptics, local-notifications, splash-screen, status-bar — jembatan fitur native Android',
        license: 'MIT'
    },
    {
        name: 'tesseract.js & tesseract.js-core (v5.1.1)',
        detail: 'Mesin OCR struk belanja & pengenalan teks dokumen 100% offline via WebAssembly/Worker (beserta zlibjs, bmp-js, idb-keyval, wasm-feature-detect)',
        license: 'Apache-2.0 / MIT'
    },
    {
        name: 'chart.js (v4.6.2)',
        detail: 'Visualisasi grafik tren kas, komposisi pengeluaran kategori, dan analisis keuangan visual',
        license: 'MIT'
    },
    {
        name: 'canvas-confetti (v1.9.4)',
        detail: 'Animasi perayaan visual pencapaian target tabungan dan milestone finansial',
        license: 'ISC'
    },
    {
        name: 'AndroidX Jetpack Libraries',
        detail: 'androidx.appcompat, androidx.core-splashscreen, androidx.coordinatorlayout — komponen sistem & antarmuka Android',
        license: 'Apache-2.0'
    }
];

const SETTINGS_ASSET_LICENSES = [
    {
        name: 'Plus Jakarta Sans (@fontsource/plus-jakarta-sans v5.3.0)',
        detail: 'Tipografi utama aplikasi JagaSaku (bundel lokal offline WOFF2). Mengizinkan penggunaan komersial penuh tanpa royalti.',
        license: 'SIL OFL 1.1',
        proof: 'node_modules/@fontsource/plus-jakarta-sans/LICENSE'
    },
    {
        name: 'Inter (@fontsource/inter v5.3.0)',
        detail: 'Tipografi angka tabular & keterbacaan tabel mutasi/konverter (bundel lokal WOFF2). Aman untuk distribusi komersial.',
        license: 'SIL OFL 1.1',
        proof: 'node_modules/@fontsource/inter/LICENSE'
    },
    {
        name: 'Material Symbols Outlined (material-symbols v0.49.0)',
        detail: 'Set ikon UI resmi oleh Google (bundel ikon lokal WOFF2). Lisensi permisif aman untuk aplikasi komersial.',
        license: 'Apache-2.0',
        proof: 'node_modules/material-symbols/LICENSE'
    },
    {
        name: 'Logo JagaSaku, Splash & Ikon Notifikasi (icon-192.png, ic_stat_icon.xml)',
        detail: `Aset identitas merek & vektor status bar dompet 'J' orisinal milik ${JAGASAKU_LEGAL_CONFIG.developerName}. Bebas hak cipta pihak ketiga.`,
        license: 'Proprietary · LabRaRhys',
        proof: 'Aset Orisinal Internal'
    }
];

const SETTINGS_EULA_CLAUSES = [
    {
        num: '01',
        titleId: 'Ruang Lingkup Lisensi Penggunaan (EULA)',
        titleEn: 'Grant of End-User License',
        bodyId: `${JAGASAKU_LEGAL_CONFIG.developerName} memberikan Anda lisensi non-eksklusif, tidak dapat dipindahtangankan, dan dapat dicabut untuk mengunduh serta menggunakan aplikasi ${JAGASAKU_LEGAL_CONFIG.appName} pada perangkat Android pribadi guna keperluan pencatatan keuangan non-ilegal. Anda tidak diperkenankan membongkar, mendistribusikan ulang APK modifikasi, atau mengeksploitasi merek dagang JagaSaku secara komersial tanpa izin tertulis.`,
        bodyEn: `${JAGASAKU_LEGAL_CONFIG.developerName} grants you a personal, non-exclusive, non-transferable license to use ${JAGASAKU_LEGAL_CONFIG.appName} for lawful personal bookkeeping. Redistributing modified APKs or exploiting brand assets without written consent is prohibited.`
    },
    {
        num: '02',
        titleId: 'Model Layanan Saat Ini & Batas Usia',
        titleEn: 'Current Access Terms & Age Eligibility',
        bodyId: `Pada versi saat ini (${JAGASAKU_APP_VERSION}), seluruh fitur JagaSaku tersedia gratis secara offline tanpa langganan berbayar maupun iklan. Apabila di masa depan diperkenalkan paket/fitur premium, syarat harga, pembatalan, dan penagihan via Google Play akan diperbarui terlebih dahulu sebelum berlaku. Penggunaan diizinkan bagi usia ${JAGASAKU_LEGAL_CONFIG.minAge}+ tahun (13–17 dengan izin orang tua).`,
        bodyEn: `In the current release (${JAGASAKU_APP_VERSION}), all features are free and offline with no subscriptions or ads. Any future paid plans will always be billed transparently via Google Play with updated terms. Users must be ${JAGASAKU_LEGAL_CONFIG.minAge}+ (parental consent for ages 13–17).`
    },
    {
        num: '03',
        titleId: 'Tanggung Jawab Pencadangan Data & Kondisi "Sebagaimana Adanya"',
        titleEn: 'User Backup Responsibility & "As-Is" Disclaimer',
        bodyId: 'Karena data keuangan aplikasi disimpan lokal di perangkat tanpa server cloud pengembang, Anda bertanggung jawab menjaga salinan data melalui Backup JSON secara berkala sebelum mengganti perangkat atau membersihkan penyimpanan HP. Aplikasi disediakan "sebagaimana adanya" ("as-is"); pengembang tidak bertanggung jawab atas kerugian langsung/tidak langsung akibat hilangnya data lokal, kesalahan input nominal, maupun gangguan perangkat pengguna.',
        bodyEn: 'Because data stays strictly local on your device without developer cloud storage, please export JSON Backups regularly. The software is provided "as-is" without liability for local data loss or input errors.'
    },
    {
        num: '04',
        titleId: 'Penegasan Non-Lembaga Keuangan & Kontak Legal',
        titleEn: 'Non-Financial Institution Clarification & Legal Contact',
        bodyId: `JagaSaku bukanlah bank, penerbit uang elektronik, dompet digital (e-wallet), perusahaan pinjaman, maupun penasihat investasi yang berizin OJK. Seluruh perhitungan skor kesehatan, simulasi Financial Freedom, dan rencana hidup bersifat edukatif/informatif pribadi. Pertanyaan hukum atau ketentuan penggunaan silakan hubungi ${JAGASAKU_LEGAL_CONFIG.supportEmail}.`,
        bodyEn: `JagaSaku is not a bank, e-wallet, lender, or regulated financial advisor. All scores and calculators are for personal educational guidance only. Inquiries: ${JAGASAKU_LEGAL_CONFIG.supportEmail}.`
    }
];

const JAGASAKU_MIT_LICENSE_TEXT = `MIT License

Copyright (c) 2026 ${JAGASAKU_LEGAL_CONFIG.developerName} (${JAGASAKU_APP_PACKAGE})

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const SETTINGS_RATE_TAGS = [
    { key: 'fast', labelId: 'Cepat & Ringan', labelEn: 'Fast & Light' },
    { key: 'ocr', labelId: 'OCR Akurat', labelEn: 'Accurate OCR' },
    { key: 'design', labelId: 'Desain Rapi', labelEn: 'Clean Design' },
    { key: 'offline', labelId: 'Data lokal', labelEn: 'Data lokal' }
];

let settingsHubActiveSection = 'help';
let settingsLicenseActiveTab = 'eula';
let settingsHelpOpenSet = new Set([0]);
let settingsContactDraft = {
    topic: 'bug',
    message: '',
    includeMeta: true
};
let settingsRateDraft = null;
let settingsMitExpanded = false;

function getSettingsHubLangIsEn() {
    const lang = (typeof state !== 'undefined' && state && state.settings && state.settings.language)
        ? state.settings.language
        : 'id';
    return lang !== 'id';
}

function getLocalAppRating() {
    const fallback = { stars: 0, tags: [], comment: '', updatedAt: null };
    try {
        const raw = localStorage.getItem(JAGASAKU_RATING_STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return fallback;
        const stars = Math.max(0, Math.min(5, parseInt(parsed.stars, 10) || 0));
        const tags = Array.isArray(parsed.tags) ? parsed.tags.filter(t => typeof t === 'string') : [];
        const comment = typeof parsed.comment === 'string' ? parsed.comment : '';
        return { stars, tags, comment, updatedAt: parsed.updatedAt || null };
    } catch (e) {
        return fallback;
    }
}

function saveLocalAppRating(data) {
    try {
        localStorage.setItem(JAGASAKU_RATING_STORAGE_KEY, JSON.stringify(data));
        return true;
    } catch (e) {
        return false;
    }
}

function ensureRateDraftLoaded() {
    if (!settingsRateDraft) {
        settingsRateDraft = getLocalAppRating();
    }
    return settingsRateDraft;
}

function updateSettingsRatingBadgeUI() {
    const badgeEl = document.getElementById('settings-rate-badge');
    if (!badgeEl) return;
    const saved = getLocalAppRating();
    if (saved.stars > 0) {
        badgeEl.textContent = `★ ${saved.stars}/5`;
        badgeEl.style.display = 'inline-flex';
    } else {
        badgeEl.textContent = '';
        badgeEl.style.display = 'none';
    }
}

function copyTextWithFallback(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(text)
            .then(() => true)
            .catch(() => execCommandCopyFallback(text));
    }
    return Promise.resolve(execCommandCopyFallback(text));
}

function execCommandCopyFallback(text) {
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return !!ok;
    } catch (e) {
        return false;
    }
}

function openExternalUrlWithFallback(url, fallbackToastMsg) {
    if (!url) return false;
    if (window.AndroidFileBridge && typeof window.AndroidFileBridge.openExternalUrl === 'function') {
        try {
            if (window.AndroidFileBridge.openExternalUrl(url)) {
                return true;
            }
        } catch (e) { }
    }
    try {
        window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) { }
    if (fallbackToastMsg && typeof showToast === 'function') {
        showToast(fallbackToastMsg, 'info');
    }
    return false;
}

function getPublicLegalUrl(kind) {
    const urlMap = {
        privacy: JAGASAKU_LEGAL_CONFIG.privacyPolicyUrl,
        terms: JAGASAKU_LEGAL_CONFIG.termsUrl,
        support: JAGASAKU_LEGAL_CONFIG.supportUrl,
        github: JAGASAKU_LEGAL_CONFIG.githubRepoUrl,
        github_issues: JAGASAKU_LEGAL_CONFIG.githubIssuesUrl,
        pages: JAGASAKU_LEGAL_CONFIG.githubPagesBaseUrl,
        download: JAGASAKU_LEGAL_CONFIG.downloadPageUrl
    };
    return urlMap[kind] || JAGASAKU_LEGAL_CONFIG.privacyPolicyUrl;
}

// ----------------------------------------------------------------------------
// Offline-First In-App Self-Updater Controller (Direct Flavor + Safe Fallback)
// ----------------------------------------------------------------------------
const JagaSakuUpdater = (function () {
    const ALLOWED_APK_HOSTS = [
        'github.com',
        'objects.githubusercontent.com',
        'release-assets.githubusercontent.com',
        'github-releases.githubusercontent.com'
    ];
    const PASSIVE_INTERVAL_MS = 24 * 60 * 60 * 1000;

    let uiState = {
        status: 'idle', // idle | checking | up_to_date | available | downloading | ready | needs_permission | offline | error
        manifest: null,
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        verifiedSha256: '',
        errorMessage: '',
        checkedAt: 0
    };

    function isAllowedUpdateApkUrl(rawUrl) {
        if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
        const trimmed = rawUrl.trim();
        try {
            if (typeof URL === 'function') {
                const parsed = new URL(trimmed);
                if (parsed.protocol !== 'https:') return false;
                const host = (parsed.hostname || '').toLowerCase();
                if (!ALLOWED_APK_HOSTS.includes(host)) return false;
                return /\.apk($|\?)/i.test(parsed.pathname + parsed.search);
            }
            const m = trimmed.match(/^https:\/\/([a-z0-9.-]+)(\/[^\s#]*\.apk(?:\?[^\s#]*)?)$/i);
            if (!m) return false;
            return ALLOWED_APK_HOSTS.includes(m[1].toLowerCase());
        } catch (e) {
            return false;
        }
    }

    function getNativeAppInfo() {
        const fallback = {
            versionCode: JAGASAKU_LEGAL_CONFIG.versionCode,
            versionName: JAGASAKU_LEGAL_CONFIG.releaseVersionName,
            packageName: JAGASAKU_APP_PACKAGE,
            flavor: 'web',
            selfUpdaterEnabled: false,
            canRequestPackageInstalls: false,
            hasPendingVerifiedApk: false
        };
        try {
            if (window.AndroidFileBridge && typeof window.AndroidFileBridge.getNativeAppInfo === 'function') {
                const raw = window.AndroidFileBridge.getNativeAppInfo();
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                if (parsed && typeof parsed === 'object') {
                    return Object.assign({}, fallback, parsed);
                }
            }
        } catch (e) { }
        return fallback;
    }

    function compareUpdateManifest(manifest, currentInfo) {
        const info = currentInfo || getNativeAppInfo();
        const curCode = Number(info.versionCode) || JAGASAKU_LEGAL_CONFIG.versionCode;
        if (!manifest || typeof manifest !== 'object') {
            return { isValid: false, hasUpdate: false, reason: 'Manifest kosong atau rusak.' };
        }
        const latestCode = Number(manifest.versionCode);
        const versionName = typeof manifest.versionName === 'string' ? manifest.versionName.trim() : '';
        const apkUrl = typeof manifest.apkUrl === 'string' ? manifest.apkUrl.trim() : '';
        const sha256 = typeof manifest.sha256 === 'string' ? manifest.sha256.trim().toLowerCase() : '';
        if (!Number.isInteger(latestCode) || latestCode < 1 || !versionName) {
            return { isValid: false, hasUpdate: false, reason: 'Metadata versi pada manifest tidak valid.' };
        }
        if (!isAllowedUpdateApkUrl(apkUrl)) {
            return { isValid: false, hasUpdate: false, reason: 'URL APK tidak berasal dari host resmi GitHub.' };
        }
        if (!/^[0-9a-f]{64}$/.test(sha256)) {
            return { isValid: false, hasUpdate: false, reason: 'Checksum SHA-256 pada manifest tidak valid.' };
        }
        return {
            isValid: true,
            hasUpdate: latestCode > curCode,
            currentVersionCode: curCode,
            latestVersionCode: latestCode,
            manifest: {
                versionCode: latestCode,
                versionName,
                releaseDate: typeof manifest.releaseDate === 'string' ? manifest.releaseDate : '',
                apkUrl,
                apkSizeBytes: Number(manifest.apkSizeBytes) || 0,
                sha256,
                signingCertSha256: typeof manifest.signingCertSha256 === 'string' ? manifest.signingCertSha256 : '',
                changelog: Array.isArray(manifest.changelog) ? manifest.changelog.filter(x => typeof x === 'string') : []
            }
        };
    }

    function formatBytes(bytes) {
        const n = Number(bytes) || 0;
        if (n <= 0) return '—';
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
        return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    }

    function notifyUiRefresh() {
        if (settingsHubActiveSection === 'about') {
            const modal = document.getElementById('settings-hub-modal');
            if (modal && modal.classList.contains('active')) {
                renderSettingsHubContent();
            }
        }
    }

    async function checkForUpdates(options = {}) {
        const manual = !!options.manual;
        const nativeInfo = getNativeAppInfo();

        if (!manual) {
            if (!nativeInfo.selfUpdaterEnabled) return null;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
            try {
                const lastTs = Number(localStorage.getItem(JAGASAKU_UPDATE_LAST_CHECK_KEY)) || 0;
                if (Date.now() - lastTs < PASSIVE_INTERVAL_MS) return null;
            } catch (e) { }
        } else {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                uiState.status = 'offline';
                uiState.errorMessage = getSettingsHubLangIsEn()
                    ? 'You are currently offline. Connect to the internet to check for updates.'
                    : 'Perangkat sedang offline. Sambungkan internet untuk memeriksa pembaruan.';
                notifyUiRefresh();
                return null;
            }
            uiState.status = 'checking';
            uiState.errorMessage = '';
            notifyUiRefresh();
        }

        let timerId = null;
        try {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            if (controller) {
                timerId = setTimeout(() => controller.abort(), 4000);
            }
            const res = await fetch(JAGASAKU_LEGAL_CONFIG.updateManifestUrl, {
                cache: 'no-store',
                signal: controller ? controller.signal : undefined
            });
            if (timerId) clearTimeout(timerId);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            const cmp = compareUpdateManifest(data, nativeInfo);
            try { localStorage.setItem(JAGASAKU_UPDATE_LAST_CHECK_KEY, String(Date.now())); } catch (e) { }
            uiState.checkedAt = Date.now();
            if (!cmp.isValid) {
                if (manual) {
                    uiState.status = 'error';
                    uiState.errorMessage = cmp.reason || 'Manifest pembaruan tidak valid.';
                    notifyUiRefresh();
                }
                return cmp;
            }
            uiState.manifest = cmp.manifest;
            uiState.status = cmp.hasUpdate ? 'available' : 'up_to_date';
            uiState.errorMessage = '';
            notifyUiRefresh();
            if (manual && typeof showToast === 'function') {
                const isEn = getSettingsHubLangIsEn();
                showToast(
                    cmp.hasUpdate
                        ? (isEn ? `New version v${cmp.manifest.versionName} available!` : `Versi baru v${cmp.manifest.versionName} tersedia!`)
                        : (isEn ? 'JagaSaku is already up to date.' : 'JagaSaku sudah menggunakan versi terbaru.'),
                    cmp.hasUpdate ? 'info' : 'success'
                );
            }
            return cmp;
        } catch (err) {
            if (timerId) clearTimeout(timerId);
            if (manual) {
                uiState.status = 'offline';
                uiState.errorMessage = getSettingsHubLangIsEn()
                    ? 'Unable to reach GitHub Pages right now (offline or timeout).'
                    : 'Tidak dapat menghubungi server rilis GitHub Pages saat ini (offline / timeout).';
                notifyUiRefresh();
            }
            return null;
        }
    }

    async function startVerifiedUpdateDownload() {
        const nativeInfo = getNativeAppInfo();
        if (nativeInfo.flavor === 'play') {
            return openAppStoreRatingLink();
        }
        if (!nativeInfo.selfUpdaterEnabled) {
            return openPublicLegalUrl('download');
        }
        if (!uiState.manifest) {
            await checkForUpdates({ manual: true });
            if (!uiState.manifest || uiState.status !== 'available') return false;
        }
        try {
            if (typeof window.runAutoBackupNow === 'function') {
                await window.runAutoBackupNow(false);
            }
        } catch (e) { }

        uiState.status = 'downloading';
        uiState.percent = 0;
        uiState.downloadedBytes = 0;
        uiState.totalBytes = uiState.manifest.apkSizeBytes || 0;
        uiState.errorMessage = '';
        notifyUiRefresh();

        if (window.AndroidFileBridge && typeof window.AndroidFileBridge.startSelfUpdateDownload === 'function') {
            return window.AndroidFileBridge.startSelfUpdateDownload(
                uiState.manifest.apkUrl,
                uiState.manifest.sha256,
                uiState.manifest.versionCode
            );
        }
        return false;
    }

    function cancelDownload() {
        try {
            if (window.AndroidFileBridge && typeof window.AndroidFileBridge.cancelSelfUpdateDownload === 'function') {
                window.AndroidFileBridge.cancelSelfUpdateDownload();
            }
        } catch (e) { }
        uiState.status = uiState.manifest ? 'available' : 'idle';
        uiState.percent = 0;
        notifyUiRefresh();
    }

    function openUnknownSources() {
        try {
            if (window.AndroidFileBridge && typeof window.AndroidFileBridge.openInstallPermissionSettings === 'function') {
                return window.AndroidFileBridge.openInstallPermissionSettings();
            }
        } catch (e) { }
        return false;
    }

    function triggerNativeApkInstall() {
        if (!window.AndroidFileBridge || typeof window.AndroidFileBridge.installDownloadedUpdate !== 'function') {
            return openPublicLegalUrl('download');
        }
        try {
            const raw = window.AndroidFileBridge.installDownloadedUpdate();
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (parsed && parsed.needsPermission) {
                uiState.status = 'needs_permission';
                notifyUiRefresh();
                return false;
            }
            if (parsed && !parsed.started) {
                uiState.status = 'error';
                uiState.errorMessage = parsed.error || 'Gagal membuka installer Android.';
                notifyUiRefresh();
                return false;
            }
            return true;
        } catch (e) {
            uiState.status = 'error';
            uiState.errorMessage = e.message || 'Gagal memulai instalasi APK.';
            notifyUiRefresh();
            return false;
        }
    }

    function handleNativeEvent(payload) {
        if (!payload || typeof payload !== 'object') return;
        if (payload.type === 'progress') {
            uiState.status = 'downloading';
            uiState.percent = Math.max(0, Math.min(100, Number(payload.percent) || 0));
            uiState.downloadedBytes = Number(payload.downloadedBytes) || 0;
            uiState.totalBytes = Number(payload.totalBytes) || uiState.totalBytes;
            notifyUiRefresh();
        } else if (payload.type === 'ready') {
            uiState.status = payload.canRequestPackageInstalls ? 'ready' : 'needs_permission';
            uiState.percent = 100;
            uiState.verifiedSha256 = payload.sha256 || '';
            uiState.errorMessage = '';
            notifyUiRefresh();
            if (typeof showToast === 'function') {
                showToast(
                    getSettingsHubLangIsEn()
                        ? 'APK verified (SHA-256 + signing key matched). Ready to install!'
                        : 'APK terverifikasi (SHA-256 & tanda tangan cocok). Siap dipasang!',
                    'success'
                );
            }
        } else if (payload.type === 'install_committed' || payload.type === 'install_prompt') {
            uiState.status = 'ready';
            uiState.errorMessage = '';
            notifyUiRefresh();
        } else if (payload.type === 'install_success') {
            uiState.status = 'up_to_date';
            uiState.errorMessage = '';
            notifyUiRefresh();
        } else if (payload.type === 'install_aborted') {
            uiState.status = 'ready';
            notifyUiRefresh();
        } else if (payload.type === 'error') {
            uiState.status = 'error';
            uiState.errorMessage = payload.error || 'Verifikasi atau unduhan pembaruan gagal.';
            notifyUiRefresh();
            if (typeof showToast === 'function') {
                showToast(uiState.errorMessage, 'error');
            }
        }
    }

    function getState() {
        return Object.assign({}, uiState);
    }

    return {
        ALLOWED_APK_HOSTS,
        isAllowedUpdateApkUrl,
        getNativeAppInfo,
        compareUpdateManifest,
        formatBytes,
        checkForUpdates,
        startVerifiedUpdateDownload,
        cancelDownload,
        openUnknownSources,
        triggerNativeApkInstall,
        handleNativeEvent,
        getState
    };
})();

function openPublicLegalUrl(kind) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const url = getPublicLegalUrl(kind);
    return openExternalUrlWithFallback(
        url,
        isEn ? `Opening public page: ${url}` : `Membuka halaman publik: ${url}`
    );
}

function copyPublicLegalUrl(kind) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const url = getPublicLegalUrl(kind);
    return copyTextWithFallback(url).then(ok => {
        if (ok && typeof showToast === 'function') {
            showToast(isEn ? 'Public URL copied!' : 'Link URL publik disalin!', 'success');
        }
        return ok;
    });
}

function copySupportEmailAddress() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    return copyTextWithFallback(JAGASAKU_LEGAL_CONFIG.supportEmail).then(ok => {
        if (ok && typeof showToast === 'function') {
            showToast(
                isEn ? `Email copied: ${JAGASAKU_LEGAL_CONFIG.supportEmail}` : `Email dukungan disalin: ${JAGASAKU_LEGAL_CONFIG.supportEmail}`,
                'success'
            );
        }
        return ok;
    });
}

function buildDiagnosticSnapshotLine() {
    const isEn = getSettingsHubLangIsEn();
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const curr = (typeof state !== 'undefined' && state && state.settings && state.settings.currency)
        ? state.settings.currency : 'IDR';
    const lang = (typeof state !== 'undefined' && state && state.settings && state.settings.language)
        ? state.settings.language : 'id';
    const isAndroidNative = !!(window.AndroidFileBridge && typeof window.AndroidFileBridge.sharePlainText === 'function');
    const platform = isAndroidNative ? 'Android App (Offline-First)' : 'Web / PWA';
    const baseLine = `[${JAGASAKU_LEGAL_CONFIG.appName} ${JAGASAKU_APP_VERSION} · ${JAGASAKU_APP_BUILD} | Tema: ${isDark ? 'Gelap' : 'Terang'} | Mata Uang: ${curr} | Bahasa: ${lang.toUpperCase()} | Platform: ${platform}]`;
    const crashLine = JagaSakuDiagnostics.getDiagnosticSummary(isEn);
    return `${baseLine}\n[${crashLine}]`;
}

function buildShareInviteMessage() {
    const isEn = getSettingsHubLangIsEn();
    if (isEn) {
        return [
            `Manage your personal finances cleanly, with your data stored on your device, with ${JAGASAKU_LEGAL_CONFIG.appName} (${JAGASAKU_APP_VERSION}) by ${JAGASAKU_LEGAL_CONFIG.developerName}!`,
            '- Track daily cashflow, multi-wallets & emergency funds',
            '- Smart offline OCR Receipt/PDF scanner & Voice Entry',
            '- Bipolar Financial Health Score (-100 to +100) & Life Planning',
            '',
            `Android Package ID: ${JAGASAKU_APP_PACKAGE}`
        ].join('\n');
    }
    return [
        `Yuk atur keuangan pribadi lebih rapi, data tersimpan di perangkatmu, pakai ${JAGASAKU_LEGAL_CONFIG.appName} (${JAGASAKU_APP_VERSION}) oleh ${JAGASAKU_LEGAL_CONFIG.developerName}!`,
        '- Catat arus kas harian, multi-dompet, utang & target tabungan',
        '- Scan Struk OCR / PDF & Input Suara langsung di perangkat',
        '- Pantau Skor Kesehatan Finansial (-100 s.d. +100) & Dana Darurat',
        '',
        `ID Paket Android: ${JAGASAKU_APP_PACKAGE}`
    ].join('\n');
}

function sharePlainTextWithFallback(title, text, successToastMsg) {
    if (window.AndroidFileBridge && typeof window.AndroidFileBridge.sharePlainText === 'function') {
        try {
            const launched = window.AndroidFileBridge.sharePlainText(title, text);
            if (launched) {
                return Promise.resolve({ channel: 'android-native', ok: true });
            }
        } catch (e) { }
    }
    if (navigator.share && typeof navigator.share === 'function') {
        return navigator.share({ title, text })
            .then(() => ({ channel: 'web-share', ok: true }))
            .catch(err => {
                if (err && err.name === 'AbortError') {
                    return { channel: 'aborted', ok: false };
                }
                return copyTextWithFallback(text).then(copied => {
                    if (copied && typeof showToast === 'function') {
                        showToast(successToastMsg, 'success');
                    }
                    return { channel: 'clipboard', ok: copied };
                });
            });
    }
    return copyTextWithFallback(text).then(copied => {
        if (copied && typeof showToast === 'function') {
            showToast(successToastMsg, 'success');
        }
        return { channel: 'clipboard', ok: copied };
    });
}

function shareAppToFriends() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const title = isEn ? 'Share JagaSaku with Friends' : 'Bagikan JagaSaku ke Teman';
    const message = buildShareInviteMessage();
    const toastMsg = isEn
        ? 'Invite message copied! Ready to paste & share.'
        : 'Teks ajakan berhasil disalin! Siap dibagikan ke teman.';
    return sharePlainTextWithFallback(title, message, toastMsg);
}

function copyShareInviteText() {
    const isEn = getSettingsHubLangIsEn();
    return copyTextWithFallback(buildShareInviteMessage()).then(ok => {
        if (ok && typeof showToast === 'function') {
            showToast(isEn ? 'Invite text copied!' : 'Teks ajakan disalin ke papan klip', 'success');
        }
        return ok;
    });
}

function openSettingsHubModal(sectionKey, subTab) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const target = SETTINGS_HUB_KEYS.includes(sectionKey) ? sectionKey : 'help';
    settingsHubActiveSection = target;
    if (target === 'licenses' && SETTINGS_LICENSE_TABS.includes(subTab)) {
        settingsLicenseActiveTab = subTab;
    } else if (target === 'licenses' && !subTab) {
        settingsLicenseActiveTab = 'eula';
    }
    if (target === 'rate') {
        settingsRateDraft = getLocalAppRating();
    }
    renderSettingsHubContent();
    if (typeof openModal === 'function') {
        openModal('settings-hub-modal');
    }
    const bodyEl = document.getElementById('settings-hub-body');
    if (bodyEl) bodyEl.scrollTop = 0;
}

function switchSettingsHubTab(sectionKey, subTab) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    if (!SETTINGS_HUB_KEYS.includes(sectionKey)) return;
    settingsHubActiveSection = sectionKey;
    if (sectionKey === 'licenses' && SETTINGS_LICENSE_TABS.includes(subTab)) {
        settingsLicenseActiveTab = subTab;
    }
    if (sectionKey === 'rate' && !settingsRateDraft) {
        settingsRateDraft = getLocalAppRating();
    }
    renderSettingsHubContent();
    const bodyEl = document.getElementById('settings-hub-body');
    if (bodyEl) bodyEl.scrollTop = 0;
}

function setSettingsLicenseTab(tabKey) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    if (!SETTINGS_LICENSE_TABS.includes(tabKey)) return;
    settingsLicenseActiveTab = tabKey;
    if (settingsHubActiveSection === 'licenses') {
        renderSettingsHubContent();
    }
}

function getSectionMeta(sectionKey, isEn) {
    const map = {
        help: {
            title: isEn ? 'Help & FAQ' : 'Bantuan & Panduan Cepat',
            sub: isEn
                ? `Official FAQ & Bug Guide · Reply SLA ${JAGASAKU_LEGAL_CONFIG.responseSlaEn}`
                : `FAQ Resmi, Panduan Fitur & Target Balasan ${JAGASAKU_LEGAL_CONFIG.responseSlaId}`
        },
        contact: {
            title: isEn ? 'Contact Support' : 'Hubungi Kami',
            sub: isEn
                ? `${JAGASAKU_LEGAL_CONFIG.developerName} · ${JAGASAKU_LEGAL_CONFIG.supportEmail}`
                : `${JAGASAKU_LEGAL_CONFIG.developerName} · ${JAGASAKU_LEGAL_CONFIG.supportEmail}`
        },
        rate: {
            title: isEn ? 'Rate JagaSaku' : 'Beri Penilaian',
            sub: isEn ? 'Share your rating & improvement ideas' : 'Nilai pengalaman Anda memakai JagaSaku'
        },
        about: {
            title: isEn ? 'About JagaSaku' : 'Tentang Aplikasi',
            sub: isEn
                ? `Developed by ${JAGASAKU_LEGAL_CONFIG.developerName} · Offline-First Architecture`
                : `Dikembangkan oleh ${JAGASAKU_LEGAL_CONFIG.developerName} · Arsitektur Offline-First`
        },
        privacy: {
            title: isEn ? 'Privacy Policy' : 'Kebijakan Privasi (Privacy Policy)',
            sub: isEn
                ? 'PDP Law Compliance, 13+ Age Rule, Play Data Safety & Public URL'
                : 'UU PDP No. 27/2022, Batas Usia 13+, Play Data Safety & Tautan Publik'
        },
        licenses: {
            title: isEn ? 'Legal, EULA & Licenses' : 'Lisensi & Ketentuan Pengguna',
            sub: isEn
                ? 'End-User Terms (EULA), Open-Source Libraries & Visual Assets'
                : 'Ketentuan Pengguna (EULA), Lisensi Open-Source, & Lisensi Aset'
        }
    };
    return map[sectionKey] || map.help;
}

function renderHelpSectionHTML(isEn) {
    const itemsHtml = SETTINGS_HELP_FAQS.map((item, idx) => {
        const isOpen = settingsHelpOpenSet.has(idx);
        const qText = isEn ? item.qEn : item.qId;
        const aText = isEn ? item.aEn : item.aId;
        return `<div class="settings-hub-faq-item${isOpen ? ' is-open' : ''}">
            <button type="button" class="settings-hub-faq-trigger" aria-expanded="${isOpen ? 'true' : 'false'}" onclick="toggleHelpFaqItem(${idx})">
                <span class="settings-hub-faq-q">${escapeHTML(qText)}</span>
                <span class="material-symbols-outlined settings-hub-faq-chevron">${isOpen ? 'expand_less' : 'expand_more'}</span>
            </button>
            <div class="settings-hub-faq-answer"${isOpen ? '' : ' style="display:none;"'}>
                <p>${escapeHTML(aText)}</p>
            </div>
        </div>`;
    }).join('');

    return `
        <div class="settings-hub-intro-banner is-sky">
            <span class="material-symbols-outlined">support_agent</span>
            <div>
                <div class="settings-hub-intro-title">${isEn ? 'JagaSaku Help Center & Official SLA' : 'Pusat Bantuan Mandiri & Target Layanan'}</div>
                <div class="settings-hub-intro-desc">${isEn
                    ? `100% offline FAQ library. Official replies via ${JAGASAKU_LEGAL_CONFIG.supportEmail} (${JAGASAKU_LEGAL_CONFIG.responseSlaEn}).`
                    : `Panduan tanya-jawab offline lengkap. Pertanyaan via ${JAGASAKU_LEGAL_CONFIG.supportEmail} ditargetkan dibalas ${JAGASAKU_LEGAL_CONFIG.responseSlaId}.`}</div>
            </div>
        </div>
        <div class="settings-hub-faq-list">${itemsHtml}</div>
        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">public</span>
                <span>${isEn ? 'Public Support Page URL' : 'Tautan Halaman Bantuan Publik'}</span>
                <span class="settings-hub-ready-badge">Play Ready</span>
            </div>
            <div class="settings-hub-url-box" id="settings-help-public-url">${escapeHTML(JAGASAKU_LEGAL_CONFIG.supportUrl)}</div>
            <div class="settings-hub-action-row" style="margin-top:9px;">
                <button type="button" class="settings-hub-btn-secondary" onclick="copyPublicLegalUrl('support')">
                    <span class="material-symbols-outlined">content_copy</span>
                    <span>${isEn ? 'Copy URL' : 'Salin Link'}</span>
                </button>
                <button type="button" class="settings-hub-btn-primary" onclick="openPublicLegalUrl('support')">
                    <span class="material-symbols-outlined">open_in_new</span>
                    <span>${isEn ? 'Open Web' : 'Buka Web'}</span>
                </button>
            </div>
        </div>
        <div class="settings-hub-cta-box">
            <div>
                <div class="settings-hub-cta-title">${isEn ? 'Found a bug or need direct support?' : 'Menemukan bug atau butuh bantuan lanjutan?'}</div>
                <div class="settings-hub-cta-sub">${isEn
                    ? `Send a bug report via ${JAGASAKU_LEGAL_CONFIG.supportEmail} or discuss it on GitHub Issues.`
                    : `Laporkan kendala ke ${JAGASAKU_LEGAL_CONFIG.supportEmail} atau diskusikan langsung lewat GitHub Issues.`}</div>
            </div>
            <div class="settings-hub-action-col" style="margin-top:0;">
                <button type="button" class="settings-hub-btn-primary" onclick="switchSettingsHubTab('contact')">
                    <span class="material-symbols-outlined">bug_report</span>
                    <span>${isEn ? 'Open Bug Report / Contact Us' : 'Lapor Bug / Hubungi Kami'}</span>
                </button>
                <button type="button" class="settings-hub-btn-secondary" id="settings-help-github-issues-btn" onclick="openPublicLegalUrl('github_issues')">
                    <span class="material-symbols-outlined">forum</span>
                    <span>${isEn ? 'GitHub Issues (Community & Bugs)' : 'GitHub Issues (Komunitas & Bug)'}</span>
                </button>
            </div>
        </div>
    `;
}

function getContactTopics(isEn) {
    return [
        { key: 'bug', icon: 'bug_report', label: isEn ? 'Bug Report' : 'Laporan Bug' },
        { key: 'backup', icon: 'restore', label: isEn ? 'Backup / Data' : 'Kendala Data' },
        { key: 'privacy', icon: 'privacy_tip', label: isEn ? 'Privacy & PDP' : 'Privasi & UU PDP' },
        { key: 'feature', icon: 'lightbulb', label: isEn ? 'Feature Idea' : 'Saran Fitur' }
    ];
}

function applySupportReplyTemplate(templateKey) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const templatesId = {
        bug: 'Menu/Halaman bermasalah: ...\nLangkah sebelum error: 1) ... 2) ...\nHasil yang diharapkan: ...',
        backup: 'Jenis berkas (JSON / XLS / CSV): ...\nKeterangan kendala pemulihan/ekspor: ...',
        privacy: 'Permohonan informasi / penghapusan data / konfirmasi UU PDP: ...'
    };
    const templatesEn = {
        bug: 'Affected screen: ...\nSteps to reproduce: 1) ... 2) ...\nExpected behavior: ...',
        backup: 'File format (JSON / XLS / CSV): ...\nIssue details: ...',
        privacy: 'Privacy / PDP data inquiry details: ...'
    };
    const chosen = (isEn ? templatesEn : templatesId)[templateKey] || '';
    settingsContactDraft.topic = templateKey;
    settingsContactDraft.message = chosen;
    if (settingsHubActiveSection === 'contact') {
        renderSettingsHubContent();
    }
}

function buildContactDraftSubject() {
    const isEn = getSettingsHubLangIsEn();
    const topics = getContactTopics(isEn);
    const topicObj = topics.find(t => t.key === settingsContactDraft.topic) || topics[0];
    return `[${topicObj.label}] ${JAGASAKU_LEGAL_CONFIG.appName} ${JAGASAKU_APP_VERSION}`;
}

function buildContactDraftFullText() {
    const isEn = getSettingsHubLangIsEn();
    const subject = buildContactDraftSubject();
    const bodyText = (settingsContactDraft.message || '').trim()
        || (isEn ? '(Write your feedback or bug details here)' : '(Tuliskan detail kendala, langkah kejadian, atau saran di sini)');
    const lines = [
        subject,
        `${isEn ? 'To' : 'Kepada'}: ${JAGASAKU_LEGAL_CONFIG.developerName} <${JAGASAKU_LEGAL_CONFIG.supportEmail}>`,
        '',
        bodyText
    ];
    if (settingsContactDraft.includeMeta) {
        lines.push('', buildDiagnosticSnapshotLine());
    }
    return lines.join('\n');
}

function renderContactSectionHTML(isEn) {
    const topics = getContactTopics(isEn);
    const topicChips = topics.map(t => {
        const active = t.key === settingsContactDraft.topic;
        return `<button type="button" class="settings-hub-chip${active ? ' is-active' : ''}" onclick="selectContactTopic('${t.key}')">
            <span class="material-symbols-outlined">${t.icon}</span>
            <span>${escapeHTML(t.label)}</span>
        </button>`;
    }).join('');
    const diagLine = buildDiagnosticSnapshotLine();
    const localCrashCount = JagaSakuDiagnostics.getLogs().length;

    return `
        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">contact_mail</span>
                <span>${isEn ? 'Official Support Identity' : 'Identitas Dukungan Resmi'}</span>
                <span class="settings-hub-ready-badge">${isEn ? 'Verified Channel' : 'Kanal Resmi'}</span>
            </div>
            <p class="settings-hub-card-note">${isEn
                ? 'Official support email synced across Google Play Store, Privacy Policy, and in-app help.'
                : 'Identitas pengembang dan email dukungan resmi ini selaras di Google Play Store, Privacy Policy, dan menu aplikasi.'}</p>
            <div class="settings-hub-kv-list">
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Developer / Publisher' : 'Pengembang / Penerbit'}</span>
                    <span class="settings-hub-kv-value" id="settings-contact-dev">${escapeHTML(JAGASAKU_LEGAL_CONFIG.developerName)}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Official Support Email' : 'Email Dukungan Resmi'}</span>
                    <span class="settings-hub-kv-value is-ready" id="settings-contact-email">${escapeHTML(JAGASAKU_LEGAL_CONFIG.supportEmail)}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Official GitHub / Community' : 'GitHub Resmi / Komunitas'}</span>
                    <span class="settings-hub-kv-value" id="settings-contact-github">github.com/labrarhys/jagasaku</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Response SLA Target' : 'Target Waktu Balasan'}</span>
                    <span class="settings-hub-kv-value">${escapeHTML(isEn ? JAGASAKU_LEGAL_CONFIG.responseSlaEn : JAGASAKU_LEGAL_CONFIG.responseSlaId)}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Crash Telemetry Mode' : 'Pelaporan Error (Crash Log)'}</span>
                    <span class="settings-hub-kv-value">${isEn
                        ? 'Local-only on device (zero auto-cloud upload)'
                        : 'Log Lokal di Perangkat (tanpa unggah otomatis)'}</span>
                </div>
            </div>
            <div class="settings-hub-action-row" style="margin-top:10px;">
                <button type="button" class="settings-hub-btn-secondary" onclick="copySupportEmailAddress()">
                    <span class="material-symbols-outlined">content_copy</span>
                    <span>${isEn ? 'Copy Email' : 'Salin Email'}</span>
                </button>
                <button type="button" class="settings-hub-btn-secondary" onclick="openPublicLegalUrl('support')">
                    <span class="material-symbols-outlined">public</span>
                    <span>${isEn ? 'Support Page' : 'Web Bantuan'}</span>
                </button>
            </div>
        </div>

        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">bug_report</span>
                <span>${isEn ? 'Bug Report & Feedback Form' : 'Formulir Lapor Bug & Masukan'}</span>
            </div>
            <label class="settings-hub-field-label">${isEn ? 'Select Topic' : 'Pilih Topik'}</label>
            <div class="settings-hub-chip-row">${topicChips}</div>

            <div class="settings-hub-template-row">
                <span class="settings-hub-template-lbl">${isEn ? 'Quick format:' : 'Template cepat:'}</span>
                <button type="button" class="settings-hub-mini-link" onclick="applySupportReplyTemplate('bug')">${isEn ? 'Bug Template' : 'Format Bug'}</button>
                <button type="button" class="settings-hub-mini-link" onclick="applySupportReplyTemplate('backup')">${isEn ? 'Backup Issue' : 'Format Backup'}</button>
            </div>

            <label class="settings-hub-field-label" for="settings-contact-message">${isEn ? 'Describe your message' : 'Deskripsi Pesan / Kronologi Kendala'}</label>
            <textarea id="settings-contact-message" class="settings-hub-textarea" rows="4" placeholder="${isEn ? 'Example: When scanning receipt or restoring JSON backup...' : 'Contoh: Saat memindai struk belanja atau ingin mengusulkan fitur baru...'}" oninput="updateContactMessageDraft(this.value)">${escapeHTML(settingsContactDraft.message)}</textarea>

            <label class="settings-hub-check-row">
                <input type="checkbox" id="settings-contact-meta-toggle" ${settingsContactDraft.includeMeta ? 'checked' : ''} onchange="toggleContactMetaInclude(this.checked)">
                <span>${isEn ? 'Include device info & local crash log summary' : 'Sertakan info perangkat & ringkasan Log Error Lokal'}</span>
            </label>
            <div class="settings-hub-diag-preview" id="settings-contact-diag-preview"${settingsContactDraft.includeMeta ? '' : ' style="display:none;"'}>${escapeHTML(diagLine)}</div>
            ${localCrashCount > 0 ? `<button type="button" class="settings-hub-mini-link" style="margin-top:6px;" onclick="clearContactCrashLogs()">${isEn ? 'Clear local error logs' : 'Bersihkan catatan error lokal'} (${localCrashCount})</button>` : ''}

            <div class="settings-hub-action-col" style="margin-top:12px;">
                <button type="button" id="settings-contact-email-btn" class="settings-hub-btn-primary" onclick="sendContactEmailDraft()">
                    <span class="material-symbols-outlined">mail</span>
                    <span>${isEn ? `Send Email (${JAGASAKU_LEGAL_CONFIG.supportEmail})` : `Kirim Email ke ${JAGASAKU_LEGAL_CONFIG.supportEmail}`}</span>
                </button>
                <button type="button" id="settings-contact-github-btn" class="settings-hub-btn-secondary" onclick="openGitHubIssueDraft()">
                    <span class="material-symbols-outlined">bug_report</span>
                    <span>${isEn ? 'Report Bug on GitHub Issues' : 'Lapor Bug di GitHub Issues'}</span>
                </button>
                <div class="settings-hub-action-row" style="margin-top:0;">
                    <button type="button" id="settings-contact-copy-btn" class="settings-hub-btn-secondary" onclick="copyContactSupportDraft()">
                        <span class="material-symbols-outlined">content_copy</span>
                        <span>${isEn ? 'Copy Draft' : 'Salin Pesan'}</span>
                    </button>
                    <button type="button" id="settings-contact-share-btn" class="settings-hub-btn-secondary" onclick="shareContactSupportDraft()">
                        <span class="material-symbols-outlined">share</span>
                        <span>${isEn ? 'Share Draft' : 'Bagikan Draft'}</span>
                    </button>
                </div>
            </div>
        </div>
    `;
}

function getRatingLevelLabel(stars, isEn) {
    const labelsId = {
        0: 'Ketuk bintang 1–5 untuk memberi nilai',
        1: 'Perlu Perbaikan',
        2: 'Cukup Membantu',
        3: 'Sudah Baik',
        4: 'Sangat Bagus',
        5: 'Luar Biasa / Sangat Membantu!'
    };
    const labelsEn = {
        0: 'Tap 1–5 stars to rate your experience',
        1: 'Needs Improvement',
        2: 'Fairly Helpful',
        3: 'Good',
        4: 'Very Good',
        5: 'Awesome / Very Helpful!'
    };
    return (isEn ? labelsEn : labelsId)[stars] || (isEn ? labelsEn[0] : labelsId[0]);
}

function renderRateSectionHTML(isEn) {
    const draft = ensureRateDraftLoaded();
    const saved = getLocalAppRating();
    const starBtns = [1, 2, 3, 4, 5].map(num => {
        const active = num <= draft.stars;
        return `<button type="button" class="settings-hub-star-btn${active ? ' is-selected' : ''}" data-star="${num}" aria-label="${num} ${isEn ? 'stars' : 'bintang'}" onclick="setSettingsRatingStars(${num})">
            <span class="material-symbols-outlined">${active ? 'star' : 'star_outline'}</span>
        </button>`;
    }).join('');

    const praiseChips = SETTINGS_RATE_TAGS.map(tag => {
        const selected = draft.tags.includes(tag.key);
        const label = isEn ? tag.labelEn : tag.labelId;
        return `<button type="button" class="settings-hub-chip${selected ? ' is-active' : ''}" onclick="toggleSettingsRateTag('${tag.key}')">${escapeHTML(label)}</button>`;
    }).join('');

    const savedNote = saved.stars > 0
        ? `<div class="settings-hub-saved-pill" id="settings-rate-saved-pill">
                <span class="material-symbols-outlined">verified</span>
                <span>${isEn ? `Saved locally: ${saved.stars}/5 stars` : `Penilaian tersimpan lokal: ${saved.stars}/5 bintang`}</span>
           </div>`
        : '';

    return `
        <div class="settings-hub-card is-center">
            <div class="settings-hub-rate-stars" role="group" aria-label="${isEn ? 'Star rating' : 'Pemilih bintang penilaian'}">${starBtns}</div>
            <div class="settings-hub-rate-caption" id="settings-rate-caption">${escapeHTML(getRatingLevelLabel(draft.stars, isEn))}</div>
            ${savedNote}
        </div>

        <div class="settings-hub-card">
            <label class="settings-hub-field-label">${isEn ? 'What do you like most?' : 'Apa yang paling Anda sukai?'}</label>
            <div class="settings-hub-chip-row">${praiseChips}</div>

            <label class="settings-hub-field-label" for="settings-rate-comment">${isEn ? 'Optional Review Note' : 'Catatan Masukan (Opsional)'}</label>
            <textarea id="settings-rate-comment" class="settings-hub-textarea" rows="3" placeholder="${isEn ? 'Write a short review or wish-list feature...' : 'Tulis kesan pemakaian atau hal yang ingin ditingkatkan...'}" oninput="updateSettingsRateComment(this.value)">${escapeHTML(draft.comment)}</textarea>

            <div class="settings-hub-action-col">
                <button type="button" id="settings-rate-save-btn" class="settings-hub-btn-primary" onclick="submitLocalAppRating()">
                    <span class="material-symbols-outlined">check_circle</span>
                    <span>${isEn ? 'Save Local Rating' : 'Simpan Penilaian'}</span>
                </button>
                <button type="button" id="settings-rate-store-btn" class="settings-hub-btn-secondary" onclick="openAppStoreRatingLink()">
                    <span class="material-symbols-outlined">open_in_new</span>
                    <span>${isEn ? 'Open App Store Page' : 'Buka Halaman Toko Aplikasi'}</span>
                </button>
            </div>
        </div>
    `;
}

function renderAboutSectionHTML(isEn) {
    return `
        <div class="settings-hub-about-hero">
            <img src="icon-192.png" alt="JagaSaku" class="settings-hub-about-logo" onerror="this.style.display='none'">
            <div class="settings-hub-about-name">${JAGASAKU_LEGAL_CONFIG.appName}</div>
            <div class="settings-hub-about-slogan">${isEn ? 'Guard your cashflow, guard your future' : 'Jaga arus uangmu, jaga masa depanmu'}</div>
            <div class="settings-hub-about-pills">
                <span>${JAGASAKU_APP_VERSION} · ${JAGASAKU_APP_BUILD}</span>
                <span>Offline-First Android &amp; PWA</span>
            </div>
            <div class="settings-hub-about-pkg">${JAGASAKU_APP_PACKAGE}</div>
        </div>

        <div class="settings-hub-pillar-grid">
            <div class="settings-hub-pillar">
                <span class="material-symbols-outlined">cloud_off</span>
                <div>
                    <strong>${isEn ? 'Data lokal-First' : 'Arsitektur Data lokal'}</strong>
                    <span>${isEn ? 'Runs cleanly without signal' : 'Lancar tanpa koneksi internet'}</span>
                </div>
            </div>
            <div class="settings-hub-pillar">
                <span class="material-symbols-outlined">document_scanner</span>
                <div>
                    <strong>${isEn ? 'Local OCR & Voice' : 'Scan OCR & Suara Lokal'}</strong>
                    <span>${isEn ? 'On-device receipt parser' : 'Baca struk & suara di perangkat'}</span>
                </div>
            </div>
            <div class="settings-hub-pillar">
                <span class="material-symbols-outlined">monitoring</span>
                <div>
                    <strong>${isEn ? 'Financial Health Engine' : 'Skor Kesehatan Finansial'}</strong>
                    <span>${isEn ? 'Bipolar -100 to +100 index' : 'Indeks bipolar -100 s.d. +100'}</span>
                </div>
            </div>
            <div class="settings-hub-pillar">
                <span class="material-symbols-outlined">translate</span>
                <div>
                    <strong>${isEn ? '8 Languages & Multi-FX' : '8 Bahasa & Multi-Mata Uang'}</strong>
                    <span>${isEn ? 'Adaptive currency precision' : 'Dukungan konversi kurs fleksibel'}</span>
                </div>
            </div>
        </div>

        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">badge</span>
                <span>${isEn ? 'Official Developer Profile' : 'Profil Pengembang Resmi'}</span>
                <span class="settings-hub-ready-badge">Google Play Ready</span>
            </div>
            <div class="settings-hub-kv-list">
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Developed by' : 'Dikembangkan oleh'}</span>
                    <span class="settings-hub-kv-value" id="settings-about-developer">${escapeHTML(JAGASAKU_LEGAL_CONFIG.developerName)}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Official Support Email' : 'Email Dukungan Resmi'}</span>
                    <span class="settings-hub-kv-value is-ready">${escapeHTML(JAGASAKU_LEGAL_CONFIG.supportEmail)}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Official GitHub' : 'GitHub Resmi'}</span>
                    <span class="settings-hub-kv-value">github.com/labrarhys/jagasaku</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Region / Jurisdiction' : 'Asal / Yurisdiksi'}</span>
                    <span class="settings-hub-kv-value">${escapeHTML(JAGASAKU_LEGAL_CONFIG.domicile)} (UU PDP No. 27/2022)</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Package Identifier' : 'ID Paket Aplikasi'}</span>
                    <span class="settings-hub-kv-value">${escapeHTML(JagaSakuUpdater.getNativeAppInfo().packageName || JAGASAKU_APP_PACKAGE)}</span>
                </div>
            </div>
        </div>

        ${renderAboutUpdateCardHTML(isEn)}

        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">verified_user</span>
                <span>${isEn ? 'Legal, Open-Source & Release Links' : 'Akses Cepat Legalitas & Kepatuhan Rilis'}</span>
            </div>
            <div class="settings-hub-action-col" style="margin-top:4px;">
                <button type="button" class="settings-hub-btn-secondary" id="settings-about-github-btn" onclick="openPublicLegalUrl('github')">
                    <span class="material-symbols-outlined">open_in_new</span>
                    <span>${isEn ? 'Open GitHub Repository (labrarhys/jagasaku)' : 'Buka Repositori GitHub (labrarhys/jagasaku)'}</span>
                </button>
                <button type="button" class="settings-hub-btn-secondary" id="settings-about-oss-btn" onclick="switchSettingsHubTab('licenses', 'oss')">
                    <span class="material-symbols-outlined">code</span>
                    <span>${isEn ? 'About -> Open-Source Licenses' : 'Tentang -> Lisensi Open-Source & Aset'}</span>
                </button>
                <div class="settings-hub-action-row" style="margin-top:0;">
                    <button type="button" class="settings-hub-btn-secondary" onclick="switchSettingsHubTab('licenses', 'eula')">
                        <span class="material-symbols-outlined">description</span>
                        <span>${isEn ? 'User Terms (EULA)' : 'Ketentuan (EULA)'}</span>
                    </button>
                    <button type="button" class="settings-hub-btn-secondary" onclick="switchSettingsHubTab('privacy')">
                        <span class="material-symbols-outlined">privacy_tip</span>
                        <span>Privacy Policy</span>
                    </button>
                </div>
            </div>
        </div>

        <div class="settings-hub-disclaimer-box" id="settings-about-ojk-disclaimer">
            <span class="material-symbols-outlined">account_balance_wallet</span>
            <div>
                <strong>${isEn ? 'Financial Scope Disclaimer (Support Services -> Other)' : 'Penafian Fitur Keuangan (Support Services -> Other)'}</strong>
                <p>${isEn
                    ? 'Personal finance record-keeping and budgeting tool stored strictly on device. It is NOT a bank, payment/transfer app, lender, trading/crypto platform, insurance, or OJK-licensed personalized financial advisor, and is not connected to any financial institution.'
                    : 'JagaSaku semata-mata adalah alat pencatatan & penganggaran keuangan pribadi di perangkat (kalkulator/skor bersifat edukatif). JagaSaku BUKAN bank, e-wallet, pembayaran, pinjaman, trading/kripto, asuransi, tidak terhubung ke lembaga keuangan mana pun, dan BUKAN penasihat keuangan personal berizin OJK.'}</p>
            </div>
        </div>
    `;
}

function renderPrivacySectionHTML(isEn) {
    const articles = SETTINGS_PRIVACY_ARTICLES.map(art => `
        <div class="settings-hub-policy-item">
            <div class="settings-hub-policy-num">${art.num}</div>
            <div class="settings-hub-policy-content">
                <h4>${escapeHTML(isEn ? art.titleEn : art.titleId)}</h4>
                <p>${escapeHTML(isEn ? art.bodyEn : art.bodyId)}</p>
            </div>
        </div>
    `).join('');

    return `
        <div class="settings-hub-intro-banner is-emerald">
            <span class="material-symbols-outlined">verified_user</span>
            <div>
                <div class="settings-hub-intro-title">${isEn ? 'On-Device Data Privacy & UU PDP No. 27/2022' : 'Privasi Lokal UU PDP No. 27/2022 & Play Data Safety'}</div>
                <div class="settings-hub-intro-desc">${isEn
                    ? `Effective ${JAGASAKU_LEGAL_CONFIG.effectiveDateEn} · Controller: ${JAGASAKU_LEGAL_CONFIG.developerName} · Ages ${JAGASAKU_LEGAL_CONFIG.minAge}+`
                    : `Berlaku ${JAGASAKU_LEGAL_CONFIG.effectiveDateId} · Pengelola: ${JAGASAKU_LEGAL_CONFIG.developerName} · Batas Usia ${JAGASAKU_LEGAL_CONFIG.minAge}+ tahun`}</div>
            </div>
        </div>

        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">link</span>
                <span>${isEn ? 'Public Privacy Policy URL (Play Console Sync)' : 'URL Publik Privacy Policy (Play Console)'}</span>
                <span class="settings-hub-ready-badge">GitHub Pages</span>
            </div>
            <p class="settings-hub-card-note">${isEn
                ? 'Static template ready in docs/privacy-policy.html so your Play Console URL and in-app link match identically.'
                : 'Pasang URL publik yang persis sama di formulir Play Console. Berkas web siap-host tersedia pada folder docs/privacy-policy.html.'}</p>
            <div class="settings-hub-url-box" id="settings-privacy-public-url">${escapeHTML(JAGASAKU_LEGAL_CONFIG.privacyPolicyUrl)}</div>
            <div class="settings-hub-action-row" style="margin-top:9px;">
                <button type="button" class="settings-hub-btn-secondary" id="settings-privacy-copy-url" onclick="copyPublicLegalUrl('privacy')">
                    <span class="material-symbols-outlined">content_copy</span>
                    <span>${isEn ? 'Copy URL' : 'Salin Link'}</span>
                </button>
                <button type="button" class="settings-hub-btn-primary" id="settings-privacy-open-url" onclick="openPublicLegalUrl('privacy')">
                    <span class="material-symbols-outlined">open_in_new</span>
                    <span>${isEn ? 'Open Public URL' : 'Buka URL Publik'}</span>
                </button>
            </div>
        </div>

        <div class="settings-hub-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">shield</span>
                <span>${isEn ? 'Google Play Data Safety Summary' : 'Ringkasan Kepatuhan Data Safety Play Store'}</span>
            </div>
            <div class="settings-hub-kv-list">
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Effective Date / Last Updated' : 'Tanggal Berlaku Efektif'}</span>
                    <span class="settings-hub-kv-value">${escapeHTML(isEn ? JAGASAKU_LEGAL_CONFIG.effectiveDateEn : JAGASAKU_LEGAL_CONFIG.effectiveDateId)}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Ads & Account Access' : 'Iklan & Akses Login'}</span>
                    <span class="settings-hub-kv-value is-ready">${isEn ? 'No Ads · Full Access Without Login' : 'Tanpa Iklan · Akses Penuh Tanpa Login'}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Data Sent to Cloud Servers' : 'Data Keuangan ke Server'}</span>
                    <span class="settings-hub-kv-value is-ready">${isEn ? 'None (Local Only · allowBackup=false)' : 'Tidak Ada (Lokal HP · allowBackup=false)'}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Financial Classification' : 'Kategori Fitur Keuangan'}</span>
                    <span class="settings-hub-kv-value">Support services -> Other</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Online FX & Voice STT' : 'Kurs HTTPS & Catat Suara'}</span>
                    <span class="settings-hub-kv-value">${isEn ? 'HTTPS Rates (open.er-api.com) · OS SpeechRecognizer' : 'HTTPS Kurs (open.er-api.com) · SpeechRecognizer OS'}</span>
                </div>
                <div class="settings-hub-kv-row">
                    <span class="settings-hub-kv-label">${isEn ? 'Age Rating & Privacy Contact' : 'Batas Usia & Email Privasi'}</span>
                    <span class="settings-hub-kv-value">${JAGASAKU_LEGAL_CONFIG.minAge}+ · ${escapeHTML(JAGASAKU_LEGAL_CONFIG.supportEmail)}</span>
                </div>
            </div>
        </div>

        <div class="settings-hub-policy-list">${articles}</div>
    `;
}

function renderLicensesSectionHTML(isEn) {
    const activeTab = SETTINGS_LICENSE_TABS.includes(settingsLicenseActiveTab) ? settingsLicenseActiveTab : 'eula';

    const tabsHtml = `
        <div class="settings-hub-seg-bar" role="tablist" aria-label="${isEn ? 'License Categories' : 'Kategori Lisensi'}">
            <button type="button" class="settings-hub-seg-btn${activeTab === 'eula' ? ' is-active' : ''}" data-license-tab="eula" onclick="setSettingsLicenseTab('eula')">
                <span class="material-symbols-outlined">description</span>
                <span>${isEn ? 'User Terms' : 'Ketentuan (EULA)'}</span>
            </button>
            <button type="button" class="settings-hub-seg-btn${activeTab === 'oss' ? ' is-active' : ''}" data-license-tab="oss" onclick="setSettingsLicenseTab('oss')">
                <span class="material-symbols-outlined">code</span>
                <span>Open-Source</span>
            </button>
            <button type="button" class="settings-hub-seg-btn${activeTab === 'assets' ? ' is-active' : ''}" data-license-tab="assets" onclick="setSettingsLicenseTab('assets')">
                <span class="material-symbols-outlined">palette</span>
                <span>${isEn ? 'Assets & Fonts' : 'Aset & Font'}</span>
            </button>
        </div>
    `;

    let panelHtml = '';
    if (activeTab === 'eula') {
        const clausesHtml = SETTINGS_EULA_CLAUSES.map(c => `
            <div class="settings-hub-policy-item">
                <div class="settings-hub-policy-num">${c.num}</div>
                <div class="settings-hub-policy-content">
                    <h4>${escapeHTML(isEn ? c.titleEn : c.titleId)}</h4>
                    <p>${escapeHTML(isEn ? c.bodyEn : c.bodyId)}</p>
                </div>
            </div>
        `).join('');

        panelHtml = `
            <div class="settings-hub-intro-banner is-sky">
                <span class="material-symbols-outlined">gavel</span>
                <div>
                    <div class="settings-hub-intro-title">${isEn ? 'End-User License Agreement (Terms of Service)' : 'Ketentuan Penggunaan Aplikasi (EULA / ToS)'}</div>
                    <div class="settings-hub-intro-desc">${isEn
                        ? 'Separate legal document from Privacy Policy governing license grant, backups, age 13+ & liability.'
                        : 'Dokumen terpisah dari Privacy Policy yang mengatur aturan pakai aplikasi, kewajiban backup mandiri, batas usia 13+, dan batasan tanggung jawab.'}</div>
                </div>
            </div>
            <div class="settings-hub-card">
                <div class="settings-hub-card-head">
                    <span class="material-symbols-outlined">link</span>
                    <span>${isEn ? 'Public Terms / EULA URL' : 'URL Publik Ketentuan Pengguna (ToS)'}</span>
                    <span class="settings-hub-ready-badge">${isEn ? 'Separate Doc' : 'Dokumen Terpisah'}</span>
                </div>
                <div class="settings-hub-url-box" id="settings-terms-public-url">${escapeHTML(JAGASAKU_LEGAL_CONFIG.termsUrl)}</div>
                <div class="settings-hub-action-row" style="margin-top:9px;">
                    <button type="button" class="settings-hub-btn-secondary" onclick="copyPublicLegalUrl('terms')">
                        <span class="material-symbols-outlined">content_copy</span>
                        <span>${isEn ? 'Copy URL' : 'Salin Link'}</span>
                    </button>
                    <button type="button" class="settings-hub-btn-primary" onclick="openPublicLegalUrl('terms')">
                        <span class="material-symbols-outlined">open_in_new</span>
                        <span>${isEn ? 'Open Web' : 'Buka Web'}</span>
                    </button>
                </div>
            </div>
            <div class="settings-hub-policy-list">${clausesHtml}</div>
        `;
    } else if (activeTab === 'oss') {
        const pkgsHtml = SETTINGS_OPEN_SOURCE_PACKAGES.map(pkg => `
            <div class="settings-hub-license-row">
                <div class="settings-hub-license-main">
                    <div class="settings-hub-license-name">${escapeHTML(pkg.name)}</div>
                    <div class="settings-hub-license-detail">${escapeHTML(pkg.detail)}</div>
                </div>
                <span class="settings-hub-license-badge">${escapeHTML(pkg.license)}</span>
            </div>
        `).join('');

        panelHtml = `
            <div class="settings-hub-intro-banner is-emerald">
                <span class="material-symbols-outlined">verified</span>
                <div>
                    <div class="settings-hub-intro-title">${isEn ? 'Commercial License Audit: 0 GPL Packages' : 'Audit Lisensi Komersial: Bebas GPL (0 Paket GPL)'}</div>
                    <div class="settings-hub-intro-desc">${isEn
                        ? 'Every bundled library uses MIT, Apache-2.0, ISC, or SIL OFL 1.1 — 100% safe for commercial Google Play distribution.'
                        : 'Seluruh pustaka terbundel memakai lisensi permisif (MIT, Apache-2.0, ISC) dan aman untuk rilis komersial di Google Play Store.'}</div>
                </div>
            </div>
            <div class="settings-hub-card">
                <div class="settings-hub-card-head">
                    <span class="material-symbols-outlined">workspace_premium</span>
                    <span>JagaSaku Application License</span>
                    <span class="settings-hub-license-badge">MIT License</span>
                </div>
                <p class="settings-hub-card-note">MIT License · &copy; 2026 ${escapeHTML(JAGASAKU_LEGAL_CONFIG.developerName)} (${JAGASAKU_APP_PACKAGE})</p>
                <div class="settings-hub-action-row" style="margin-top:8px;">
                    <button type="button" class="settings-hub-btn-secondary" onclick="toggleMitLicenseText()">
                        <span class="material-symbols-outlined">${settingsMitExpanded ? 'visibility_off' : 'article'}</span>
                        <span>${settingsMitExpanded ? (isEn ? 'Hide MIT Text' : 'Tutup Teks MIT') : (isEn ? 'View MIT Text' : 'Lihat Teks MIT')}</span>
                    </button>
                    <button type="button" class="settings-hub-btn-primary" onclick="copyMitLicenseText()">
                        <span class="material-symbols-outlined">content_copy</span>
                        <span>${isEn ? 'Copy MIT License' : 'Salin Lisensi'}</span>
                    </button>
                </div>
                <button type="button" class="settings-hub-btn-secondary" id="settings-licenses-github-btn" style="margin-top:8px; width:100%;" onclick="openPublicLegalUrl('github')">
                    <span class="material-symbols-outlined">open_in_new</span>
                    <span>${isEn ? 'Open GitHub Repository' : 'Buka Repositori GitHub (labrarhys/jagasaku)'}</span>
                </button>
                <pre class="settings-hub-mit-pre" id="settings-mit-license-pre"${settingsMitExpanded ? '' : ' style="display:none;"'}>${escapeHTML(JAGASAKU_MIT_LICENSE_TEXT)}</pre>
            </div>
            <div class="settings-hub-card">
                <div class="settings-hub-card-head">
                    <span class="material-symbols-outlined">inventory_2</span>
                    <span>${isEn ? 'Verified Open-Source Libraries' : 'Daftar Pustaka Open-Source Terpasang'}</span>
                </div>
                <div class="settings-hub-license-list">${pkgsHtml}</div>
            </div>
        `;
    } else {
        const assetsHtml = SETTINGS_ASSET_LICENSES.map(asset => `
            <div class="settings-hub-license-row">
                <div class="settings-hub-license-main">
                    <div class="settings-hub-license-name">${escapeHTML(asset.name)}</div>
                    <div class="settings-hub-license-detail">${escapeHTML(asset.detail)}</div>
                    <div class="settings-hub-asset-proof">${isEn ? 'License record:' : 'Bukti lisensi:'} ${escapeHTML(asset.proof)}</div>
                </div>
                <span class="settings-hub-license-badge">${escapeHTML(asset.license)}</span>
            </div>
        `).join('');

        panelHtml = `
            <div class="settings-hub-intro-banner is-sky">
                <span class="material-symbols-outlined">palette</span>
                <div>
                    <div class="settings-hub-intro-title">${isEn ? 'Fonts, Icons & Visual Assets License Audit' : 'Lisensi Aset Visual, Font & Ikon Komersial'}</div>
                    <div class="settings-hub-intro-desc">${isEn
                        ? 'All bundled fonts and icons carry open commercial-friendly licenses with local proof files preserved.'
                        : 'Seluruh font dan ikon UI yang dipakai berlisensi resmi ramah-komersial dengan berkas bukti lisensi tersimpan di repositori paket.'}</div>
                </div>
            </div>
            <div class="settings-hub-card">
                <div class="settings-hub-card-head">
                    <span class="material-symbols-outlined">folder_zip</span>
                    <span>${isEn ? 'Bundled Fonts, Icons & Brand Graphics' : 'Inventaris Aset Grafis & Tipografi'}</span>
                    <span class="settings-hub-ready-badge">${isEn ? 'Commercial OK' : 'Aman Komersial'}</span>
                </div>
                <div class="settings-hub-license-list">${assetsHtml}</div>
            </div>
        `;
    }

    return `${tabsHtml}${panelHtml}`;
}

function renderSettingsHubContent() {
    const isEn = getSettingsHubLangIsEn();
    const meta = getSectionMeta(settingsHubActiveSection, isEn);
    const titleEl = document.getElementById('settings-hub-title');
    const subEl = document.getElementById('settings-hub-subtitle');
    const bodyEl = document.getElementById('settings-hub-body');
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.sub;
    if (!bodyEl) return;

    if (settingsHubActiveSection === 'help') {
        bodyEl.innerHTML = renderHelpSectionHTML(isEn);
    } else if (settingsHubActiveSection === 'contact') {
        bodyEl.innerHTML = renderContactSectionHTML(isEn);
    } else if (settingsHubActiveSection === 'rate') {
        bodyEl.innerHTML = renderRateSectionHTML(isEn);
    } else if (settingsHubActiveSection === 'about') {
        bodyEl.innerHTML = renderAboutSectionHTML(isEn);
    } else if (settingsHubActiveSection === 'privacy') {
        bodyEl.innerHTML = renderPrivacySectionHTML(isEn);
    } else if (settingsHubActiveSection === 'licenses') {
        bodyEl.innerHTML = renderLicensesSectionHTML(isEn);
    }
}

function toggleHelpFaqItem(idx) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    if (settingsHelpOpenSet.has(idx)) {
        settingsHelpOpenSet.delete(idx);
    } else {
        settingsHelpOpenSet.add(idx);
    }
    if (settingsHubActiveSection === 'help') {
        renderSettingsHubContent();
    }
}

function selectContactTopic(topic) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    settingsContactDraft.topic = topic;
    if (settingsHubActiveSection === 'contact') {
        renderSettingsHubContent();
    }
}

function updateContactMessageDraft(val) {
    settingsContactDraft.message = typeof val === 'string' ? val : '';
}

function toggleContactMetaInclude(checked) {
    settingsContactDraft.includeMeta = !!checked;
    const previewEl = document.getElementById('settings-contact-diag-preview');
    if (previewEl) {
        previewEl.style.display = settingsContactDraft.includeMeta ? 'block' : 'none';
    }
}

function clearContactCrashLogs() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    JagaSakuDiagnostics.clearLogs();
    const isEn = getSettingsHubLangIsEn();
    if (typeof showToast === 'function') {
        showToast(isEn ? 'Local error logs cleared.' : 'Catatan error lokal dibersihkan.', 'info');
    }
    if (settingsHubActiveSection === 'contact') {
        renderSettingsHubContent();
    }
}

function sendContactEmailDraft() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const subject = encodeURIComponent(buildContactDraftSubject());
    const body = encodeURIComponent(buildContactDraftFullText());
    const mailtoUrl = `mailto:${JAGASAKU_LEGAL_CONFIG.supportEmail}?subject=${subject}&body=${body}`;
    return openExternalUrlWithFallback(
        mailtoUrl,
        isEn ? `Opening email app to ${JAGASAKU_LEGAL_CONFIG.supportEmail}` : `Membuka aplikasi email ke ${JAGASAKU_LEGAL_CONFIG.supportEmail}`
    );
}

function openGitHubIssueDraft() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const title = encodeURIComponent(buildContactDraftSubject());
    const body = encodeURIComponent(buildContactDraftFullText());
    const issueUrl = `${JAGASAKU_LEGAL_CONFIG.githubNewIssueUrl}?title=${title}&body=${body}`;
    return openExternalUrlWithFallback(
        issueUrl,
        isEn ? `Opening GitHub Issues (${JAGASAKU_LEGAL_CONFIG.githubRepoUrl})` : `Membuka GitHub Issues (labrarhys/jagasaku)`
    );
}

function copyContactSupportDraft() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const draft = buildContactDraftFullText();
    return copyTextWithFallback(draft).then(ok => {
        if (ok && typeof showToast === 'function') {
            showToast(isEn ? 'Support draft copied to clipboard!' : 'Draf pesan dukungan berhasil disalin!', 'success');
        }
        return ok;
    });
}

function shareContactSupportDraft() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const draft = buildContactDraftFullText();
    const title = isEn ? 'JagaSaku Support Draft' : 'Draf Dukungan JagaSaku';
    const toastMsg = isEn ? 'Support draft copied to clipboard!' : 'Draf pesan disalin ke papan klip!';
    return sharePlainTextWithFallback(title, draft, toastMsg);
}

function setSettingsRatingStars(stars) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const draft = ensureRateDraftLoaded();
    draft.stars = Math.max(1, Math.min(5, parseInt(stars, 10) || 5));
    if (settingsHubActiveSection === 'rate') {
        renderSettingsHubContent();
    }
}

function toggleSettingsRateTag(tagKey) {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const draft = ensureRateDraftLoaded();
    const idx = draft.tags.indexOf(tagKey);
    if (idx >= 0) {
        draft.tags.splice(idx, 1);
    } else {
        draft.tags.push(tagKey);
    }
    if (settingsHubActiveSection === 'rate') {
        renderSettingsHubContent();
    }
}

function updateSettingsRateComment(val) {
    const draft = ensureRateDraftLoaded();
    draft.comment = typeof val === 'string' ? val : '';
}

function submitLocalAppRating() {
    const isEn = getSettingsHubLangIsEn();
    const draft = ensureRateDraftLoaded();
    if (!draft.stars || draft.stars < 1) {
        if (typeof showToast === 'function') {
            showToast(isEn ? 'Please select 1–5 stars first.' : 'Silakan pilih 1–5 bintang terlebih dahulu.', 'warning');
        }
        return false;
    }
    const payload = {
        stars: draft.stars,
        tags: [...draft.tags],
        comment: (draft.comment || '').trim(),
        updatedAt: new Date().toISOString()
    };
    saveLocalAppRating(payload);
    settingsRateDraft = { ...payload };
    updateSettingsRatingBadgeUI();
    if (typeof NativeHaptics !== 'undefined' && typeof NativeHaptics.success === 'function') {
        NativeHaptics.success();
    }
    if (typeof showToast === 'function') {
        showToast(isEn ? `Thank you! Saved ${payload.stars}/5 rating.` : `Terima kasih! Penilaian ${payload.stars}/5 tersimpan.`, 'success');
    }
    if (settingsHubActiveSection === 'rate') {
        renderSettingsHubContent();
    }
    return true;
}

function openAppStoreRatingLink() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    const marketUrl = `market://details?id=${JAGASAKU_APP_PACKAGE}`;
    if (window.AndroidFileBridge && typeof window.AndroidFileBridge.openExternalUrl === 'function') {
        try {
            if (window.AndroidFileBridge.openExternalUrl(marketUrl)) {
                return true;
            }
        } catch (e) { }
    }
    const webStoreUrl = `https://play.google.com/store/apps/details?id=${JAGASAKU_APP_PACKAGE}`;
    return openExternalUrlWithFallback(
        webStoreUrl,
        isEn ? `Opening store page (${JAGASAKU_APP_PACKAGE})` : `Membuka halaman toko aplikasi (${JAGASAKU_APP_PACKAGE})`
    );
}

function toggleMitLicenseText() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    settingsMitExpanded = !settingsMitExpanded;
    if (settingsHubActiveSection === 'licenses') {
        renderSettingsHubContent();
    }
}

function copyMitLicenseText() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    const isEn = getSettingsHubLangIsEn();
    return copyTextWithFallback(JAGASAKU_MIT_LICENSE_TEXT).then(ok => {
        if (ok && typeof showToast === 'function') {
            showToast(isEn ? 'MIT License text copied!' : 'Teks Lisensi MIT berhasil disalin!', 'success');
        }
        return ok;
    });
}

function renderAboutUpdateCardHTML(isEn) {
    const info = JagaSakuUpdater.getNativeAppInfo();
    const st = JagaSakuUpdater.getState();
    const channelLabel = info.flavor === 'direct'
        ? (isEn ? 'Direct APK (Self-Updater)' : 'Direct APK (In-App Update)')
        : (info.flavor === 'play' ? 'Google Play' : 'Web / PWA');

    let statusBody = '';
    if (st.status === 'checking') {
        statusBody = `<div class="settings-hub-update-status">${isEn ? 'Checking official GitHub Pages release manifest...' : 'Memeriksa manifest rilis resmi GitHub Pages...'}</div>`;
    } else if (st.status === 'up_to_date') {
        statusBody = `<div class="settings-hub-update-status is-ok">${isEn ? `Already up to date (v${escapeHTML(info.versionName)} · build ${info.versionCode}).` : `Sudah versi terbaru (v${escapeHTML(info.versionName)} · build ${info.versionCode}).`}</div>`;
    } else if (st.status === 'available' && st.manifest) {
        const notes = (st.manifest.changelog || []).map(item => `<li>${escapeHTML(item)}</li>`).join('');
        statusBody = `
            <div class="settings-hub-update-status is-info">
                <strong>${isEn ? `Update Available: v${escapeHTML(st.manifest.versionName)}` : `Pembaruan Tersedia: v${escapeHTML(st.manifest.versionName)}`}</strong>
                <div class="settings-hub-update-meta">${isEn ? 'Size' : 'Ukuran'}: ${JagaSakuUpdater.formatBytes(st.manifest.apkSizeBytes)} · SHA-256 Verified</div>
                ${notes ? `<ul class="settings-hub-update-changelog">${notes}</ul>` : ''}
            </div>
            <div class="settings-hub-action-row" style="margin-top:8px;">
                <button type="button" class="settings-hub-btn-primary" id="settings-about-start-update-btn" onclick="startAppUpdateDownload()">
                    <span class="material-symbols-outlined">download</span>
                    <span>${info.selfUpdaterEnabled ? (isEn ? 'Download & Verify APK' : 'Unduh & Verifikasi APK') : (isEn ? 'Open Release Page' : 'Buka Halaman Rilis')}</span>
                </button>
            </div>
        `;
    } else if (st.status === 'downloading') {
        const pct = Math.max(0, Math.min(100, st.percent || 0));
        statusBody = `
            <div class="settings-hub-update-status is-info">
                <strong>${isEn ? `Downloading & Verifying (${pct}%)` : `Mengunduh & Memverifikasi (${pct}%)`}</strong>
                <div class="settings-hub-update-progress"><div class="settings-hub-update-bar" style="width:${pct}%"></div></div>
                <div class="settings-hub-update-meta">${JagaSakuUpdater.formatBytes(st.downloadedBytes)} / ${JagaSakuUpdater.formatBytes(st.totalBytes)}</div>
            </div>
            <div class="settings-hub-action-row" style="margin-top:8px;">
                <button type="button" class="settings-hub-btn-secondary" onclick="cancelAppUpdateDownload()">
                    <span class="material-symbols-outlined">close</span>
                    <span>${isEn ? 'Cancel' : 'Batalkan'}</span>
                </button>
            </div>
        `;
    } else if (st.status === 'needs_permission') {
        statusBody = `
            <div class="settings-hub-update-status is-warn">
                <strong>${isEn ? 'Allow App Install Permission' : 'Aktifkan Izin "Izinkan dari Sumber Ini"'}</strong>
                <div class="settings-hub-update-meta">${isEn
                    ? 'APK checksum & signing key verified 100%. Enable "Install unknown apps" for JagaSaku once, then tap Install Now.'
                    : 'Checksum SHA-256 & sertifikat penandatangan cocok 100%. Aktifkan "Izinkan dari sumber ini" khusus JagaSaku, lalu ketuk Pasang Sekarang.'}</div>
            </div>
            <div class="settings-hub-action-row" style="margin-top:8px;">
                <button type="button" class="settings-hub-btn-secondary" onclick="openUnknownSourcesForUpdate()">
                    <span class="material-symbols-outlined">settings</span>
                    <span>${isEn ? 'Open Permission' : 'Buka Izin'}</span>
                </button>
                <button type="button" class="settings-hub-btn-primary" onclick="installVerifiedAppUpdate()">
                    <span class="material-symbols-outlined">install_mobile</span>
                    <span>${isEn ? 'Install Now' : 'Pasang Sekarang'}</span>
                </button>
            </div>
        `;
    } else if (st.status === 'ready') {
        statusBody = `
            <div class="settings-hub-update-status is-ok">
                <strong>${isEn ? 'Verified APK Ready (In-Place Upgrade)' : 'APK Terverifikasi Siap Dipasang'}</strong>
                <div class="settings-hub-update-meta">${isEn
                    ? 'SHA-256 & signing certificate matched 100%. Your local data & JagaSakuDB remain intact.'
                    : 'SHA-256 & sertifikat tanda tangan cocok 100%. Data transaksi & JagaSakuDB tetap aman.'}</div>
            </div>
            <div class="settings-hub-action-row" style="margin-top:8px;">
                <button type="button" class="settings-hub-btn-primary" onclick="installVerifiedAppUpdate()">
                    <span class="material-symbols-outlined">install_mobile</span>
                    <span>${isEn ? 'Install Update Now' : 'Pasang Pembaruan Sekarang'}</span>
                </button>
            </div>
        `;
    } else if (st.status === 'offline' || st.status === 'error') {
        statusBody = `<div class="settings-hub-update-status is-warn">${escapeHTML(st.errorMessage || (isEn ? 'Unable to check updates.' : 'Gagal memeriksa pembaruan.'))}</div>`;
    }

    return `
        <div class="settings-hub-card" id="settings-about-update-card">
            <div class="settings-hub-card-head">
                <span class="material-symbols-outlined">system_update</span>
                <span>${isEn ? 'Verified App Updates' : 'Pembaruan Aplikasi Resmi'}</span>
                <span class="settings-hub-ready-badge">${escapeHTML(channelLabel)}</span>
            </div>
            <p class="settings-hub-card-note">${isEn
                ? `Installed: v${escapeHTML(info.versionName)} (build ${info.versionCode}). Verified via SHA-256 & LabRaRhys signing key without touching your local financial data.`
                : `Terpasang: v${escapeHTML(info.versionName)} (build ${info.versionCode}). Diverifikasi ganda dengan SHA-256 & tanda tangan LabRaRhys tanpa menghapus data keuangan lokal.`}</p>
            ${statusBody}
            <div class="settings-hub-action-row" style="margin-top:9px;">
                <button type="button" class="settings-hub-btn-primary" id="settings-about-check-update-btn" onclick="checkForAppUpdates()">
                    <span class="material-symbols-outlined">refresh</span>
                    <span>${isEn ? 'Check Updates' : 'Cek Pembaruan'}</span>
                </button>
                <button type="button" class="settings-hub-btn-secondary" id="settings-about-download-page-btn" onclick="openPublicLegalUrl('download')">
                    <span class="material-symbols-outlined">verified</span>
                    <span>${isEn ? 'Download Portal' : 'Portal Unduh APK'}</span>
                </button>
            </div>
        </div>
    `;
}

function checkForAppUpdates() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    return JagaSakuUpdater.checkForUpdates({ manual: true });
}

function startAppUpdateDownload() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    return JagaSakuUpdater.startVerifiedUpdateDownload();
}

function installVerifiedAppUpdate() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    return JagaSakuUpdater.triggerNativeApkInstall();
}

function openUnknownSourcesForUpdate() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    return JagaSakuUpdater.openUnknownSources();
}

function cancelAppUpdateDownload() {
    if (typeof NativeHaptics !== 'undefined') NativeHaptics.impactLight();
    return JagaSakuUpdater.cancelDownload();
}

function onAndroidUpdateEvent(payload) {
    JagaSakuUpdater.handleNativeEvent(payload);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        updateSettingsRatingBadgeUI();
        setTimeout(() => { JagaSakuUpdater.checkForUpdates({ manual: false }); }, 3000);
    });
} else {
    updateSettingsRatingBadgeUI();
    setTimeout(() => { JagaSakuUpdater.checkForUpdates({ manual: false }); }, 3000);
}

window.JAGASAKU_LEGAL_CONFIG = JAGASAKU_LEGAL_CONFIG;
window.JagaSakuDiagnostics = JagaSakuDiagnostics;
window.JagaSakuUpdater = JagaSakuUpdater;
window.checkForAppUpdates = checkForAppUpdates;
window.startAppUpdateDownload = startAppUpdateDownload;
window.installVerifiedAppUpdate = installVerifiedAppUpdate;
window.openUnknownSourcesForUpdate = openUnknownSourcesForUpdate;
window.cancelAppUpdateDownload = cancelAppUpdateDownload;
window.onAndroidUpdateEvent = onAndroidUpdateEvent;
window.openSettingsHubModal = openSettingsHubModal;
window.switchSettingsHubTab = switchSettingsHubTab;
window.setSettingsLicenseTab = setSettingsLicenseTab;
window.toggleHelpFaqItem = toggleHelpFaqItem;
window.selectContactTopic = selectContactTopic;
window.applySupportReplyTemplate = applySupportReplyTemplate;
window.updateContactMessageDraft = updateContactMessageDraft;
window.toggleContactMetaInclude = toggleContactMetaInclude;
window.clearContactCrashLogs = clearContactCrashLogs;
window.sendContactEmailDraft = sendContactEmailDraft;
window.openGitHubIssueDraft = openGitHubIssueDraft;
window.copySupportEmailAddress = copySupportEmailAddress;
window.openPublicLegalUrl = openPublicLegalUrl;
window.copyPublicLegalUrl = copyPublicLegalUrl;
window.copyContactSupportDraft = copyContactSupportDraft;
window.shareContactSupportDraft = shareContactSupportDraft;
window.setSettingsRatingStars = setSettingsRatingStars;
window.toggleSettingsRateTag = toggleSettingsRateTag;
window.updateSettingsRateComment = updateSettingsRateComment;
window.submitLocalAppRating = submitLocalAppRating;
window.openAppStoreRatingLink = openAppStoreRatingLink;
window.shareAppToFriends = shareAppToFriends;
window.copyShareInviteText = copyShareInviteText;
window.toggleMitLicenseText = toggleMitLicenseText;
window.copyMitLicenseText = copyMitLicenseText;
window.updateSettingsRatingBadgeUI = updateSettingsRatingBadgeUI;
window.getLocalAppRating = getLocalAppRating;
