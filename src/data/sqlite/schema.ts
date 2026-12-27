/**
 * SQLite-compatible DDL mirroring db/schema.sql (PostgreSQL v3) plus local-only tables.
 * Types mapping:
 *   UUID / TIMESTAMPTZ / JSONB -> TEXT
 *   INTEGER / BOOLEAN -> INTEGER
 */

export interface AdditiveColumnMigration {
  table: string;
  column: string;
  definition: string;
}

export const SQLITE_PRODUCTS_TABLE_COLUMNS: readonly string[] = [
  'id',
  'organization_id',
  'category_id',
  'name',
  'description',
  'product_type',
  'prep_minutes',
  'sell_standalone',
  'track_stock',
  'tile_form',
  'tile_color',
  'image_url',
  'gallery_urls_json',
  'option1_name',
  'option2_name',
  'created_at',
  'updated_at',
  'deleted_at',
];

export const SQLITE_PRODUCTS_TABLE_BODY = `(
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    category_id TEXT REFERENCES categories(id),
    name TEXT NOT NULL,
    description TEXT,
    product_type TEXT NOT NULL CHECK (product_type IN ('SINGLE','COMBO')),
    prep_minutes INTEGER NOT NULL DEFAULT 0,
    sell_standalone INTEGER NOT NULL DEFAULT 1,
    track_stock INTEGER NOT NULL DEFAULT 0,
    tile_form TEXT NOT NULL DEFAULT 'SQUARE' CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON','STAR')),
    tile_color TEXT NOT NULL DEFAULT '#E2E8F0',
    image_url TEXT,
    gallery_urls_json TEXT,
    option1_name TEXT,
    option2_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  )`;

export const SQLITE_ADDITIVE_COLUMN_MIGRATIONS: readonly AdditiveColumnMigration[] = [
  { table: 'stores', column: 'slug', definition: 'TEXT' },
  { table: 'categories', column: 'image_url', definition: 'TEXT' },
  { table: 'products', column: 'gallery_urls_json', definition: 'TEXT' },
  { table: 'dining_options', column: 'price_markup_bps', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'dining_options', column: 'commission_bps', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'dining_options', column: 'fixed_fee_cents', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'payment_methods', column: 'commission_bps', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'payment_methods', column: 'surcharge_bps', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'payment_methods', column: 'pass_fee_to_customer', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'floor_rooms', column: 'background_color', definition: 'TEXT' },
  { table: 'floor_rooms', column: 'background_image_uri', definition: 'TEXT' },
  { table: 'floor_rooms', column: 'background_opacity', definition: 'REAL' },
  { table: 'floor_rooms', column: 'table_overlay_opacity', definition: 'REAL' },
  { table: 'floor_rooms', column: 'background_fit', definition: 'TEXT' },
  { table: 'floor_rooms', column: 'canvas_aspect_ratio', definition: 'REAL' },
  { table: 'floor_elements', column: 'canvas_x', definition: 'REAL' },
  { table: 'floor_elements', column: 'canvas_y', definition: 'REAL' },
  { table: 'floor_elements', column: 'canvas_w', definition: 'REAL' },
  { table: 'floor_elements', column: 'canvas_h', definition: 'REAL' },
  { table: 'dining_tables', column: 'room_id', definition: 'TEXT REFERENCES floor_rooms(id)' },
  { table: 'dining_tables', column: 'color', definition: 'TEXT' },
  {
    table: 'dining_tables',
    column: 'shape',
    definition: "TEXT NOT NULL DEFAULT 'SQUARE' CHECK (shape IN ('SQUARE','RECTANGLE','ROUND','OVAL'))",
  },
  { table: 'dining_tables', column: 'grid_x', definition: 'INTEGER' },
  { table: 'dining_tables', column: 'grid_y', definition: 'INTEGER' },
  { table: 'dining_tables', column: 'span_w', definition: 'INTEGER' },
  { table: 'dining_tables', column: 'span_h', definition: 'INTEGER' },
  { table: 'dining_tables', column: 'rotation_deg', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'dining_tables', column: 'canvas_x', definition: 'REAL' },
  { table: 'dining_tables', column: 'canvas_y', definition: 'REAL' },
  { table: 'dining_tables', column: 'canvas_w', definition: 'REAL' },
  { table: 'dining_tables', column: 'canvas_h', definition: 'REAL' },
  { table: 'modifiers', column: 'icon_name', definition: 'TEXT' },
  { table: 'modifiers', column: 'image_url', definition: 'TEXT' },
  { table: 'shifts', column: 'opened_by_name', definition: 'TEXT' },
  { table: 'shifts', column: 'closed_by_name', definition: 'TEXT' },
  { table: 'shifts', column: 'closing_notes', definition: 'TEXT' },
  { table: 'shifts', column: 'closed_summary_json', definition: 'TEXT' },
  { table: 'cash_movements', column: 'actor_name', definition: 'TEXT' },
  { table: 'payments', column: 'payment_method_name_snapshot', definition: 'TEXT' },
  {
    table: 'payments',
    column: 'method_type_snapshot',
    definition: "TEXT CHECK (method_type_snapshot IN ('CASH','CARD','TRANSFER','OTHER'))",
  },
  { table: 'payments', column: 'commission_bps_snapshot', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'refunds', column: 'order_display_number', definition: 'TEXT' },
  {
    table: 'refunds',
    column: 'method_type',
    definition: "TEXT NOT NULL DEFAULT 'CASH' CHECK (method_type IN ('CASH','CARD','TRANSFER','OTHER'))",
  },
  {
    table: 'printers',
    column: 'printer_scope',
    definition: "TEXT NOT NULL DEFAULT 'SHARED' CHECK (printer_scope IN ('SHARED','LOCAL_ONLY'))",
  },
  { table: 'printers', column: 'owner_device_code', definition: 'TEXT' },
];

