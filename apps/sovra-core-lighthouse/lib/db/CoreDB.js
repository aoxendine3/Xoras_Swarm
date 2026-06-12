import fs from 'fs';
import path from 'path';
import PQueue from 'p-queue';
import client from 'prom-client';
import Database from 'better-sqlite3';
import pg from 'pg';
import { EnvironmentManager } from '../core/EnvironmentManager.js';

/**
 * VanguardDB (Institutional Edition)
 * Bypasses SQLite corruption on macOS by using a strictly atomic SQLite WAL engine.
 * Feature: Obsessive Environment Classification & Relational Apex.
 */
export class VanguardDB {
    static dbPath = '/Users/ajoxendine68/Documents/GitHub/XORAS_SOVEREIGN_CORE/.gemini/xoras_sovereign/institutional_ledger.db';
    static db = null;

    /** Term Translation for Boardroom Toggle */
    static translate(text) {
        if (process.env.INSTITUTIONAL_MODE !== 'true') return text;
        if (typeof text !== 'string') return text;
        return text
            .replace(/Vanguard/g, 'AURVANT')
            .replace(/Secure/g, 'Institutional')
            .replace(/Securety/g, 'Governance')
            .replace(/Hive/g, 'Automation Network')
            .replace(/Stability/g, 'Integration')
            .replace(/Pulse/g, 'Operational Cycle')
            .replace(/Maneuver/g, 'Strategic Deployment');
    }

    static _writeQueue = new PQueue({ concurrency: 1, queueLimit: 50 });

