"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodeFormData = encodeFormData;
const crypto_1 = require("crypto");

const BOUNDARY_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const toCRLF = (text) => text.replace(/\r\n|\r|\n/g, "\r\n");
const escape = (name) => name.replace(/\n/g, "%0A").replace(/\r/g, "%0D").replace(/"/g, "%22");

/** Encodes a form like Chromium and Safari do. Node's own encoder has "undici" in its boundary. */
async function encodeFormData(form) {
    const random = Array.from({ length: 16 }, () => BOUNDARY_CHARS[(0, crypto_1.randomInt)(BOUNDARY_CHARS.length)]).join("");
    const boundary = `----WebKitFormBoundary${random}`;
    const chunks = [];
    for (const [name, value] of form) {
        const start = `--${boundary}\r\nContent-Disposition: form-data; name="${escape(toCRLF(name))}"`;
        if (typeof value === "string") {
            chunks.push(Buffer.from(`${start}\r\n\r\n${toCRLF(value)}\r\n`));
        }
        else {
            const type = value.type || "application/octet-stream";
            chunks.push(Buffer.from(`${start}; filename="${escape(value.name)}"\r\nContent-Type: ${type}\r\n\r\n`));
            chunks.push(Buffer.from(await value.arrayBuffer()), Buffer.from("\r\n"));
        }
    }
    chunks.push(Buffer.from(`--${boundary}--\r\n`));
    return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}
