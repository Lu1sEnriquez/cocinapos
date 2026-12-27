import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedCustomer, TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import type { ComboSlotSelection, GroupModifierInput } from '@/domain/combos/builder';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import { applyChannelPriceMarkupCents } from '@/domain/pricing/channelFees';
import {
  sanitizeWhatsappPhone,
  type OnlineMenuCoupon,
  type OnlineMenuDeliveryFeeMode,
  type OnlineMenuDeliveryZone,
} from './onlineMenu';
import { formatCurrencyCents, getLocalBusinessDate } from '@/utils/format';

export interface WhatsappImportDeliveryConfig {
  deliveryZones?: readonly OnlineMenuDeliveryZone[];
  deliveryFeeMode?: OnlineMenuDeliveryFeeMode;
  freeDeliveryOverCents?: number | null;
}

export type WhatsappDeliveryFeeSource =
  | 'ZONE_CONFIG'
  | 'FREE_THRESHOLD'
  | 'PROMO_FREE'
  | 'EXTERNAL_COURIER'
  | 'UNRECOGNIZED_ZONE'
  | 'NEEDS_MANUAL'
  | 'MESSAGE_FALLBACK'
  | 'NONE';

export type WhatsappOrderChannel = 'takeout' | 'delivery' | 'table';
export type WhatsappPaymentPreference = 'efectivo' | 'tarjeta' | 'transferencia';

export interface CompactPosComboPiece {
  v: string;
  m?: string[];
}

export interface CompactPosComboSlot {
  s: string;
  k: 'g' | 'i';
  x: CompactPosComboPiece[];
}

export interface CompactPosItem {
  p?: string;
  id?: string;
  v?: string;
  q: number;
  m?: string[];
  c?: CompactPosComboSlot[];
  n?: string;
}

export interface CompactPosPromo {
  k: 'c' | 'w';
  cd: string;
  t?: 'pct' | 'fix' | 'fd' | 'fi';
  v?: number;
  d?: number;
}

export interface CompactPosPayloadV1 {
  v: 1;
  r?: string;
  ref?: string;
  o?: WhatsappOrderChannel;
  tb?: string;
  p?: string;
  ch?: string;
  sch?: string;
  z?: string;
  df?: number;
  gps?: string;
  pr?: CompactPosPromo;
  nt?: string;
  c?: {
    n?: string;
    t?: string;
    d?: string;
    ref?: string;
    r?: string;
  };
  i: CompactPosItem[];
}

export interface ParsedWhatsappCustomer {
  name: string;
  phone: string | null;
  address: string | null;
  references: string | null;
  matchedCustomer: SeedCustomer | null;
  willUpdateExisting: boolean;
}

export interface ParsedWhatsappImportItem {
  key: string;
  rawLabel: string;
  quantity: number;
  notes: string | null;
  productId: string | null;
  variantId: string | null;
  productName: string;
  variantName: string | null;
  isCombo: boolean;
  modifierInputs: GroupModifierInput[];
  comboSlotSelections: ComboSlotSelection[] | null;
  modifierSummaryLines: string[];
  claimedLineTotalCents?: number | null;
  recalculatedUnitPriceCents: number;
  recalculatedLineTotalCents: number;
  status: 'READY' | 'UNAVAILABLE' | 'UNMATCHED';
  warnings: string[];
}

export interface ParsedWhatsappPromo {
  source: 'coupon' | 'wheel';
  codeOrLabel: string;
  label: string;
  verifiedInCatalog: boolean;
  grantsFreeDelivery?: boolean;
  estimatedDiscountCents: number;
}

export type WhatsappOrderIntegrity =
  | 'VERIFIED'
  | 'MODIFIED'
  | 'UNVERIFIED'
  | 'LEGACY_PAYLOAD';

export type WhatsappDeliveryFeeStatus =
  | 'FREE'
  | 'FIXED'
  | 'PENDING_CONFIRM'
  | 'EXTERNAL_COURIER'
  | 'NONE';

export interface ParsedWhatsappOrder {
  mode: 'PAYLOAD' | 'TEXT_FALLBACK';
  integrity: WhatsappOrderIntegrity;
  orderRef: string | null;
  channel: WhatsappOrderChannel;
  diningOptionId: string | null;
  diningOptionName: string;
  tableName: string | null;
  matchedTableId: string | null;
  paymentMethod: WhatsappPaymentPreference | null;
  cashChangeFor: string | null;
  scheduledTime: string | null;
  deliveryZoneName: string | null;
  matchedDeliveryZone: OnlineMenuDeliveryZone | null;
  deliveryFeeCents: number;
  deliveryFeeStatus: WhatsappDeliveryFeeStatus;
  deliveryFeeSource: WhatsappDeliveryFeeSource;
  claimedDeliveryFeeCents: number | null;
  claimedTotalCents: number | null;
  gpsUrl: string | null;
  promo: ParsedWhatsappPromo | null;
  generalNotes: string | null;
  customer: ParsedWhatsappCustomer;
  items: ParsedWhatsappImportItem[];
  unparsedLines: string[];
  recalculatedSubtotalCents: number;
  duplicateOrderDisplayNumber: string | null;
  warnings: string[];
}

export function canonicalizeWhatsappOrderBody(rawText: string): string {
  const rawLines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
  const kept: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const clean = rawLines[i]
      .replace(/\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) continue;
    if (/^[-─_]{3,}$/.test(clean)) continue;
    if (/^Ref:\s*#[A-Z0-9_-]+\s*[·•\-]\s*[A-Z0-9]{4,10}$/i.test(clean)) break;
    if (/^C[oó]digo de sistema/i.test(clean)) break;
    if (/^\[POS:/i.test(clean)) break;
    kept.push(clean.normalize('NFC').toLowerCase());
  }
  return kept.join('\n');
}

export function computeWhatsappOrderSignature(rawText: string): string {
  const canonical = canonicalizeWhatsappOrderBody(rawText);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i += 1) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const p1 = (h1 >>> 0).toString(36).toUpperCase().padStart(3, '0').slice(-3);
  const p2 = (h2 >>> 0).toString(36).toUpperCase().padStart(3, '0').slice(-3);
  return `${p1}${p2}`;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triplet >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triplet >> 12) & 0x3f];
    out += i + 1 < bytes.length ? BASE64_ALPHABET[(triplet >> 6) & 0x3f] : '';
    out += i + 2 < bytes.length ? BASE64_ALPHABET[triplet & 0x3f] : '';
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

export function decodeBase64UrlUtf8(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!cleaned) throw new Error('Empty payload');
  const padLen = cleaned.length % 4 === 0 ? 0 : 4 - (cleaned.length % 4);
  const padded = cleaned + '='.repeat(padLen);

  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c0 = BASE64_ALPHABET.indexOf(padded[i]);
    const c1 = BASE64_ALPHABET.indexOf(padded[i + 1]);
    const c2 = padded[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 2]);
    const c3 = padded[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 3]);
    if (c0 < 0 || c1 < 0 || (padded[i + 2] !== '=' && c2 < 0) || (padded[i + 3] !== '=' && c3 < 0)) {
      throw new Error('Invalid base64 characters');
    }
    const n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
    bytes.push((n >> 16) & 0xff);
    if (c2 >= 0) bytes.push((n >> 8) & 0xff);
    if (c3 >= 0) bytes.push(n & 0xff);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export function encodeWhatsappPosPayload(payload: CompactPosPayloadV1): string {
  return `[POS:${encodeBase64UrlUtf8(JSON.stringify(payload))}]`;
}

function normalizeLookupText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePaymentPreference(raw?: string | null): WhatsappPaymentPreference | null {
  if (!raw) return null;
  const norm = normalizeLookupText(raw);
  if (norm.includes('efectivo') || norm === 'cash') return 'efectivo';
  if (norm.includes('tarjeta') || norm.includes('card')) return 'tarjeta';
  if (norm.includes('transfer')) return 'transferencia';
  return null;
}

function resolveDiningOptionForChannel(
  catalog: TaqueriaCatalogSnapshot,
  channel: WhatsappOrderChannel
): { id: string | null; name: string; markupBps: number } {
  const targetCode =
    channel === 'delivery'
      ? 'DELIVERY'
      : channel === 'table'
        ? 'DINE_IN'
        : 'TAKEOUT';
  const exact = catalog.diningOptions.find(
    (d) => d.code === targetCode && d.isActive !== false
  );
  const fallback =
    exact ??
    catalog.diningOptions.find((d) => d.isDefault && d.isActive !== false) ??
    catalog.diningOptions[0] ??
    null;
  return {
    id: fallback?.id ?? null,
    name:
      fallback?.name ??
      (channel === 'delivery'
        ? 'Domicilio'
        : channel === 'table'
          ? 'En mesa'
          : 'Para llevar'),
    markupBps: fallback?.priceMarkupBps ?? 0,
  };
}

