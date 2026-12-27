import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OnlineMenuInlineMediaEntry } from '@/domain/online-menu/onlineMenu';
import {
  clearUploadedMediaCache,
  uploadCatalogInlineMediaToCloud,
  uploadOnlineMenuMedia,
} from './onlineMenuClient';

describe('onlineMenuClient media uploads', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearUploadedMediaCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sends kind=product and assetId to POST /api/v1/media', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body ?? '{}')) as {
        slug: string;
        kind: string;
        assetId?: string;
        dataUri: string;
      };
      expect(parsedBody).toEqual({
        slug: 'tacos-centro',
        kind: 'product',
        assetId: 'prod-asada-1',
        dataUri: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      });
      return new Response(
        JSON.stringify({
          ok: true,
          url: 'https://api.example.com/api/v1/media/tacos-centro/product-prod-asada-1.jpg?v=abcdef012345',
          bytes: 12,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await uploadOnlineMenuMedia({
      endpointBaseUrl: 'https://api.example.com/',
      licenseKey: 'COCINA-TEST-1234',
      slug: 'Tacos Centro',
      kind: 'product',
      assetId: 'prod-asada-1',
      dataUri: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    });

    expect(result).toEqual({
      ok: true,
      url: 'https://api.example.com/api/v1/media/tacos-centro/product-prod-asada-1.jpg?v=abcdef012345',
      bytes: 12,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uploads catalog media in batches, caches unchanged entries, and handles partial failures gracefully', async () => {
    let callCount = 0;
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      callCount += 1;
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        kind: string;
        assetId?: string;
      };
      if (body.assetId === 'prod-fail') {
        return new Response(
          JSON.stringify({ ok: false, code: 'MEDIA_TOO_LARGE', error: 'Muy grande' }),
          { status: 413, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const filePart = body.assetId ? `${body.kind}-${body.assetId}` : body.kind;
      return new Response(
        JSON.stringify({
          ok: true,
          url: `https://api.example.com/api/v1/media/mi-local/${filePart}.jpg?v=1234567890ab`,
          bytes: 100,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const entries: OnlineMenuInlineMediaEntry[] = [
      {
        overrideKey: 'logo',
        kind: 'logo',
        dataUri: 'data:image/png;base64,iVBORw0KGgo=',
        label: 'Logo',
      },
      {
        overrideKey: 'product:prod-ok',
        kind: 'product',
        assetId: 'prod-ok',
        dataUri: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        label: 'Taco OK',
      },
      {
        overrideKey: 'product:prod-fail',
        kind: 'product',
        assetId: 'prod-fail',
        dataUri: 'data:image/jpeg;base64,/9j/4AAQSkZJAA==',
        label: 'Taco Fail',
      },
    ];

    const firstPass = await uploadCatalogInlineMediaToCloud({
      endpointBaseUrl: 'https://api.example.com',
      licenseKey: 'COCINA-TEST-1234',
      slug: 'mi-local',
      entries,
      concurrency: 2,
    });

    expect(firstPass.uploadedCount).toBe(2);
    expect(firstPass.cachedCount).toBe(0);
    expect(firstPass.failedCount).toBe(1);
    expect(firstPass.overrides).toEqual({
      logo: 'https://api.example.com/api/v1/media/mi-local/logo.jpg?v=1234567890ab',
      'product:prod-ok':
        'https://api.example.com/api/v1/media/mi-local/product-prod-ok.jpg?v=1234567890ab',
    });
    expect(callCount).toBe(3);

    // Second pass: the 2 succeeded entries come straight from cache, only the failed entry retries
    const secondPass = await uploadCatalogInlineMediaToCloud({
      endpointBaseUrl: 'https://api.example.com',
      licenseKey: 'COCINA-TEST-1234',
      slug: 'mi-local',
      entries,
      concurrency: 2,
    });

    expect(secondPass.cachedCount).toBe(2);
    expect(secondPass.uploadedCount).toBe(0);
    expect(secondPass.failedCount).toBe(1);
    expect(callCount).toBe(4); // only 1 additional fetch for the uncached failed item
  });
});
