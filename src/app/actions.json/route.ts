import { NextResponse } from 'next/server';
import { SOLANA_ACTIONS_HEADERS } from '@/lib/solanaActions';

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: '/buy/*',
          apiPath: '/api/actions/buy/*',
        },
        {
          pathPattern: '/api/actions/buy/*',
          apiPath: '/api/actions/buy/*',
        },
      ],
    },
    {
      status: 200,
      headers: SOLANA_ACTIONS_HEADERS,
    }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: SOLANA_ACTIONS_HEADERS,
  });
}
