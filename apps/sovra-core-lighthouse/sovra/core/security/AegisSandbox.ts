import { TonyDB } from '../db/TonyDB.ts';
import path from 'path';

/**
 * AEGIS_SANDBOX (v2.0_Ω_SOVEREIGN)
 * ─────────────────────────────────────────────────────────────
 * Mandate: Absolute, zero-bypass containment for agent execution.
 * 
 * Purpose: Intercepts, parses, and audits all command chains and 
 * filesystem target parameters to prevent directory traversal and out-of-bounds leakages.
 */
export class AegisSandbox {
    private static dangerousPatterns = [
        /rm -rf \//,
        /chmod -R 777/,
        /\:\s*\(\)\s*\{\s*\:\s*\|\s*\:\s*&\s*\}\s*\;\s*\:/, // Fork bomb
        /mv .* \/dev\/null/,
        /> \/dev\/sda/,
        /curl /,
        /wget /,
        /sudo /,
        /chmod\s+(\+x|777|755)/,
        /cat \/etc\/shadow/,
        /cat \/etc\/passwd/
    ];

    private static allowedPaths = [
        path.resolve(process.cwd()),
        path.resolve('/Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/sovereign_data')
    ];

    /**
     * Audit: Returns true if the command is safe to execute.
     */
    public static async auditCommand(command: string): Promise<{ safe: boolean; reason?: string }> {
        // 1. Pattern Matching over the entire original command string (prevents parser differential bypasses)
        for (const pattern of this.dangerousPatterns) {
            if (pattern.test(command)) {
                await this.logViolation(command, `Dangerous pattern detected: ${pattern}`);
                return { safe: false, reason: `DANGEROUS_PATTERN_DETECTED: ${pattern}` };
            }
        }

        // 2. Split command chaining (&&, ||, ;, |) to audit each instruction for boundaries
        const subCommands = command.split(/&&|\|\||;|\|/);

        for (const subCmdRaw of subCommands) {
            const subCmd = subCmdRaw.trim();
            if (!subCmd) continue;

            // 3. Destructive Command and Argument Containment Check
            const words = subCmd.split(/\s+/).map(w => w.replace(/['"]/g, '')); // Strip quotes
            if (words.length === 0) continue;

            // Extract command name, bypassing common wrappers (e.g. env, sudo, npx, exec)
            let cmdIndex = 0;
            const wrappers = ['sudo', 'env', 'npx', 'exec', 'nohup', 'time'];
            while (cmdIndex < words.length && wrappers.includes(words[cmdIndex])) {
                cmdIndex++;
            }

            if (cmdIndex >= words.length) continue;
            
            const rawCmd = words[cmdIndex];
            const baseCmd = path.basename(rawCmd);

            const destructive = ['rm', 'mv', 'cp', 'chmod', 'chown', 'dd', 'rmdir', 'ln'];
            if (destructive.includes(baseCmd)) {
                // If it contains --help or -h, allow it
                if (words.includes('--help') || words.includes('-h')) {
                    continue;
                }

                // Analyze all parameters after the command name
                for (let i = cmdIndex + 1; i < words.length; i++) {
                    const arg = words[i];
                    
                    // Skip options/flags and empty params/vars
                    if (arg.startsWith('-')) continue;
                    if (!arg || arg.includes('=')) continue;

                    // Resolve target to absolute path
                    const absoluteTarget = path.resolve(process.cwd(), arg);

                    // Prevent deletion of sandbox root directories themselves
                    if (baseCmd === 'rm' || baseCmd === 'rmdir') {
                        const isRoot = this.allowedPaths.some(allowedDir => allowedDir === absoluteTarget);
                        if (isRoot) {
                            await this.logViolation(command, `Attempted deletion of sandbox root: ${absoluteTarget}`);
                            return { safe: false, reason: 'OUT_OF_BOUNDS_DESTRUCTION' };
                        }
                    }

                    // Check if it is contained within allowed paths
                    const isAllowed = this.allowedPaths.some(allowedDir => {
                        const relative = path.relative(allowedDir, absoluteTarget);
                        return !relative.startsWith('..') && !path.isAbsolute(relative);
                    });

                    if (!isAllowed) {
                        await this.logViolation(command, `Attempted out-of-bounds file manipulation in sub-command "${subCmd}": Target "${arg}" (Resolved: "${absoluteTarget}") is not contained in allowed boundaries.`);
                        return { safe: false, reason: 'OUT_OF_BOUNDS_DESTRUCTION' };
                    }
                }
            }
        }

        return { safe: true };
    }

    private static async logViolation(command: string, detail: string) {
        const db = await TonyDB.getInstance();
        await db.logAgentActivity('AEGIS_SANDBOX', 'COMMAND_VIOLATION_INTERCEPTED', 'BLOCKED', { command, detail });
        
        try {
            await TonyDB.recordThreat({
                threatLevel: 'CRITICAL',
                source_ip: 'LOCAL_SANDBOX_CONTAINER',
                fingerprint: 'AEGIS_SANDBOX_BREACH_ATTEMPT',
                payload_analysis: `Command: "${command}". Violation: ${detail}`,
                trace_route: ['AegisSandbox', 'logViolation', 'TonyDB_Forensics'],
                intent_deduction: 'File system containment bypass or dangerous command execution attempt',
                action_taken: 'ISOLATED'
            });
        } catch (err: any) {
            console.error(`[AEGIS_SANDBOX] Failed to log threat forensics:`, err.message);
        }

        console.warn(`[AEGIS_SANDBOX] VIOLATION_BLOCKED: ${detail} | Command: ${command}`);
    }
}

