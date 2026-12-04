import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getActionsManifest, OPTIONS as optionsActionsManifest } from '@/app/actions.json/route';
import {
  GET as getBlinkBuy,
  OPTIONS as optionsBlinkBuy,
  POST as postBlinkBuy,
} from '@/app/api/actions/buy/[symbol]/route';

describe('Solana Actions manifest (/actions.json)', () => {
  it('returns valid Solana Actions manifest with CORS and version headers', async () => {
    const res = await getActionsManifest();
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('x-action-version')).toBeTruthy();
    expect(res.headers.get('x-blockchain-ids')).toContain('solana:');

    const body = (await res.json()) as { rules: Array<{ pathPattern: string; apiPath: string }> };
    expect(Array.isArray(body.rules)).toBe(true);
    expect(body.rules.some((r) => r.apiPath.includes('/api/actions/buy/'))).toBe(true);
  });

  it('handles CORS preflight OPTIONS on /actions.json', async () => {
    const res = await optionsActionsManifest();
    expect([200, 204]).toContain(res.status);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });
});

describe('Solana Blink buy endpoint (/api/actions/buy/[symbol])', () => {
  it('returns Solana Actions CORS headers on OPTIONS preflight', async () => {
    const res = await optionsBlinkBuy();
    expect([200, 204]).toContain(res.status);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('x-action-version')).toBeTruthy();
  });

  it('returns HTTP 400 on unknown asset ticker', async () => {
    const req = new NextRequest('https://slice.example/api/actions/buy/FAKECOIN');
    const res = await getBlinkBuy(req, { params: Promise.resolve({ symbol: 'FAKECOIN' }) });
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('returns HTTP 400 on invalid negative or zero amountUsd', async () => {
    const req = new NextRequest('https://slice.example/api/actions/buy/NVDAx?amountUsd=0');
    const res = await getBlinkBuy(req, { params: Promise.resolve({ symbol: 'NVDAx' }) });
    expect(res.status).toBe(400);
  });

  it('returns spec-compliant Blink GET payload for NVDAx with quick buy actions', async () => {
    const req = new NextRequest('https://slice.example/api/actions/buy/NVDAx?amountUsd=25');
    const res = await getBlinkBuy(req, { params: Promise.resolve({ symbol: 'NVDAx' }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('x-action-version')).toBeTruthy();
    expect(res.headers.get('x-blockchain-ids')).toContain('solana:');

    const body = (await res.json()) as {
      type: string;
      icon: string;
      title: string;
      description: string;
      label: string;
      links?: { actions?: Array<{ label: string; href: string }> };
    };
    expect(body.type).toBe('action');
    expect(body.title).toContain('Nvidia');
    expect(body.icon).toMatch(/^https?:\/\//);
    expect(body.links?.actions?.length).toBeGreaterThanOrEqual(3);
  });

  it('returns HTTP 400 on POST with missing or invalid Solana wallet pubkey', async () => {
    const req = new NextRequest('https://slice.example/api/actions/buy/NVDAx?amountUsd=25', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'not-a-valid-solana-pubkey' }),
    });
    const res = await postBlinkBuy(req, { params: Promise.resolve({ symbol: 'NVDAx' }) });
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });
});
