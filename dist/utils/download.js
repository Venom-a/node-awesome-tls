"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.downloadFile = downloadFile;
const crypto = require("crypto");
const fs = require("fs");
const https = require("https");

const MAX_REDIRECTS = 5;
const IDLE_TIMEOUT_MS = 30000;

function open(url, redirects = 0) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { headers: { "user-agent": "node-awesome-tls" } }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                if (redirects >= MAX_REDIRECTS) return reject(new Error("Too many redirects"));
                return resolve(open(new URL(res.headers.location, url), redirects + 1));
            }
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
            }
            resolve(res);
        });
        req.setTimeout(IDLE_TIMEOUT_MS, () => req.destroy(new Error("Download timed out")));
        req.on("error", reject);
    });
}

/**
 * Downloads `url` to `dest`, but only if its SHA-256 matches. The data goes to a temporary
 * file first, so an interrupted or tampered download never ends up at `dest`.
 */
async function downloadFile(url, dest, sha256) {
    const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
    try {
        const res = await open(url);
        const total = Number(res.headers["content-length"]) || 0;
        const hash = crypto.createHash("sha256");
        const file = await fs.promises.open(tmp, "wx");
        let received = 0;
        try {
            for await (const chunk of res) {
                hash.update(chunk);
                await file.writeFile(chunk);
                received += chunk.length;
                if (total && process.stdout.isTTY) {
                    process.stdout.write(`\r[node-awesome-tls] Downloading... ${((received / total) * 100).toFixed(1)}%`);
                }
            }
        }
        finally {
            await file.close();
            if (total && process.stdout.isTTY) process.stdout.write("\n");
        }
        const actual = hash.digest("hex");
        if (actual !== sha256) throw new Error(`Checksum mismatch: expected ${sha256}, got ${actual}`);
        try {
            await fs.promises.rename(tmp, dest);
        }
        catch (err) {
            // Another process may have installed (and already loaded) the same file.
            if (!fs.existsSync(dest)) throw err;
        }
    }
    finally {
        await fs.promises.rm(tmp, { force: true });
    }
}