function buildGroupModifierInputsFromIds(
  catalog: TaqueriaCatalogSnapshot,
  productId: string,
  modifierIds: readonly string[]
): {
  groupInputs: GroupModifierInput[];
  deltaCents: number;
  summaryNames: string[];
  warnings: string[];
} {
  const modsById = new Map(catalog.modifiers.map((m) => [m.id, m]));
  const attachedGroupIds = new Set(
    catalog.productModifierGroups
      .filter((l) => l.productId === productId)
      .map((l) => l.modifierGroupId)
  );
  // Also allow transitively triggered groups
  const queue = [...attachedGroupIds];
  while (queue.length > 0) {
    const gid = queue.shift()!;
    for (const mod of catalog.modifiers) {
      if (mod.groupId === gid && mod.triggersGroupId && !attachedGroupIds.has(mod.triggersGroupId)) {
        attachedGroupIds.add(mod.triggersGroupId);
        queue.push(mod.triggersGroupId);
      }
    }
  }

  // Scope name lookup to groups attached to this product first so duplicate
  // modifier names across different groups never collide or get dropped.
  const scopedModsByNameNorm = new Map<string, (typeof catalog.modifiers)[number]>();
  const globalModsByNameNorm = new Map<string, (typeof catalog.modifiers)[number]>();
  for (const mod of catalog.modifiers) {
    const key = normalizeLookupText(mod.name);
    if (!globalModsByNameNorm.has(key)) {
      globalModsByNameNorm.set(key, mod);
    }
    if (attachedGroupIds.has(mod.groupId) && !scopedModsByNameNorm.has(key)) {
      scopedModsByNameNorm.set(key, mod);
    }
  }

  const byGroupId = new Map<string, string[]>();
  const summaryNames: string[] = [];
  const warnings: string[] = [];
  let deltaCents = 0;

  for (const rawToken of modifierIds) {
    const token = rawToken.trim();
    if (!token) continue;
    const normToken = normalizeLookupText(token);
    const mod =
      modsById.get(token) ??
      scopedModsByNameNorm.get(normToken) ??
      (attachedGroupIds.size === 0 ? globalModsByNameNorm.get(normToken) : undefined) ??
      null;
    if (!mod) {
      warnings.push(`Modificador no encontrado: "${token}"`);
      continue;
    }
    if (mod.isAvailable === false) {
      warnings.push(`Modificador agotado: "${mod.name}"`);
      continue;
    }
    const list = byGroupId.get(mod.groupId) ?? [];
    if (!list.includes(mod.id)) {
      list.push(mod.id);
      byGroupId.set(mod.groupId, list);
      deltaCents += mod.priceDeltaCents;
      summaryNames.push(mod.name);
    }
  }

  const groupInputs: GroupModifierInput[] = [];
  for (const [groupId, ids] of byGroupId.entries()) {
    groupInputs.push({
      groupId,
      overrideDefaults: true,
      selections: ids.map((modifierId) => ({ modifierId, quantity: 1 })),
    });
  }

  return { groupInputs, deltaCents, summaryNames, warnings };
}

function buildVariantLabel(
  option1: string | null | undefined,
  option2: string | null | undefined
): string | null {
  const parts = [option1, option2]
    .map((p) => (p ?? '').trim())
    .filter((p) => p.length > 0 && p.toLowerCase() !== 'estándar');
  return parts.length > 0 ? parts.join(' / ') : null;
}

function findDuplicateOrderRef(
  orderRef: string | null,
  existingOrders: readonly PersistedOrderRecord[]
): string | null {
  if (!orderRef) return null;
  const tag = `[WA #${orderRef.toUpperCase()}]`;
  const hashTag = `#${orderRef.toUpperCase()}`;
  const todayStr = getLocalBusinessDate();
  const match = existingOrders.find((order) => {
    if (order.status === 'VOIDED') return false;
    if (order.businessDate !== todayStr) return false;
    const notesUpper = (order.notes ?? '').toUpperCase();
    const nameUpper = (order.orderName ?? '').toUpperCase();
    return notesUpper.includes(tag) || nameUpper.includes(hashTag);
  });
  return match ? match.displayNumber : null;
}

function resolveCustomerMatch(
  rawCustomer: {
    name?: string | null;
    phone?: string | null;
    address?: string | null;
    references?: string | null;
  },
  existingCustomers: readonly SeedCustomer[]
): ParsedWhatsappCustomer {
  const name = (rawCustomer.name ?? '').trim();
  const phoneDigits = sanitizeWhatsappPhone(rawCustomer.phone ?? '');
  const phone = phoneDigits.length >= 7 ? phoneDigits : null;
  const address = (rawCustomer.address ?? '').trim() || null;
  const references = (rawCustomer.references ?? '').trim() || null;

  let matchedCustomer: SeedCustomer | null = null;
  if (phone) {
    matchedCustomer =
      existingCustomers.find((c) => {
        const existingDigits = sanitizeWhatsappPhone(c.phone ?? '');
        return (
          existingDigits.length >= 7 &&
          (existingDigits === phone ||
            existingDigits.endsWith(phone.slice(-10)) ||
            phone.endsWith(existingDigits.slice(-10)))
        );
      }) ?? null;
  }

  const combinedAddress =
    address && references ? `${address} (${references})` : address;
  const willUpdateExisting = Boolean(
    matchedCustomer &&
      ((combinedAddress && combinedAddress !== (matchedCustomer.defaultAddress ?? '')) ||
        (name && name.toLowerCase() !== matchedCustomer.name.toLowerCase()))
  );

  return {
    name: name || matchedCustomer?.name || '',
    phone,
    address,
    references,
    matchedCustomer,
    willUpdateExisting,
  };
}

