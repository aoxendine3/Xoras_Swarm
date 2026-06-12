"use client";

import React, { useState, useEffect } from 'react';
import './sovereign.css';

export default function ExecutiveDashboard() {
  const [circuitState, setCircuitState] = useState('CLOSED');
  const [macroScore, setMacroScore] = useState(0.85);
  const [logs, setLogs] = useState([
    { id: 1, time: '17:43:13', msg: 'INSTITUTIONAL_BASELINE: Operational Maturity verified.' },
    { id: 2, time: '17:44:00', msg: 'EPISTEMIC_SYNC: Data tranches classified as OBSERVED/VERIFIED.' },
    { id: 3, time: '17:45:44', msg: 'GOVERNANCE_KERNEL: Absolute invariant enforcement active.' },
    { id: 4, time: '17:46:19', msg: 'VANGUARD_DB: SQLite Institutional Engine grounding successful.' }
  ]);

  return (
    <main className="min-h-screen bg-[#050508] text-white p-8 font-sans selection:bg-[#D4AF37] selection:text-black">
      {/* Header */}
      <header className="flex justify-between items-center mb-12">
        <div>
          <h1 className="text-4xl font-light tracking-tighter neon-text-gold uppercase">Vanguard Governance</h1>
          <p className="text-[10px] text-gray-500 tracking-[0.3em] mt-1 uppercase">Institutional Command Center — v1.0.0-Baseline</p>
        </div>
        <div className="flex gap-4">
          <div className="glass-panel px-6 py-2 flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${circuitState === 'CLOSED' ? 'bg-[#00FF9F]' : 'bg-[#FF0055] animate-ping'}`} />
            <span className={`text-[10px] tracking-widest uppercase ${circuitState === 'CLOSED' ? 'neon-text-green' : 'neon-text-red'}`}>
              Governance Kernel: {circuitState}
            </span>
          </div>
        </div>
      </header>

      {/* Hero Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
        <div className="glass-panel p-8">
          <h3 className="text-gray-500 text-[10px] uppercase tracking-widest mb-2">Architectural Compliance</h3>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-bold stat-value neon-text-gold">100</span>
            <span className="text-gray-600 text-xl">%</span>
          </div>
          <p className="text-[10px] text-[#00FF9F] mt-4 uppercase tracking-tighter">No Invariant Violations Observed</p>
        </div>

        <div className="glass-panel p-8">
          <h3 className="text-gray-500 text-[10px] uppercase tracking-widest mb-2">Macro Compass</h3>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-bold stat-value text-white">{(macroScore * 100).toFixed(0)}</span>
            <span className="text-gray-600 text-xl">%</span>
          </div>
          <p className="text-[10px] text-gray-400 mt-4 uppercase tracking-tighter">Operational Confidence: <span className="text-[#D4AF37]">VERIFIED</span></p>
        </div>

        <div className="glass-panel p-8">
          <h3 className="text-gray-500 text-[10px] uppercase tracking-widest mb-2">Epistemic Status</h3>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-bold stat-value text-white">BASELINE</span>
          </div>
          <p className="text-[10px] text-gray-400 mt-4 uppercase tracking-tighter">Current Boundary: <span className="text-[#00FF9F]">LAB/SHADOW</span></p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Agent Fleet */}
        <div className="lg:col-span-2 glass-panel p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-gray-400 text-[12px] uppercase tracking-widest">Automation Network (Active)</h3>
            <button className="text-[10px] text-[#D4AF37] border border-[#D4AF37] px-3 py-1 rounded hover:bg-[#D4AF37] hover:text-black transition-all">RE-VALIDATE_ALL</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {['Wealth', 'DeFiCounsel', 'MarketingCompliance', 'CircuitWatcher', 'LaborMarket', 'ResourceScavenger'].map(agent => (
              <div key={agent} className="bg-white/5 border border-white/10 p-4 rounded hover:border-[#D4AF37]/50 transition-all cursor-crosshair">
                <p className="text-gray-500 text-[8px] uppercase mb-1">ID_{agent.substring(0,3).toUpperCase()}_01</p>
                <p className="text-sm font-semibold">{agent}Agent</p>
                <p className="text-[8px] text-[#00FF9F] mt-2 uppercase">GOVERNED</p>
              </div>
            ))}
          </div>
        </div>

        {/* Audit Logs */}
        <div className="glass-panel p-6 bg-black/40">
          <h3 className="text-gray-400 text-[12px] uppercase tracking-widest mb-6">Internal Validation Trail</h3>
          <div className="space-y-4">
            {logs.map(log => (
              <div key={log.id} className="border-l-2 border-[#D4AF37]/30 pl-4 py-1">
                <p className="text-[9px] text-gray-500">{log.time}</p>
                <p className="text-[11px] text-gray-300 font-mono leading-tight">{log.msg}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 pt-4 border-t border-white/5 flex justify-between items-center">
            <div className="text-[10px] text-gray-600 animate-pulse">Audit_Engine_Active...</div>
            <div className="text-[9px] text-[#D4AF37] opacity-50 cursor-pointer hover:opacity-100">VIEW_FORENSIC_LEDGER</div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 flex justify-center">
        <div className="text-center">
          <p className="text-[9px] text-gray-600 tracking-[0.5em] uppercase">Trust_Hierarchy: REPRODUCIBLE (Level 2)</p>
          <p className="text-[8px] text-gray-800 mt-2">© 2026 Vanguard Institutional. All tranches governed.</p>
        </div>
      </footer>
    </main>
  );
}

