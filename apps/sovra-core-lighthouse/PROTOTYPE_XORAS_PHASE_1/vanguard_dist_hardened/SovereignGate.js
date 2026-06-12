const readline = require('readline');
const fs = require('fs');
const crypto = require('crypto');
const { execSync } = require('child_process');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lockFile = './gate.lock';

// Get Machine UUID for hardware binding
let machineId;
try {
    machineId = execSync('ioreg -rd1 -c IOPlatformExpertDevice | grep -E "IOPlatformUUID"').toString().split('"')[3];
} catch (e) {
    machineId = 'GENERIC_UUID_FALLBACK';
}

function hashPassword(password, salt) {
    return crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
}

console.log('[32m[XORAS_APEX_GATEKEEPER_v2.0][0m');
console.log('HARDWARE_BINDING: ' + machineId.substring(0, 8) + '...');

if (!fs.existsSync(lockFile)) {
    rl.question('INITIALIZE MASTER KEY: ', (key) => {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashPassword(key, salt);
        fs.writeFileSync(lockFile, JSON.stringify({ salt, hash, mid: machineId }));
        console.log('GATE_LOCKED_AND_BOUND. RESTART TO EXECUTE.');
        rl.close();
    });
} else {
    rl.question('ENTER MASTER KEY: ', (key) => {
        const data = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
        const currentHash = hashPassword(key, data.salt);
        
        if (currentHash === data.hash && machineId === data.mid) {
            console.log('[32mACCESS_GRANTED. HARDWARE_MATCHED. BOOTING...[0m');
            rl.close();
        } else {
            console.log('[31mACCESS_DENIED. HARDWARE_MISMATCH OR INVALID_KEY.[0m');
            process.exit(1);
        }
    });
}
