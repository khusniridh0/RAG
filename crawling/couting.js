const fs = require('node:fs');
const path = require('node:path');

const DATA_FILE = path.join(__dirname, 'data.json');
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');

function main() {
    if (!fs.existsSync(DATA_FILE)) {
        console.error(`[ERROR] File tidak ditemukan: ${DATA_FILE}`);
        process.exit(1);
    }

    let data;
    try {
        data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch (err) {
        console.error(`[ERROR] Gagal membaca JSON: ${err.message}`);
        process.exit(1);
    }

    if (!Array.isArray(data)) {
        console.error('[ERROR] Format data.json harus berupa array.');
        process.exit(1);
    }

    const total = data.length;
    const statusCounts = {};
    const errorCounts = {};
    const failedSamples = [];

    for (const item of data) {
        const status = item.download || 'unknown';
        statusCounts[status] = (statusCounts[status] || 0) + 1;

        if (status === 'failed' && item.error) {
            errorCounts[item.error] = (errorCounts[item.error] || 0) + 1;
            if (failedSamples.length < 5) {
                failedSamples.push({ link: item.link, judul: item.judul, error: item.error });
            }
        }
    }

    console.log(`Total data di data.json : ${total}`);
    console.log('----------------------------------------');

    for (const [status, count] of Object.entries(statusCounts)) {
        const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
        console.log(`- ${status.padEnd(12)} : ${String(count).padStart(5)} (${pct}%)`);
    }

    if (fs.existsSync(DOWNLOAD_DIR)) {
        const files = fs.readdirSync(DOWNLOAD_DIR).filter((name) => !name.endsWith('.part'));
        const partial = fs.readdirSync(DOWNLOAD_DIR).filter((name) => name.endsWith('.part'));
        console.log('----------------------------------------');
        console.log(`File di downloads/     : ${files.length} selesai, ${partial.length} .part`);
    }

    const errorEntries = Object.entries(errorCounts);
    if (errorEntries.length > 0) {
        console.log('----------------------------------------');
        console.log('Ringkasan error:');
        for (const [msg, count] of errorEntries) {
            console.log(`- (${count}x) ${msg}`);
        }
    }

    if (failedSamples.length > 0) {
        console.log('----------------------------------------');
        console.log('Contoh item gagal:');
        for (const sample of failedSamples) {
            console.log(`- ${sample.link} | ${sample.judul} -> ${sample.error}`);
        }
    }
}

main();