function resolveComboItemFromCompact(params: {
  key: string;
  catalog: TaqueriaCatalogSnapshot;
  comboProductId: string;
  comboVariantId: string | undefined;
  quantity: number;
  notes: string | null;
  compactSlots: readonly CompactPosComboSlot[];
  diningOptionId: string | null;
  markupBps: number;
}): ParsedWhatsappImportItem {
  const {
    key,
    catalog,
    comboProductId,
    comboVariantId,
    quantity,
    notes,
    compactSlots,
    diningOptionId,
    markupBps,
  } = params;
  const comboMeta = catalog.products.find((p) => p.product.id === comboProductId);
  const comboVariants = catalog.variants.filter((v) => v.productId === comboProductId);
  const comboVariant =
    comboVariants.find((v) => v.id === comboVariantId) ??
    comboVariants.find((v) => v.isDefault) ??
    comboVariants[0];

  if (!comboMeta || !comboVariant) {
    return {
      key,
      rawLabel: comboProductId,
      quantity,
      notes,
      productId: null,
      variantId: null,
      productName: 'Combo no encontrado',
      variantName: null,
      isCombo: true,
      modifierInputs: [],
      comboSlotSelections: null,
      modifierSummaryLines: [],
      recalculatedUnitPriceCents: 0,
      recalculatedLineTotalCents: 0,
      status: 'UNMATCHED',
      warnings: ['Este combo ya no existe en tu catálogo local.'],
    };
  }

  const resolvedCombo = resolveVariantConfig(
    comboVariant,
    catalog.overrides,
    catalog.storeId,
    diningOptionId
  );
  const baseUnitCents = applyChannelPriceMarkupCents(
    resolvedCombo.priceCents,
    markupBps
  );

  const catalogSlots = catalog.comboSlots
    .filter((s) => s.comboProductId === comboProductId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const compactBySlotId = new Map(compactSlots.map((s) => [s.s, s]));
  const productsById = new Map(catalog.products.map((p) => [p.product.id, p]));
  const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));

  const slotSelections: ComboSlotSelection[] = [];
  const summaryLines: string[] = [];
  const warnings: string[] = [];
  let extrasCents = 0;

  for (const slot of catalogSlots) {
    const slotOptions = catalog.comboSlotOptions
      .filter((o) => o.slotId === slot.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const defaultOpt = slotOptions.find((o) => o.isDefault) ?? slotOptions[0];
    if (!defaultOpt) continue;

    const incoming = compactBySlotId.get(slot.id);
    if (!incoming || !Array.isArray(incoming.x) || incoming.x.length === 0) {
      // Fallback to default option for slot so combo stays importable
      const defVar = variantsById.get(defaultOpt.variantId);
      const defProd = defVar ? productsById.get(defVar.productId) : null;
      slotSelections.push({
        slotId: slot.id,
        mode: slot.allowGroupIdentical ? 'GROUPED_IDENTICAL' : 'INDIVIDUAL',
        picks: slot.allowGroupIdentical
          ? [{ variantId: defaultOpt.variantId, quantity: slot.requiredQty, modifierInputs: [] }]
          : Array.from({ length: slot.requiredQty }, () => ({
              variantId: defaultOpt.variantId,
              quantity: 1,
              modifierInputs: [],
            })),
      });
      extrasCents += defaultOpt.priceDeltaCents * slot.requiredQty;
      summaryLines.push(
        `${slot.name}: ${slot.requiredQty > 1 ? `${slot.requiredQty}x ` : ''}${defProd?.product.name ?? 'Predeterminado'}`
      );
      continue;
    }

    const isGrouped = incoming.k === 'g' && slot.allowGroupIdentical;
    if (isGrouped) {
      const piece = incoming.x[0];
      const matchedOpt =
        slotOptions.find((o) => o.variantId === piece.v) ?? defaultOpt;
      const childVar = variantsById.get(matchedOpt.variantId);
      const childProd = childVar ? productsById.get(childVar.productId) : null;
      const modInfo = buildGroupModifierInputsFromIds(
        catalog,
        childVar?.productId ?? '',
        piece.m ?? []
      );
      warnings.push(...modInfo.warnings);
      extrasCents += (matchedOpt.priceDeltaCents + modInfo.deltaCents) * slot.requiredQty;
      slotSelections.push({
        slotId: slot.id,
        mode: 'GROUPED_IDENTICAL',
        picks: [
          {
            variantId: matchedOpt.variantId,
            quantity: slot.requiredQty,
            modifierInputs: modInfo.groupInputs,
          },
        ],
      });
      const vLabel = buildVariantLabel(childVar?.option1Value, childVar?.option2Value);
      const itemLabel = vLabel
        ? `${childProd?.product.name ?? 'Opción'} (${vLabel})`
        : childProd?.product.name ?? 'Opción';
      summaryLines.push(
        `${slot.name}: ${slot.requiredQty > 1 ? `${slot.requiredQty}x ` : ''}${itemLabel}${modInfo.summaryNames.length > 0 ? ` — ${modInfo.summaryNames.join(', ')}` : ''}`
      );
    } else {
      const picks: ComboSlotSelection['picks'][number][] = [];
      const pieceTexts: string[] = [];
      for (let idx = 0; idx < slot.requiredQty; idx += 1) {
        const piece = incoming.x[idx] ?? incoming.x[0];
        const matchedOpt =
          slotOptions.find((o) => o.variantId === piece.v) ?? defaultOpt;
        const childVar = variantsById.get(matchedOpt.variantId);
        const childProd = childVar ? productsById.get(childVar.productId) : null;
        const modInfo = buildGroupModifierInputsFromIds(
          catalog,
          childVar?.productId ?? '',
          piece.m ?? []
        );
        warnings.push(...modInfo.warnings);
        extrasCents += matchedOpt.priceDeltaCents + modInfo.deltaCents;
        picks.push({
          variantId: matchedOpt.variantId,
          quantity: 1,
          modifierInputs: modInfo.groupInputs,
        });
        const vLabel = buildVariantLabel(childVar?.option1Value, childVar?.option2Value);
        const itemLabel = vLabel
          ? `${childProd?.product.name ?? 'Opción'} (${vLabel})`
          : childProd?.product.name ?? 'Opción';
        pieceTexts.push(
          slot.requiredQty === 1
            ? `${itemLabel}${modInfo.summaryNames.length > 0 ? ` (${modInfo.summaryNames.join(', ')})` : ''}`
            : `#${idx + 1} ${slotOptions.length > 1 ? itemLabel : ''}${modInfo.summaryNames.length > 0 ? ` ${modInfo.summaryNames.join(', ')}` : ''}`.trim()
        );
      }
      slotSelections.push({
        slotId: slot.id,
        mode: 'INDIVIDUAL',
        picks,
      });
      summaryLines.push(`${slot.name}: ${pieceTexts.join(' · ')}`);
    }
  }

  const unitCents = baseUnitCents + extrasCents;
  const isAvailable = resolvedCombo.isAvailable;
  if (!isAvailable) {
    warnings.unshift(`"${comboMeta.product.name}" está marcado como agotado (86).`);
  }

  return {
    key,
    rawLabel: comboMeta.product.name,
    quantity,
    notes,
    productId: comboMeta.product.id,
    variantId: comboVariant.id,
    productName: comboMeta.product.name,
    variantName: buildVariantLabel(comboVariant.option1Value, comboVariant.option2Value),
    isCombo: true,
    modifierInputs: [],
    comboSlotSelections: slotSelections,
    modifierSummaryLines: summaryLines,
    recalculatedUnitPriceCents: unitCents,
    recalculatedLineTotalCents: unitCents * quantity,
    status: isAvailable ? 'READY' : 'UNAVAILABLE',
    warnings,
  };
}

function resolveSingleItemById(params: {
  key: string;
  catalog: TaqueriaCatalogSnapshot;
  productId: string;
  variantId?: string;
  quantity: number;
  modifierTokens: readonly string[];
  notes: string | null;
  diningOptionId: string | null;
  markupBps: number;
}): ParsedWhatsappImportItem {
  const {
    key,
    catalog,
    productId,
    variantId,
    quantity,
    modifierTokens,
    notes,
    diningOptionId,
    markupBps,
  } = params;
  const productMeta = catalog.products.find((p) => p.product.id === productId);
  if (!productMeta) {
    return {
      key,
      rawLabel: productId,
      quantity,
      notes,
      productId: null,
      variantId: null,
      productName: 'Producto no encontrado',
      variantName: null,
      isCombo: false,
      modifierInputs: [],
      comboSlotSelections: null,
      modifierSummaryLines: [],
      recalculatedUnitPriceCents: 0,
      recalculatedLineTotalCents: 0,
      status: 'UNMATCHED',
      warnings: [`ID "${productId}" no existe en tu catálogo local.`],
    };
  }

  const variants = catalog.variants.filter((v) => v.productId === productId);
  const variant =
    variants.find((v) => v.id === variantId) ??
    variants.find((v) => v.isDefault) ??
    variants[0];

  if (!variant) {
    return {
      key,
      rawLabel: productMeta.product.name,
      quantity,
      notes,
      productId: null,
      variantId: null,
      productName: productMeta.product.name,
      variantName: null,
      isCombo: false,
      modifierInputs: [],
      comboSlotSelections: null,
      modifierSummaryLines: [],
      recalculatedUnitPriceCents: 0,
      recalculatedLineTotalCents: 0,
      status: 'UNMATCHED',
      warnings: ['No se encontró variante válida para este producto.'],
    };
  }

  const resolved = resolveVariantConfig(
    variant,
    catalog.overrides,
    catalog.storeId,
    diningOptionId
  );
  const baseUnitCents = applyChannelPriceMarkupCents(
    resolved.priceCents,
    markupBps
  );
  const modInfo = buildGroupModifierInputsFromIds(
    catalog,
    productId,
    modifierTokens
  );

  const warnings = [...modInfo.warnings];
  const isAvailable =
    resolved.isAvailable &&
    (resolved.remainingQty === null || resolved.remainingQty >= quantity);
  if (!isAvailable) {
    warnings.unshift(`"${productMeta.product.name}" está agotado o sin stock suficiente.`);
  }

  const unitCents = baseUnitCents + modInfo.deltaCents;
  return {
    key,
    rawLabel: productMeta.product.name,
    quantity,
    notes,
    productId: productMeta.product.id,
    variantId: variant.id,
    productName: productMeta.product.name,
    variantName: buildVariantLabel(variant.option1Value, variant.option2Value),
    isCombo: false,
    modifierInputs: modInfo.groupInputs,
    comboSlotSelections: null,
    modifierSummaryLines:
      modInfo.summaryNames.length > 0 ? [modInfo.summaryNames.join(', ')] : [],
    recalculatedUnitPriceCents: unitCents,
    recalculatedLineTotalCents: unitCents * quantity,
    status: isAvailable ? 'READY' : 'UNAVAILABLE',
    warnings,
  };
}

function resolvePromoFromCompact(
  rawPromo: CompactPosPromo | undefined,
  subtotalCents: number,
  deliveryFeeCents: number,
  configuredCoupons: readonly OnlineMenuCoupon[]
): ParsedWhatsappPromo | null {
  if (!rawPromo || !rawPromo.cd) return null;
  const codeOrLabel = rawPromo.cd.trim();
  if (!codeOrLabel) return null;

  if (rawPromo.k === 'c') {
    const matched = configuredCoupons.find(
      (c) => c.active !== false && c.code.toUpperCase() === codeOrLabel.toUpperCase()
    );
    if (matched) {
      const meetsMin = !matched.minOrderCents || subtotalCents >= matched.minOrderCents;
      let estDiscount = 0;
      if (meetsMin) {
        if (matched.type === 'PERCENT') {
          estDiscount = Math.min(subtotalCents, Math.round((subtotalCents * matched.value) / 100));
        } else if (matched.type === 'FIXED_CENTS') {
          estDiscount = Math.min(subtotalCents, matched.value);
        } else if (matched.type === 'FREE_DELIVERY') {
          estDiscount = deliveryFeeCents;
        }
      }
      return {
        source: 'coupon',
        codeOrLabel: matched.code,
        label: matched.label,
        verifiedInCatalog: true,
        grantsFreeDelivery: meetsMin && matched.type === 'FREE_DELIVERY',
        estimatedDiscountCents: estDiscount,
      };
    }
    return {
      source: 'coupon',
      codeOrLabel,
      label: codeOrLabel,
      verifiedInCatalog: false,
      grantsFreeDelivery: false,
      estimatedDiscountCents: 0,
    };
  }

  // Wheel / non-catalog promos are never auto-discounted without server validation
  return {
    source: 'wheel',
    codeOrLabel,
    label: codeOrLabel,
    verifiedInCatalog: false,
    grantsFreeDelivery: false,
    estimatedDiscountCents: 0,
  };
}

function parseOptionalPesosToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, '');
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100);
}

function normalizeZoneName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(?:col\.?|colonia)\s+/i, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getActiveDeliveryZones(
  deliveryConfig?: WhatsappImportDeliveryConfig
): OnlineMenuDeliveryZone[] {
  return (deliveryConfig?.deliveryZones ?? []).filter(
    (z) => (z as OnlineMenuDeliveryZone & { isActive?: boolean }).isActive !== false
  );
}

function findMatchingDeliveryZone(
  deliveryZoneName: string | null,
  activeZones: readonly OnlineMenuDeliveryZone[]
): OnlineMenuDeliveryZone | null {
  if (!deliveryZoneName || activeZones.length === 0) return null;
  const target = normalizeZoneName(deliveryZoneName);
  if (!target) return null;
  return activeZones.find((z) => normalizeZoneName(z.name) === target) ?? null;
}

function resolveAuthoritativeDeliveryFee(params: {
  channel: WhatsappOrderChannel;
  deliveryZoneName: string | null;
  claimedDeliveryFeeCents: number | null;
  initialDeliveryFeeStatus: WhatsappDeliveryFeeStatus;
  initialDeliveryFeeCents: number;
  subtotalCents: number;
  promo: ParsedWhatsappPromo | null;
  deliveryConfig?: WhatsappImportDeliveryConfig;
}): {
  deliveryFeeCents: number;
  deliveryFeeStatus: WhatsappDeliveryFeeStatus;
  deliveryFeeSource: WhatsappDeliveryFeeSource;
  matchedDeliveryZone: OnlineMenuDeliveryZone | null;
  warnings: string[];
} {
  const {
    channel,
    deliveryZoneName,
    claimedDeliveryFeeCents,
    initialDeliveryFeeStatus,
    initialDeliveryFeeCents,
    subtotalCents,
    promo,
    deliveryConfig,
  } = params;

  if (channel !== 'delivery') {
    return {
      deliveryFeeCents: 0,
      deliveryFeeStatus: 'NONE',
      deliveryFeeSource: 'NONE',
      matchedDeliveryZone: null,
      warnings: [],
    };
  }

  const activeZones = getActiveDeliveryZones(deliveryConfig);
  const matchedDeliveryZone = findMatchingDeliveryZone(deliveryZoneName, activeZones);
  const warnings: string[] = [];

  if (promo?.grantsFreeDelivery) {
    return {
      deliveryFeeCents: 0,
      deliveryFeeStatus: 'FREE',
      deliveryFeeSource: 'PROMO_FREE',
      matchedDeliveryZone,
      warnings,
    };
  }

  if (
    deliveryConfig?.deliveryFeeMode === 'EXTERNAL_COURIER' ||
    initialDeliveryFeeStatus === 'EXTERNAL_COURIER'
  ) {
    return {
      deliveryFeeCents: 0,
      deliveryFeeStatus: 'EXTERNAL_COURIER',
      deliveryFeeSource: 'EXTERNAL_COURIER',
      matchedDeliveryZone,
      warnings,
    };
  }

  if (
    deliveryConfig?.freeDeliveryOverCents &&
    deliveryConfig.freeDeliveryOverCents > 0 &&
    subtotalCents >= deliveryConfig.freeDeliveryOverCents
  ) {
    return {
      deliveryFeeCents: 0,
      deliveryFeeStatus: 'FREE',
      deliveryFeeSource: 'FREE_THRESHOLD',
      matchedDeliveryZone,
      warnings,
    };
  }

  if (matchedDeliveryZone) {
    const authoritativeFee = matchedDeliveryZone.feeCents;
    if (
      claimedDeliveryFeeCents !== null &&
      claimedDeliveryFeeCents !== authoritativeFee
    ) {
      const claimedLabel =
        claimedDeliveryFeeCents === 0
          ? 'Gratis'
          : formatCurrencyCents(claimedDeliveryFeeCents);
      const realLabel =
        authoritativeFee === 0 ? 'Gratis' : formatCurrencyCents(authoritativeFee);
      warnings.push(
        `Envío corregido automáticamente para "${matchedDeliveryZone.name}": el mensaje indicaba ${claimedLabel}, pero la tarifa real configurada es ${realLabel}.`
      );
    }
    return {
      deliveryFeeCents: authoritativeFee,
      deliveryFeeStatus: authoritativeFee === 0 ? 'FREE' : 'FIXED',
      deliveryFeeSource: 'ZONE_CONFIG',
      matchedDeliveryZone,
      warnings,
    };
  }

  if (activeZones.length > 0) {
    if (deliveryZoneName) {
      warnings.push(
        `La colonia "${deliveryZoneName}" no coincide con tus zonas configuradas. Selecciona una zona o captura el envío manualmente.`
      );
    } else {
      warnings.push(
        'El pedido a domicilio no especifica una colonia registrada. Selecciona una zona o captura el envío manualmente.'
      );
    }
    return {
      deliveryFeeCents: 0,
      deliveryFeeStatus: 'PENDING_CONFIRM',
      deliveryFeeSource: deliveryZoneName ? 'UNRECOGNIZED_ZONE' : 'NEEDS_MANUAL',
      matchedDeliveryZone: null,
      warnings,
    };
  }

  if (deliveryConfig?.deliveryFeeMode === 'CONFIRM_AT_POS') {
    return {
      deliveryFeeCents: 0,
      deliveryFeeStatus: 'PENDING_CONFIRM',
      deliveryFeeSource: 'NEEDS_MANUAL',
      matchedDeliveryZone: null,
      warnings,
    };
  }

  const fallbackStatus: WhatsappDeliveryFeeStatus =
    initialDeliveryFeeStatus === 'NONE'
      ? initialDeliveryFeeCents > 0
        ? 'FIXED'
        : 'PENDING_CONFIRM'
      : initialDeliveryFeeStatus;

  return {
    deliveryFeeCents: initialDeliveryFeeCents,
    deliveryFeeStatus: fallbackStatus,
    deliveryFeeSource: 'MESSAGE_FALLBACK',
    matchedDeliveryZone: null,
    warnings,
  };
}

function splitTrailingParenModifiers(raw: string): {
  head: string;
  modifiers: string[];
} {
  const trimmed = raw.trim();
  if (!trimmed.endsWith(')')) {
    return { head: trimmed, modifiers: [] };
  }
  let depth = 0;
  let openIdx = -1;
  for (let i = trimmed.length - 1; i >= 0; i -= 1) {
    if (trimmed[i] === ')') depth += 1;
    else if (trimmed[i] === '(') {
      depth -= 1;
      if (depth === 0) {
        openIdx = i;
        break;
      }
    }
  }
  if (openIdx <= 0) {
    return { head: trimmed, modifiers: [] };
  }
  const inside = trimmed.slice(openIdx + 1, -1).trim();
  const head = trimmed.slice(0, openIdx).trim();
  const mods = inside
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return { head, modifiers: mods };
}

