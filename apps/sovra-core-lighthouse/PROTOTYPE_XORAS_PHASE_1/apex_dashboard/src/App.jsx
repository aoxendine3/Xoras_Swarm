import React, { useState, useEffect } from 'react';
import { Shield, TrendingUp, Activity, Terminal, Lock, Globe } from 'lucide-react';
import { motion } from 'framer-motion';

const App = () => {
  const [stats, setStats] = useState({
    gpv: 30.00,
    activeAgents: 11,
    integrity: 100,
    lastPulse: new Date().toLocaleTimeString()
  });

  const sales = [
    { id: 'V-001', tier: 'Sovereign', amount: 15.00, status: 'Grounded', date: '2026-05-08' },
    { id: 'V-002', tier: 'Sovereign', amount: 15.00, status: 'Grounded', date: '2026-05-08' }
  ];

  return (
    <div className="dashboard-container">
      <aside className="sidebar">
        <div className="flex items-center gap-2 mb-10">
          <Shield className="accent-text" size={24} />
          <span style={{ letterSpacing: '2px', fontWeight: 'bold' }}>XORAS_APEX</span>
        </div>
        
        <nav className="flex flex-col gap-4">
          <div className="accent-text flex items-center gap-2 text-sm"><Activity size={16} /> Dashboard</div>
          <div className="text-secondary flex items-center gap-2 text-sm opacity-50"><Globe size={16} /> Global Node</div>
          <div className="text-secondary flex items-center gap-2 text-sm opacity-50"><Terminal size={16} /> Audit Logs</div>
          <div className="text-secondary flex items-center gap-2 text-sm opacity-50"><Lock size={16} /> Apex Vault</div>
        </nav>
      </aside>

      <main className="main-content">
        <header className="flex justify-between items-end mb-10">
          <div className="hud-border">
            <h1 style={{ margin: 0, fontWeight: 200, fontSize: '2.5rem' }}>OPERATIONAL_SUMMARY</h1>
            <p className="text-secondary text-xs mt-2">REAL-TIME TELEMETRY FEED: ACTIVE</p>
          </div>
          <div className="text-right">
            <p className="text-secondary text-xs">LAST_PULSE: {stats.lastPulse}</p>
            <p className="accent-text text-xs">INTEGRITY_OK</p>
          </div>
        </header>

        <section className="grid grid-cols-3 gap-6 mb-10">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card">
            <p className="text-secondary text-xs uppercase letter-spacing-1">Total GPV</p>
            <div className="stat-value accent-text">${stats.gpv.toFixed(2)}</div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card">
            <p className="text-secondary text-xs uppercase letter-spacing-1">Active Agents</p>
            <div className="stat-value">{stats.activeAgents}</div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card">
            <p className="text-secondary text-xs uppercase letter-spacing-1">Integrity Score</p>
            <div className="stat-value">{stats.integrity}%</div>
          </motion.div>
        </section>

        <section className="animate-fade-in" style={{ animationDelay: '0.3s' }}>
          <h2 className="text-secondary text-xs uppercase mb-4">Institutional Ledger</h2>
          <div className="card" style={{ padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', opacity: 0.5, borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '15px' }}>ID</th>
                  <th style={{ padding: '15px' }}>TIER</th>
                  <th style={{ padding: '15px' }}>AMOUNT</th>
                  <th style={{ padding: '15px' }}>STATUS</th>
                  <th style={{ padding: '15px' }}>DATE</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '15px' }}>{sale.id}</td>
                    <td style={{ padding: '15px' }}>{sale.tier}</td>
                    <td style={{ padding: '15px' }}>${sale.amount.toFixed(2)}</td>
                    <td style={{ padding: '15px' }} className="accent-text">{sale.status}</td>
                    <td style={{ padding: '15px' }}>{sale.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};

export default App;
