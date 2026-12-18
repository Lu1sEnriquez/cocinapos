import { describe, expect, it } from 'vitest';
import {
  applyChannelPriceMarkupCents,
  calculateCommissionCents,
  calculatePaymentSurchargeCents,
  formatBpsPercent,
  parsePercentToBps,
} from './channelFees';

describe('channelFees', () => {
  it('applies channel markup basis points cleanly', () => {
    expect(applyChannelPriceMarkupCents(3000, 0)).toBe(3000);
    expect(applyChannelPriceMarkupCents(3000, 2500)).toBe(3750); // +25%
    expect(applyChannelPriceMarkupCents(4500, 1500)).toBe(5175); // +15%
    expect(applyChannelPriceMarkupCents(0, 2500)).toBe(0);
  });

  it('computes payment surcharge only when passFeeToCustomer is enabled', () => {
    expect(
      calculatePaymentSurchargeCents(20000, {
        surchargeBps: 360,
        passFeeToCustomer: false,
      })
    ).toBe(0);

    expect(
      calculatePaymentSurchargeCents(20000, {
        surchargeBps: 360,
        passFeeToCustomer: true,
      })
    ).toBe(720);

    expect(calculatePaymentSurchargeCents(20000, null)).toBe(0);
  });

  it('computes internal commission cents and formats/parses percentages', () => {
    expect(calculateCommissionCents(20000, 360)).toBe(720); // 3.6% of $200 = $7.20
    expect(calculateCommissionCents(10000, 2800)).toBe(2800); // 28% DiDi/Uber
    expect(formatBpsPercent(0)).toBe('0%');
    expect(formatBpsPercent(2500)).toBe('25%');
    expect(formatBpsPercent(360)).toBe('3.6%');
    expect(parsePercentToBps('3.6')).toBe(360);
    expect(parsePercentToBps('3,5%')).toBe(350);
    expect(parsePercentToBps('150')).toBe(10000);
    expect(parsePercentToBps('-4')).toBe(0);
  });
});