function matchSlotOptionFromText(
  rawSpec: string,
  slotOptions: readonly TaqueriaCatalogSnapshot['comboSlotOptions'][number][],
  productsById: ReadonlyMap<string, TaqueriaCatalogSnapshot['products'][number]>,
  variantsById: ReadonlyMap<string, TaqueriaCatalogSnapshot['variants'][number]>
): {
  option: TaqueriaCatalogSnapshot['comboSlotOptions'][number];
  modifiers: string[];
} {
  const defaultOpt = slotOptions.find((o) => o.isDefault) ?? slotOptions[0];
  const cleaned = rawSpec.replace(/^\d+\s*[xX×]\s*/, '').trim();

  // Build candidate labels for each option (full name + variant label + base product name)
  const candidates = slotOptions
    .map((opt) => {
      const variant = variantsById.get(opt.variantId);
      const prod = variant ? productsById.get(variant.productId) : undefined;
      const vLabel = variant
        ? buildVariantLabel(variant.option1Value, variant.option2Value)
        : null;
      const baseName = prod?.product.name ?? '';
      const fullName = vLabel ? `${baseName} (${vLabel})` : baseName;
      return {
        opt,
        names: [fullName, baseName].filter((s) => s.length > 0),
      };
    })
    .sort((a, b) => (b.names[0]?.length ?? 0) - (a.names[0]?.length ?? 0));

  const tryMatchPrefix = (
    text: string
  ): {
    option: TaqueriaCatalogSnapshot['comboSlotOptions'][number];
    rest: string;
  } | null => {
    const normText = normalizeLookupText(text);
    for (const c of candidates) {
      for (const name of c.names) {
        const normName = normalizeLookupText(name);
        if (!normName) continue;
        if (normText === normName) {
          return { option: c.opt, rest: '' };
        }
        // Check direct case-insensitive prefix first to preserve trailing parentheses
        const lowerText = text.toLowerCase();
        const lowerName = name.toLowerCase();
        if (lowerText.startsWith(lowerName)) {
          return { option: c.opt, rest: text.slice(name.length).trim() };
        }
      }
    }
    return null;
  };

  // First try matching prefix against full cleaned string (handles "Agua Fresca (Mediana 500ml) (Limón, Con azúcar)")
  const directPrefix = tryMatchPrefix(cleaned);
  if (directPrefix) {
    const rest = directPrefix.rest.trim();
    if (!rest) return { option: directPrefix.option, modifiers: [] };
    if (rest.startsWith('(') && rest.endsWith(')')) {
      return {
        option: directPrefix.option,
        modifiers: rest
          .slice(1, -1)
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
      };
    }
    return {
      option: directPrefix.option,
      modifiers: rest
        .replace(/^[,\s]+/, '')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
    };
  }

  // Next split trailing (...) as modifiers and match head
  const split = splitTrailingParenModifiers(cleaned);
  const headMatch = tryMatchPrefix(split.head);
  if (headMatch) {
    return { option: headMatch.option, modifiers: split.modifiers };
  }

  // Fallback for single-option slots where individual pieces only list modifiers (e.g. "#1 Maíz, Asada")
  if (slotOptions.length === 1) {
    const modTokens = cleaned
      .replace(/^\(|\)$/g, '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    return { option: defaultOpt, modifiers: modTokens };
  }

  return { option: defaultOpt, modifiers: split.modifiers };
}

function buildCompactComboSlotsFromTextLines(
  catalog: TaqueriaCatalogSnapshot,
  comboProductId: string,
  comboLines: readonly string[]
): CompactPosComboSlot[] {
  if (comboLines.length === 0) return [];
  const catalogSlots = catalog.comboSlots
    .filter((s) => s.comboProductId === comboProductId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (catalogSlots.length === 0) return [];

  const productsById = new Map(catalog.products.map((p) => [p.product.id, p]));
  const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));
  const result: CompactPosComboSlot[] = [];

  for (const rawLine of comboLines) {
    const colonIdx = rawLine.indexOf(':');
    if (colonIdx <= 0) continue;
    const slotLabel = rawLine.slice(0, colonIdx).trim();
    const spec = rawLine.slice(colonIdx + 1).trim();
    if (!spec) continue;

    const normLabel = normalizeLookupText(slotLabel);
    const slot =
      catalogSlots.find((s) => normalizeLookupText(s.name) === normLabel) ??
      catalogSlots.find((s) => {
        const sn = normalizeLookupText(s.name);
        return sn.includes(normLabel) || normLabel.includes(sn);
      });
    if (!slot) continue;

    const slotOptions = catalog.comboSlotOptions
      .filter((o) => o.slotId === slot.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (slotOptions.length === 0) continue;

    const isIndividual = /^#1\b/.test(spec);
    if (isIndividual) {
      const pieceTokens = spec
        .split(/\s*·\s*(?=#\d+)/)
        .map((p) => p.replace(/^#\d+\s*/, '').trim())
        .filter(Boolean);
      const pieces: CompactPosComboPiece[] = pieceTokens.map((pt) => {
        const matched = matchSlotOptionFromText(
          pt,
          slotOptions,
          productsById,
          variantsById
        );
        return {
          v: matched.option.variantId,
          m: matched.modifiers,
        };
      });
      if (pieces.length > 0) {
        result.push({ s: slot.id, k: 'i', x: pieces });
      }
    } else {
      const matched = matchSlotOptionFromText(
        spec,
        slotOptions,
        productsById,
        variantsById
      );
      result.push({
        s: slot.id,
        k: 'g',
        x: [{ v: matched.option.variantId, m: matched.modifiers }],
      });
    }
  }

  return result;
}

function parsePlainTextFallback(
  rawText: string,
  catalog: TaqueriaCatalogSnapshot,
  existingCustomers: readonly SeedCustomer[],
  existingOrders: readonly PersistedOrderRecord[],
  configuredCoupons: readonly OnlineMenuCoupon[],
  deliveryConfig?: WhatsappImportDeliveryConfig
): ParsedWhatsappOrder | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[POS:/.test(l));

  if (lines.length === 0) return null;

  let orderRef: string | null = null;
  let providedSignature: string | null = null;
  let channel: WhatsappOrderChannel = 'takeout';
  let tableName: string | null = null;
  let customerName = '';
  let customerPhone: string | null = null;
  let address: string | null = null;
  let references: string | null = null;
  let paymentMethod: WhatsappPaymentPreference | null = null;
  let cashChangeFor: string | null = null;
  let scheduledTime: string | null = null;
  let deliveryZoneName: string | null = null;
  let deliveryFeeCents = 0;
  let deliveryFeeStatus: WhatsappDeliveryFeeStatus = 'NONE';
  let claimedDeliveryFeeCents: number | null = null;
  let claimedTotalCents: number | null = null;
  let gpsUrl: string | null = null;
  let promoTextRaw: { source: 'coupon' | 'wheel'; value: string } | null = null;
  let generalNotes: string | null = null;
  const unparsedLines: string[] = [];

  interface RawParsedLine {
    qty: number;
    name: string;
    variantHint: string | null;
    claimedLineTotalCents: number | null;
    modifiers: string[];
    comboLines: string[];
    note: string | null;
  }
  const rawItems: RawParsedLine[] = [];
  let seenHeader = false;
  let inItemsSection = false;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const clean = lines[lineIdx].replace(/\*/g, '').trim();

    const refStampMatch = clean.match(
      /^Ref:\s*#([A-Z0-9_-]+)\s*[·•\-]\s*([A-Z0-9]{4,10})$/i
    );
    if (refStampMatch) {
      orderRef = orderRef ?? refStampMatch[1].toUpperCase();
      providedSignature = refStampMatch[2].toUpperCase();
      continue;
    }

    const refMatch = clean.match(/PEDIDO\s+WEB\s+#([A-Z0-9_-]+)/i);
    if (refMatch) {
      orderRef = refMatch[1].toUpperCase();
      seenHeader = true;
      continue;
    }

    // Store name line right after "*PEDIDO WEB #...*"
    if (seenHeader && lineIdx === 1 && !clean.includes(':') && !/^[•*\-]/.test(clean)) {
      continue;
    }

    if (/^Pedido:?$/i.test(clean)) {
      inItemsSection = true;
      continue;
    }

    const entregaTipoMatch = clean.match(/^(?:Tipo|Entrega):\s*(.+)$/i);
    if (entregaTipoMatch) {
      const rawVal = entregaTipoMatch[1].trim();
      const val = normalizeLookupText(rawVal);
      if (val.includes('domicilio') || val.includes('delivery')) {
        channel = 'delivery';
      } else if (val.includes('mesa')) {
        channel = 'table';
        const tbMatch = rawVal.match(/\(([^)]+)\)/);
        tableName = tbMatch ? tbMatch[1].trim() : rawVal.split('·')[0].trim();
      } else if (val.includes('llevar') || val.includes('takeout')) {
        channel = 'takeout';
      }
      const agMatch = rawVal.match(/AGENDADO\s+(.+)$/i);
      if (agMatch) {
        scheduledTime = agMatch[1].trim();
      }
      continue;
    }

    const clientMatch = clean.match(/^(?:Cliente|Nombre):\s*(.+)$/i);
    if (clientMatch) {
      customerName = clientMatch[1].trim();
      continue;
    }

    const telMatch = clean.match(/^(?:Tel|Teléfono|Telefono|Cel):\s*(.+)$/i);
    if (telMatch) {
      customerPhone = telMatch[1].trim();
      continue;
    }

    const dirMatch = clean.match(/^(?:Dir|Dirección|Direccion):\s*(.+)$/i);
    if (dirMatch) {
      channel = 'delivery';
      const rawDir = dirMatch[1].trim();
      const parenRef = rawDir.match(/^(.+?)\s*\(([^)]+)\)$/);
      if (parenRef) {
        address = parenRef[1].trim();
        references = parenRef[2].trim();
      } else {
        address = rawDir;
      }
      continue;
    }

    const pagoMatch = clean.match(/^Pago:\s*(.+)$/i);
    if (pagoMatch) {
      paymentMethod = normalizePaymentPreference(pagoMatch[1]);
      const changeMatch = pagoMatch[1].match(/Paga\s+con\s+([^)]+)/i);
      if (changeMatch) {
        cashChangeFor = changeMatch[1].trim();
      }
      continue;
    }

    const colMatch = clean.match(/^Colonia:\s*([^(]+)(?:\(([^)]+)\))?/i);
    if (colMatch) {
      deliveryZoneName = colMatch[1].trim();
      const colParen = (colMatch[2] ?? '').trim();
      if (/gratis/i.test(colParen)) {
        deliveryFeeStatus = 'FREE';
        deliveryFeeCents = 0;
        claimedDeliveryFeeCents = 0;
      } else if (/\$[\d,.]+/.test(colParen)) {
        const parsedColFee = parseOptionalPesosToCents(colParen);
        deliveryFeeCents = parsedColFee ?? 0;
        claimedDeliveryFeeCents = parsedColFee;
        deliveryFeeStatus = deliveryFeeCents > 0 ? 'FIXED' : 'FREE';
      }
      continue;
    }

    const gpsMatch = clean.match(/^(?:Ubicaci[oó]n|Mapa):\s*(https?:\/\/\S+)$/i);
    if (gpsMatch) {
      gpsUrl = gpsMatch[1].trim();
      continue;
    }

    const envioLineMatch = clean.match(/^Env[ií]o(?:\s*\(([^)]+)\))?:\s*(.+)$/i);
    if (envioLineMatch) {
      if (envioLineMatch[1] && !deliveryZoneName) {
        deliveryZoneName = envioLineMatch[1].trim();
      }
      const val = envioLineMatch[2].trim();
      if (/repartidor|externo/i.test(val)) {
        deliveryFeeStatus = 'EXTERNAL_COURIER';
        deliveryFeeCents = 0;
      } else if (/confirmar|pendiente/i.test(val)) {
        deliveryFeeStatus = 'PENDING_CONFIRM';
        deliveryFeeCents = 0;
      } else if (/gratis/i.test(val)) {
        deliveryFeeStatus = 'FREE';
        deliveryFeeCents = 0;
        claimedDeliveryFeeCents = 0;
      } else if (/\$[\d,.]+/.test(val)) {
        const parsedEnvioFee = parseOptionalPesosToCents(val);
        deliveryFeeCents = parsedEnvioFee ?? 0;
        claimedDeliveryFeeCents = parsedEnvioFee;
        deliveryFeeStatus = deliveryFeeCents > 0 ? 'FIXED' : 'FREE';
      }
      continue;
    }

    const promoLineMatch = clean.match(/^(Cup[oó]n|Promo|Premio ruleta):\s*([^(]+)/i);
    if (promoLineMatch) {
      promoTextRaw = {
        source: promoLineMatch[1].toLowerCase().includes('ruleta') ? 'wheel' : 'coupon',
        value: promoLineMatch[2].trim(),
      };
      continue;
    }

    if (/^C[oó]digo de sistema/i.test(clean)) continue;

    const notesMatch = clean.match(/^Notas(?:\s+generales)?:\s*(.+)$/i);
    if (notesMatch) {
      generalNotes = notesMatch[1].trim();
      continue;
    }

    const claimedTotalMatch = clean.match(
      /^Total(?:\s+(?:estimado|a\s+pagar))?:\s*(\$[\d,.]+)/i
    );
    if (claimedTotalMatch) {
      claimedTotalCents = parseOptionalPesosToCents(claimedTotalMatch[1]);
    }

    const totalLinePago = clean.match(/Total.*\|\s*Pago:\s*(.+)$/i);
    if (totalLinePago) {
      paymentMethod = normalizePaymentPreference(totalLinePago[1]);
      continue;
    }

    if (/^(?:Total|---)/i.test(clean)) continue;

    // Sub-lines belonging to the previous item
    if (rawItems.length > 0) {
      const itemNoteMatch = clean.match(/^Nota:\s*(.+)$/i);
      if (itemNoteMatch) {
        rawItems[rawItems.length - 1].note = itemNoteMatch[1].trim();
        continue;
      }
      const comboSlotLineMatch = clean.match(/^·\s*(.+:.+)$/);
      if (comboSlotLineMatch) {
        rawItems[rawItems.length - 1].comboLines.push(comboSlotLineMatch[1].trim());
        continue;
      }
      const modMatch = clean.match(/^[+\-·]\s*(.+)$/);
      if (modMatch && !/^\d+\s*[xX×]/.test(modMatch[1])) {
        const parts = modMatch[1]
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        rawItems[rawItems.length - 1].modifiers.push(...parts);
        continue;
      }
    }

    // Main item line: "• 2x Taco al Carbón (Asada) — $60.00" or "3x Taco ($105)"
    const itemMatch = clean.match(
      /^[•*\-]?\s*(\d+)\s*[xX×]\s*(.+?)(?:\s*(?:—|-|\()\s*(\$[\d,.]+)\)?)?$/
    );
    if (itemMatch) {
      const qty = Math.max(1, Number.parseInt(itemMatch[1], 10) || 1);
      let namePart = itemMatch[2].trim();
      const claimedLineTotalCents = itemMatch[3]
        ? parseOptionalPesosToCents(itemMatch[3])
        : null;
      let variantHint: string | null = null;
      const parenMatch = namePart.match(/^(.+?)\s*\(([^)]+)\)$/);
      if (parenMatch && !/^\$?[\d,.]+$/.test(parenMatch[2].trim())) {
        namePart = parenMatch[1].trim();
        variantHint = parenMatch[2].trim();
      }
      rawItems.push({
        qty,
        name: namePart,
        variantHint,
        claimedLineTotalCents,
        modifiers: [],
        comboLines: [],
        note: null,
      });
      continue;
    }

    // Anything else inside or after the header that didn't match known format
    if (inItemsSection || rawItems.length > 0 || !/^Hola/i.test(clean)) {
      unparsedLines.push(clean);
    }
  }

  if (rawItems.length === 0) return null;

  const dining = resolveDiningOptionForChannel(catalog, channel);
  const items: ParsedWhatsappImportItem[] = rawItems.map((raw, idx) => {
    const targetNorm = normalizeLookupText(raw.name);
    const matchedMeta =
      catalog.products.find(
        (p) => normalizeLookupText(p.product.name) === targetNorm
      ) ??
      catalog.products.find((p) => {
        const pNorm = normalizeLookupText(p.product.name);
        return pNorm.includes(targetNorm) || targetNorm.includes(pNorm);
      }) ??
      null;

    if (!matchedMeta) {
      return {
        key: `fallback-${idx}`,
        rawLabel: raw.name,
        quantity: raw.qty,
        notes: raw.note,
        productId: null,
        variantId: null,
        productName: raw.name,
        variantName: raw.variantHint,
        isCombo: false,
        modifierInputs: [],
        comboSlotSelections: null,
        modifierSummaryLines:
          raw.comboLines.length > 0
            ? raw.comboLines
            : raw.modifiers.length > 0
              ? [raw.modifiers.join(', ')]
              : [],
        claimedLineTotalCents: raw.claimedLineTotalCents,
        recalculatedUnitPriceCents: 0,
        recalculatedLineTotalCents: 0,
        status: 'UNMATCHED',
        warnings: [`No encontramos "${raw.name}" en el catálogo local.`],
      };
    }

    const variants = catalog.variants.filter(
      (v) => v.productId === matchedMeta.product.id
    );
    const matchedVariant =
      (raw.variantHint
        ? variants.find((v) => {
            const vNorm = normalizeLookupText(
              buildVariantLabel(v.option1Value, v.option2Value) ?? ''
            );
            return vNorm && vNorm === normalizeLookupText(raw.variantHint!);
          })
        : null) ??
      variants.find((v) => v.isDefault) ??
      variants[0];

    if (matchedMeta.product.productType === 'COMBO') {
      const parsedCompactSlots = buildCompactComboSlotsFromTextLines(
        catalog,
        matchedMeta.product.id,
        raw.comboLines
      );
      return {
        ...resolveComboItemFromCompact({
          key: `fallback-${idx}`,
          catalog,
          comboProductId: matchedMeta.product.id,
          comboVariantId: matchedVariant?.id,
          quantity: raw.qty,
          notes: raw.note,
          compactSlots: parsedCompactSlots,
          diningOptionId: dining.id,
          markupBps: dining.markupBps,
        }),
        claimedLineTotalCents: raw.claimedLineTotalCents,
      };
    }

    return {
      ...resolveSingleItemById({
        key: `fallback-${idx}`,
        catalog,
        productId: matchedMeta.product.id,
        variantId: matchedVariant?.id,
        quantity: raw.qty,
        modifierTokens: raw.modifiers,
        notes: raw.note,
        diningOptionId: dining.id,
        markupBps: dining.markupBps,
      }),
      claimedLineTotalCents: raw.claimedLineTotalCents,
    };
  });

  const matchedTable =
    channel === 'table' && tableName
      ? catalog.tables.find(
          (t) =>
            normalizeLookupText(t.name) === normalizeLookupText(tableName!) ||
            normalizeLookupText(t.name).endsWith(normalizeLookupText(tableName!))
        ) ?? null
      : null;

  // Verify integrity signature
  let integrity: WhatsappOrderIntegrity = 'UNVERIFIED';
  const warnings: string[] = [];
  if (providedSignature) {
    const expectedSig = computeWhatsappOrderSignature(rawText);
    if (expectedSig === providedSignature) {
      integrity = 'VERIFIED';
    } else {
      integrity = 'MODIFIED';
      warnings.push(
        '⚠️ Revísalo: el cliente modificó el mensaje después de generarlo en el menú web.'
      );
    }
  } else {
    integrity = 'UNVERIFIED';
    warnings.push(
      '⚠️ Revísalo: este mensaje no tiene el formato verificado del menú web.'
    );
  }

  if (unparsedLines.length > 0) {
    warnings.push(
      `⚠️ Hay ${unparsedLines.length} línea(s) fuera de formato que debes revisar manualmente: "${unparsedLines[0]}"`
    );
  }

  const unmatchedCount = items.filter((i) => i.status === 'UNMATCHED').length;
  if (unmatchedCount > 0) {
    warnings.push(
      `${unmatchedCount} artículo(s) no se encontraron en tu catálogo local.`
    );
  }

  const duplicate = findDuplicateOrderRef(orderRef, existingOrders);
  if (duplicate) {
    warnings.unshift(
      `Posible duplicado: el folio #${orderRef} ya aparece en el ticket #${duplicate} hoy.`
    );
  }

  const subtotalCents = items
    .filter((i) => i.status === 'READY')
    .reduce((sum, i) => sum + i.recalculatedLineTotalCents, 0);

  const resolvedFallbackPromo = promoTextRaw
    ? resolvePromoFromCompact(
        { k: promoTextRaw.source === 'wheel' ? 'w' : 'c', cd: promoTextRaw.value },
        subtotalCents,
        deliveryFeeCents,
        configuredCoupons
      )
    : null;

  if (resolvedFallbackPromo && !resolvedFallbackPromo.verifiedInCatalog) {
    warnings.push(
      `⚠️ Promoción "${resolvedFallbackPromo.codeOrLabel}" no está activa en tu catálogo local — no se aplicó descuento automático.`
    );
  }

  const authoritativeDelivery = resolveAuthoritativeDeliveryFee({
    channel,
    deliveryZoneName,
    claimedDeliveryFeeCents,
    initialDeliveryFeeStatus: deliveryFeeStatus,
    initialDeliveryFeeCents: deliveryFeeCents,
    subtotalCents,
    promo: resolvedFallbackPromo,
    deliveryConfig,
  });
  warnings.push(...authoritativeDelivery.warnings);

  return {
    mode: integrity === 'VERIFIED' ? 'PAYLOAD' : 'TEXT_FALLBACK',
    integrity,
    orderRef,
    channel,
    diningOptionId: dining.id,
    diningOptionName: dining.name,
    tableName,
    matchedTableId: matchedTable?.id ?? null,
    paymentMethod,
    cashChangeFor,
    scheduledTime,
    deliveryZoneName,
    matchedDeliveryZone: authoritativeDelivery.matchedDeliveryZone,
    deliveryFeeCents: authoritativeDelivery.deliveryFeeCents,
    deliveryFeeStatus: authoritativeDelivery.deliveryFeeStatus,
    deliveryFeeSource: authoritativeDelivery.deliveryFeeSource,
    claimedDeliveryFeeCents,
    claimedTotalCents,
    gpsUrl,
    promo: resolvedFallbackPromo,
    generalNotes,
    customer: resolveCustomerMatch(
      { name: customerName, phone: customerPhone, address, references },
      existingCustomers
    ),
    items,
    unparsedLines,
    recalculatedSubtotalCents: subtotalCents,
    duplicateOrderDisplayNumber: duplicate,
    warnings,
  };
}

