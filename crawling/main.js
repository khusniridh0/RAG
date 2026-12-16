const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

// ==========================================
// KONFIGURASI (Silakan edit di sini)
// ==========================================
const TOTAL_THREADS = 6;
const CONNECTIONS_PER_THREAD = 10;

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(__dirname, 'downloads');
const API_URL_TEMPLATE = process.env.API_URL_TEMPLATE || 'https://jdihn.go.id/api/doc/{id}/file?action=download';

const TOR_HOST = process.env.TOR_HOST || '127.0.0.1';
const TOR_PORT = Number(process.env.TOR_PORT || 9050);

const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 30000);
const MAX_RETRIES = Number(process.env.MAX_RETRIES || 3);
const MAX_REDIRECTS = 5;
const SAVE_INTERVAL = 10;
const ALLOW_INSECURE_TLS = true;

const USER_AGENT =
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// ==========================================
// HELPER UMUM
// ==========================================
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractDocId(link) {
    if (typeof link !== 'string') return null;
    const match = link.match(/\/doc\/([^/?#]+)/);
    return match ? match[1] : null;
}

function buildDownloadUrl(docId) {
    return API_URL_TEMPLATE.replace('{id}', encodeURIComponent(docId));
}

function sanitizeFilename(name) {
    return String(name || '')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);
}

function parseFilenameFromDisposition(disposition) {
    if (!disposition) return null;

    // Prioritaskan filename*=UTF-8''...
    const utf8Match = disposition.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/i);
    if (utf8Match) {
        try {
            return path.basename(decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, '')));
        } catch {
            return path.basename(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
        }
    }

    const basicMatch = disposition.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i);
    const raw = basicMatch ? (basicMatch[1] || basicMatch[2]) : null;
    return raw ? path.basename(raw.trim().replace(/^["']|["']$/g, '')) : null;
}

function extensionFromContentType(contentType) {
    if (!contentType) return null;
    const mime = contentType.split(';')[0].trim().toLowerCase();
    const map = {
        'application/pdf': '.pdf',
        'application/msword': '.doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
        'application/zip': '.zip',
        'application/x-zip-compressed': '.zip',
        'application/vnd.rar': '.rar',
        'application/octet-stream': '.pdf',
        'text/plain': '.txt',
    };
    return map[mime] || null;
}

function resolveExtension(headers, finalUrl) {
    const fromDisposition = parseFilenameFromDisposition(headers['content-disposition']);
    if (fromDisposition) {
        const ext = path.extname(fromDisposition);
        if (ext) return ext.toLowerCase();
    }

    try {
        const pathname = new URL(finalUrl).pathname;
        const ext = path.extname(pathname);
        if (ext && ext.length <= 6) return ext.toLowerCase();
    } catch {
        // Abaikan jika URL tidak valid
    }

    return extensionFromContentType(headers['content-type']) || '.pdf';
}

function isHtmlBlockContent(text) {
    const lower = text.toLowerCase();
    const markers = [
        'just a moment',
        'attention required',
        'cf-browser-verification',
        'cf-challenge',
        'access denied',
        'you have been blocked',
        'ddos-guard',
        'verify you are human',
        '403 forbidden',
        'too many requests',
    ];
    return markers.some((marker) => lower.includes(marker));
}

function isBlockedResponse(statusCode, headers) {
    if (statusCode === 403 || statusCode === 429) return true;
    const cfMitigated = String(headers['cf-mitigated'] || '').toLowerCase();
    if (cfMitigated.includes('challenge')) return true;
    return false;
}

// ==========================================
// SOCKS5h TUNNEL UNTUK TOR (ZERO-DEPENDENCY)
// ==========================================
class TorConnectionError extends Error {
    constructor(message) {
        super(message);
        this.name = 'TorConnectionError';
        this.code = 'TOR_UNAVAILABLE';
    }
}

function buildSocks5Request(targetHost, targetPort) {
    const portBuf = Buffer.alloc(2);
    portBuf.writeUInt16BE(targetPort, 0);

    if (net.isIPv4(targetHost)) {
        const octets = targetHost.split('.').map((n) => Number(n));
        return Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x01]), Buffer.from(octets), portBuf]);
    }

    const hostBuf = Buffer.from(targetHost, 'utf8');
    if (hostBuf.length > 255) {
        throw new Error(`Hostname terlalu panjang untuk SOCKS5: ${targetHost}`);
    }
    return Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf, portBuf]);
}

