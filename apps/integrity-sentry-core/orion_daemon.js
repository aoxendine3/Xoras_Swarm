import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { validateJSCode, validatePythonCode, generateMerkleRoot, sha256 } from './vanguard_sentinel.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { OrionSandbox } = require('./sandbox/orion_sandbox.cjs');

const WATCH_DIR = __dirname;
const LOG_FILE = path.join(WATCH_DIR, 'orion_daemon.log');
const REGISTRY_FILE = path.join(WATCH_DIR, '.integrity_registry.json');

const EXCLUSIONS = [
    'node_modules',
    '.git',
    '.wrangler',
    'tmp',
    'orion_daemon.log',
    '.integrity_registry.json',
    '.sandbox_',
    '.orion_'
];

function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    fs.appendFileSync(LOG_FILE, line);
    console.log(msg);
}

// Ensure clean startup state
if (fs.existsSync(LOG_FILE)) fs.unlinkSync(LOG_FILE);

log("Initializing Orion Enclave Daemon...");
const orion = new OrionSandbox();
log("Orion Sandbox Cryptographic engine warmed.");

const activeAudits = new Set();

async function auditFile(filePath) {
    const relativePath = path.relative(WATCH_DIR, filePath);
    if (EXCLUSIONS.some(ex => relativePath.includes(ex) || path.basename(filePath).startsWith(ex))) {
        return;
    }

    if (activeAudits.has(filePath)) return;
    activeAudits.add(filePath);

    // Debounce window to let file write operations complete safely
    await new Promise(r => setTimeout(r, 200));

    try {
        if (!fs.existsSync(filePath)) {
            activeAudits.delete(filePath);
            return;
        }

        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
            activeAudits.delete(filePath);
            return;
        }

        log(`Auditing modification: ${relativePath}`);
        const content = fs.readFileSync(filePath, 'utf8');

        // Layer 1: Input Pre-Filter (Jailbreak / Command Verb check)
        let inputCheck;
        try {
            inputCheck = orion.validateInput(content);
        } catch (e) {
            log(`[SECURITY ALERT] Jailbreak attempt in ${relativePath}: ${e.message}`);
            activeAudits.delete(filePath);
            return;
        }

        // Layer 1.5: AST Static Analysis based on file type
        try {
            if (filePath.endsWith('.js') || filePath.endsWith('.cjs') || filePath.endsWith('.mjs')) {
                log(`[AST SCAN] Checking JS syntax trees for security on ${relativePath}...`);
                validateJSCode(content);
            } else if (filePath.endsWith('.py')) {
                log(`[AST SCAN] Checking Python syntax trees for security on ${relativePath}...`);
                validatePythonCode(content);
            }
        } catch (e) {
            log(`[SECURITY HALT] AST Validation failed for ${relativePath}: ${e.message}`);
            activeAudits.delete(filePath);
            return;
        }

        // Layer 2: Technical Synthesizer (Commit-bound verification)
        const dummyCommit = "f958ec047bf1b2a95c8c56e30b65f32a76f2d91c";
        const truth = orion.synthesizeTechnicalStory(dummyCommit, relativePath, `Automated integrity watch for ${relativePath}`);

        // Layer 4 & 5: GEO Schema & Outbound JWS generation
        const geoSchema = orion.generateGEOMetadata(truth);
        const outbound = orion.processOutboundPayload(truth, content, geoSchema);

        if (outbound.status === "REDIRECTED") {
            log(`[SAFETY WARNING] Clinical redirect active for ${relativePath}: medical content detected`);
        } else if (outbound.status === "NOMINAL") {
            // Write JWS attestation receipt for this file state to registry
            let registry = [];
            if (fs.existsSync(REGISTRY_FILE)) {
                try {
                    registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
                    if (!Array.isArray(registry)) {
                        registry = [];
                    }
                } catch (e) {
                    registry = [];
                }
            }
            
            registry.push({
                file: relativePath,
                timestamp: new Date().toISOString(),
                jwsToken: outbound.jwsToken,
                hash: sha256(content)
            });
            
            fs.writeFileSync(REGISTRY_FILE, JSON.stringify(registry, null, 2));
            log(`[INTEGRITY SEALED] ${relativePath} - JWS Attestation updated in registry.`);

            // Generate and log new Merkle Tree root for the entire watched directory
            const merkleRoot = generateMerkleRoot(WATCH_DIR, EXCLUSIONS);
            log(`[MERKLE ROOT UPDATED] Directory signature root: ${merkleRoot}`);
        }

    } catch (err) {
        log(`Error auditing file ${relativePath}: ${err.message}`);
    } finally {
        activeAudits.delete(filePath);
    }
}

// Watch directory recursively (using native fs.watch for near 0% CPU footprint)
log(`Watching active directory recursively: ${WATCH_DIR}`);
fs.watch(WATCH_DIR, { recursive: true }, (eventType, filename) => {
    if (!filename) return;
    const fullPath = path.join(WATCH_DIR, filename);
    auditFile(fullPath);
});

// Keep process alive cleanly
process.on('SIGINT', () => {
    log("Shutting down Orion Enclave Daemon.");
    process.exit(0);
});