/**
 * Parses a copied WhatsApp order message using a two-layer strategy:
 * 1) Primary: `[POS:<base64url>]` compact payload with exact product/variant/modifier/combo IDs.
 * 2) Fallback: Plain-text regex parser if the customer edited or stripped the `[POS:...]` block.
 *
 * Security invariant: Prices are NEVER trusted from the message; every total is
 * recalculated from the local SQLite `catalog`.
 */
export function parseWhatsappOrderMessage(
  rawText: string,
  catalog: TaqueriaCatalogSnapshot,
  existingCustomers: readonly SeedCustomer[] = [],
  existingOrders: readonly PersistedOrderRecord[] = [],
  configuredCoupons: readonly OnlineMenuCoupon[] = [],
  deliveryConfig?: WhatsappImportDeliveryConfig
): ParsedWhatsappOrder | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const payloadMatch = trimmed.match(/\[POS:([A-Za-z0-9+/_=-]+)\]/);
  if (payloadMatch) {
    try {
      const jsonStr = decodeBase64UrlUtf8(payloadMatch[1]);
      const parsed = JSON.parse(jsonStr) as Partial<CompactPosPayloadV1>;
      if (parsed && parsed.v === 1 && Array.isArray(parsed.i) && parsed.i.length > 0) {
        const orderRef = (parsed.r ?? parsed.ref ?? '').trim().toUpperCase() || null;
        const channel: WhatsappOrderChannel =
          parsed.o === 'delivery' || parsed.o === 'table' || parsed.o === 'takeout'
            ? parsed.o
            : parsed.c?.d
              ? 'delivery'
              : 'takeout';
        const dining = resolveDiningOptionForChannel(catalog, channel);
        const tableName = parsed.tb?.trim() || null;
        const matchedTable =
          channel === 'table' && tableName
            ? catalog.tables.find(
                (t) =>
                  normalizeLookupText(t.name) === normalizeLookupText(tableName) ||
                  normalizeLookupText(t.name).endsWith(normalizeLookupText(tableName))
              ) ?? null
            : null;

        const items: ParsedWhatsappImportItem[] = parsed.i.map((entry, idx) => {
          const productId = (entry.p ?? entry.id ?? '').trim();
          const quantity = Math.max(1, Math.min(99, Math.trunc(Number(entry.q) || 1)));
          const note = entry.n?.trim() || null;
          const productMeta = catalog.products.find((p) => p.product.id === productId);

          if (
            productMeta &&
            productMeta.product.productType === 'COMBO' &&
            Array.isArray(entry.c) &&
            entry.c.length > 0
          ) {
            return resolveComboItemFromCompact({
              key: `payload-${idx}`,
              catalog,
              comboProductId: productId,
              comboVariantId: entry.v,
              quantity,
              notes: note,
              compactSlots: entry.c,
              diningOptionId: dining.id,
              markupBps: dining.markupBps,
            });
          }

          return resolveSingleItemById({
            key: `payload-${idx}`,
            catalog,
            productId,
            variantId: entry.v,
            quantity,
            modifierTokens: Array.isArray(entry.m) ? entry.m : [],
            notes: note,
            diningOptionId: dining.id,
            markupBps: dining.markupBps,
          });
        });

        const warnings: string[] = [];
        const duplicate = findDuplicateOrderRef(orderRef, existingOrders);
        if (duplicate) {
          warnings.push(
            `Posible duplicado: el folio #${orderRef} ya fue importado en el ticket #${duplicate} hoy.`
          );
        }

        const unmatchedCount = items.filter((i) => i.status === 'UNMATCHED').length;
        if (unmatchedCount > 0) {
          warnings.push(
            `${unmatchedCount} artículo(s) no se encontraron en el catálogo actual.`
          );
        }

        const subtotalCents = items
          .filter((i) => i.status === 'READY')
          .reduce((sum, i) => sum + i.recalculatedLineTotalCents, 0);
        const claimedDeliveryFeeCents =
          typeof parsed.df === 'number' && Number.isFinite(parsed.df) && parsed.df >= 0
            ? Math.round(parsed.df)
            : null;
        const initialDeliveryFeeCents = claimedDeliveryFeeCents ?? 0;
        const deliveryZoneName = parsed.z?.trim() || null;
        const initialDeliveryFeeStatus: WhatsappDeliveryFeeStatus =
          channel !== 'delivery'
            ? 'NONE'
            : initialDeliveryFeeCents > 0
              ? 'FIXED'
              : deliveryZoneName
                ? 'FREE'
                : 'PENDING_CONFIRM';
        const resolvedPromo = resolvePromoFromCompact(
          parsed.pr,
          subtotalCents,
          initialDeliveryFeeCents,
          configuredCoupons
        );
        const authoritativeDelivery = resolveAuthoritativeDeliveryFee({
          channel,
          deliveryZoneName,
          claimedDeliveryFeeCents,
          initialDeliveryFeeStatus,
          initialDeliveryFeeCents,
          subtotalCents,
          promo: resolvedPromo,
          deliveryConfig,
        });
        warnings.push(...authoritativeDelivery.warnings);

        const textClaimedTotalMatch = trimmed.match(
          /\*?Total(?:\s+(?:estimado|a\s+pagar))?:\*?\s*(\$[\d,.]+)/i
        );
        const claimedTotalCents = textClaimedTotalMatch
          ? parseOptionalPesosToCents(textClaimedTotalMatch[1])
          : null;

        return {
          mode: 'PAYLOAD',
          integrity: 'LEGACY_PAYLOAD',
          orderRef,
          channel,
          diningOptionId: dining.id,
          diningOptionName: dining.name,
          tableName,
          matchedTableId: matchedTable?.id ?? null,
          paymentMethod: normalizePaymentPreference(parsed.p),
          cashChangeFor: parsed.ch?.trim() || null,
          scheduledTime: parsed.sch?.trim() || null,
          deliveryZoneName,
          matchedDeliveryZone: authoritativeDelivery.matchedDeliveryZone,
          deliveryFeeCents: authoritativeDelivery.deliveryFeeCents,
          deliveryFeeStatus: authoritativeDelivery.deliveryFeeStatus,
          deliveryFeeSource: authoritativeDelivery.deliveryFeeSource,
          claimedDeliveryFeeCents,
          claimedTotalCents,
          gpsUrl:
            typeof parsed.gps === 'string' && /^https?:\/\/\S+$/i.test(parsed.gps.trim())
              ? parsed.gps.trim()
              : null,
          promo: resolvedPromo,
          generalNotes: parsed.nt?.trim() || null,
          customer: resolveCustomerMatch(
            {
              name: parsed.c?.n,
              phone: parsed.c?.t,
              address: parsed.c?.d,
              references: parsed.c?.ref ?? parsed.c?.r,
            },
            existingCustomers
          ),
          items,
          unparsedLines: [],
          recalculatedSubtotalCents: subtotalCents,
          duplicateOrderDisplayNumber: duplicate,
          warnings,
        };
      }
    } catch {
      // Malformed [POS:...] block — fall through to plain-text fallback
    }
  }

  return parsePlainTextFallback(
    trimmed,
    catalog,
    existingCustomers,
    existingOrders,
    configuredCoupons,
    deliveryConfig
  );
}

