"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureLibrary = ensureLibrary;
exports.loadLibrary = loadLibrary;
const fs = require("fs");
const path = require("path");
const koffi = require("koffi");
const download_1 = require("./download");

// Shared library from https://github.com/bogdanfinn/tls-client/releases.
// When bumping the version, update every checksum and the ClientIdentifier enum.
const VERSION = "1.18.1";
const RELEASE_BASE = `https://github.com/bogdanfinn/tls-client/releases/download/v${VERSION}`;
const LIBRARIES = {
    "win32-x64": ["windows-64", "dll", "137232485faca9e577f9c7a11b35b3e5a7b59f64808d8df099fa9994459b4a44"],
    "win32-ia32": ["windows-32", "dll", "59e68ef62cb345ed7a123627d0acc98169a5e97426d50fcd1c64d6a71b88328a"],
    "linux-x64": ["linux-ubuntu-amd64", "so", "719ad7f9772d4a72572e4eb9c1aace289a13eaa9bf3862c32f5dce6222d5644f"],
    "linux-arm64": ["linux-arm64", "so", "9ee40f45a5336142948cc8c6a5a2f7805aaf95a975348e3faef104c90d8c5c15"],
    "linux-arm": ["linux-armv7", "so", "a5b697a4ad4a87beba89899b4d5ea6c46e7c92a3fedf4dae837313498ac3f708"],
    "darwin-x64": ["darwin-amd64", "dylib", "561a79679514b4ded5ad44dc4baa88002d0770c4d30179a7673c789efe81e08a"],
    "darwin-arm64": ["darwin-arm64", "dylib", "5e607fffe854d67970886ae317c9edea2280565710ebb3f333be533ffb243ee6"],
};

function getPlatformKey() {
    const key = `${process.platform}-${process.arch}`;
    // musl refuses to load Go shared libraries at runtime, including the one built for Alpine.
    if (process.platform === "linux" && !process.report.getReport().header.glibcVersionRuntime) {
        throw new Error("Alpine and other musl-based Linux systems are not supported. "
            + "Use a glibc-based one, for example the node:22-slim Docker image");
    }
    return key;
}

/** Downloads the shared library for this platform if needed and returns its path. */
async function ensureLibrary() {
    const key = getPlatformKey();
    const library = LIBRARIES[key];
    if (!library) throw new Error(`Unsupported platform: ${key}`);
    const [target, extension, sha256] = library;
    const name = `tls-client-${target}-${VERSION}.${extension}`;
    const libPath = path.join(__dirname, "..", "..", "bin", name);
    if (fs.existsSync(libPath)) return libPath;
    fs.mkdirSync(path.dirname(libPath), { recursive: true });
    const url = `${RELEASE_BASE}/${name}`;
    console.log(`[node-awesome-tls] Downloading native library from ${url}`);
    try {
        await (0, download_1.downloadFile)(url, libPath, sha256);
    }
    catch (err) {
        throw new Error(`Failed to download native library: ${err.message}`);
    }
    return libPath;
}

/**
 * Loads the shared library. Every call takes and returns JSON, and blocks the calling thread.
 * Results are copied into JS and the native copy is released right away.
 */
function loadLibrary(libPath) {
    const lib = koffi.load(libPath);
    const freeMemory = lib.func("freeMemory", "void", ["str"]);
    const wrap = (fn) => (...args) => {
        const result = JSON.parse(fn(...args));
        freeMemory(result.id);
        return result;
    };
    return {
        request: wrap(lib.func("request", "str", ["str"])),
        destroySession: wrap(lib.func("destroySession", "str", ["str"])),
        getCookiesFromSession: wrap(lib.func("getCookiesFromSession", "str", ["str"])),
        destroyAll: wrap(lib.func("destroyAll", "str", [])),
    };
}
