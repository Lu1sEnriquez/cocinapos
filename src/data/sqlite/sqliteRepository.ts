import * as SQLite from 'expo-sqlite';
import { formatOfflineDisplayNumber } from '@/domain/kitchen/kds';
import type {
  KitchenBatchDraft,
  KitchenEvent,
  OrderItemDraft,
  OrderItemModifierDraft,
} from '@/domain/types';
import type {
  PersistedOrderRecord,
  PersistedPaymentInput,
  PosRepository,
} from '../repository';
import { buildTaqueriaSeedData, type TaqueriaCatalogSnapshot } from '../seed/taqueriaSeed';
import {
  SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS,
  SQLITE_SYNCED_SCHEMA_STATEMENTS,
} from './schema';

const DB_NAME = 'cocina_pos_v3.db';

export class SqlitePosRepository implements PosRepository {
  private db: SQLite.SQLiteDatabase | null = null;
  private initialized = false;

  private async getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!this.db) {
      this.db = await SQLite.openDatabaseAsync(DB_NAME);
    }
    return this.db;
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    const db = await this.getDb();
    // Allow dynamic user-created catalog/table entries stored in local_device_config
    // without blocking offline order writes on strict foreign-key checks.
    await db.execAsync('PRAGMA foreign_keys = OFF;');
    for (const stmt of SQLITE_SYNCED_SCHEMA_STATEMENTS) {
      await db.execAsync(stmt);
    }
    for (const stmt of SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS) {
      await db.execAsync(stmt);
    }
    await this.seedIfEmpty(db);
    this.initialized = true;
  }

  private async seedIfEmpty(db: SQLite.SQLiteDatabase): Promise<void> {
    const existing = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM organizations WHERE deleted_at IS NULL'
    );
    if (existing && existing.count > 0) {
      return;
    }

    const seed = buildTaqueriaSeedData();
    const now = new Date().toISOString();

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'INSERT INTO organizations (id, name, default_currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        seed.organizationId,
        seed.organizationName,
        'MXN',
        now,
        now
      );

      await db.runAsync(
        'INSERT INTO stores (id, organization_id, name, settings_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        seed.storeId,
        seed.organizationId,
        seed.storeName,
        JSON.stringify({ kdsMode: 'ONE_TAP', slaWarnMin: 8, slaDangerMin: 15 }),
        now,
        now
      );

      await db.runAsync(
        'INSERT INTO devices (id, store_id, name, device_code, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        seed.deviceId,
        seed.storeId,
        'Tablet Caja 1',
        seed.deviceCode,
        now,
        now
      );

      await db.runAsync(
        'INSERT INTO users (id, organization_id, name, pin_hash, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        seed.defaultUserId,
        seed.organizationId,
        seed.defaultUserName,
        'pin-1234',
        now,
        now
      );

      await db.runAsync(
        'INSERT INTO user_store_memberships (id, user_id, store_id, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        '11000000-0000-4000-8000-000000000001',
        seed.defaultUserId,
        seed.storeId,
        'OWNER',
        now,
        now
      );

      for (const st of seed.stations) {
        await db.runAsync(
          'INSERT INTO stations (id, store_id, name, color, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
          st.id,
          st.storeId,
          st.name,
          st.color,
          st.sortOrder,
          now,
          now
        );
      }

      for (const tbl of seed.tables) {
        await db.runAsync(
          'INSERT INTO dining_tables (id, store_id, zone, name, capacity, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
          tbl.id,
          tbl.storeId,
          tbl.zone,
          tbl.name,
          tbl.capacity,
          tbl.sortOrder,
          now,
          now
        );
      }

      for (const cat of seed.categories) {
        await db.runAsync(
          'INSERT INTO categories (id, organization_id, name, color, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
          cat.id,
          cat.organizationId,
          cat.name,
          cat.color,
          cat.sortOrder,
          now,
          now
        );
      }

      for (const opt of seed.diningOptions) {
        await db.runAsync(
          'INSERT INTO dining_options (id, store_id, name, code, is_default, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
          opt.id,
          opt.storeId,
          opt.name,
          opt.code,
          opt.isDefault ? 1 : 0,
          opt.sortOrder,
          now,
          now
        );
      }

      for (const pm of seed.paymentMethods) {
        await db.runAsync(
          'INSERT INTO payment_methods (id, store_id, name, method_type, opens_cash_drawer, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
          pm.id,
          pm.storeId,
          pm.name,
          pm.methodType,
          pm.opensCashDrawer ? 1 : 0,
          pm.sortOrder,
          now,
          now
        );
      }

      for (const meta of seed.products) {
        const p = meta.product;
        await db.runAsync(
          `INSERT INTO products (id, organization_id, category_id, name, product_type, prep_minutes, sell_standalone, tile_form, tile_color, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          p.id,
          p.organizationId,
          p.categoryId,
          p.name,
          p.productType,
          p.prepMinutes,
          p.sellStandalone ? 1 : 0,
          meta.tileForm,
          meta.tileColor,
          now,
          now
        );
      }

      for (const v of seed.variants) {
        await db.runAsync(
          `INSERT INTO product_variants (id, product_id, sku, option1_value, option2_value, pricing_type, default_price_cents, cost_cents, is_default, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          v.id,
          v.productId,
          v.sku,
          v.option1Value,
          v.option2Value,
          v.pricingType,
          v.defaultPriceCents,
          v.costCents,
          v.isDefault ? 1 : 0,
          now,
          now
        );
      }

      for (const ov of seed.overrides) {
        await db.runAsync(
          `INSERT INTO variant_store_overrides (id, variant_id, store_id, dining_option_id, station_id, price_cents, is_available, remaining_qty, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ov.id,
          ov.variantId,
          ov.storeId,
          ov.diningOptionId,
          ov.stationId,
          ov.priceCents,
          ov.isAvailable ? 1 : 0,
          ov.remainingQty,
          now,
          now
        );
      }

      for (const grp of seed.modifierGroups) {
        await db.runAsync(
          `INSERT INTO modifier_groups (id, organization_id, name, min_select, max_select, is_required, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          grp.id,
          grp.organizationId,
          grp.name,
          grp.minSelect,
          grp.maxSelect,
          grp.isRequired ? 1 : 0,
          grp.sortOrder,
          now,
          now
        );
      }

      for (const m of seed.modifiers) {
        await db.runAsync(
          `INSERT INTO modifiers (id, group_id, name, price_delta_cents, cost_delta_cents, is_allergy, is_default, is_available, triggers_group_id, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          m.id,
          m.groupId,
          m.name,
          m.priceDeltaCents,
          m.costDeltaCents,
          m.isAllergy ? 1 : 0,
          m.isDefault ? 1 : 0,
          m.isAvailable ? 1 : 0,
          m.triggersGroupId,
          m.sortOrder,
          now,
          now
        );
      }

      for (const link of seed.productModifierGroups) {
        await db.runAsync(
          `INSERT INTO product_modifier_groups (id, product_id, modifier_group_id, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          link.id,
          link.productId,
          link.modifierGroupId,
          link.sortOrder,
          now,
          now
        );
      }

      for (const slot of seed.comboSlots) {
        await db.runAsync(
          `INSERT INTO combo_slots (id, combo_product_id, name, required_qty, allow_group_identical, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          slot.id,
          slot.comboProductId,
          slot.name,
          slot.requiredQty,
          slot.allowGroupIdentical ? 1 : 0,
          slot.sortOrder,
          now,
          now
        );
      }

      for (const opt of seed.comboSlotOptions) {
        await db.runAsync(
          `INSERT INTO combo_slot_options (id, slot_id, variant_id, price_delta_cents, is_default, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          opt.id,
          opt.slotId,
          opt.variantId,
          opt.priceDeltaCents,
          opt.isDefault ? 1 : 0,
          opt.sortOrder,
          now,
          now
        );
      }

      for (const cust of seed.customers) {
        await db.runAsync(
          `INSERT INTO customers (id, organization_id, name, phone, default_address, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          cust.id,
          cust.organizationId,
          cust.name,
          cust.phone,
          cust.defaultAddress,
          cust.notes,
          now,
          now
        );
      }
    });
  }

  async loadCatalog(): Promise<TaqueriaCatalogSnapshot> {
    await this.initialize();
    const db = await this.getDb();
    const base = buildTaqueriaSeedData();

    const overrideRows = await db.getAllAsync<{
      id: string;
      variant_id: string;
      store_id: string;
      dining_option_id: string | null;
      station_id: string | null;
      price_cents: number | null;
      is_available: number;
      remaining_qty: number | null;
    }>('SELECT * FROM variant_store_overrides WHERE deleted_at IS NULL');

    return {
      ...base,
      overrides: overrideRows.map((row) => ({
        id: row.id,
        variantId: row.variant_id,
        storeId: row.store_id,
        diningOptionId: row.dining_option_id,
        stationId: row.station_id,
        priceCents: row.price_cents,
        isAvailable: row.is_available === 1,
        remainingQty: row.remaining_qty,
      })),
    };
  }

  async loadOrders(): Promise<PersistedOrderRecord[]> {
    await this.initialize();
    const db = await this.getDb();

    const orderRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      device_id: string | null;
      business_date: string;
      display_number: string;
      source: 'POS' | 'WAITER' | 'WEB_WHATSAPP';
      approval_status: 'APPROVED' | 'PENDING_REVIEW' | 'REJECTED';
      status: 'OPEN' | 'PAID' | 'VOIDED' | 'MERGED';
      dining_option_id: string | null;
      table_id: string | null;
      customer_id: string | null;
      customer_name: string | null;
      customer_phone_snapshot: string | null;
      order_name: string | null;
      subtotal_cents: number;
      discount_cents: number;
      tax_cents: number;
      tip_cents: number;
      total_cents: number;
      notes: string | null;
      created_by: string | null;
      created_at: string;
      updated_at: string;
      closed_at: string | null;
    }>(
      `SELECT o.*, c.name as customer_name
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.deleted_at IS NULL
       ORDER BY o.created_at DESC`
    );

    const batchRows = await db.getAllAsync<{
      id: string;
      order_id: string;
      batch_number: number;
      sent_by: string | null;
      sent_at: string;
      recall_count: number;
    }>('SELECT * FROM kitchen_batches WHERE deleted_at IS NULL ORDER BY batch_number ASC');

    const itemRows = await db.getAllAsync<{
      id: string;
      order_id: string;
      kitchen_batch_id: string | null;
      parent_item_id: string | null;
      combo_slot_id: string | null;
      product_id: string;
      variant_id: string;
      station_id: string | null;
      product_name_snapshot: string;
      variant_name_snapshot: string | null;
      seat_number: number;
      course_number: number;
      quantity: number;
      unit_price_cents: number;
      allocated_price_cents: number;
      unit_cost_cents: number;
      discount_cents: number;
      tax_cents: number;
      total_cents: number;
      prep_status: OrderItemDraft['prepStatus'];
      fire_at: string | null;
      started_at: string | null;
      ready_at: string | null;
      served_at: string | null;
      notes: string | null;
      has_allergy: number;
      void_reason: string | null;
      voided_by: string | null;
      voided_at: string | null;
    }>('SELECT * FROM order_items WHERE deleted_at IS NULL ORDER BY created_at ASC');

    const modRows = await db.getAllAsync<{
      id: string;
      order_item_id: string;
      parent_item_modifier_id: string | null;
      modifier_id: string | null;
      group_name_snapshot: string;
      modifier_name_snapshot: string;
      quantity: number;
      unit_price_delta_cents: number;
      total_price_delta_cents: number;
      cost_delta_cents: number;
      is_allergy: number;
    }>('SELECT * FROM order_item_modifiers WHERE deleted_at IS NULL');

    const payRows = await db.getAllAsync<{ order_id: string; paid: number }>(
      'SELECT order_id, COALESCE(SUM(amount_cents), 0) as paid FROM payments WHERE deleted_at IS NULL GROUP BY order_id'
    );
    const paidByOrderId = new Map(payRows.map((r) => [r.order_id, r.paid]));

    const modsByItemId = new Map<string, OrderItemModifierDraft[]>();
    for (const m of modRows) {
      const list = modsByItemId.get(m.order_item_id) ?? [];
      list.push({
        id: m.id,
        orderItemId: m.order_item_id,
        parentItemModifierId: m.parent_item_modifier_id,
        modifierId: m.modifier_id ?? '',
        groupNameSnapshot: m.group_name_snapshot,
        modifierNameSnapshot: m.modifier_name_snapshot,
        quantity: m.quantity,
        unitPriceDeltaCents: m.unit_price_delta_cents,
        totalPriceDeltaCents: m.total_price_delta_cents,
        costDeltaCents: m.cost_delta_cents,
        isAllergy: m.is_allergy === 1,
      });
      modsByItemId.set(m.order_item_id, list);
    }

    const batchesByOrderId = new Map<string, KitchenBatchDraft[]>();
    for (const b of batchRows) {
      const list = batchesByOrderId.get(b.order_id) ?? [];
      list.push({
        id: b.id,
        orderId: b.order_id,
        batchNumber: b.batch_number,
        sentBy: b.sent_by ?? '',
        sentAt: b.sent_at,
        recallCount: b.recall_count,
      });
      batchesByOrderId.set(b.order_id, list);
    }

    const itemsByOrderId = new Map<string, OrderItemDraft[]>();
    for (const i of itemRows) {
      const list = itemsByOrderId.get(i.order_id) ?? [];
      list.push({
        id: i.id,
        orderId: i.order_id,
        kitchenBatchId: i.kitchen_batch_id,
        parentItemId: i.parent_item_id,
        comboSlotId: i.combo_slot_id,
        productId: i.product_id,
        variantId: i.variant_id,
        stationId: i.station_id,
        productNameSnapshot: i.product_name_snapshot,
        variantNameSnapshot: i.variant_name_snapshot,
        seatNumber: i.seat_number,
        courseNumber: i.course_number,
        quantity: i.quantity,
        unitPriceCents: i.unit_price_cents,
        allocatedPriceCents: i.allocated_price_cents,
        unitCostCents: i.unit_cost_cents,
        discountCents: i.discount_cents,
        taxCents: i.tax_cents,
        totalCents: i.total_cents,
        prepMinutes: 5,
        prepStatus: i.prep_status,
        fireAt: i.fire_at,
        startedAt: i.started_at,
        readyAt: i.ready_at,
        servedAt: i.served_at,
        notes: i.notes,
        hasAllergy: i.has_allergy === 1,
        voidReason: i.void_reason,
        voidedBy: i.voided_by,
        voidedAt: i.voided_at,
        modifiers: modsByItemId.get(i.id) ?? [],
      });
      itemsByOrderId.set(i.order_id, list);
    }

    return orderRows.map((o) => ({
      id: o.id,
      storeId: o.store_id,
      deviceId: o.device_id,
      businessDate: o.business_date,
      displayNumber: o.display_number,
      source: o.source,
      approvalStatus: o.approval_status,
      status: o.status,
      diningOptionId: o.dining_option_id,
      tableId: o.table_id,
      customerId: o.customer_id,
      customerNameSnapshot: o.customer_name,
      customerPhoneSnapshot: o.customer_phone_snapshot,
      orderName: o.order_name,
      subtotalCents: o.subtotal_cents,
      discountCents: o.discount_cents,
      taxCents: o.tax_cents,
      tipCents: o.tip_cents,
      totalCents: o.total_cents,
      paidCents: paidByOrderId.get(o.id) ?? 0,
      notes: o.notes,
      createdBy: o.created_by,
      createdAt: o.created_at,
      updatedAt: o.updated_at,
      closedAt: o.closed_at,
      batches: batchesByOrderId.get(o.id) ?? [],
      items: itemsByOrderId.get(o.id) ?? [],
    }));
  }

  async nextOrderDisplayNumber(deviceCode: string, businessDate: string): Promise<string> {
    await this.initialize();
    const db = await this.getDb();
    const now = new Date().toISOString();
    let nextSeq = 1;

    await db.withTransactionAsync(async () => {
      const row = await db.getFirstAsync<{ last_seq: number }>(
        'SELECT last_seq FROM local_order_counters WHERE business_date = ?',
        businessDate
      );
      if (row) {
        nextSeq = row.last_seq + 1;
        await db.runAsync(
          'UPDATE local_order_counters SET last_seq = ?, updated_at = ? WHERE business_date = ?',
          nextSeq,
          now,
          businessDate
        );
      } else {
        await db.runAsync(
          'INSERT INTO local_order_counters (business_date, last_seq, updated_at) VALUES (?, ?, ?)',
          businessDate,
          1,
          now
        );
      }
    });

    return formatOfflineDisplayNumber(deviceCode, nextSeq);
  }

  async saveOrder(
    order: PersistedOrderRecord,
    events: readonly KitchenEvent[] = []
  ): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    const now = new Date().toISOString();

    await db.withTransactionAsync(async () => {
      if (order.customerId && order.customerNameSnapshot) {
        const orgRow = await db.getFirstAsync<{ organization_id: string }>(
          'SELECT organization_id FROM stores WHERE id = ?',
          order.storeId
        );
        if (orgRow) {
          await db.runAsync(
            `INSERT OR IGNORE INTO customers (id, organization_id, name, phone, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            order.customerId,
            orgRow.organization_id,
            order.customerNameSnapshot,
            order.customerPhoneSnapshot ?? null,
            now,
            now
          );
        }
      }

      await db.runAsync(
        `INSERT OR REPLACE INTO orders (
          id, store_id, device_id, business_date, display_number, source, approval_status,
          status, dining_option_id, table_id, customer_id, customer_phone_snapshot,
          order_name, subtotal_cents, discount_cents,
          tax_cents, tip_cents, total_cents, notes, created_by, closed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        order.id,
        order.storeId,
        order.deviceId,
        order.businessDate,
        order.displayNumber,
        order.source,
        order.approvalStatus,
        order.status,
        order.diningOptionId,
        order.tableId,
        order.customerId ?? null,
        order.customerPhoneSnapshot ?? null,
        order.orderName,
        order.subtotalCents,
        order.discountCents,
        order.taxCents,
        order.tipCents,
        order.totalCents,
        order.notes,
        order.createdBy,
        order.closedAt,
        order.createdAt,
        order.updatedAt
      );

      for (const batch of order.batches) {
        await db.runAsync(
          `INSERT OR REPLACE INTO kitchen_batches (
            id, order_id, batch_number, sent_by, sent_at, recall_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          batch.id,
          batch.orderId,
          batch.batchNumber,
          batch.sentBy || null,
          batch.sentAt,
          batch.recallCount,
          batch.sentAt,
          now
        );
      }

      // Replace order items cleanly so removed draft items do not reappear after restart
      await db.runAsync(
        `DELETE FROM order_item_modifiers
         WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
        order.id
      );
      await db.runAsync('DELETE FROM order_items WHERE order_id = ?', order.id);

      // Persist parent items before child items to satisfy parent-child ordering
      const sortedItems = [...order.items].sort((a, b) => {
        if (a.parentItemId === null && b.parentItemId !== null) return -1;
        if (a.parentItemId !== null && b.parentItemId === null) return 1;
        return 0;
      });

      for (const item of sortedItems) {
        await db.runAsync(
          `INSERT OR REPLACE INTO order_items (
            id, order_id, kitchen_batch_id, parent_item_id, combo_slot_id, product_id, variant_id,
            station_id, product_name_snapshot, variant_name_snapshot, seat_number, course_number,
            quantity, unit_price_cents, allocated_price_cents, unit_cost_cents, discount_cents,
            tax_cents, total_cents, prep_status, fire_at, started_at, ready_at, served_at, notes,
            has_allergy, void_reason, voided_by, voided_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          item.id,
          item.orderId,
          item.kitchenBatchId,
          item.parentItemId,
          item.comboSlotId,
          item.productId,
          item.variantId,
          item.stationId,
          item.productNameSnapshot,
          item.variantNameSnapshot,
          item.seatNumber,
          item.courseNumber,
          item.quantity,
          item.unitPriceCents,
          item.allocatedPriceCents,
          item.unitCostCents,
          item.discountCents,
          item.taxCents,
          item.totalCents,
          item.prepStatus,
          item.fireAt,
          item.startedAt,
          item.readyAt,
          item.servedAt,
          item.notes,
          item.hasAllergy ? 1 : 0,
          item.voidReason,
          item.voidedBy,
          item.voidedAt,
          now,
          now
        );

        const sortedMods = [...item.modifiers].sort((a, b) => {
          if (a.parentItemModifierId === null && b.parentItemModifierId !== null) return -1;
          if (a.parentItemModifierId !== null && b.parentItemModifierId === null) return 1;
          return 0;
        });

        for (const mod of sortedMods) {
          await db.runAsync(
            `INSERT OR REPLACE INTO order_item_modifiers (
              id, order_item_id, parent_item_modifier_id, modifier_id, group_name_snapshot,
              modifier_name_snapshot, quantity, unit_price_delta_cents, total_price_delta_cents,
              cost_delta_cents, is_allergy, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            mod.id,
            mod.orderItemId,
            mod.parentItemModifierId,
            mod.modifierId || null,
            mod.groupNameSnapshot,
            mod.modifierNameSnapshot,
            mod.quantity,
            mod.unitPriceDeltaCents,
            mod.totalPriceDeltaCents,
            mod.costDeltaCents,
            mod.isAllergy ? 1 : 0,
            now,
            now
          );
        }
      }

      for (const evt of events) {
        await db.runAsync(
          `INSERT OR IGNORE INTO kitchen_events (
            id, store_id, order_id, order_item_id, kitchen_batch_id, station_id,
            event_type, actor_user_id, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          evt.id,
          evt.storeId,
          evt.orderId,
          evt.orderItemId,
          evt.kitchenBatchId,
          evt.stationId,
          evt.eventType,
          evt.actorUserId,
          evt.metadataJson,
          evt.createdAt
        );
      }
    });
  }

  async recordPayment(
    payment: PersistedPaymentInput,
    updatedOrder: PersistedOrderRecord
  ): Promise<void> {
    await this.initialize();
    const db = await this.getDb();

    await this.saveOrder(updatedOrder);
    await db.runAsync(
      `INSERT OR IGNORE INTO payments (
        id, order_id, payment_method_id, idempotency_key, amount_cents,
        tendered_cents, change_cents, tip_cents, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      payment.id,
      payment.orderId,
      payment.paymentMethodId,
      payment.idempotencyKey,
      payment.amountCents,
      payment.tenderedCents,
      payment.changeCents,
      payment.tipCents,
      payment.createdBy,
      payment.createdAt,
      payment.createdAt
    );
  }

  async setVariantAvailability(
    storeId: string,
    variantId: string,
    isAvailable: boolean,
    remainingQty: number | null = null
  ): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    const now = new Date().toISOString();

    await db.runAsync(
      `UPDATE variant_store_overrides
       SET is_available = ?, remaining_qty = ?, updated_at = ?
       WHERE store_id = ? AND variant_id = ? AND dining_option_id IS NULL AND deleted_at IS NULL`,
      isAvailable ? 1 : 0,
      remainingQty,
      now,
      storeId,
      variantId
    );
  }

  async loadLocalConfig(key: string): Promise<string | null> {
    await this.initialize();
    const db = await this.getDb();
    const row = await db.getFirstAsync<{ value_json: string }>(
      'SELECT value_json FROM local_device_config WHERE key = ?',
      key
    );
    return row?.value_json ?? null;
  }

  async saveLocalConfig(key: string, valueJson: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT OR REPLACE INTO local_device_config (key, value_json, updated_at)
       VALUES (?, ?, ?)`,
      key,
      valueJson,
      now
    );
  }
}