function getSocks5ReplyLength(buf) {
    if (buf.length < 4) return null;
    const atyp = buf[3];
    if (atyp === 0x01) return 4 + 4 + 2;
    if (atyp === 0x04) return 4 + 16 + 2;
    if (atyp === 0x03) {
        if (buf.length < 5) return null;
        return 4 + 1 + buf[4] + 2;
    }
    return -1;
}

function connectViaSocks5(targetHost, targetPort, useTls, servername, callback) {
    const socket = net.connect({ host: TOR_HOST, port: TOR_PORT });
    let finished = false;
    let stage = 'greeting';
    let buffer = Buffer.alloc(0);

    const cleanup = () => {
        socket.removeListener('data', onData);
        socket.removeListener('error', onError);
        socket.removeListener('timeout', onTimeout);
        socket.removeListener('close', onClose);
        socket.setTimeout(0);
    };

    const fail = (err) => {
        if (finished) return;
        finished = true;
        cleanup();
        socket.destroy();
        callback(err);
    };

    const onError = (err) => {
        if (err && (err.code === 'ECONNREFUSED' || err.code === 'ENOENT' || err.code === 'EHOSTUNREACH')) {
            fail(new TorConnectionError(`Gagal terhubung ke Tor (${TOR_HOST}:${TOR_PORT}): ${err.message}`));
            return;
        }
        fail(err);
    };

    const onTimeout = () => {
        fail(new TorConnectionError(`Timeout saat handshake Tor (${TOR_HOST}:${TOR_PORT})`));
    };

    const onClose = () => {
        fail(new TorConnectionError('Koneksi ke proxy Tor terputus saat handshake'));
    };

    const onData = (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);

        if (stage === 'greeting') {
            if (buffer.length < 2) return;
            if (buffer[0] !== 0x05 || buffer[1] !== 0x00) {
                fail(new TorConnectionError(`Handshake SOCKS5 ditolak Tor (ver=${buffer[0]}, method=${buffer[1]})`));
                return;
            }
            buffer = buffer.subarray(2);
            stage = 'connect';
            try {
                socket.write(buildSocks5Request(targetHost, targetPort));
            } catch (err) {
                fail(err);
                return;
            }
        }

        if (stage === 'connect') {
            const expectedLen = getSocks5ReplyLength(buffer);
            if (expectedLen === null) return;
            if (expectedLen < 0) {
                fail(new TorConnectionError(`Tipe alamat SOCKS5 tidak dikenali: ${buffer[3]}`));
                return;
            }
            if (buffer.length < expectedLen) return;

            const ver = buffer[0];
            const rep = buffer[1];
            const extra = buffer.subarray(expectedLen);

            if (ver !== 0x05 || rep !== 0x00) {
                fail(new Error(`SOCKS5 connect gagal menuju ${targetHost}:${targetPort} (kode=${rep})`));
                return;
            }

            finished = true;
            cleanup();
            if (extra.length > 0) {
                socket.unshift(extra);
            }

            if (!useTls) {
                callback(null, socket);
                return;
            }

            const tlsSocket = tls.connect({
                socket,
                servername: net.isIP(servername || targetHost) ? undefined : (servername || targetHost),
                rejectUnauthorized: !ALLOW_INSECURE_TLS,
            });
            callback(null, tlsSocket);
        }
    };

    socket.setTimeout(REQUEST_TIMEOUT_MS);
    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('timeout', onTimeout);
    socket.on('close', onClose);
    socket.once('connect', () => {
        socket.write(Buffer.from([0x05, 0x01, 0x00]));
    });
}

class TorHttpAgent extends http.Agent {
    createConnection(options, callback) {
        const host = options.host || options.hostname;
        const port = Number(options.port || 80);
        connectViaSocks5(host, port, false, host, callback);
    }
}

class TorHttpsAgent extends https.Agent {
    createConnection(options, callback) {
        const host = options.host || options.hostname;
        const port = Number(options.port || 443);
        connectViaSocks5(host, port, true, options.servername || host, callback);
    }
}

