/**
 * © 2026 Xoras Systems. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL.
 *
 * Alistair Vance Cognitive Sales Engine - Interactive Terminal CLI
 */

import * as readline from 'readline';
import { AlistairVanceEngine } from '../agents/vance/vance_engine.ts';

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const engine = new AlistairVanceEngine({ maxLatencyCeilingMs: 1 }); // low latency for UI responsiveness

console.log('========================================================================');
console.log(' 🤵 ALISTAIR VANCE: COGNITIVE SALES ENGINE INTERACTIVE TERMINAL');
console.log('========================================================================');
console.log(' Vance: "Good day. I am Alistair Vance, sales strategist for XORAS Systems.');
console.log('         Type your inquiry, objection, or proposal below."');
console.log('         (Type "exit" to conclude the consultation)\n');

function promptUser() {
    rl.question('\nYou: ', (input) => {
        if (input.trim().toLowerCase() === 'exit') {
            console.log('\nVance: "Thank you for your time. Strategic alignment complete. Good day."');
            rl.close();
            process.exit(0);
        }

        // 1. Sensory Ingress normalizer
        const sensed = engine.ingressSense({
            rawPayload: input,
            metadata: {
                repoUrl: "https://github.com/prospect/inquiry",
                repoHandle: "prospect/inquiry",
                starsCount: 500
            },
            timestamp: new Date().toISOString()
        });

        // 2. Deliberation
        const plan = engine.decidePlan(sensed);

        // 3. Output Vance's enclaves and pitch response
        console.log('\n------------------------------------------------------------------------');
        console.log(' 🔬 VANCE COGNITIVE DELIBERATION');
        console.log('------------------------------------------------------------------------');
        
        // Print logs to show enclaves thinking
        const logs = engine.getLogs();
        const cycleLogs = logs.slice(-10); // get last 10 logs of the cycle
        cycleLogs.forEach(log => {
            if (log.includes('CORE]')) {
                console.log(`  ${log.substring(log.indexOf(']') + 2)}`);
            }
        });

        console.log('\n🤵 VANCE RESPONSE:');
        console.log('========================================================================');
        
        // Dynamic Response Generator matching Alistair's Tone & Decisions
        if (plan.pricingOffer === 1000) {
            console.log(` Vance: "We appreciate your interest in XORAS Systems. Regarding your open-source modules, \n` +
                        `         we have authorized a 50% Open-Source Maintainer Incentive, anchoring the monthly \n` +
                        `         commercial license fee at exactly $1,000/month (down from the $2,000 standard baseline).\n` +
                        `         This proposal covers continuous RIGI code verification and PromptGuard sentry defense.\n` +
                        `         Shall we schedule a 10-minute technical onboarding walkthrough?"`);
        } else {
            console.log(` Vance: "Thank you for reaching out. Based on your corporate footprint, our standard commercial \n` +
                        `         enterprise tier is positioned at $2,000/month. This guarantees absolute compliance, \n` +
                        `         zero-downtime sandbox integration, and comprehensive microarchitectural safety enclaves.\n` +
                        `         Let us know when you would like to initiate the evaluation phase."`);
        }
        
        console.log('========================================================================');

        promptUser();
    });
}

promptUser();
