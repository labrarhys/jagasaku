const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC_JS_DIR = path.join(ROOT, 'src', 'js');
const SRC_CSS_DIR = path.join(ROOT, 'src', 'css');
const WWW_DIR = path.join(ROOT, 'www');

function bundleDir(dirPath, ext, outFile) {
    if (!fs.existsSync(dirPath)) {
        throw new Error(`Missing module directory: ${dirPath}`);
    }
    const files = fs.readdirSync(dirPath)
        .filter(f => f.endsWith(ext))
        .sort();
    if (files.length === 0) {
        throw new Error(`No ${ext} modules found in ${dirPath}`);
    }
    const parts = files.map(f => fs.readFileSync(path.join(dirPath, f), 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, ''));
    const combined = parts.join('\n') + '\n';
    fs.writeFileSync(path.join(ROOT, outFile), combined, 'utf8');
    console.log(`[build] Bundled ${files.length} modules -> ${outFile} (${(Buffer.byteLength(combined, 'utf8') / 1024).toFixed(1)} KB)`);
}

function copyDirRecursive(src, dest) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        if (/\.bak(?:[-.].*)?$/i.test(entry.name)) continue;
        const sPath = path.join(src, entry.name);
        const dPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirRecursive(sPath, dPath);
        } else {
            fs.copyFileSync(sPath, dPath);
        }
    }
}

function runBuild() {
    bundleDir(SRC_JS_DIR, '.js', 'app.js');
    bundleDir(SRC_CSS_DIR, '.css', 'style.css');

    fs.mkdirSync(WWW_DIR, { recursive: true });
    const staticFiles = [
        'android-cashflow.html',
        'app.js',
        'ocr-worker.js',
        'style.css',
        'avatars-data.js',
        'manifest.json',
        'sw.js',
        'capacitor.js',
        'icon-192.png',
        'icon-512.png',
        'favicon.png'
    ];

    for (const file of staticFiles) {
        const srcPath = path.join(ROOT, file);
        if (fs.existsSync(srcPath)) {
            fs.copyFileSync(srcPath, path.join(WWW_DIR, file));
        }
    }

    // Main entry point for Capacitor & PWA
    fs.copyFileSync(path.join(WWW_DIR, 'android-cashflow.html'), path.join(WWW_DIR, 'index.html'));

    // Copy offline vendor assets (fonts, Chart.js, Confetti, Tesseract OCR + traineddata)
    const vendorSrc = path.join(ROOT, 'vendor');
    if (fs.existsSync(vendorSrc)) {
        copyDirRecursive(vendorSrc, path.join(WWW_DIR, 'vendor'));
        console.log('[build] Synced offline vendor/ assets to www/vendor/');
    }
    console.log('[build] Synced www/ bundle successfully.');
}

runBuild();
