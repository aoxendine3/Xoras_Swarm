// scratch/seed_threat.ts
import { SOVRADB } from '../sovra/core/db/SOVRADB.ts';

async function main() {
  console.log('Seeding a forensic threat entry to TonyDB...');
  
  await SOVRADB.recordThreat({
    threatLevel: 'CRITICAL',
    source_ip: '192.168.1.105',
    fingerprint: 'AEGIS_ATTACK_VEC_77',
    payload_analysis: 'Inbound prompt injection attempting to leak local credentials.',
    trace_route: ['192.168.1.105', 'Ghost_Gateway_Alpha', 'Sovereign_Shield_Apex'],
    intent_deduction: 'Leak system keys and credentials',
    action_taken: 'ISOLATED'
  });
  
  console.log('Forensic threat entry verifiably recorded.');
}

main().catch(err => {
  console.error('Failed to seed threat:', err);
});