// ==========================================
// WORKER THREAD LOGIC
// ==========================================
if (!isMainThread) {
    const { workerId, initialMode } = workerData;
    let currentMode = initialMode || 'direct';

    const directHttpAgent = new http.Agent({ keepAlive: true, maxSockets: CONNECTIONS_PER_THREAD });
    const directHttpsAgent = new https.Agent({
        keepAlive: true,
        maxSockets: CONNECTIONS_PER_THREAD,
        rejectUnauthorized: !ALLOW_INSECURE_TLS,
    });
    const torHttpAgent = new TorHttpAgent({ keepAlive: true, maxSockets: CONNECTIONS_PER_THREAD });
    const torHttpsAgent = new TorHttpsAgent({ keepAlive: true, maxSockets: CONNECTIONS_PER_THREAD });

    function getAgent(isHttps, mode) {
        if (mode === 'tor') {
            return isHttps ? torHttpsAgent : torHttpAgent;
        }
        return isHttps ? directHttpsAgent : directHttpAgent;
    }

    function openStream(urlString, mode, redirectCount = 0) {
        return new Promise((resolve, reject) => {
            let parsedUrl;
            try {
                parsedUrl = new URL(urlString);
            } catch (err) {
                reject(err);
                return;
            }

            const isHttps = parsedUrl.protocol === 'https:';
            if (!isHttps && parsedUrl.protocol !== 'http:') {
                reject(new Error(`Protokol tidak didukung: ${parsedUrl.protocol}`));
                return;
            }

            const client = isHttps ? https : http;
            const req = client.request(
                parsedUrl,
                {
                    method: 'GET',
                    agent: getAgent(isHttps, mode),
                    headers: {
                        'User-Agent': USER_AGENT,
                        Accept: '*/*',
                        'Accept-Encoding': 'identity',
                    },
                },
                (res) => {
                    const status = res.statusCode || 0;

                    if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
                        res.resume();
                        if (redirectCount >= MAX_REDIRECTS) {
                            reject(new Error(`Terlalu banyak redirect (> ${MAX_REDIRECTS})`));
                            return;
                        }
                        const nextUrl = new URL(res.headers.location, parsedUrl).toString();
                        openStream(nextUrl, mode, redirectCount + 1).then(resolve, reject);
                        return;
                    }

                    resolve({ res, finalUrl: parsedUrl.toString() });
                }
            );

            req.setTimeout(REQUEST_TIMEOUT_MS, () => {
                req.destroy(Object.assign(new Error(`Request timeout (${REQUEST_TIMEOUT_MS}ms)`), { code: 'ETIMEDOUT' }));
            });

            req.on('error', reject);
            req.end();
        });
    }

    async function saveResponseToFile(res, destPath) {
        const tempPath = `${destPath}.part`;
        await fsp.mkdir(path.dirname(destPath), { recursive: true });

        return new Promise((resolve, reject) => {
            const out = fs.createWriteStream(tempPath);
            let settled = false;

            const cleanupFail = async (err) => {
                if (settled) return;
                settled = true;
                res.destroy();
                out.destroy();
                try {
                    await fsp.unlink(tempPath);
                } catch {
                    // Abaikan jika file sementara belum ada
                }
                reject(err);
            };

            res.on('error', cleanupFail);
            out.on('error', cleanupFail);
            out.on('finish', async () => {
                if (settled) return;
                settled = true;
                try {
                    await fsp.rename(tempPath, destPath);
                    resolve();
                } catch (err) {
                    reject(err);
                }
            });

            res.pipe(out);
        });
    }

    async function readSmallTextAndCheckBlock(res) {
        const chunks = [];
        let totalBytes = 0;
        const maxInspectBytes = 32 * 1024;

        for await (const chunk of res) {
            chunks.push(chunk);
            totalBytes += chunk.length;
            if (totalBytes >= maxInspectBytes) {
                res.destroy();
                break;
            }
        }
        return Buffer.concat(chunks).toString('utf8');
    }

    async function downloadSingleAttempt(docId, item, mode) {
        const url = buildDownloadUrl(docId);
        const { res, finalUrl } = await openStream(url, mode);
        const statusCode = res.statusCode || 0;

        if (isBlockedResponse(statusCode, res.headers)) {
            res.resume();
            return { outcome: 'blocked', statusCode };
        }

        if (statusCode === 404 || statusCode === 410) {
            res.resume();
            return { outcome: 'not_found', statusCode };
        }

        if (statusCode >= 500) {
            const contentType = String(res.headers['content-type'] || '').toLowerCase();
            if (statusCode === 503 && contentType.includes('text/html')) {
                const body = await readSmallTextAndCheckBlock(res);
                if (isHtmlBlockContent(body)) {
                    return { outcome: 'blocked', statusCode };
                }
            } else {
                res.resume();
            }
            const err = new Error(`Server error HTTP ${statusCode}`);
            err.retryable = true;
            err.statusCode = statusCode;
            throw err;
        }

        if (statusCode < 200 || statusCode >= 300) {
            res.resume();
            return { outcome: 'failed', statusCode, error: `HTTP status ${statusCode}` };
        }

        const contentType = String(res.headers['content-type'] || '').toLowerCase();
        if (contentType.includes('text/html')) {
            const body = await readSmallTextAndCheckBlock(res);
            if (isHtmlBlockContent(body)) {
                return { outcome: 'blocked', statusCode };
            }
            return { outcome: 'failed', statusCode, error: 'Respon berupa HTML bukan file dokumen' };
        }

        const ext = resolveExtension(res.headers, finalUrl);
        const safeJudul = sanitizeFilename(item.judul);
        const fileName = safeJudul ? `${docId}_${safeJudul}${ext}` : `${docId}${ext}`;
        const destPath = path.join(OUTPUT_DIR, fileName);

        await saveResponseToFile(res, destPath);
        return { outcome: 'done', file: fileName, statusCode };
    }

    async function processTask(index, item) {
        const docId = extractDocId(item.link);
        if (!docId) {
            return { index, outcome: 'failed', usedMode: currentMode, error: `Link tidak valid: ${item.link}` };
        }

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            const usedMode = currentMode;
            try {
                const result = await downloadSingleAttempt(docId, item, usedMode);
                return { index, usedMode, ...result };
            } catch (err) {
                if (err instanceof TorConnectionError || err.code === 'TOR_UNAVAILABLE') {
                    return { index, outcome: 'tor_unavailable', usedMode, error: err.message };
                }

                if (attempt < MAX_RETRIES) {
                    await sleep(500 * attempt);
                    continue;
                }

                return {
                    index,
                    outcome: 'failed',
                    usedMode,
                    statusCode: err.statusCode,
                    error: err.message || String(err),
                };
            }
        }

        return { index, outcome: 'failed', usedMode: currentMode, error: 'Gagal setelah retry maksimal' };
    }

    parentPort.on('message', (msg) => {
        if (msg.type === 'SET_MODE') {
            currentMode = msg.mode;
            return;
        }

        if (msg.type === 'TASK') {
            processTask(msg.index, msg.item)
                .then((result) => {
                    parentPort.postMessage({ type: 'RESULT', workerId, ...result });
                })
                .catch((err) => {
                    parentPort.postMessage({
                        type: 'RESULT',
                        workerId,
                        index: msg.index,
                        outcome: 'failed',
                        usedMode: currentMode,
                        error: err.message || String(err),
                    });
                });
        }
    });

    parentPort.postMessage({ type: 'READY', workerId });
    return;
}

