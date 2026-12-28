import { describe, expect, it } from 'vitest';
import worker, { type Env } from './index';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const VALID_JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const VALID_JPEG_BYTES_ALT = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x12, 0x45, 0x78]);
const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

const VALID_JPEG_URI = `data:image/jpeg;base64,${toBase64(VALID_JPEG_BYTES)}`;
const VALID_JPEG_ALT_URI = `data:image/jpeg;base64,${toBase64(VALID_JPEG_BYTES_ALT)}`;
const VALID_PNG_URI = `data:image/png;base64,${toBase64(VALID_PNG_BYTES)}`;
const VALID_WEBP_URI = `data:image/webp;base64,${toBase64(VALID_WEBP_BYTES)}`;
const FAKE_PNG_URI = `data:image/png;base64,${toBase64(new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x21, 0x21, 0x21]))}`;

class InMemoryKV {
  store = new Map<string, string>();

  async get(key: string, type?: 'text' | 'json'): Promise<unknown> {
    const val = this.store.get(key);
    if (val === undefined) return null;
    if (type === 'json') {
      return JSON.parse(val);
    }
    return val;
  }

  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    keys: { name: string }[];
    list_complete: boolean;
    cursor?: string;
  }> {
    const prefix = options?.prefix ?? '';
    const allMatching = [...this.store.keys()]
      .filter((k) => k.startsWith(prefix))
      .sort();
    const startIndex = options?.cursor ? Number.parseInt(options.cursor, 10) || 0 : 0;
    const pageSize = options?.limit ?? 1000;
    const slice = allMatching.slice(startIndex, startIndex + pageSize);
    const nextIndex = startIndex + slice.length;
    const listComplete = nextIndex >= allMatching.length;
    return {
      keys: slice.map((name) => ({ name })),
      list_complete: listComplete,
      ...(listComplete ? {} : { cursor: String(nextIndex) }),
    };
  }
}

interface StoredR2Object {
  body: Uint8Array;
  httpMetadata?: { contentType?: string; cacheControl?: string };
  customMetadata?: Record<string, string>;
  httpEtag: string;
}

class InMemoryR2 {
  objects = new Map<string, StoredR2Object>();