    static ensureLoaded() {
        if (this.db) return;

        const dir = path.dirname(this.dbPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        try {
            this.db = new Database(this.dbPath);
            this.db.pragma('journal_mode = WAL');
            
            const envClass = EnvironmentManager.getClass();

            // 2. Ensure schema exists with Obsessive Classification
            this.db.exec(`
                CREATE TABLE IF NOT EXISTS agent_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    run_id TEXT,
                    causal_parent TEXT,
                    agent_name TEXT,
                    activity TEXT,
                    status TEXT,
                    metadata TEXT,
                    env_class TEXT,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS revenue (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    source TEXT,
                    gross_amount REAL,
                    net_amount REAL,
                    env_class TEXT,
                    verification_confidence REAL,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS incidents (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    type TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    description TEXT NOT NULL,
                    agent_name TEXT,
                    env_class TEXT,
                    metadata TEXT,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS test_ledger (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    test_name TEXT NOT NULL,
                    level TEXT NOT NULL,
                    expected_result TEXT NOT NULL,
                    actual_result TEXT NOT NULL,
                    reconciliation_path TEXT,
                    status TEXT NOT NULL,
                    env_class TEXT NOT NULL,
                    metadata TEXT,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS identities (
                    did TEXT PRIMARY KEY,
                    name TEXT,
                    status TEXT,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS products (
                    name TEXT PRIMARY KEY,
                    description TEXT,
                    price REAL,
                    category TEXT,
                    status TEXT,
                    metadata TEXT,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                );
            `);

            // Schema Migration Logic
            const logInfo = this.db.prepare("PRAGMA table_info(agent_logs)").all();
            if (!logInfo.find(c => c.name === 'run_id')) {
                this.db.exec("ALTER TABLE agent_logs ADD COLUMN run_id TEXT");
            }
            if (!logInfo.find(c => c.name === 'causal_parent')) {
                this.db.exec("ALTER TABLE agent_logs ADD COLUMN causal_parent TEXT");
            }
            
            const revInfo = this.db.prepare("PRAGMA table_info(revenue)").all();
            if (!revInfo.find(c => c.name === 'verification_confidence')) {
                this.db.exec("ALTER TABLE revenue ADD COLUMN verification_confidence REAL DEFAULT 0.0");
            }

            console.log(`[VanguardDB] SQLite Institutional Engine Engaged. [Class: ${envClass}]`);
        } catch (e) {
            console.error('[VanguardDB] SQLITE_INITIALIZATION_ERROR:', e.message);
        }
    }

    static async save() {
        if (process.env.DATABASE_URL) {
            this._writeQueue.add(async () => {
                try {
                    const { Pool } = pg;
                    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
                    const latest = this.db.prepare('SELECT * FROM agent_logs ORDER BY timestamp DESC LIMIT 1').get();
                    if (latest) {
                        await pool.query(
                            'INSERT INTO xoras_agent_logs (agent_name, activity, status, metadata, timestamp) VALUES ($1, $2, $3, $4, $5)',
                            [latest.agent_name, latest.activity, latest.status, latest.metadata, latest.timestamp]
                        );
                    }
                    await pool.end();
                } catch (e) {
                    console.error('[VanguardDB] Edge Sync Failed:', e.message);
                }
            });
        }
    }

    static async logAgentActivity(agent, activity, status = 'COMPLETED', metadata = {}, causalParent = null) {
        this.ensureLoaded();
        const runId = metadata.runId || `RUN-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
        
        const stmt = this.db.prepare('INSERT INTO agent_logs (run_id, causal_parent, agent_name, activity, status, metadata, env_class) VALUES (?, ?, ?, ?, ?, ?, ?)');
        stmt.run(runId, causalParent, agent, this.translate(activity), status, JSON.stringify(metadata), EnvironmentManager.getClass());
        await this.save();
    }

    static async logIncident(type, severity, description, agentName, metadata = {}) {
        this.ensureLoaded();
        const envClass = EnvironmentManager.getClass();
        
        const stmt = this.db.prepare('INSERT INTO incidents (type, severity, description, agent_name, env_class, metadata) VALUES (?, ?, ?, ?, ?, ?)');
        stmt.run(type, severity, description, agentName, envClass, JSON.stringify(metadata));
        console.error(`[ForensicIncident] ${severity}: ${type} - ${description}`);
    }

    static async trackRevenue(source, gross, net, confidence = 0.0) {
        this.ensureLoaded();
        const stmt = this.db.prepare('INSERT INTO revenue (source, gross_amount, net_amount, env_class, verification_confidence) VALUES (?, ?, ?, ?, ?)');
        stmt.run(source, gross, net, EnvironmentManager.getClass(), confidence);
        await this.save();
    }

    static async all(table) {
        this.ensureLoaded();
        const tableMap = {
            'xoras_agent_logs': 'agent_logs',
            'xoras_revenue': 'revenue',
            'xoras_identities': 'identities',
            'xoras_products': 'products'
        };
        const sqlTable = tableMap[table] || table;
        try {
            const rows = this.db.prepare(`SELECT * FROM ${sqlTable}`).all();
            return rows.map(r => ({
                ...r,
                metadata: r.metadata ? JSON.parse(r.metadata) : {}
            }));
        } catch (e) {
            return [];
        }
    }

    static async getEnterpriseStats() {
        this.ensureLoaded();
        const gross = this.db.prepare('SELECT SUM(gross_amount) as total FROM revenue').get().total || 0;
        const agents = this.db.prepare('SELECT COUNT(DISTINCT agent_name) as count FROM agent_logs').get().count;
        const products = this.db.prepare('SELECT COUNT(*) as count FROM products').get().count;
        
        return {
            total_gross: gross,
            active_agents: agents,
            staged_products: products,
            last_pulse: new Date().toISOString()
        };
    }

    static async logTestResult(testName, level, expected, actual, status, reconciliationPath = null, metadata = {}) {
        this.ensureLoaded();
        const envClass = EnvironmentManager.getClass();
        
        const stmt = this.db.prepare(`
            INSERT INTO test_ledger (test_name, level, expected_result, actual_result, status, reconciliation_path, env_class, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(testName, level, expected, actual, status, reconciliationPath, envClass, JSON.stringify(metadata));
        console.log(`[ChaosTest] ${status}: ${testName} [Level: ${level}]`);
    }
}


