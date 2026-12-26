import type { DeviceMode } from '@/data/device-config/schemas';
import type { LanNetworkRole } from '@/domain/sync/localHost';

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

/**
 * Backup export/restore exposes full sales, customer phones, costs, and staff data.
 * Only OWNER or MANAGER on a HOST or STANDALONE device may manage backups — never CLIENT devices.
 */
export function canExportOrRestoreBackup(
  role: StaffRole | null | undefined,
  networkRole: LanNetworkRole
): boolean {
  if (networkRole === 'CLIENT') return false;
  return role === 'OWNER' || role === 'MANAGER';
}

/**
 * Resolves the appropriate active staff member when locking or returning to a dedicated
 * station (`WAITER`, `KDS`, `DELIVERY`) so an OWNER/MANAGER who just configured the device
 * never leaves elevated admin permissions active on a waiter or kitchen terminal.
 */
export function resolveStationStaffId(params: {
  deviceMode: DeviceMode;
  staff: readonly StaffMember[];
  currentStaffId: string | null;
}): string | null {
  const { deviceMode, staff, currentStaffId } = params;
  const current =
    staff.find((m) => m.id === currentStaffId && m.isActive) ?? null;

  if (deviceMode === 'POS' || deviceMode === 'ADMIN') {
    return current?.id ?? null;
  }

  // If already logged in as a non-elevated staff member allowed on this station, keep them.
  if (current && current.role !== 'OWNER' && current.role !== 'MANAGER') {
    return current.id;
  }

  // Downgrade elevated OWNER/MANAGER session to the station's matching operational role.
  if (deviceMode === 'WAITER') {
    const waiter = staff.find((m) => m.isActive && m.role === 'WAITER');
    return waiter?.id ?? null;
  }
  if (deviceMode === 'KDS') {
    const kitchen = staff.find((m) => m.isActive && m.role === 'KITCHEN');
    return kitchen?.id ?? null;
  }
  if (deviceMode === 'DELIVERY') {
    const deliveryStaff =
      staff.find((m) => m.isActive && m.role === 'KITCHEN') ??
      staff.find((m) => m.isActive && m.role === 'WAITER');
    return deliveryStaff?.id ?? null;
  }

  return null;
}
