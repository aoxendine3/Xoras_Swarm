import fs from 'fs';
import path from 'path';
import os from 'os';
import { VanguardDB } from '../db/VanguardDB.js';
import { VoiceExecutive } from '../communication/VoiceExecutive.js';
/**
 * ForensicSecureNode
 *
 * Mandate: High-velocity asset reclamation.
 * Scours the local file system for legacy crypto artifacts and recovery markers.
 */
export class ForensicSecureNode {
    scanTargets = [
        path.join(os.homedir(), 'Downloads'),
        path.join(os.homedir(), 'Documents'),
        path.join(os.homedir(), 'Desktop'),
        path.join(os.homedir(), 'Library/Application Support/Google/Chrome/Default'),
        path.join(os.homedir(), 'Library/Application Support/BraveSoftware/Brave-Browser/Default'),
        path.join(os.homedir(), 'Library/Notes'),
        path.join(os.homedir(), '.gemini'),
        path.join(os.homedir(), '.config')
    ];
    keywords = ['houseofoxone', 'mtgox', 'ymail.com', 'yahoo.com', 'mnemonic', 'seed', 'wallet'];
    /**
     * EXECUTE_SCOUR: The primary forensic search pulse.
     */
    async executeScour() {
        console.log('[ForensicSecureNode] SCOUR: Initiating recursive asset scan...');
        await VoiceExecutive.announce('Initiating Forensic Scour for lost assets.');
        const findings = [];
        for (const target of this.scanTargets) {
            if (fs.existsSync(target)) {
                await this.recursiveScan(target, findings);
            }
        }
        if (findings.length > 0) {
            await VoiceExecutive.announce(`Forensic Scour complete. Identified ${findings.length} potential asset markers.`);
            await VanguardDB.logAgentActivity('ForensicSecureNode', 'Scour Completed', 'SUCCESS', { findings });
        }
        else {
            console.log('[ForensicSecureNode] SCOUR: No direct markers identified in primary targets.');
        }
        return findings;
    }
    async recursiveScan(dir, findings, depth = 0) {
        if (depth > 5)
            return; // Limit depth for performance
        try {
            const files = fs.readdirSync(dir);
            for (const file of files) {
                const fullPath = path.join(dir, file);
                const stats = fs.statSync(fullPath);
                if (stats.isDirectory()) {
                    await this.recursiveScan(fullPath, findings, depth + 1);
                }
                else {
                    await this.analyzeFile(fullPath, findings);
                }
            }
        }
        catch (err) {
            // Skip inaccessible directories
        }
    }
    async analyzeFile(filePath, findings) {
        // 1. Audit ALL file contents (Excluding massive binaries)
        try {
            const stats = fs.statSync(filePath);
            if (stats.size > 1024 * 1024 * 5) return; // Skip files > 5MB for performance

            const content = fs.readFileSync(filePath, 'utf8');
            const lowerContent = content.toLowerCase();
            
            // 2. Check for keywords
            const matched = this.keywords.some(k => lowerContent.includes(k) || basename.includes(k));
            
            // 3. Probabilistic Mnemonic Check (Space-separated sequence of 12, 15, 18, 21, or 24 words)
            const words = content.trim().split(/\s+/);
            const validMnemonicLengths = [12, 15, 18, 21, 24];
            
            if (validMnemonicLengths.includes(words.length)) {
                // High probability of being a seed phrase
                findings.push({ path: filePath, type: 'POTENTIAL_SEED', wordCount: words.length });
                console.log(`[ForensicSecureNode] FOUND: High-probability seed marker in ${filePath}`);
            }
            else if (matched) {
                findings.push({ path: filePath, type: 'KEYWORD_MATCH', marker: basename });
                console.log(`[ForensicSecureNode] FOUND: Keyword marker in ${filePath}`);
            }
        } catch (readErr) {
            // Skip binary/unreadable files
        }
    }
}
