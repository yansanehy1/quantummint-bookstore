const crypto = require('crypto');

/** 
 * UUID v4 compatible with Node crypto.
 * Includes a fallback for older Node.js versions (< 14.17.0).
 */
function uuidv4() {
    if (typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    // Fallback for older Node.js versions
    return ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
        (c ^ crypto.randomBytes(1)[0] & 15 >> c / 4).toString(16)
    );
}

module.exports = { uuidv4 };
