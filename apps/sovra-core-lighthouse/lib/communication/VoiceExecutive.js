import { exec } from 'child_process';
import { promisify } from 'util';
const execPromise = promisify(exec);
/**
 * VoiceExecutive
 *
 * Provides system-level autonomous voice reporting for the Maxx Secure Agency.
 */
export class VoiceExecutive {
    static isSpeaking = false;
    /**
     * Verbally announce a status update or alert.
     */
    static async announce(text) {
        if (process.env.VOICE_ENABLED !== 'true') return;
        if (this.isSpeaking) return;
        
        // --- XORAS_SANITIZATION (OWASP_L7_HARDENED) ---
        // Purge shell metacharacters to prevent command injection
        const sanitizedText = text.replace(/[`$;|&]/g, '');
        
        this.isSpeaking = true;
        try {
            const { spawn } = await import('child_process');
            console.log(`[VoiceExecutive] Announcing: ${sanitizedText}`);
            
            // Using spawn with an arguments array to bypass shell expansion
            const say = spawn('say', ['-v', 'Daniel', sanitizedText]);
            
            return new Promise((resolve) => {
                say.on('close', () => {
                    this.isSpeaking = false;
                    resolve();
                });
            });
        } catch (error) {
            console.error('[VoiceExecutive] Failed to announce:', error);
            this.isSpeaking = false;
        }
    }
    /**
     * Shorthand for executive alerts.
     */
    static async alert(mission, status) {
        await this.announce(`Executive Alert. Mission ${mission} has reached status ${status}.`);
    }
}
