"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROFILES = void 0;
const clientHello_1 = require("./clientHello");

// Browser versions the native library has no profile for, based on captures of the real browsers.
// Chromium shuffles its TLS extensions on every connection.

// Edge and Brave 159 send Chrome's ClientHello without the trust_anchors extension.
function chromiumWithoutTrustAnchors(psk) {
    const extensions = "2570-16-43-10-45-13-5-35-17613-65037-0-23-18-51-11-27-65281-2570";
    return {
        withRandomTLSExtensionOrder: true,
        customTlsClient: {
            ja3String: `771,2570-4865-4866-4867-49195-49199-49196-49200-52393-52392-49171-49172-156-157-47-53,${extensions}${psk ? "-41" : ""},2570-4588-29-23-24,0`,
            supportedSignatureAlgorithms: ["GREASE", "0904", "0905", "0906", "0403", "0804", "0401", "0503", "0805", "0501", "0806", "0601"],
            supportedVersions: ["GREASE", "1.3", "1.2"],
            keyShareCurves: ["GREASE", "X25519MLKEM768", "X25519"],
            alpnProtocols: ["h2", "http/1.1"],
            alpsProtocols: ["h2"],
            certCompressionAlgos: ["brotli"],
            ECHCandidateCipherSuites: [{ kdfId: "0001", aeadId: "0001" }],
            ECHCandidatePayloads: [128, 160, 192, 224],
            ...clientHello_1.HTTP2_CHROME,
        },
    };
}

exports.PROFILES = {
    // Chrome 159 still sends the Chrome 154 fingerprint.
    chrome_159: { tlsClientIdentifier: "chrome_154", withRandomTLSExtensionOrder: true },
    chrome_159_PSK: { tlsClientIdentifier: "chrome_154_PSK", withRandomTLSExtensionOrder: true },
    edge_159: chromiumWithoutTrustAnchors(false),
    edge_159_PSK: chromiumWithoutTrustAnchors(true),
    brave_159: chromiumWithoutTrustAnchors(false),
    brave_159_PSK: chromiumWithoutTrustAnchors(true),
};
