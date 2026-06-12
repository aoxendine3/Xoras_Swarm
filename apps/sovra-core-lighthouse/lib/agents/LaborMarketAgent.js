import { CERTAINTY_CATEGORIES } from '../core/Constants.js';
import { VanguardDB } from '../db/VanguardDB.js';

/**
 * LaborMarketAgent — Institutional Macro Intelligence (v0.4.0)
 * Mandate: Monitors global labor trends to inform institutional growth.
 */
export class LaborMarketAgent {
  static API_BASE = 'https://api.bls.gov/publicAPI/v1/timeseries/data/';

  static SERIES_MAP = {
    UNEMPLOYMENT: 'LNS14000000',
    INFLATION:    'CUUR0000SA0',
    EARNINGS:     'CES0500000003'
  };

  async fetchMacroEconomicCompass() {
    console.log('[LaborMarketAgent] INGRESS: Syncing Macro-Economic Indicators...');
    
    try {
      const response = await fetch(`${LaborMarketAgent.API_BASE}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seriesid: Object.values(LaborMarketAgent.SERIES_MAP),
          startyear: (new Date().getFullYear() - 1).toString(),
          endyear: new Date().getFullYear().toString()
        }),
        signal: AbortSignal.timeout(15000)
      });

      if (!response.ok) throw new Error(`BLS API responded with ${response.status}`);

      const result = await response.json();
      if (result.status !== 'REQUEST_SUCCEEDED') {
        throw new Error(`BLS_ERROR: ${result.message?.[0] || 'Unknown error'}`);
      }

      const seriesData = result.Results.series;
      const compass = {
        timestamp: new Date().toISOString(),
        indicators: {},
        stabilityScore: 0
      };

      seriesData.forEach(s => {
        const key = Object.keys(LaborMarketAgent.SERIES_MAP).find(k => LaborMarketAgent.SERIES_MAP[k] === s.seriesID);
        const latest = s.data[0];
        const previous = s.data[1];
        
        compass.indicators[key] = {
          value: parseFloat(latest.value),
          period: `${latest.periodName} ${latest.year}`,
          trend: parseFloat(latest.value) > parseFloat(previous.value) ? 'UP' : 'DOWN'
        };
      });

      let score = 1.0;
      if (compass.indicators.UNEMPLOYMENT?.value > 5.0) score -= 0.2;
      if (compass.indicators.INFLATION?.value > 4.0)    score -= 0.3;
      if (compass.indicators.EARNINGS?.trend === 'DOWN') score -= 0.1;

      compass.stabilityScore = Math.max(0.1, Math.min(1.0, score));

      // Forensic Logging with Bounded Certainty
      const metadata = {
        category: CERTAINTY_CATEGORIES.OBSERVED,
        source: 'BLS_API_DIRECT',
        stability: compass.stabilityScore,
        runId: `MACRO-${Date.now()}`
      };

      await VanguardDB.logAgentActivity('LaborMarketAgent', `Macro Compass Sync: Score ${compass.stabilityScore.toFixed(2)}`, 'SUCCESS', metadata);

      return {
        status: 'SUCCESS',
        ...compass,
        verification: metadata,
        recommendation: compass.stabilityScore > 0.7 ? 'AGGRESSIVE_GROWTH' : 'DEFENSIVE_RESERVE'
      };

    } catch (err) {
      await VanguardDB.logIncident('INGRESS_FAULT', 'MEDIUM', `LaborMarketAgent failed: ${err.message}`, 'LaborMarketAgent');
      return {
        status: 'ERROR',
        message: err.message,
        stabilityScore: 0.5,
        recommendation: 'CAUTIOUS_NEUTRAL'
      };
    }
  }
}
