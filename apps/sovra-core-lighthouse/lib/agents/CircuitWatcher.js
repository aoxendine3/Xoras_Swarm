/**
 * CircuitWatcher — Executive Alert System
 * ─────────────────────────────────────────────────────────────
 * Monitors VanguardDB agent logs for CIRCUIT_OPEN events.
 * If the circuit stays open for > ALERT_THRESHOLD_MS (5 min),
 * escalates via:
 *   1. VoiceExecutive (local audio — immediate)
 *   2. Telegram (remote alert — if configured)
 *   3. VanguardDB log entry (always — auditable)
 *
 * States (mirrors industry-standard circuit breaker pattern):
 *   CLOSED   → System healthy, normal operation
 *   OPEN     → Failure detected, movement halted
 *   HALF_OPEN→ Probe sent after timeout, testing recovery
 *
 * Safe: read-only access to VanguardDB. Zero fund movement.
 */
import { VanguardDB } from '../db/VanguardDB.js';
import { VoiceExecutive } from '../communication/VoiceExecutive.js';

const ALERT_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
const POLL_INTERVAL_MS   = 60 * 1000;     // check every 60s
const TELEGRAM_API_BASE  = 'https://api.telegram.org';

export class CircuitWatcher {
  state = 'CLOSED';
  openSince = null;
  lastReason = '';
  alertSent = false;
  probeTimer = null;
  pollTimer = null;
  telegramBots = [
    { 
      token: process.env.TELEGRAM_BOT_TOKEN ?? null, 
      chatId: process.env.TELEGRAM_OWNER_CHAT_ID ?? process.env.TELEGRAM_OWNER_ID ?? null 
    },
    { 
      token: process.env.TELEGRAM_BOT_TOKEN_Vanguard ?? null, 
      chatId: process.env.TELEGRAM_OWNER_CHAT_ID ?? process.env.TELEGRAM_OWNER_ID ?? null 
    }
  ];

  async start() {
    console.log('[CircuitWatcher] INIT: Executive alert system online. Threshold: 5 minutes.');
    this.pollTimer = setInterval(() => this.poll(), POLL_INTERVAL_MS);
    await this.poll(); // immediate first check
  }

