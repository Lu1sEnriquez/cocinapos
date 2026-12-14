export type StaffRole = 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN';

export type ProtectedAction =
  | 'OPEN_MODE_POS'
  | 'OPEN_MODE_WAITER'
  | 'OPEN_MODE_KDS'
  | 'OPEN_MODE_ADMIN'
  | 'OPEN_MODE_DELIVERY'
  | 'SWITCH_DEVICE_MODE'
  | 'VOID_SENT_ITEM'
  | 'ISSUE_REFUND';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  pin: string;
  isActive: boolean;
  updatedAt: string;
}

export interface PinSecuritySettings {
  pinLockEnabled: boolean;
  lockDeviceMode: boolean;
  requirePinForVoidAndRefund: boolean;
}

export const DEFAULT_PIN_SECURITY_SETTINGS: PinSecuritySettings = {
  pinLockEnabled: true,
  lockDeviceMode: true,
  requirePinForVoidAndRefund: true,
};

export const ROLE_LABELS_ES: Readonly<Record<StaffRole, string>> = {
  OWNER: 'Dueño / Admin',
  MANAGER: 'Gerente',
  CASHIER: 'Cajero',
  WAITER: 'Mesero',
  KITCHEN: 'Cocina',
};

export function buildDefaultStaffMembers(
  nowIso: string = '2026-01-01T00:00:00.000Z'
): StaffMember[] {
  return [
    {
      id: '10000000-0000-4000-8000-000000000030',
      name: 'Administrador',
      role: 'OWNER',
      pin: '1234',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: '10000000-0000-4000-8000-000000000031',
      name: 'Caja',
      role: 'CASHIER',
      pin: '1111',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: '10000000-0000-4000-8000-000000000032',
      name: 'Mesero',
      role: 'WAITER',
      pin: '2222',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: '10000000-0000-4000-8000-000000000033',
      name: 'Cocina',
      role: 'KITCHEN',
      pin: '3333',
      isActive: true,
      updatedAt: nowIso,
    },
  ];
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function canRolePerformAction(
  role: StaffRole,
  action: ProtectedAction
): boolean {
  if (role === 'OWNER' || role === 'MANAGER') {
    return true;
  }
  if (role === 'CASHIER') {
    return (
      action === 'OPEN_MODE_POS' ||
      action === 'OPEN_MODE_WAITER' ||
      action === 'OPEN_MODE_KDS' ||
      action === 'OPEN_MODE_DELIVERY'
    );
  }
  if (role === 'WAITER') {
    return action === 'OPEN_MODE_WAITER' || action === 'OPEN_MODE_DELIVERY';
  }
  return action === 'OPEN_MODE_KDS' || action === 'OPEN_MODE_DELIVERY';
}

export type PinAuthResult =
  | { ok: true; member: StaffMember }
  | { ok: false; reason: 'INVALID_PIN' | 'INSUFFICIENT_ROLE'; member?: StaffMember };

export function authenticateByPin(
  staff: readonly StaffMember[],
  pin: string,
  requiredAction?: ProtectedAction
): PinAuthResult {
  const cleanPin = pin.trim();
  const member = staff.find((m) => m.isActive && m.pin === cleanPin);
  if (!member) {
    return { ok: false, reason: 'INVALID_PIN' };
  }
  if (requiredAction && !canRolePerformAction(member.role, requiredAction)) {
    return { ok: false, reason: 'INSUFFICIENT_ROLE', member };
  }
  return { ok: true, member };
}

export function hasDefaultDemoPins(staff: readonly StaffMember[]): boolean {
  return staff.some(
    (m) => m.isActive && m.role === 'OWNER' && m.pin === '1234'
  );
}