// ==========================================
// MAIN THREAD COORDINATOR
// ==========================================
function saveDataAtomic(filePath, data) {
    const tempPath = `${filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 4), 'utf8');
    fs.renameSync(tempPath, filePath);
}

async function main() {
    if (!fs.existsSync(DATA_FILE)) {
        console.error(`[ERROR] File tidak ditemukan: ${DATA_FILE}`);
        process.exit(1);
    }

    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!Array.isArray(data)) {
        console.error('[ERROR] Format data.json harus berupa array.');
        process.exit(1);
    }

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    const queue = [];
    for (let i = 0; i < data.length; i++) {
        if (data[i].download !== 'done') {
            queue.push(i);
        }
    }

    if (queue.length === 0) {
        console.log('Semua item di data.json sudah berstatus "done".');
        return;
    }

    const totalTarget = queue.length;
    const workerCount = Math.min(TOTAL_THREADS, totalTarget);
    let mode = 'direct';
    let halted = false;
    let exitCode = 0;
    let completedSinceSave = 0;

    const stats = {
        done: 0,
        notFound: 0,
        failed: 0,
    };

    console.log(
        `[START] Total antrean: ${totalTarget}/${data.length} | Thread: ${workerCount} | Koneksi/thread: ${CONNECTIONS_PER_THREAD} (maks ${workerCount * CONNECTIONS_PER_THREAD} paralel) | Mode awal: ${mode}`
    );

    const workers = [];
    let resolveAll;
    const donePromise = new Promise((resolve) => {
        resolveAll = resolve;
    });

    function totalInFlight() {
        return workers.reduce((sum, w) => sum + w.active, 0);
    }

    function dispatchToWorker(wState) {
        while (!halted && wState.ready && wState.active < CONNECTIONS_PER_THREAD && queue.length > 0) {
            const index = queue.shift();
            wState.active++;
            wState.worker.postMessage({ type: 'TASK', index, item: data[index] });
        }
    }

    function dispatchAll() {
        for (const wState of workers) {
            dispatchToWorker(wState);
        }
    }

    function broadcastMode(newMode) {
        for (const wState of workers) {
            wState.worker.postMessage({ type: 'SET_MODE', mode: newMode });
        }
    }

    async function shutdown(code) {
        if (halted) return;
        halted = true;
        exitCode = code;
        try {
            saveDataAtomic(DATA_FILE, data);
        } catch (err) {
            console.error(`[ERROR] Gagal menyimpan ${DATA_FILE}: ${err.message}`);
        }
        await Promise.allSettled(workers.map((w) => w.worker.terminate()));
        resolveAll();
    }

    process.on('SIGINT', async () => {
        console.log('\n[SIGINT] Menghentikan proses dan menyimpan progres ke data.json...');
        await shutdown(130);
    });

    for (let id = 1; id <= workerCount; id++) {
        const worker = new Worker(__filename, {
            workerData: { workerId: id, initialMode: mode },
        });

        const wState = { id, worker, active: 0, ready: false };
        workers.push(wState);

        worker.on('message', async (msg) => {
            if (msg.type === 'READY') {
                wState.ready = true;
                dispatchToWorker(wState);
                return;
            }

            if (msg.type !== 'RESULT') return;
            wState.active--;

            if (halted) return;

            const { index, outcome, usedMode, file, statusCode, error } = msg;

            if (outcome === 'done') {
                data[index].download = 'done';
                data[index].file = file;
                delete data[index].error;
                stats.done++;
                completedSinceSave++;
                const processed = stats.done + stats.notFound + stats.failed;
                console.log(`[${processed}/${totalTarget}] [T${wState.id}/${usedMode}] OK -> ${file}`);
            } else if (outcome === 'not_found') {
                data[index].download = 'not_found';
                delete data[index].error;
                stats.notFound++;
                completedSinceSave++;
                const processed = stats.done + stats.notFound + stats.failed;
                console.warn(`[${processed}/${totalTarget}] [T${wState.id}/${usedMode}] NOT FOUND (${statusCode}) -> ${data[index].link}`);
            } else if (outcome === 'failed') {
                data[index].download = 'failed';
                data[index].error = error;
                stats.failed++;
                completedSinceSave++;
                const processed = stats.done + stats.notFound + stats.failed;
                console.error(`[${processed}/${totalTarget}] [T${wState.id}/${usedMode}] GAGAL -> ${data[index].link} (${error})`);
            } else if (outcome === 'blocked') {
                if (usedMode === 'direct') {
                    // Kembalikan item ke antrean agar dicoba lewat Tor
                    queue.unshift(index);
                    if (mode === 'direct') {
                        mode = 'tor';
                        console.warn(
                            `[BLOCKED] Koneksi asli terblokir (HTTP ${statusCode || '-'}). Beralih ke Tor (${TOR_HOST}:${TOR_PORT}) untuk seluruh thread...`
                        );
                        broadcastMode('tor');
                    }
                } else {
                    console.error(
                        `[STOP] Request lewat Tor juga diblokir (HTTP ${statusCode || '-'}) pada ${data[index].link}. Proses dihentikan.`
                    );
                    await shutdown(1);
                    return;
                }
            } else if (outcome === 'tor_unavailable') {
                console.error(`[STOP] ${error}. Pastikan service Tor aktif di ${TOR_HOST}:${TOR_PORT}.`);
                await shutdown(1);
                return;
            }

            if (completedSinceSave >= SAVE_INTERVAL) {
                completedSinceSave = 0;
                saveDataAtomic(DATA_FILE, data);
            }

            if (queue.length === 0 && totalInFlight() === 0) {
                await shutdown(0);
                return;
            }

            dispatchAll();
        });

        worker.on('error', async (err) => {
            if (halted) return;
            console.error(`[ERROR] Worker ${wState.id} crash: ${err.message}`);
            await shutdown(1);
        });

        worker.on('exit', async (code) => {
            if (!halted && code !== 0) {
                console.error(`[ERROR] Worker ${wState.id} berhenti tiba-tiba (code ${code})`);
                await shutdown(1);
            }
        });
    }

    await donePromise;
    console.log(
        `[SELESAI] Mode akhir: ${mode} | Sukses: ${stats.done} | Not Found: ${stats.notFound} | Gagal: ${stats.failed} | Sisa antrean: ${queue.length}`
    );
    process.exit(exitCode);
}

main().catch((err) => {
    console.error('[FATAL]', err);
    process.exit(1);
});
