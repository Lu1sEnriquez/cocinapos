import { describe, expect, it } from 'vitest';
import {
  authenticateByPin,
  buildDefaultStaffMembers,
  canRolePerformAction,
  hasDefaultDemoPins,
  isValidPinFormat,
} from './pinAuth';

describe('pinAuth domain helpers', () => {
  it('validates 4 to 6 numeric digit PIN format', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat(' 045612 ')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12ab')).toBe(false);
  });

  it('enforces role permission matrix across modes and supervisor actions', () => {
    expect(canRolePerformAction('OWNER', 'OPEN_MODE_ADMIN')).toBe(true);
    expect(canRolePerformAction('MANAGER', 'VOID_SENT_ITEM')).toBe(true);
    expect(canRolePerformAction('MANAGER', 'ISSUE_REFUND')).toBe(true);

    expect(canRolePerformAction('CASHIER', 'OPEN_MODE_POS')).toBe(true);
    expect(canRolePerformAction('CASHIER', 'OPEN_MODE_ADMIN')).toBe(false);
    expect(canRolePerformAction('CASHIER', 'VOID_SENT_ITEM')).toBe(false);
    expect(canRolePerformAction('CASHIER', 'ISSUE_REFUND')).toBe(false);

    expect(canRolePerformAction('WAITER', 'OPEN_MODE_WAITER')).toBe(true);
    expect(canRolePerformAction('WAITER', 'OPEN_MODE_POS')).toBe(false);
    expect(canRolePerformAction('KITCHEN', 'OPEN_MODE_KDS')).toBe(true);
    expect(canRolePerformAction('KITCHEN', 'OPEN_MODE_WAITER')).toBe(false);
  });

  it('authenticates active staff by PIN and rejects inactive or under-privileged staff', () => {
    const staff = buildDefaultStaffMembers().map((m) =>
      m.role === 'WAITER' ? { ...m, isActive: false } : m
    );

    const adminOk = authenticateByPin(staff, '1234', 'OPEN_MODE_ADMIN');
    expect(adminOk.ok).toBe(true);

    const cashierDeniedAdmin = authenticateByPin(staff, '1111', 'OPEN_MODE_ADMIN');
    expect(cashierDeniedAdmin.ok).toBe(false);
    if (!cashierDeniedAdmin.ok) {
      expect(cashierDeniedAdmin.reason).toBe('INSUFFICIENT_ROLE');
      expect(cashierDeniedAdmin.member?.role).toBe('CASHIER');
    }

    const inactiveWaiter = authenticateByPin(staff, '2222', 'OPEN_MODE_WAITER');
    expect(inactiveWaiter.ok).toBe(false);
    if (!inactiveWaiter.ok) {
      expect(inactiveWaiter.reason).toBe('INVALID_PIN');
    }
  });

  it('detects whether default demo owner PIN is still active', () => {
    const defaults = buildDefaultStaffMembers();
    expect(hasDefaultDemoPins(defaults)).toBe(true);

    const changed = defaults.map((m) =>
      m.role === 'OWNER' ? { ...m, pin: '9988' } : m
    );
    expect(hasDefaultDemoPins(changed)).toBe(false);
  });
});