  stop() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.probeTimer) clearTimeout(this.probeTimer);
    console.log('[CircuitWatcher] STOPPED: Watcher offline.');
  }

  // ── Vanguard poll logic ────────────────────────────────────────
  async poll() {
    try {
      // 1. Check On-Chain Sensor Health (Alchemy - if key present)
      if (process.env.ALCHEMY_API_KEY) {
        try {
          const alchemyUrl = `https://eth-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
          const alchemyRes = await fetch(alchemyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
            signal: AbortSignal.timeout(5000)
          });
          if (!alchemyRes.ok) throw new Error(`Alchemy API Sensor Fault (${alchemyRes.status})`);
        } catch (err) {
          this.onFailure(`ALCHEMY_SENSOR_OFFLINE: ${err.message}`);
          // Don't return, still check ledger logs
        }
      }

      await VanguardDB.getInstance();
      const logs = VanguardDB.data?.xoras_agent_logs ?? [];

      // Find the most recent CIRCUIT_OPEN log entry
      const circuitLogs = logs.filter(
        (l) => l.activity?.includes('CIRCUIT_OPEN') || l.status === 'CIRCUIT_OPEN'
      );

      if (circuitLogs.length === 0 && this.state !== 'OPEN') {
        this.onRecovery();
        return;
      }

      const latest = circuitLogs[circuitLogs.length - 1];
      const latestTime = latest ? new Date(latest.timestamp).getTime() : 0;
      const now = Date.now();

      // Check if circuit is still open (no CLOSED log after the OPEN)
      const closedAfter = logs.some(
        (l) => new Date(l.timestamp).getTime() > latestTime &&
          (l.activity?.includes('CIRCUIT_CLOSED') || l.status === 'CIRCUIT_CLOSED')
      );

      if (closedAfter) {
        this.onRecovery();
        return;
      }

      // Circuit is open
      if (this.state === 'CLOSED' && latest) {
        this.state = 'OPEN';
        this.openSince = latestTime;
        this.lastReason = latest.activity ?? 'UNKNOWN';
        this.alertSent = false;
        console.warn(`[CircuitWatcher] STATE→OPEN: Detected at ${new Date(latestTime).toISOString()}. Reason: ${this.lastReason}`);
      }

      // Escalate if threshold exceeded and alert not yet sent
      const duration = now - (this.openSince ?? now);
      if (duration >= ALERT_THRESHOLD_MS && !this.alertSent) {
        await this.escalate(duration);
      }

      // Schedule HALF_OPEN probe if not already scheduled
      if (this.state === 'OPEN' && !this.probeTimer) {
        this.probeTimer = setTimeout(() => this.halfOpenProbe(), ALERT_THRESHOLD_MS);
      }

    } catch (err) {
      console.error('[CircuitWatcher] POLL_ERROR:', err.message);
    }
  }

  // ── Helper for external failures ───────────────────────────
  onFailure(reason) {
    if (this.state === 'CLOSED') {
      this.state = 'OPEN';
      this.openSince = Date.now();
      this.lastReason = reason;
      this.alertSent = false;
      console.warn(`[CircuitWatcher] EXTERNAL_FAULT→OPEN: ${reason}`);
    }
  }

  // ── Escalation: VoiceExecutive + Telegram + VanguardDB ─────────
  async escalate(durationMs) {
    this.alertSent = true;
    const durationMin = Math.round(durationMs / 60000);
    const msg = `⚠️ Vanguard CIRCUIT OPEN for ${durationMin} minutes. Reason: ${this.lastReason}. All fund movement halted. Manual review required.`;

    console.error(`[CircuitWatcher] ESCALATE: ${msg}`);

    // 1. Local voice alert (immediate, no network needed)
    await VoiceExecutive.announce(`Alert. Circuit breaker has been open for ${durationMin} minutes. Reason: ${this.lastReason}. Manual review required.`);

    // 2. Telegram alert (if configured)
    let anySent = false;
    for (const bot of this.telegramBots) {
      if (bot.token && bot.chatId) {
        await this.sendTelegram(msg, bot);
        anySent = true;
      }
    }
    
    if (!anySent) {
      console.warn('[CircuitWatcher] TELEGRAM_UNCONFIGURED: Set TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_CHAT_ID in .env.local to enable remote alerts.');
    }

    // 3. VanguardDB audit log (always)
    await VanguardDB.logAgentActivity(
      'CircuitWatcher',
      `CIRCUIT_OPEN_ALERT: ${durationMin}min open. Reason: ${this.lastReason}`,
      'ALERT_SENT'
    );
  }

  // ── Half-Open probe: test if system has recovered ──────────
  async halfOpenProbe() {
    this.probeTimer = null;
    this.state = 'HALF_OPEN';
    console.log('[CircuitWatcher] STATE→HALF_OPEN: Sending recovery probe...');

    // Probe: check if oracle is back by making a lightweight fetch
    try {
      const res = await fetch('https://api.coingecko.com/api/v3/ping', { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        console.log('[CircuitWatcher] PROBE_SUCCESS: Oracle responding. Transitioning to CLOSED.');
        this.onRecovery();
        for (const bot of this.telegramBots) {
          if (bot.token && bot.chatId) {
            await this.sendTelegram('✅ Vanguard Circuit CLOSED. Oracle recovered. System resuming normal operation.', bot);
          }
        }
      } else {
        throw new Error(`Oracle responded with ${res.status}`);
      }
    } catch (err) {
      console.warn(`[CircuitWatcher] PROBE_FAILED: Oracle still down (${err.message}). Remaining OPEN.`);
      this.state = 'OPEN';
      this.alertSent = false; // allow re-escalation after next threshold
    }
  }

  // ── Recovery: reset to CLOSED ──────────────────────────────
  onRecovery() {
    if (this.state !== 'CLOSED') {
      console.log('[CircuitWatcher] STATE→CLOSED: System recovered. Normal operation resumed.');
      this.state = 'CLOSED';
      this.openSince = null;
      this.alertSent = false;
      if (this.probeTimer) { clearTimeout(this.probeTimer); this.probeTimer = null; }
    }
  }

  // ── Telegram sender ────────────────────────────────────────
  async sendTelegram(text, bot) {
    if (!bot.token || !bot.chatId) return;
    try {
      const url = `${TELEGRAM_API_BASE}/bot${bot.token}/sendMessage`;
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: bot.chatId, text, parse_mode: 'Markdown' }),
        signal: AbortSignal.timeout(10000),
      });
      console.log(`[CircuitWatcher] TELEGRAM_SENT: Alert delivered via bot ${bot.token.substring(0, 5)}...`);
    } catch (err) {
      console.error('[CircuitWatcher] TELEGRAM_FAIL:', err.message);
    }
  }

  getState() { return this.state; }
}

