"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateProxy = validateProxy;
const net_1 = require("net");
const tlsError_1 = require("./tlsError");

const PROXY = new RegExp("^(?:https?|socks4a?|socks5h?)://"
    + "(?:(?:[\\w.~!$&'()*+,;=:@-]|%[0-9a-f]{2})*@)?" // user:pass@
    + "(?:\\[([0-9a-f:.]+)(?:%25[\\w.~-]+)?\\]|[^\\x00-\\x20\\x7f:/?#@%^`{|}\\[\\]\\\\]+)(?::\\d+)?" // host:port
    + "(?:/[^\\x00-\\x20\\x7f?#%]*)?$", "i");

/**
 * Throws if the native library can't use the proxy. It must never get to see such a proxy: a new
 * session would crash the process when it is closed, an open one would connect without the proxy.
 */
function validateProxy(proxy) {
    if (!proxy) return;
    const match = typeof proxy === "string" && PROXY.exec(proxy);
    if (match && (!match[1] || (0, net_1.isIPv6)(match[1]))) return;
    // The proxy itself is left out because it may contain a password.
    throw new tlsError_1.TlsClientError('Invalid proxy: expected a URL like "http://user:pass@ip:port" '
        + "(http, https, socks4, socks4a, socks5 or socks5h). Special characters in the username and password must be percent-encoded");
}