export interface WhatsappImportAuditItem {
  productName: string;
  variantName?: string | null;
  quantity: number;
  status: 'READY' | 'UNAVAILABLE' | 'UNMATCHED';
  selected: boolean;
  claimedLineTotalCents?: number | null;
  effectiveTotalCents: number;
}

export interface BuildWhatsappImportAuditParams {
  parsed: ParsedWhatsappOrder;
  items: readonly WhatsappImportAuditItem[];
  effectiveDeliveryFeeCents: number;
  isExternalCourier?: boolean;
  verifiedCouponDiscountCents?: number;
  finalTotalCents: number;
}

export interface WhatsappImportAuditResult {
  allGood: boolean;
  hasPriceOrTotalDiff: boolean;
  diffs: string[];
  claimedTotalCents: number | null;
  finalTotalCents: number;
  totalDeltaCents: number | null;
}

export function buildWhatsappImportAudit(
  params: BuildWhatsappImportAuditParams
): WhatsappImportAuditResult {
  const {
    parsed,
    items,
    effectiveDeliveryFeeCents,
    isExternalCourier = false,
    finalTotalCents,
  } = params;

  const diffs: string[] = [];
  let hasPriceOrTotalDiff = false;

  for (const item of items) {
    const label = `${item.productName}${item.variantName ? ` (${item.variantName})` : ''}`;
    if (item.status === 'UNAVAILABLE') {
      diffs.push(`"${label}" está agotado y no se incluirá.`);
      continue;
    }
    if (item.status === 'UNMATCHED') {
      diffs.push(`"${label}" no se encontró en el catálogo actual.`);
      continue;
    }
    if (!item.selected) {
      diffs.push(`"${label}" fue excluido del pedido.`);
      continue;
    }
    if (
      item.claimedLineTotalCents !== undefined &&
      item.claimedLineTotalCents !== null &&
      item.claimedLineTotalCents !== item.effectiveTotalCents
    ) {
      hasPriceOrTotalDiff = true;
      diffs.push(
        `${item.quantity}x ${label}: cliente indicó ${formatCurrencyCents(item.claimedLineTotalCents)} → Real ${formatCurrencyCents(item.effectiveTotalCents)}`
      );
    }
  }

  if (parsed.channel === 'delivery' && !isExternalCourier) {
    const zoneLabel = parsed.deliveryZoneName ? ` (${parsed.deliveryZoneName})` : '';
    if (
      parsed.claimedDeliveryFeeCents !== null &&
      parsed.claimedDeliveryFeeCents !== effectiveDeliveryFeeCents
    ) {
      hasPriceOrTotalDiff = true;
      const claimedLabel =
        parsed.claimedDeliveryFeeCents === 0
          ? 'Gratis'
          : formatCurrencyCents(parsed.claimedDeliveryFeeCents);
      const realLabel =
        effectiveDeliveryFeeCents === 0
          ? 'Gratis'
          : formatCurrencyCents(effectiveDeliveryFeeCents);
      diffs.push(`Envío${zoneLabel}: cliente indicó ${claimedLabel} → tarifa real ${realLabel}`);
    } else if (
      parsed.claimedDeliveryFeeCents === null &&
      effectiveDeliveryFeeCents > 0
    ) {
      hasPriceOrTotalDiff = true;
      diffs.push(
        `Envío${zoneLabel} asignado: ${formatCurrencyCents(effectiveDeliveryFeeCents)}`
      );
    }
  }

  if (parsed.promo && !parsed.promo.verifiedInCatalog) {
    diffs.push(
      `Promoción "${parsed.promo.codeOrLabel}" no está activa en el catálogo y no se aplicó.`
    );
  }

  const claimedTotalCents = parsed.claimedTotalCents;
  const totalDeltaCents =
    claimedTotalCents !== null ? finalTotalCents - claimedTotalCents : null;

  if (claimedTotalCents !== null && totalDeltaCents !== 0) {
    hasPriceOrTotalDiff = true;
    diffs.push(
      `Total: cliente indicó ${formatCurrencyCents(claimedTotalCents)} → total real ${formatCurrencyCents(finalTotalCents)}`
    );
  }

  return {
    allGood: diffs.length === 0 && !hasPriceOrTotalDiff,
    hasPriceOrTotalDiff,
    diffs,
    claimedTotalCents,
    finalTotalCents,
    totalDeltaCents,
  };
}

