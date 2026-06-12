import { InfrastructureMaintenanceAgent } from './src/lib/agents/InfrastructureMaintenanceAgent';

async function runMaintenance() {
    const maintenance = new InfrastructureMaintenanceAgent();
    await maintenance.runMaintenanceCycle();
}

runMaintenance().catch(console.error);
