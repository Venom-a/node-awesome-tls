"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Runs in a worker thread: the native call blocks until the response is complete.
const { workerData } = require("piscina");
const native_1 = require("../utils/native");
const library = (0, native_1.loadLibrary)(workerData.libPath);

/** Go returns { "Content-Type": ["..."] }; convert it to the shape Node's http module uses. */
function normalizeHeaders(headers) {
    const result = {};
    for (const [name, values] of Object.entries(headers || {})) {
        const key = name.toLowerCase();
        result[key] = key === "set-cookie" ? values : values.join(", ");
    }
    return result;
}

function request({ payload, isByteResponse }) {
    const response = library.request(payload);
    // The library reports its own failures (DNS, TLS, timeout, ...) as status 0.
    if (response.status === 0) throw new Error(response.body);
    response.headers = normalizeHeaders(response.headers);
    response.cookies = response.cookies || {};
    // Byte responses come back as a data URL: "data:<mime>;base64,<data>".
    if (isByteResponse) response.body = response.body.slice(response.body.indexOf("base64,") + 7);
    return response;
}
module.exports = request;