export interface BuildWhatsappCorrectionReplyParams {
  storeName?: string | null;
  customerName?: string | null;
  orderRef?: string | null;
  diffs: readonly string[];
  subtotalCents: number;
  deliveryFeeCents: number;
  deliveryZoneName?: string | null;
  isDeliveryOrder?: boolean;
  isExternalCourier?: boolean;
  couponLabel?: string | null;
  discountCents?: number;
  finalTotalCents: number;
}

export function buildWhatsappCorrectionReplyMessage(
  params: BuildWhatsappCorrectionReplyParams
): string {
  const {
    storeName,
    customerName,
    orderRef,
    diffs,
    subtotalCents,
    deliveryFeeCents,
    deliveryZoneName,
    isDeliveryOrder = false,
    isExternalCourier = false,
    couponLabel,
    discountCents = 0,
    finalTotalCents,
  } = params;

  const cleanName = customerName?.trim() || '';
  const cleanStore = storeName?.trim() || '';
  const refPart = orderRef?.trim() ? ` #${orderRef.trim()}` : '';
  const storePart = cleanStore ? ` en ${cleanStore}` : '';

  const lines: string[] = [
    `Hola${cleanName ? ` ${cleanName}` : ''}, recibimos tu pedido${refPart}${storePart}.`,
  ];

  if (diffs.length > 0) {
    lines.push('');
    lines.push('Revisamos tu pedido y hay algunos ajustes antes de prepararlo:');
    for (const diff of diffs) {
      lines.push(`• ${diff}`);
    }
  }

  lines.push('');
  lines.push('*Resumen actualizado:*');
  lines.push(`• Subtotal: ${formatCurrencyCents(subtotalCents)}`);

  if (isDeliveryOrder) {
    const zoneText = deliveryZoneName?.trim() ? ` (${deliveryZoneName.trim()})` : '';
    const feeText = isExternalCourier
      ? 'Lo cobra el repartidor'
      : deliveryFeeCents === 0
        ? 'Gratis'
        : formatCurrencyCents(deliveryFeeCents);
    lines.push(`• Envío${zoneText}: ${feeText}`);
  }

  if (discountCents > 0) {
    lines.push(
      `• ${couponLabel?.trim() || 'Cupón'}: -${formatCurrencyCents(discountCents)}`
    );
  }

  lines.push(`*Total actualizado: ${formatCurrencyCents(finalTotalCents)}*`);
  lines.push('');
  lines.push('¿Nos confirmas si deseas continuar con el pedido?');

  return lines.join('\n');
}

export function buildWhatsappReplyUrl(
  phoneRaw: string | null | undefined,
  message: string
): string {
  const digits = sanitizeWhatsappPhone(phoneRaw ?? '');
  const encoded = encodeURIComponent(message);
  if (digits.length >= 7) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
