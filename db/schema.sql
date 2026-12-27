-- =============================================================================
-- COCINA POS & KDS — Production SQL v3 Schema (PostgreSQL / PowerSync-ready)
-- Conventions:
--   * Every synced table has a single UUID primary key for PowerSync compatibility
--   * Money stored as INTEGER cents (*_cents)
--   * Percentages stored as INTEGER basis points (*_bps, e.g., 1600 = 16.00%)
--   * Inventory quantities stored as INTEGER milli-units (*_milli, 1000 = 1 unit)
--   * Mutable synced tables use soft delete (deleted_at)
--   * kitchen_events and audit_logs are append-only (no deleted_at)
-- =============================================================================

-- =========================================================
-- BLOCK 1: ORGANIZATIONS, STORES, AUTH, DEVICES & STATIONS
-- =========================================================
CREATE TABLE organizations (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  default_currency TEXT NOT NULL DEFAULT 'MXN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE stores (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  slug TEXT,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  whatsapp_phone TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Mexico_City',
  -- Versioned operational settings JSON:
  -- kdsMode ('ONE_TAP' | 'TWO_STEP'), slaWarnMin, slaDangerMin,
  -- requirePinVoid, tipPresetsBps, enableTables, enableCourses, receiptTemplate,
  -- storeProfile, pinSecurity, autoPrintKitchenOnSend, catalogUpdatedAt, floorMapGrid
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE devices (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  device_code TEXT NOT NULL, -- e.g. 'A', 'B', 'M1', 'W' for collision-free offline display numbers
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE users (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  email TEXT,
  pin_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE user_store_memberships (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  role TEXT NOT NULL CHECK (role IN ('OWNER','MANAGER','CASHIER','WAITER','KITCHEN')),
  permissions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE stations (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL, -- e.g. Grill, Fryer, Bar, Expo
  color TEXT NOT NULL DEFAULT '#2563EB',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE floor_rooms (
  id TEXT PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  cols INTEGER NOT NULL DEFAULT 12,
  rows INTEGER NOT NULL DEFAULT 10,
  background_color TEXT,
  background_image_uri TEXT,
  background_opacity DOUBLE PRECISION,
  table_overlay_opacity DOUBLE PRECISION,
  background_fit TEXT,
  canvas_aspect_ratio DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE floor_elements (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES floor_rooms(id),
  element_type TEXT NOT NULL CHECK (element_type IN ('WALL','BAR','DOOR','STAIRS','PILLAR')),
  label TEXT,
  x INTEGER NOT NULL DEFAULT 0,
  y INTEGER NOT NULL DEFAULT 0,
  span_w INTEGER NOT NULL DEFAULT 1,
  span_h INTEGER NOT NULL DEFAULT 1,
  rotation_deg INTEGER NOT NULL DEFAULT 0,
  color TEXT,
  canvas_x DOUBLE PRECISION,
  canvas_y DOUBLE PRECISION,
  canvas_w DOUBLE PRECISION,
  canvas_h DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE dining_tables (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  room_id TEXT REFERENCES floor_rooms(id),
  zone TEXT NOT NULL DEFAULT 'Salón',
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4,
  sort_order INTEGER NOT NULL DEFAULT 0,
  color TEXT,
  shape TEXT NOT NULL DEFAULT 'SQUARE' CHECK (shape IN ('SQUARE','RECTANGLE','ROUND','OVAL')),
  grid_x INTEGER,
  grid_y INTEGER,
  span_w INTEGER,
  span_h INTEGER,
  rotation_deg INTEGER NOT NULL DEFAULT 0,
  canvas_x DOUBLE PRECISION,
  canvas_y DOUBLE PRECISION,
  canvas_w DOUBLE PRECISION,
  canvas_h DOUBLE PRECISION,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- =========================================================
-- BLOCK 2: CATALOG, VARIANTS, MODIFIERS & COMBOS
-- =========================================================
CREATE TABLE categories (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#475569',
  image_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- Station routing is intentionally NOT on products; it lives per store in variant_store_overrides.
CREATE TABLE products (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  category_id UUID REFERENCES categories(id),
  name TEXT NOT NULL,
  description TEXT,
  product_type TEXT NOT NULL CHECK (product_type IN ('SINGLE','COMBO')),
  prep_minutes INTEGER NOT NULL DEFAULT 0,
  sell_standalone BOOLEAN NOT NULL DEFAULT TRUE,
  track_stock BOOLEAN NOT NULL DEFAULT FALSE,
  tile_form TEXT NOT NULL DEFAULT 'SQUARE' CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON','STAR')),
  tile_color TEXT NOT NULL DEFAULT '#E2E8F0',
  image_url TEXT,
  option1_name TEXT,
  option2_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- Every product has at least 1 variant (Loyverse/Square catalog pattern). Base price lives here.
CREATE TABLE product_variants (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES products(id),
  sku TEXT,
  option1_value TEXT,
  option2_value TEXT,
  pricing_type TEXT NOT NULL DEFAULT 'FIXED' CHECK (pricing_type IN ('FIXED','VARIABLE')),
  default_price_cents INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE dining_options (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL CHECK (code IN ('DINE_IN','TAKEOUT','DELIVERY')),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  price_markup_bps INTEGER NOT NULL DEFAULT 0,
  commission_bps INTEGER NOT NULL DEFAULT 0,
  fixed_fee_cents INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- Per-store / per-channel overrides + station routing + live "86" availability
CREATE TABLE variant_store_overrides (
  id UUID PRIMARY KEY,
  variant_id UUID NOT NULL REFERENCES product_variants(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  dining_option_id UUID REFERENCES dining_options(id), -- NULL = store-wide default
  station_id UUID REFERENCES stations(id),
  price_cents INTEGER, -- NULL = inherits product_variants.default_price_cents
  is_available BOOLEAN NOT NULL DEFAULT TRUE, -- FALSE = 86'd / sold out
  remaining_qty INTEGER, -- Optional live countdown ("3 left")
  low_stock_threshold INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE modifier_groups (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  min_select INTEGER NOT NULL DEFAULT 0,
  max_select INTEGER NOT NULL DEFAULT 1,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE modifiers (
  id UUID PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES modifier_groups(id),
  name TEXT NOT NULL,
  price_delta_cents INTEGER NOT NULL DEFAULT 0,
  cost_delta_cents INTEGER NOT NULL DEFAULT 0,
  is_allergy BOOLEAN NOT NULL DEFAULT FALSE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE, -- 0-tap default inclusion unless removed/replaced
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  triggers_group_id UUID REFERENCES modifier_groups(id), -- Nested modifier trigger
  icon_name TEXT,
  image_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE product_modifier_groups (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES products(id),
  modifier_group_id UUID NOT NULL REFERENCES modifier_groups(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE combo_slots (
  id UUID PRIMARY KEY,
  combo_product_id UUID NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  required_qty INTEGER NOT NULL DEFAULT 1,
  allow_group_identical BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE combo_slot_options (
  id UUID PRIMARY KEY,
  slot_id UUID NOT NULL REFERENCES combo_slots(id),
  variant_id UUID NOT NULL REFERENCES product_variants(id),
  price_delta_cents INTEGER NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- =========================================================
-- BLOCK 3: TAXES, DISCOUNTS, PAYMENT METHODS & CUSTOMERS
-- =========================================================
CREATE TABLE taxes (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  rate_bps INTEGER NOT NULL,
  tax_type TEXT NOT NULL CHECK (tax_type IN ('INCLUDED','ADDED')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE product_taxes (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES products(id),
  tax_id UUID NOT NULL REFERENCES taxes(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE discounts (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT','FIXED')),
  value INTEGER NOT NULL, -- bps if PERCENT, cents if FIXED
  scope TEXT NOT NULL CHECK (scope IN ('ORDER','ITEM')),
  requires_pin BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE payment_methods (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  method_type TEXT NOT NULL CHECK (method_type IN ('CASH','CARD','TRANSFER','OTHER')),
  opens_cash_drawer BOOLEAN NOT NULL DEFAULT FALSE,
  commission_bps INTEGER NOT NULL DEFAULT 0,
  surcharge_bps INTEGER NOT NULL DEFAULT 0,
  pass_fee_to_customer BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE printers (
  id TEXT PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  model_id TEXT,
  model_name TEXT,
  driver_protocol TEXT NOT NULL DEFAULT 'ESC_POS' CHECK (driver_protocol IN ('ESC_POS','STAR_PRNT')),
  connection_type TEXT NOT NULL CHECK (connection_type IN ('TCP_LAN','BLUETOOTH')),
  printer_scope TEXT NOT NULL DEFAULT 'SHARED' CHECK (printer_scope IN ('SHARED','LOCAL_ONLY')),
  owner_device_code TEXT,
  address TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 9100,
  paper_width_mm INTEGER NOT NULL DEFAULT 80 CHECK (paper_width_mm IN (58,80)),
  auto_cut BOOLEAN NOT NULL DEFAULT TRUE,
  feed_lines INTEGER NOT NULL DEFAULT 3,
  prints_receipts BOOLEAN NOT NULL DEFAULT TRUE,
  prints_kitchen BOOLEAN NOT NULL DEFAULT FALSE,
  auto_print_receipts BOOLEAN NOT NULL DEFAULT FALSE,
  print_single_item_per_ticket BOOLEAN NOT NULL DEFAULT FALSE,
  group_identical_kitchen_items BOOLEAN NOT NULL DEFAULT TRUE,
  opens_cash_drawer BOOLEAN NOT NULL DEFAULT FALSE,
  station_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE tax_charge_rules (
  id TEXT PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  rate_bps INTEGER NOT NULL DEFAULT 0,
  tax_type TEXT NOT NULL CHECK (tax_type IN ('INCLUDED','ADDED')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  scope TEXT NOT NULL DEFAULT 'ALL_ITEMS' CHECK (scope IN ('ALL_ITEMS','CATEGORIES','PRODUCTS')),
  category_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  product_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  excluded_category_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  excluded_product_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  payment_method_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dining_option_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE pos_pages (
  id TEXT PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  columns INTEGER NOT NULL DEFAULT 4,
  rows INTEGER NOT NULL DEFAULT 4,
  sort_order INTEGER NOT NULL DEFAULT 0,
  slots_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE kds_station_assignments (
  id TEXT PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  device_code TEXT NOT NULL,
  station_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE customers (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  default_address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- =========================================================
-- BLOCK 4: ORDERS, KITCHEN BATCHES/EVENTS, SHIFTS & PAYMENTS
-- =========================================================
CREATE TABLE orders (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  device_id UUID REFERENCES devices(id),
  business_date TEXT NOT NULL, -- YYYY-MM-DD in store timezone
  display_number TEXT NOT NULL, -- e.g. 'A-014', 'W-003'
  source TEXT NOT NULL DEFAULT 'POS' CHECK (source IN ('POS','WAITER','WEB_WHATSAPP')),
  approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (approval_status IN ('APPROVED','PENDING_REVIEW','REJECTED')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PAID','VOIDED','MERGED')),
  split_from_order_id UUID REFERENCES orders(id),
  dining_option_id UUID REFERENCES dining_options(id),
  table_id UUID REFERENCES dining_tables(id),
  customer_id UUID REFERENCES customers(id),
  order_name TEXT,
  customer_phone_snapshot TEXT,
  delivery_address TEXT,
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0,
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  tip_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  prebill_print_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  assigned_to UUID REFERENCES users(id),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE kitchen_batches (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id),
  batch_number INTEGER NOT NULL,
  sent_by UUID REFERENCES users(id),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recall_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE order_items (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id),
  kitchen_batch_id UUID REFERENCES kitchen_batches(id),
  parent_item_id UUID REFERENCES order_items(id),
  combo_slot_id UUID REFERENCES combo_slots(id),
  product_id UUID NOT NULL REFERENCES products(id),
  variant_id UUID NOT NULL REFERENCES product_variants(id),
  station_id UUID REFERENCES stations(id),
  product_name_snapshot TEXT NOT NULL,
  variant_name_snapshot TEXT,
  seat_number INTEGER NOT NULL DEFAULT 1,
  course_number INTEGER NOT NULL DEFAULT 1,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_cents INTEGER NOT NULL DEFAULT 0, -- Combo children hold upgrade delta only (0 if included)
  allocated_price_cents INTEGER NOT NULL DEFAULT 0, -- Accounting allocation for reporting & partial refunds
  unit_cost_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  prep_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (prep_status IN ('DRAFT','HOLD','QUEUED','COOKING','READY','SERVED','VOIDED')),
  fire_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  served_at TIMESTAMPTZ,
  notes TEXT,
  has_allergy BOOLEAN NOT NULL DEFAULT FALSE,
  void_reason TEXT,
  voided_by UUID REFERENCES users(id),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE order_item_modifiers (
  id UUID PRIMARY KEY,
  order_item_id UUID NOT NULL REFERENCES order_items(id),
  parent_item_modifier_id UUID REFERENCES order_item_modifiers(id),
  modifier_id UUID REFERENCES modifiers(id),
  group_name_snapshot TEXT NOT NULL,
  modifier_name_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_delta_cents INTEGER NOT NULL DEFAULT 0,
  total_price_delta_cents INTEGER NOT NULL DEFAULT 0,
  cost_delta_cents INTEGER NOT NULL DEFAULT 0,
  is_allergy BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- Append-only prep timeline for KDS metrics and auditability
CREATE TABLE kitchen_events (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  order_id UUID NOT NULL REFERENCES orders(id),
  order_item_id UUID REFERENCES order_items(id),
  kitchen_batch_id UUID REFERENCES kitchen_batches(id),
  station_id UUID REFERENCES stations(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('SENT','FIRED','STARTED','READY','SERVED','VOIDED','RECALLED')),
  actor_user_id UUID REFERENCES users(id),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE shifts (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  device_id UUID REFERENCES devices(id),
  opened_by UUID NOT NULL REFERENCES users(id),
  opened_by_name TEXT,
  closed_by UUID REFERENCES users(id),
  closed_by_name TEXT,
  opening_cash_cents INTEGER NOT NULL DEFAULT 0,
  cash_payments_cents INTEGER NOT NULL DEFAULT 0,
  cash_refunds_cents INTEGER NOT NULL DEFAULT 0,
  paid_in_cents INTEGER NOT NULL DEFAULT 0,
  paid_out_cents INTEGER NOT NULL DEFAULT 0,
  expected_cash_cents INTEGER NOT NULL DEFAULT 0,
  counted_cash_cents INTEGER,
  gross_sales_cents INTEGER NOT NULL DEFAULT 0,
  discounts_cents INTEGER NOT NULL DEFAULT 0,
  refunds_cents INTEGER NOT NULL DEFAULT 0,
  net_sales_cents INTEGER NOT NULL DEFAULT 0,
  tips_cents INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  closing_notes TEXT,
  closed_summary_json JSONB,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE payments (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id),
  shift_id UUID REFERENCES shifts(id),
  payment_method_id UUID NOT NULL REFERENCES payment_methods(id),
  payment_method_name_snapshot TEXT,
  method_type_snapshot TEXT CHECK (method_type_snapshot IN ('CASH','CARD','TRANSFER','OTHER')),
  commission_bps_snapshot INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT,
  amount_cents INTEGER NOT NULL, -- Net amount applied to order balance
  tendered_cents INTEGER NOT NULL DEFAULT 0, -- Gross amount handed by customer
  change_cents INTEGER NOT NULL DEFAULT 0, -- Returned change (tendered - amount)
  tip_cents INTEGER NOT NULL DEFAULT 0,
  reference_code TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE cash_movements (
  id UUID PRIMARY KEY,
  shift_id UUID NOT NULL REFERENCES shifts(id),
  type TEXT NOT NULL CHECK (type IN ('PAY_IN','PAY_OUT')),
  amount_cents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  actor_name TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE refunds (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id),
  shift_id UUID REFERENCES shifts(id),
  original_payment_id UUID REFERENCES payments(id),
  payment_method_id UUID NOT NULL REFERENCES payment_methods(id),
  order_display_number TEXT,
  method_type TEXT NOT NULL DEFAULT 'CASH' CHECK (method_type IN ('CASH','CARD','TRANSFER','OTHER')),
  total_refund_cents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  restock_inventory BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE refund_items (
  id UUID PRIMARY KEY,
  refund_id UUID NOT NULL REFERENCES refunds(id),
  order_item_id UUID NOT NULL REFERENCES order_items(id),
  quantity INTEGER NOT NULL,
  refund_amount_cents INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- =========================================================
-- BLOCK 5: INVENTORY (MILLI-UNITS) & APPEND-ONLY AUDIT LOGS
-- =========================================================
CREATE TABLE ingredients (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('G','ML','UNIT')),
  cost_per_unit_cents INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE recipe_items (
  id UUID PRIMARY KEY,
  variant_id UUID NOT NULL REFERENCES product_variants(id),
  ingredient_id UUID NOT NULL REFERENCES ingredients(id),
  quantity_milli INTEGER NOT NULL, -- 1000 = 1 unit (g / ml / piece)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE stock_movements (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  ingredient_id UUID NOT NULL REFERENCES ingredients(id),
  order_item_id UUID REFERENCES order_items(id),
  delta_milli INTEGER NOT NULL, -- Negative on sale/waste, positive on restock/refund
  reason TEXT NOT NULL CHECK (reason IN ('SALE','REFUND','RESTOCK','WASTE','ADJUSTMENT')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- Append-only security & fraud audit trail (no deleted_at)
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES stores(id),
  device_id UUID REFERENCES devices(id),
  user_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- PARTIAL UNIQUE INDEXES (SAFE WITH SOFT DELETE)
-- =========================================================
CREATE UNIQUE INDEX uq_stores_slug_active
  ON stores(slug) WHERE slug IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_devices_store_code_active
  ON devices(store_id, device_code) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_user_store_memberships_active
  ON user_store_memberships(user_id, store_id) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_product_modifier_groups_active
  ON product_modifier_groups(product_id, modifier_group_id) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_product_taxes_active
  ON product_taxes(product_id, tax_id) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_recipe_items_active
  ON recipe_items(variant_id, ingredient_id) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_orders_store_date_number_active
  ON orders(store_id, business_date, display_number) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_payments_idempotency_active
  ON payments(idempotency_key) WHERE idempotency_key IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_kds_station_assignments_active
  ON kds_station_assignments(store_id, device_code) WHERE deleted_at IS NULL;

-- =========================================================
-- PERFORMANCE INDEXES
-- =========================================================
CREATE INDEX idx_floor_elements_room
  ON floor_elements(room_id) WHERE deleted_at IS NULL;

CREATE INDEX idx_orders_store_status
  ON orders(store_id, status) WHERE deleted_at IS NULL;

CREATE INDEX idx_order_items_order
  ON order_items(order_id) WHERE deleted_at IS NULL;

CREATE INDEX idx_order_items_batch
  ON order_items(kitchen_batch_id) WHERE deleted_at IS NULL;

CREATE INDEX idx_order_items_station_prep
  ON order_items(station_id, prep_status) WHERE deleted_at IS NULL;

CREATE INDEX idx_variant_overrides_store_variant
  ON variant_store_overrides(store_id, variant_id) WHERE deleted_at IS NULL;

CREATE INDEX idx_stock_movements_store_ingredient_date
  ON stock_movements(store_id, ingredient_id, created_at) WHERE deleted_at IS NULL;

CREATE INDEX idx_kitchen_events_order_date
  ON kitchen_events(order_id, created_at);
