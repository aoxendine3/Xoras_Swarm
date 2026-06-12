/**
 * XORAS SUBSCRIPTION ORCHESTRATOR
 * Standard: Fair Price | Transparent Logic.
 */

export interface UserProfile {
  id: string;
  joinDate: Date;
  isNewcomer: boolean;
  tier: 'LITE' | 'SOVEREIGN' | 'APEX';
}

export const PRICING = {
  LITE: 0,
  SOVEREIGN: 15.00,
  APEX: 150.00
};

export function calculateMonthlyRate(user: UserProfile): number {
  let baseRate = PRICING[user.tier];
  if (user.isNewcomer) baseRate *= 0.7;
  return parseFloat(baseRate.toFixed(2));
}
