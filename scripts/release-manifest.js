#!/usr/bin/env node
/**
 * Release Manifest Generator for JagaSaku Direct Distribution.
 * Computes exact SHA-256 & byte size of the signed direct-release APK,
 * writes docs/version.json, and syncs checksums/metadata into docs/download.html.
 *
 * Usage:
 *   node scripts/release-manifest.js \
 *     --apk "JagaSaku-v1.0.0-direct-release.apk" \
 *     --version-code 1 \
 *     --version-name "1.0.0" \
 *     --cert-sha256 "<64-hex>" \
 *     --changelog "Item 1|Item 2"
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function parseArgs(argv) {
    const out = {};
    for (let i = 2; i < argv.length; i++) {
        const key = argv[i];
        if (key.startsWith('--') && i + 1 < argv.length) {
            out[key.slice(2)] = argv[++i];
        }
    }
    return out;
}

const args = parseArgs(process.argv);
const rootDir = path.resolve(__dirname, '..');
const apkPath = path.resolve(rootDir, args.apk || 'JagaSaku-v1.0.0-direct-release.apk');
const versionCode = parseInt(args['version-code'] || '1', 10);
const versionName = (args['version-name'] || '1.0.0').trim();
const certSha256 = (args['cert-sha256'] || '').trim().toLowerCase().replace(/:/g, '');
const releaseDate = (args['release-date'] || new Date().toISOString().slice(0, 10)).trim();
const changelog = (args.changelog || 'Rilis perdana Signed Release APK (Direct) dengan verifikasi SHA-256 & In-App Self-Updater aman.|Pemisahan bersih flavor Direct dan Google Play Store.|100% offline-first dengan penyimpanan lokal JagaSakuDB & backup JSON.')
    .split('|')
    .map(s => s.trim())
    .filter(Boolean);

if (!fs.existsSync(apkPath)) {
    console.error(`[release-manifest] APK not found: ${apkPath}`);
    process.exit(1);
}
if (!Number.isInteger(versionCode) || versionCode < 1) {
    console.error(`[release-manifest] Invalid --version-code: ${versionCode}`);
    process.exit(1);
}
if (!/^[0-9a-f]{64}$/.test(certSha256)) {
    console.error(`[release-manifest] Invalid --cert-sha256 (expected 64 hex chars): ${certSha256}`);
    process.exit(1);
}

const buf = fs.readFileSync(apkPath);
const apkSha256 = crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
const apkSizeBytes = buf.length;
const apkSizeMb = (apkSizeBytes / (1024 * 1024)).toFixed(2);
const apkFilename = `JagaSaku-v${versionName}-direct-release.apk`;
const apkUrl = `https://github.com/labrarhys/jagasaku/releases/download/v${versionName}/${apkFilename}`;

const manifest = {
    versionCode,
    versionName,
    releaseDate,
    minAndroidSdk: 24,
    packageName: 'com.cashflow.smartfinance.direct',
    apkUrl,
    apkSizeBytes,
    sha256: apkSha256,
    signingCertSha256: certSha256,
    changelog,
    mandatory: false
};

const versionJsonPath = path.join(rootDir, 'docs', 'version.json');
fs.writeFileSync(versionJsonPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const downloadHtmlPath = path.join(rootDir, 'docs', 'download.html');
if (fs.existsSync(downloadHtmlPath)) {
    let html = fs.readFileSync(downloadHtmlPath, 'utf8');
    const replaceToken = (token, value) => {
        const re = new RegExp(`(<!--\\s*${token}_START\\s*-->)[\\s\\S]*?(<!--\\s*${token}_END\\s*-->)`, 'g');
        html = html.replace(re, `$1${value}$2`);
    };
    replaceToken('RELEASE_VERSION', `v${versionName} (Build ${versionCode})`);
    replaceToken('RELEASE_DATE', releaseDate);
    replaceToken('RELEASE_SIZE', `${apkSizeMb} MB (${apkSizeBytes.toLocaleString('en-US')} bytes)`);
    replaceToken('RELEASE_SHA256', apkSha256);
    replaceToken('RELEASE_CERT_SHA256', certSha256);
    html = html.replace(/href="https:\/\/github\.com\/labrarhys\/jagasaku\/releases\/download\/[^"]+"/g, `href="${apkUrl}"`);
    fs.writeFileSync(downloadHtmlPath, html, 'utf8');
}

console.log(`[release-manifest] Updated docs/version.json & docs/download.html`);
console.log(`  version: v${versionName} (code ${versionCode})`);
console.log(`  size:    ${apkSizeMb} MB (${apkSizeBytes} bytes)`);
console.log(`  sha256:  ${apkSha256}`);
console.log(`  cert:    ${certSha256}`);
console.log(`  url:     ${apkUrl}`);
