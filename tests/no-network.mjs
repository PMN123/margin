// A regression tripwire for unexpected outbound TCP or fetch during SDK runs.
import net from 'node:net';
function offline() { process.exitCode=19; throw new Error('Unexpected network attempt.'); }
net.Socket.prototype.connect=offline;
globalThis.fetch=offline;
