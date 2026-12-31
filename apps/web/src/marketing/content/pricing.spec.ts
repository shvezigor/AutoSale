import { describe, expect, it } from 'vitest';
import { annualPrice, pricingPlans } from './pricing';
describe('pricing registry', () => {
  it('keeps the approved monthly prices', () => { expect(pricingPlans.map((plan) => plan.monthlyUah)).toEqual([350, 1000, 1500]); });
  it('applies the approved 20 percent annual discount', () => { expect(pricingPlans.map(plan => annualPrice(plan.monthlyUah))).toEqual([3360, 9600, 14400]); });
});
