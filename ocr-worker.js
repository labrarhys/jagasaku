/**
 * ocr-worker.js — Background OCR Web Worker for JagaSaku (100% Offline-First)
 * Executes Dual-Pass Tesseract.js v5 in a dedicated background thread using local vendor assets.
 */

function extractWorkerTesseractTokens(data) {
    const words = [];
    const lines = [];
    if (!data) return { words, lines };

    if (Array.isArray(data.blocks) && data.blocks.length > 0) {
        data.blocks.forEach((block) => {
            (block.paragraphs || []).forEach((para) => {
                (para.lines || []).forEach((line) => {
                    const lineBbox = line.bbox ? {
                        x0: line.bbox.x0, y0: line.bbox.y0, x1: line.bbox.x1, y1: line.bbox.y1
                    } : null;
                    const lineWords = [];
                    (line.words || []).forEach((w) => {
                        const mappedWord = {
                            text: w.text || '',
                            confidence: Math.round(w.confidence || 0),
                            bbox: w.bbox ? { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 } : null
                        };
                        if (mappedWord.text.trim()) {
                            words.push(mappedWord);
                            lineWords.push(mappedWord);
                        }
                    });
                    const lineText = (line.text || lineWords.map((w) => w.text).join(' ')).trim();
                    if (lineText) {
                        lines.push({
                            text: lineText,
                            confidence: Math.round(line.confidence || 0),
                            bbox: lineBbox,
                            words: lineWords
                        });
                    }
                });
            });
        });
    }

    if (words.length === 0 && Array.isArray(data.words) && data.words.length > 0) {
        data.words.forEach((w) => {
            if (w && w.text && w.text.trim()) {
                words.push({
                    text: w.text,
                    confidence: Math.round(w.confidence || 0),
                    bbox: w.bbox ? { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 } : null
                });
            }
        });
    }
    if (lines.length === 0 && Array.isArray(data.lines) && data.lines.length > 0) {
        data.lines.forEach((l) => {
            if (l && l.text && l.text.trim()) {
                lines.push({
                    text: l.text.trim(),
                    confidence: Math.round(l.confidence || 0),
                    bbox: l.bbox ? { x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 } : null,
                    words: Array.isArray(l.words) ? l.words : []
                });
            }
        });
    }

    return { words, lines };
}

function scoreWorkerOcrResult(data, tokens) {
    const conf = Math.round(data?.confidence || 0);
    const txt = String(data?.text || '');
    const hasReceiptCue = /\b(?:total|subtotal|bayar|tunai|kembali|belanja|grand|nominal|transfer|diterima|transaksi|dana\s*masuk|gaji)\b/i.test(txt) ? 10 : 0;
    const priceCount = (txt.match(/\d{1,3}(?:[.,]\d{3})+/g) || []).length;
    return conf + hasReceiptCue + Math.min(12, priceCount * 2) + Math.min(8, tokens.lines.length);
}

self.onmessage = async function (e) {
    const { type, imageData, fallbackImageData } = e.data;

    if (type === 'PING') {
        self.postMessage({ type: 'PONG' });
        return;
    }

    if (type === 'PROCESS_OCR') {
        let currentPass = 1;
        try {
            self.postMessage({ type: 'STATUS', status: 'loading_engine', message: 'Memuat OCR Engine lokal (offline)...' });

            const baseUrl = new URL('./vendor/tesseract/', self.location.href).href;

            if (!self.Tesseract) {
                importScripts(baseUrl + 'tesseract.min.js');
            }

            self.postMessage({ type: 'STATUS', status: 'initializing', message: 'Menginisialisasi model bahasa Indonesia & Inggris...' });

            const worker = await self.Tesseract.createWorker('ind+eng', 1, {
                workerPath: baseUrl + 'worker.min.js',
                corePath: baseUrl.replace(/\/$/, ''),
                langPath: baseUrl + 'lang',
                gzip: false,
                logger: (m) => {
                    if (m.status === 'recognizing text') {
                        const rawPct = Math.round((m.progress || 0) * 100);
                        const progress = currentPass === 1 ? Math.round(rawPct * 0.8) : Math.min(98, 70 + Math.round(rawPct * 0.28));
                        self.postMessage({
                            type: 'PROGRESS',
                            progress: progress,
                            message: currentPass === 1
                                ? `Mengenali teks struk... ${rawPct}%`
                                : `Menajamkan bacaan (Pass 2)... ${rawPct}%`
                        });
                    }
                }
            });

            // Pass 1 — PSM 4: Single column of variable text sizes (optimal for itemized receipts)
            await worker.setParameters({
                tessedit_pageseg_mode: '4',
                preserve_interword_spaces: '1',
                user_defined_dpi: '300',
                tessedit_do_invert: '0'
            });

            self.postMessage({ type: 'STATUS', status: 'recognizing', message: 'Menganalisis teks struk...' });

            const res1 = await worker.recognize(imageData);
            let bestData = res1.data;
            let bestTokens = extractWorkerTesseractTokens(bestData);
            let bestScore = scoreWorkerOcrResult(bestData, bestTokens);
            let passUsed = 1;

            const pass1Conf = Math.round(bestData?.confidence || 0);
            const pass1HasTotalCue = /\b(?:grand\s*total|t[o0]t[a4]l|subtotal|bayar|tunai|kembali|belanja|take\s*home|gaji\s*bersih|nominal|jumlah\s*(?:transfer|diterima)|dana\s*(?:masuk|diterima)|transaksi\s*berhasil)\b/i.test(String(bestData?.text || ''));
            if (pass1Conf < 80 || bestTokens.words.length < 8 || bestTokens.lines.length < 4 || !pass1HasTotalCue) {
                currentPass = 2;
                self.postMessage({ type: 'STATUS', status: 'retrying', message: 'Mencoba Pass 2 kontras adaptif agar bacaan lebih akurat...' });
                await worker.setParameters({
                    tessedit_pageseg_mode: '6',
                    preserve_interword_spaces: '1',
                    user_defined_dpi: '300',
                    tessedit_do_invert: '0'
                });
                const res2 = await worker.recognize(fallbackImageData || imageData);
                const tokens2 = extractWorkerTesseractTokens(res2.data);
                const score2 = scoreWorkerOcrResult(res2.data, tokens2);
                if (score2 > bestScore) {
                    bestData = res2.data;
                    bestTokens = tokens2;
                    bestScore = score2;
                    passUsed = 2;
                }
            }

            await worker.terminate();

            self.postMessage({
                type: 'SUCCESS',
                payload: {
                    text: bestData?.text || '',
                    confidence: Math.round(bestData?.confidence || 0),
                    words: bestTokens.words,
                    lines: bestTokens.lines,
                    passUsed
                }
            });

        } catch (error) {
            self.postMessage({
                type: 'ERROR',
                error: error.message || 'Gagal memproses OCR di worker'
            });
        }
    }
};
