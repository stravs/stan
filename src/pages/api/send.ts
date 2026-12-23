import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

const MAX = 50_000;

export const POST: APIRoute = async ({ request }) => {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!(await env.SEND_LIMIT.limit({ key: ip })).success) return new Response(null, { status: 429 });

  // JSON only: a form on another site cannot send this without the browser asking first.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return new Response(null, { status: 415 });
  const text = await request.json().then((b: any) => b?.text, () => null);
  if (typeof text !== 'string' || !text.trim() || text.length > MAX) return new Response(null, { status: 400 });

  const from = import.meta.env.DEV ? 'rafting@example.com' : env.SENDER;
  if (!from) return new Response('Missing sender address', { status: 503 });

  try {
    await env.EMAIL.send({ from, to: env.RECIPIENT, subject: 'Adventure Rafting: odgovori', text });
  } catch (e) {
    console.error('Email failed:', (e as { code?: string }).code, (e as Error).message);
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 204 });
};