export const SQLITE_SYNCED_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    default_currency TEXT NOT NULL DEFAULT 'MXN',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    slug TEXT,
    name TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    whatsapp_phone TEXT,
    timezone TEXT NOT NULL DEFAULT 'America/Mexico_City',
    settings_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    device_code TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_seen_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    email TEXT,
    pin_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS user_store_memberships (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    store_id TEXT NOT NULL REFERENCES stores(id),
    role TEXT NOT NULL CHECK (role IN ('OWNER','MANAGER','CASHIER','WAITER','KITCHEN')),
    permissions_json TEXT NOT NULL DEFAULT '{}',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS stations (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#2563EB',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS floor_rooms (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    cols INTEGER NOT NULL DEFAULT 12,
    rows INTEGER NOT NULL DEFAULT 10,
    background_color TEXT,
    background_image_uri TEXT,
    background_opacity REAL,
    table_overlay_opacity REAL,
    background_fit TEXT,
    canvas_aspect_ratio REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS floor_elements (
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
    canvas_x REAL,
    canvas_y REAL,
    canvas_w REAL,
    canvas_h REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS dining_tables (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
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
    canvas_x REAL,
    canvas_y REAL,
    canvas_w REAL,
    canvas_h REAL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#475569',
    image_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS products ${SQLITE_PRODUCTS_TABLE_BODY};`,

  `CREATE TABLE IF NOT EXISTS product_variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    sku TEXT,
    option1_value TEXT,
    option2_value TEXT,
    pricing_type TEXT NOT NULL DEFAULT 'FIXED' CHECK (pricing_type IN ('FIXED','VARIABLE')),
    default_price_cents INTEGER NOT NULL DEFAULT 0,
    cost_cents INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS dining_options (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    code TEXT NOT NULL CHECK (code IN ('DINE_IN','TAKEOUT','DELIVERY')),
    is_default INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    price_markup_bps INTEGER NOT NULL DEFAULT 0,
    commission_bps INTEGER NOT NULL DEFAULT 0,
    fixed_fee_cents INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS variant_store_overrides (
    id TEXT PRIMARY KEY,
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    store_id TEXT NOT NULL REFERENCES stores(id),
    dining_option_id TEXT REFERENCES dining_options(id),
    station_id TEXT REFERENCES stations(id),
    price_cents INTEGER,
    is_available INTEGER NOT NULL DEFAULT 1,
    remaining_qty INTEGER,
    low_stock_threshold INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS modifier_groups (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    min_select INTEGER NOT NULL DEFAULT 0,
    max_select INTEGER NOT NULL DEFAULT 1,
    is_required INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS modifiers (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES modifier_groups(id),
    name TEXT NOT NULL,
    price_delta_cents INTEGER NOT NULL DEFAULT 0,
    cost_delta_cents INTEGER NOT NULL DEFAULT 0,
    is_allergy INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    is_available INTEGER NOT NULL DEFAULT 1,
    triggers_group_id TEXT REFERENCES modifier_groups(id),
    icon_name TEXT,
    image_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS product_modifier_groups (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    modifier_group_id TEXT NOT NULL REFERENCES modifier_groups(id),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS combo_slots (
    id TEXT PRIMARY KEY,
    combo_product_id TEXT NOT NULL REFERENCES products(id),
    name TEXT NOT NULL,
    required_qty INTEGER NOT NULL DEFAULT 1,
    allow_group_identical INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS combo_slot_options (
    id TEXT PRIMARY KEY,
    slot_id TEXT NOT NULL REFERENCES combo_slots(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    price_delta_cents INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS taxes (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    rate_bps INTEGER NOT NULL,
    tax_type TEXT NOT NULL CHECK (tax_type IN ('INCLUDED','ADDED')),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS product_taxes (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    tax_id TEXT NOT NULL REFERENCES taxes(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS discounts (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT','FIXED')),
    value INTEGER NOT NULL,
    scope TEXT NOT NULL CHECK (scope IN ('ORDER','ITEM')),
    requires_pin INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS payment_methods (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    method_type TEXT NOT NULL CHECK (method_type IN ('CASH','CARD','TRANSFER','OTHER')),
    opens_cash_drawer INTEGER NOT NULL DEFAULT 0,
    commission_bps INTEGER NOT NULL DEFAULT 0,
    surcharge_bps INTEGER NOT NULL DEFAULT 0,
    pass_fee_to_customer INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS printers (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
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
    auto_cut INTEGER NOT NULL DEFAULT 1,
    feed_lines INTEGER NOT NULL DEFAULT 3,
    prints_receipts INTEGER NOT NULL DEFAULT 1,
    prints_kitchen INTEGER NOT NULL DEFAULT 0,
    auto_print_receipts INTEGER NOT NULL DEFAULT 0,
    print_single_item_per_ticket INTEGER NOT NULL DEFAULT 0,
    group_identical_kitchen_items INTEGER NOT NULL DEFAULT 1,
    opens_cash_drawer INTEGER NOT NULL DEFAULT 0,
    station_ids_json TEXT NOT NULL DEFAULT '[]',
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS tax_charge_rules (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    rate_bps INTEGER NOT NULL DEFAULT 0,
    tax_type TEXT NOT NULL CHECK (tax_type IN ('INCLUDED','ADDED')),
    is_active INTEGER NOT NULL DEFAULT 1,
    scope TEXT NOT NULL DEFAULT 'ALL_ITEMS' CHECK (scope IN ('ALL_ITEMS','CATEGORIES','PRODUCTS')),
    category_ids_json TEXT NOT NULL DEFAULT '[]',
    product_ids_json TEXT NOT NULL DEFAULT '[]',
    excluded_category_ids_json TEXT NOT NULL DEFAULT '[]',
    excluded_product_ids_json TEXT NOT NULL DEFAULT '[]',
    payment_method_ids_json TEXT NOT NULL DEFAULT '[]',
    dining_option_ids_json TEXT NOT NULL DEFAULT '[]',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS pos_pages (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    columns INTEGER NOT NULL DEFAULT 4,
    rows INTEGER NOT NULL DEFAULT 4,
    sort_order INTEGER NOT NULL DEFAULT 0,
    slots_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS kds_station_assignments (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    device_code TEXT NOT NULL,
    station_ids_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    default_address TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    device_id TEXT REFERENCES devices(id),
    business_date TEXT NOT NULL,
    display_number TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'POS' CHECK (source IN ('POS','WAITER','WEB_WHATSAPP')),
    approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (approval_status IN ('APPROVED','PENDING_REVIEW','REJECTED')),
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PAID','VOIDED','MERGED')),
    split_from_order_id TEXT REFERENCES orders(id),
    dining_option_id TEXT REFERENCES dining_options(id),
    table_id TEXT REFERENCES dining_tables(id),
    customer_id TEXT REFERENCES customers(id),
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
    created_by TEXT REFERENCES users(id),
    assigned_to TEXT REFERENCES users(id),
    closed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS kitchen_batches (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    batch_number INTEGER NOT NULL,
    sent_by TEXT REFERENCES users(id),
    sent_at TEXT NOT NULL,
    recall_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    kitchen_batch_id TEXT REFERENCES kitchen_batches(id),
    parent_item_id TEXT REFERENCES order_items(id),
    combo_slot_id TEXT REFERENCES combo_slots(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    station_id TEXT REFERENCES stations(id),
    product_name_snapshot TEXT NOT NULL,
    variant_name_snapshot TEXT,
    seat_number INTEGER NOT NULL DEFAULT 1,
    course_number INTEGER NOT NULL DEFAULT 1,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price_cents INTEGER NOT NULL DEFAULT 0,
    allocated_price_cents INTEGER NOT NULL DEFAULT 0,
    unit_cost_cents INTEGER NOT NULL DEFAULT 0,
    discount_cents INTEGER NOT NULL DEFAULT 0,
    tax_cents INTEGER NOT NULL DEFAULT 0,
    total_cents INTEGER NOT NULL DEFAULT 0,
    prep_status TEXT NOT NULL DEFAULT 'DRAFT'
      CHECK (prep_status IN ('DRAFT','HOLD','QUEUED','COOKING','READY','SERVED','VOIDED')),
    fire_at TEXT,
    started_at TEXT,
    ready_at TEXT,
    served_at TEXT,
    notes TEXT,
    has_allergy INTEGER NOT NULL DEFAULT 0,
    void_reason TEXT,
    voided_by TEXT REFERENCES users(id),
    voided_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS order_item_modifiers (
    id TEXT PRIMARY KEY,
    order_item_id TEXT NOT NULL REFERENCES order_items(id),
    parent_item_modifier_id TEXT REFERENCES order_item_modifiers(id),
    modifier_id TEXT REFERENCES modifiers(id),
    group_name_snapshot TEXT NOT NULL,
    modifier_name_snapshot TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price_delta_cents INTEGER NOT NULL DEFAULT 0,
    total_price_delta_cents INTEGER NOT NULL DEFAULT 0,
    cost_delta_cents INTEGER NOT NULL DEFAULT 0,
    is_allergy INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS kitchen_events (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    order_id TEXT NOT NULL REFERENCES orders(id),
    order_item_id TEXT REFERENCES order_items(id),
    kitchen_batch_id TEXT REFERENCES kitchen_batches(id),
    station_id TEXT REFERENCES stations(id),
    event_type TEXT NOT NULL CHECK (event_type IN ('SENT','FIRED','STARTED','READY','SERVED','VOIDED','RECALLED')),
    actor_user_id TEXT REFERENCES users(id),
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS shifts (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    device_id TEXT REFERENCES devices(id),
    opened_by TEXT NOT NULL REFERENCES users(id),
    opened_by_name TEXT,
    closed_by TEXT REFERENCES users(id),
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
    closed_summary_json TEXT,
    opened_at TEXT NOT NULL,
    closed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    shift_id TEXT REFERENCES shifts(id),
    payment_method_id TEXT NOT NULL REFERENCES payment_methods(id),
    payment_method_name_snapshot TEXT,
    method_type_snapshot TEXT CHECK (method_type_snapshot IN ('CASH','CARD','TRANSFER','OTHER')),
    commission_bps_snapshot INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    amount_cents INTEGER NOT NULL,
    tendered_cents INTEGER NOT NULL DEFAULT 0,
    change_cents INTEGER NOT NULL DEFAULT 0,
    tip_cents INTEGER NOT NULL DEFAULT 0,
    reference_code TEXT,
    created_by TEXT REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS cash_movements (
    id TEXT PRIMARY KEY,
    shift_id TEXT NOT NULL REFERENCES shifts(id),
    type TEXT NOT NULL CHECK (type IN ('PAY_IN','PAY_OUT')),
    amount_cents INTEGER NOT NULL,
    reason TEXT NOT NULL,
    actor_name TEXT,
    created_by TEXT REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS refunds (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    shift_id TEXT REFERENCES shifts(id),
    original_payment_id TEXT REFERENCES payments(id),
    payment_method_id TEXT NOT NULL REFERENCES payment_methods(id),
    order_display_number TEXT,
    method_type TEXT NOT NULL DEFAULT 'CASH' CHECK (method_type IN ('CASH','CARD','TRANSFER','OTHER')),
    total_refund_cents INTEGER NOT NULL,
    reason TEXT NOT NULL,
    restock_inventory INTEGER NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS refund_items (
    id TEXT PRIMARY KEY,
    refund_id TEXT NOT NULL REFERENCES refunds(id),
    order_item_id TEXT NOT NULL REFERENCES order_items(id),
    quantity INTEGER NOT NULL,
    refund_amount_cents INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS ingredients (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    unit TEXT NOT NULL CHECK (unit IN ('G','ML','UNIT')),
    cost_per_unit_cents INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS recipe_items (
    id TEXT PRIMARY KEY,
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
    quantity_milli INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
    order_item_id TEXT REFERENCES order_items(id),
    delta_milli INTEGER NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('SALE','REFUND','RESTOCK','WASTE','ADJUSTMENT')),
    created_by TEXT REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    device_id TEXT REFERENCES devices(id),
    user_id TEXT REFERENCES users(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );`,

  // Partial unique indexes (safe with soft delete)
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_stores_slug_active
    ON stores(slug) WHERE slug IS NOT NULL AND deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_devices_store_code_active
    ON devices(store_id, device_code) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_user_store_memberships_active
    ON user_store_memberships(user_id, store_id) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_product_modifier_groups_active
    ON product_modifier_groups(product_id, modifier_group_id) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_product_taxes_active
    ON product_taxes(product_id, tax_id) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_recipe_items_active
    ON recipe_items(variant_id, ingredient_id) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_store_date_number_active
    ON orders(store_id, business_date, display_number) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_idempotency_active
    ON payments(idempotency_key) WHERE idempotency_key IS NOT NULL AND deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_kds_station_assignments_active
    ON kds_station_assignments(store_id, device_code) WHERE deleted_at IS NULL;`,

  // Query performance indexes
  `CREATE INDEX IF NOT EXISTS idx_floor_elements_room
    ON floor_elements(room_id) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_orders_store_status
    ON orders(store_id, status) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_order
    ON order_items(order_id) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_batch
    ON order_items(kitchen_batch_id) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_station_prep
    ON order_items(station_id, prep_status) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_variant_overrides_store_variant
    ON variant_store_overrides(store_id, variant_id) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_stock_movements_store_ingredient_date
    ON stock_movements(store_id, ingredient_id, created_at) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_kitchen_events_order_date
    ON kitchen_events(order_id, created_at);`,
];

export const SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS local_device_config (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS local_order_counters (
    business_date TEXT PRIMARY KEY,
    last_seq INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS local_print_jobs (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    kitchen_batch_id TEXT,
    printer_id TEXT NOT NULL,
    printer_address TEXT NOT NULL,
    printer_port INTEGER NOT NULL DEFAULT 9100,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PRINTING','PRINTED','FAILED')),
    retries INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
];