  async put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    },
  ): Promise<void> {
    let bytes: Uint8Array;
    if (typeof value === 'string') {
      bytes = new TextEncoder().encode(value);
    } else if (value instanceof ArrayBuffer) {
      bytes = new Uint8Array(value.slice(0));
    } else {
      bytes = new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    }
    this.objects.set(key, {
      body: bytes,
      httpMetadata: options?.httpMetadata,
      customMetadata: options?.customMetadata,
      httpEtag: `"etag-${bytes.byteLength}-${key}"`,
    });
  }

  async get(key: string): Promise<{
    body: Uint8Array;
    httpMetadata?: { contentType?: string; cacheControl?: string };
    customMetadata?: Record<string, string>;
    httpEtag: string;
  } | null> {
    return this.objects.get(key) ?? null;
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

const WORKER_ORIGIN = 'https://menu.cocinapos.workers.dev';
const ADMIN_SECRET = 'super-secret-admin-token-123';

function createTestHarness(overrides: Partial<Env> = {}) {
  const kv = new InMemoryKV();
  const r2 = new InMemoryR2();
  const env: Env = {
    LICENSES_KV: kv as unknown as KVNamespace,
    MENU_BUCKET: r2 as unknown as R2Bucket,
    PUBLIC_MENU_BASE_URL: 'https://menu.cocinapos.mx',
    ADMIN_SECRET,
    ...overrides,
  };
  return { kv, r2, env };
}

async function seedLicense(
  kv: InMemoryKV,
  record: {
    licenseKey: string;
    slug: string;
    active?: boolean;
    maxProducts?: number;
    maxDailyPublishes?: number;
    maxDailyMediaUploads?: number;
    maxBytes?: number;
    ownerNote?: string;
    createdAt?: string;
    updatedAt?: string;
  },
  withSlugIndex = true,
) {
  const now = record.updatedAt ?? '2026-12-27T10:00:00.000Z';
  const full = {
    licenseKey: record.licenseKey,
    slug: record.slug,
    active: record.active ?? true,
    maxProducts: record.maxProducts ?? 120,
    maxDailyPublishes: record.maxDailyPublishes ?? 10,
    ...(record.maxDailyMediaUploads !== undefined
      ? { maxDailyMediaUploads: record.maxDailyMediaUploads }
      : {}),
    maxBytes: record.maxBytes ?? 500_000,
    ownerNote: record.ownerNote,
    createdAt: record.createdAt ?? now,
    updatedAt: now,
  };
  await kv.put(`license:${record.licenseKey}`, JSON.stringify(full));
  if (withSlugIndex) {
    await kv.put(`slug:${record.slug}`, record.licenseKey);
  }
}

describe('CocinaPOS Menu Worker', () => {
  describe('R2 media upload & retrieval for products, categories, and modifiers', () => {
    it('uploads and serves product, category, and modifier images with deterministic content hash', async () => {
      const { kv, env } = createTestHarness();
      await seedLicense(kv, { licenseKey: 'COCINA-MEDIA-0001', slug: 'tacos-centro' });

      const cases = [
        { kind: 'product', assetId: 'Prod_Taco-1', dataUri: VALID_JPEG_URI, expectedFile: 'product-prod_taco-1.jpg', mime: 'image/jpeg' },
        { kind: 'category', assetId: 'Cat-Tacos', dataUri: VALID_PNG_URI, expectedFile: 'category-cat-tacos.png', mime: 'image/png' },
        { kind: 'modifier', assetId: 'Mod-Guac', dataUri: VALID_WEBP_URI, expectedFile: 'modifier-mod-guac.webp', mime: 'image/webp' },
      ] as const;

      for (const testCase of cases) {
        const uploadReq = new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-0001',
          },
          body: JSON.stringify({
            slug: 'tacos-centro',
            kind: testCase.kind,
            assetId: testCase.assetId,
            dataUri: testCase.dataUri,
          }),
        });

        const res1 = await worker.fetch(uploadReq, env);
        expect(res1.status).toBe(200);
        const body1 = (await res1.json()) as { ok: boolean; url: string; bytes: number };
        expect(body1.ok).toBe(true);
        expect(body1.url).toMatch(
          new RegExp(`^${WORKER_ORIGIN}/api/v1/media/tacos-centro/${testCase.expectedFile}\\?v=[a-f0-9]{12}$`),
        );

        // Identical payload produces identical deterministic ?v= hash
        const res2 = await worker.fetch(
          new Request(`${WORKER_ORIGIN}/api/v1/media`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer COCINA-MEDIA-0001',
            },
            body: JSON.stringify({
              slug: 'tacos-centro',
              kind: testCase.kind,
              assetId: testCase.assetId,
              dataUri: testCase.dataUri,
            }),
          }),
          env,
        );
        const body2 = (await res2.json()) as { ok: boolean; url: string };
        expect(body2.url).toBe(body1.url);

        // Fetch uploaded image back from GET /api/v1/media/:slug/:file
        const getRes = await worker.fetch(new Request(body1.url, { method: 'GET' }), env);
        expect(getRes.status).toBe(200);
        expect(getRes.headers.get('Content-Type')).toBe(testCase.mime);
        expect(getRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
      }

      // Different payload changes the ?v= hash
      const resAlt = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-0001',
          },
          body: JSON.stringify({
            slug: 'tacos-centro',
            kind: 'product',
            assetId: 'prod_taco-1',
            dataUri: VALID_JPEG_ALT_URI,
          }),
        }),
        env,
      );
      const altBody = (await resAlt.json()) as { ok: boolean; url: string };
      expect(altBody.ok).toBe(true);

      const firstAgain = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-0001',
          },
          body: JSON.stringify({
            slug: 'tacos-centro',
            kind: 'product',
            assetId: 'prod_taco-1',
            dataUri: VALID_JPEG_URI,
          }),
        }),
        env,
      );
      const firstAgainBody = (await firstAgain.json()) as { ok: boolean; url: string };
      expect(altBody.url).not.toBe(firstAgainBody.url);
    });

    it('preserves singleton banner/logo/promo URLs and rejects invalid assetId or mismatched magic bytes', async () => {
      const { kv, env } = createTestHarness();
      await seedLicense(kv, { licenseKey: 'COCINA-MEDIA-0002', slug: 'birria-norte' });

      const bannerRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-0002',
          },
          body: JSON.stringify({
            slug: 'birria-norte',
            kind: 'banner',
            dataUri: VALID_JPEG_URI,
          }),
        }),
        env,
      );
      expect(bannerRes.status).toBe(200);
      const bannerJson = (await bannerRes.json()) as { url: string };
      expect(bannerJson.url).toMatch(
        new RegExp(`^${WORKER_ORIGIN}/api/v1/media/birria-norte/banner\\.jpg\\?v=[a-f0-9]{12}$`),
      );

      // Missing assetId for product
      const missingAssetRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-0002',
          },
          body: JSON.stringify({
            slug: 'birria-norte',
            kind: 'product',
            dataUri: VALID_JPEG_URI,
          }),
        }),
        env,
      );
      expect(missingAssetRes.status).toBe(400);
      const missingAssetJson = (await missingAssetRes.json()) as { code: string };
      expect(missingAssetJson.code).toBe('INVALID_ASSET_ID');

      // Mismatched magic bytes (claims PNG, contains ASCII text)
      const badMagicRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-0002',
          },
          body: JSON.stringify({
            slug: 'birria-norte',
            kind: 'logo',
            dataUri: FAKE_PNG_URI,
          }),
        }),
        env,
      );
      expect(badMagicRes.status).toBe(400);
      const badMagicJson = (await badMagicRes.json()) as { code: string };
      expect(badMagicJson.code).toBe('INVALID_IMAGE_BINARY');
    });

    it('enforces per-license daily media upload quota', async () => {
      const { kv, env } = createTestHarness();
      await seedLicense(kv, {
        licenseKey: 'COCINA-MEDIA-QUOTA',
        slug: 'quota-test',
        maxDailyMediaUploads: 2,
      });

      const makeReq = (assetId: string) =>
        new Request(`${WORKER_ORIGIN}/api/v1/media`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer COCINA-MEDIA-QUOTA',
          },
          body: JSON.stringify({
            slug: 'quota-test',
            kind: 'product',
            assetId,
            dataUri: VALID_JPEG_URI,
          }),
        });

      expect((await worker.fetch(makeReq('p1'), env)).status).toBe(200);
      expect((await worker.fetch(makeReq('p2'), env)).status).toBe(200);

      const third = await worker.fetch(makeReq('p3'), env);
      expect(third.status).toBe(429);
      const thirdBody = (await third.json()) as { code: string };
      expect(thirdBody.code).toBe('DAILY_MEDIA_LIMIT_EXCEEDED');
    });
  });

  describe('Slug uniqueness & license listing', () => {
    it('prevents duplicate slugs with 409 SLUG_TAKEN, scans legacy licenses, supports forceReassign, and cleans old slug index on rename', async () => {
      const { kv, env } = createTestHarness();

      // Seed a legacy license WITHOUT slug: secondary index
      await seedLicense(
        kv,
        { licenseKey: 'COCINA-LEGACY-01', slug: 'taqueria-sol' },
        false,
      );

      // Attempting to create a new license on the legacy slug must fail with 409
      const legacyConflict = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ADMIN_SECRET}`,
          },
          body: JSON.stringify({
            licenseKey: 'COCINA-NEW-0002',
            slug: 'taqueria-sol',
          }),
        }),
        env,
      );
      expect(legacyConflict.status).toBe(409);
      const legacyConflictBody = (await legacyConflict.json()) as { code: string; error: string };
      expect(legacyConflictBody.code).toBe('SLUG_TAKEN');
      expect(legacyConflictBody.error).toContain('COCINA-LEGACY-01');

      // Reassigning with forceReassign: true succeeds and deactivates the old license
      const reassignRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ADMIN_SECRET}`,
          },
          body: JSON.stringify({
            licenseKey: 'COCINA-NEW-0002',
            slug: 'taqueria-sol',
            forceReassign: true,
          }),
        }),
        env,
      );
      expect(reassignRes.status).toBe(200);
      const reassignBody = (await reassignRes.json()) as {
        ok: boolean;
        reassignedFrom?: string;
      };
      expect(reassignBody.ok).toBe(true);
      expect(reassignBody.reassignedFrom).toBe('COCINA-LEGACY-01');

      const oldRecord = (await kv.get('license:COCINA-LEGACY-01', 'json')) as { active: boolean };
      expect(oldRecord.active).toBe(false);
      expect(await kv.get('slug:taqueria-sol')).toBe('COCINA-NEW-0002');

      // Another license trying to take taqueria-sol now hits the fast slug: index -> 409
      const indexedConflict = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ADMIN_SECRET}`,
          },
          body: JSON.stringify({
            licenseKey: 'COCINA-THIRD-03',
            slug: 'taqueria-sol',
          }),
        }),
        env,
      );
      expect(indexedConflict.status).toBe(409);

      // Renaming COCINA-NEW-0002 to a new slug deletes old slug:taqueria-sol index
      const renameRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ADMIN_SECRET}`,
          },
          body: JSON.stringify({
            licenseKey: 'COCINA-NEW-0002',
            slug: 'taqueria-luna',
          }),
        }),
        env,
      );
      expect(renameRes.status).toBe(200);
      expect(await kv.get('slug:taqueria-sol')).toBeNull();
      expect(await kv.get('slug:taqueria-luna')).toBe('COCINA-NEW-0002');
    });

    it('lists all licenses sorted by updatedAt desc with usageToday', async () => {
      const { kv, env } = createTestHarness();
      const todayUtc = new Date().toISOString().slice(0, 10);

      await seedLicense(kv, {
        licenseKey: 'COCINA-OLDER-01',
        slug: 'tacos-uno',
        maxDailyPublishes: 20,
        updatedAt: '2026-12-20T08:00:00.000Z',
      });
      await seedLicense(kv, {
        licenseKey: 'COCINA-NEWER-02',
        slug: 'tacos-dos',
        maxDailyPublishes: 50,
        ownerNote: 'Plan Pro',
        updatedAt: '2026-12-26T15:30:00.000Z',
      });
      await kv.put(`usage:COCINA-NEWER-02:${todayUtc}`, '7');

      const listRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${ADMIN_SECRET}` },
        }),
        env,
      );
      expect(listRes.status).toBe(200);
      const data = (await listRes.json()) as {
        ok: boolean;
        count: number;
        licenses: {
          license: { licenseKey: string; slug: string; ownerNote?: string };
          publicUrl: string;
          usageToday: { date: string; count: number; remaining: number };
        }[];
      };

      expect(data.ok).toBe(true);
      expect(data.count).toBe(2);
      expect(data.licenses[0].license.licenseKey).toBe('COCINA-NEWER-02');
      expect(data.licenses[0].publicUrl).toBe('https://menu.cocinapos.mx/tacos-dos');
      expect(data.licenses[0].usageToday).toEqual({
        date: todayUtc,
        count: 7,
        remaining: 43,
      });
      expect(data.licenses[1].license.licenseKey).toBe('COCINA-OLDER-01');
      expect(data.licenses[1].usageToday.count).toBe(0);
    });
  });

  describe('Security hardening: CORS & admin.html controls', () => {
    it('restricts CORS on /api/v1/admin/* while keeping * on public routes', async () => {
      const { env } = createTestHarness();

      // Untrusted origin on admin preflight -> no Access-Control-Allow-Origin
      const evilPreflight = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'OPTIONS',
          headers: { Origin: 'https://evil.example.com' },
        }),
        env,
      );
      expect(evilPreflight.status).toBe(204);
      expect(evilPreflight.headers.get('Access-Control-Allow-Origin')).toBeNull();
      expect(evilPreflight.headers.get('Vary')).toBe('Origin');
      expect(evilPreflight.headers.get('Access-Control-Allow-Methods')).toContain('PUT');

      // Worker own origin allowed
      const workerOriginRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'GET',
          headers: {
            Origin: WORKER_ORIGIN,
            Authorization: `Bearer ${ADMIN_SECRET}`,
          },
        }),
        env,
      );
      expect(workerOriginRes.status).toBe(200);
      expect(workerOriginRes.headers.get('Access-Control-Allow-Origin')).toBe(WORKER_ORIGIN);
      expect(workerOriginRes.headers.get('Vary')).toBe('Origin');

      // PUBLIC_MENU_BASE_URL origin allowed
      const publicBaseRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'OPTIONS',
          headers: { Origin: 'https://menu.cocinapos.mx' },
        }),
        env,
      );
      expect(publicBaseRes.headers.get('Access-Control-Allow-Origin')).toBe(
        'https://menu.cocinapos.mx',
      );

      // Localhost allowed
      const localhostRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/admin/licenses`, {
          method: 'OPTIONS',
          headers: { Origin: 'http://localhost:4173' },
        }),
        env,
      );
      expect(localhostRes.headers.get('Access-Control-Allow-Origin')).toBe(
        'http://localhost:4173',
      );

      // Public /health still has wildcard * and baseline security headers
      const healthRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/health`, {
          method: 'GET',
          headers: { Origin: 'https://any-client.example' },
        }),
        env,
      );
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('Access-Control-Allow-Origin')).toBe('*');
      expect(healthRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(healthRes.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    });

    it('hides admin.html when ENABLE_ADMIN_UI=false and serves hardened headers when enabled', async () => {
      const { r2, env } = createTestHarness();
      await r2.put('web/admin.html', '<html><body>Admin</body></html>', {
        httpMetadata: { contentType: 'text/html; charset=utf-8' },
      });
      await r2.put('web/index.html', '<html><body>Menu</body></html>', {
        httpMetadata: { contentType: 'text/html; charset=utf-8' },
      });

      // Enabled by default
      const enabledRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/admin.html`, { method: 'GET' }),
        env,
      );
      expect(enabledRes.status).toBe(200);
      expect(enabledRes.headers.get('Cache-Control')).toBe('no-store');
      expect(enabledRes.headers.get('X-Frame-Options')).toBe('DENY');
      expect(enabledRes.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
      expect(enabledRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

      // Disabled when ENABLE_ADMIN_UI === 'false' (must return 404, not SPA index.html)
      const disabledEnv: Env = { ...env, ENABLE_ADMIN_UI: 'false' };
      const disabledRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/admin.html`, { method: 'GET' }),
        disabledEnv,
      );
      expect(disabledRes.status).toBe(404);
    });

    it('injects per-store Open Graph metadata into index.html for /:slug links', async () => {
      const { r2, env } = createTestHarness();
      await r2.put(
        'web/index.html',
        '<!DOCTYPE html><html><head><meta name="theme-color" content="#0F4C5C" /><meta name="description" content="Default" /><title>Menú digital — CocinaPOS</title></head><body>App</body></html>',
        { httpMetadata: { contentType: 'text/html; charset=utf-8' } },
      );
      await r2.put(
        'menus/taqueria-perronas.json',
        JSON.stringify({
          protocol: 'COCINA_WEB_MENU_V1',
          slug: 'taqueria-perronas',
          publishedAt: '2026-12-27T00:00:00.000Z',
          store: {
            name: 'Taquería Perronas',
            branchName: 'Centro',
            businessHours: 'Mar a Dom · 6:00 PM – 1:00 AM',
            address: 'Av. Reforma #214',
            heroBannerUrl: 'asset://combo-3-tacos',
            customPrimaryColor: '#C2410C',
            enableWhatsappCart: true,
            allowDeliveryOrders: true,
          },
          categories: [],
          products: [],
          modifierGroups: [],
          diningOptions: [],
        }),
        { httpMetadata: { contentType: 'application/json; charset=utf-8' } },
      );

      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/taqueria-perronas`, { method: 'GET' }),
        env,
      );
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain('<title>Taquería Perronas · Centro — Menú digital</title>');
      expect(html).toContain('property="og:title" content="Taquería Perronas · Centro — Menú digital"');
      expect(html).toContain(
        `property="og:image" content="${WORKER_ORIGIN}/assets/demo/combo-3-tacos.jpg"`,
      );
      expect(html).toContain('name="theme-color" content="#C2410C"');
    });

    it('checks slug availability, blocks reserved/taken slugs, renames with 301 redirect preserving query params, and supports MENU_ROOT_DOMAIN subdomains', async () => {
      const { env, kv, r2 } = createTestHarness({
        MENU_ROOT_DOMAIN: 'cocinapos.mx',
      });

      await kv.put(
        'license:KEY-A',
        JSON.stringify({
          licenseKey: 'KEY-A',
          slug: 'tacos-uno',
          active: true,
          maxProducts: 120,
          maxDailyPublishes: 10,
          maxBytes: 500_000,
          createdAt: '2026-12-27T00:00:00.000Z',
          updatedAt: '2026-12-27T00:00:00.000Z',
        }),
      );
      await kv.put('slug:tacos-uno', 'KEY-A');
      await kv.put(
        'license:KEY-B',
        JSON.stringify({
          licenseKey: 'KEY-B',
          slug: 'tacos-dos',
          active: true,
          maxProducts: 120,
          maxDailyPublishes: 10,
          maxBytes: 500_000,
          createdAt: '2026-12-27T00:00:00.000Z',
          updatedAt: '2026-12-27T00:00:00.000Z',
        }),
      );
      await kv.put('slug:tacos-dos', 'KEY-B');
      await r2.put(
        'web/index.html',
        '<!DOCTYPE html><html><head><meta name="theme-color" content="#0F4C5C" /><meta name="description" content="Default" /><title>Menú digital — CocinaPOS</title></head><body>App</body></html>',
      );
      await r2.put(
        'menus/tacos-uno.json',
        JSON.stringify({
          protocol: 'COCINA_WEB_MENU_V1',
          slug: 'tacos-uno',
          publishedAt: '2026-12-27T00:00:00.000Z',
          store: {
            name: 'Tacos Uno',
            branchName: 'Centro',
            enableWhatsappCart: true,
            allowDeliveryOrders: true,
          },
          categories: [],
          products: [],
          modifierGroups: [],
          diningOptions: [],
        }),
      );

      // Reserved slug blocked
      const reservedRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/slug-availability?slug=admin`),
        env,
      );
      expect(await reservedRes.json()).toEqual({
        ok: true,
        slug: 'admin',
        available: false,
        reason: 'RESERVED',
      });

      // Taken slug blocked for another caller
      const takenRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/slug-availability?slug=tacos-dos`, {
          headers: { Authorization: 'Bearer KEY-A' },
        }),
        env,
      );
      expect(await takenRes.json()).toEqual({
        ok: true,
        slug: 'tacos-dos',
        available: false,
        reason: 'SLUG_TAKEN',
      });

      // Caller's own slug reports ownedByYou: true
      const ownRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/slug-availability?slug=tacos-uno`, {
          headers: { Authorization: 'Bearer KEY-A' },
        }),
        env,
      );
      expect(await ownRes.json()).toEqual({
        ok: true,
        slug: 'tacos-uno',
        available: true,
        ownedByYou: true,
      });

      // Self-service rename migrates snapshot and sets 301 redirect
      const renameRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/license/slug`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer KEY-A',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ slug: 'tacos-nuevo' }),
        }),
        env,
      );
      expect(renameRes.status).toBe(200);
      const renameBody = (await renameRes.json()) as {
        slug: string;
        publicUrl: string;
        redirectCreated: boolean;
        snapshotMigrated: boolean;
      };
      expect(renameBody.slug).toBe('tacos-nuevo');
      expect(renameBody.publicUrl).toBe('https://tacos-nuevo.cocinapos.mx');
      expect(renameBody.redirectCreated).toBe(true);
      expect(renameBody.snapshotMigrated).toBe(true);

      // Old subdomain URL redirects 301 preserving ?mesa= query param
      const redirectRes = await worker.fetch(
        new Request('https://tacos-uno.cocinapos.mx/?mesa=Mesa%204'),
        env,
      );
      expect(redirectRes.status).toBe(301);
      expect(redirectRes.headers.get('Location')).toBe(
        'https://tacos-nuevo.cocinapos.mx/?mesa=Mesa%204',
      );

      // Old menu JSON API redirects 301 to new slug
      const apiRedirectRes = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/menu/tacos-uno`),
        env,
      );
      expect(apiRedirectRes.status).toBe(301);
      expect(apiRedirectRes.headers.get('Location')).toBe(
        `${WORKER_ORIGIN}/api/v1/menu/tacos-nuevo`,
      );

      // New subdomain serves OG metadata directly
      const newSubRes = await worker.fetch(
        new Request('https://tacos-nuevo.cocinapos.mx/'),
        env,
      );
      expect(newSubRes.status).toBe(200);
      const newHtml = await newSubRes.text();
      expect(newHtml).toContain('property="og:url" content="https://tacos-nuevo.cocinapos.mx"');

      // 2nd rename within 30 days allowed; 3rd is blocked with 429 SLUG_RENAME_LIMIT
      const renameRes2 = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/license/slug`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer KEY-A',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ slug: 'tacos-final' }),
        }),
        env,
      );
      expect(renameRes2.status).toBe(200);

      const renameRes3 = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/api/v1/license/slug`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer KEY-A',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ slug: 'tacos-exceso' }),
        }),
        env,
      );
      expect(renameRes3.status).toBe(429);
      const limitBody = (await renameRes3.json()) as { code: string };
      expect(limitBody.code).toBe('SLUG_RENAME_LIMIT');
    });
  });
});
