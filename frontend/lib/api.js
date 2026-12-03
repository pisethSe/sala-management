// Browser-side JSON fetch helper for the NestJS API. Throws an Error with the
// server's message on failure. Every request carries the Supabase session's
// access token as a Bearer header; the API verifies it against the JWKS.
import { createClient } from '@/lib/supabase/client';

const supabase = createClient();
const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// A free Render instance sleeps after ~15 minutes idle; the first request then
// waits for it to boot. Give it a generous timeout and retry the transient
// failures a cold start produces, so the user never sees a network error.
const TIMEOUT_MS = 75_000;
const RETRY_DELAYS_MS = [1_000, 3_000, 7_000];
const TRANSIENT_STATUS = new Set([502, 503, 504]);
// Only replay requests that are safe to repeat. A POST that timed out may have
// created its row already, so retrying it could duplicate a student.
const RETRYABLE_METHODS = new Set(['GET', 'PUT']);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function send(method, url, body, session){
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(base + url, {
      method, cache:'no-store', signal: controller.signal,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type':'application/json' }),
        ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { res, json };
  } finally {
    clearTimeout(timer);
  }
}

// A dropped connection or a 5xx from Render's proxy is retried; a request that
// hit the timeout is not (the server is already too slow to be useful), and
// real API errors (400, 401, 404, …) are thrown straight away.
const isTransient = error => error instanceof TypeError;

export async function api(method, url, body){
  const { data: { session } } = await supabase.auth.getSession();
  const delays = RETRYABLE_METHODS.has(method) ? RETRY_DELAYS_MS : [];

  for (let attempt = 0; ; attempt++){
    const lastAttempt = attempt === delays.length;
    try {
      const { res, json } = await send(method, url, body, session);
      if (res.ok) return json;
      const error = new Error(json.error || res.statusText);
      if (lastAttempt || !TRANSIENT_STATUS.has(res.status)) throw error;
    } catch (error) {
      if (lastAttempt || !isTransient(error)) throw error;
    }
    await sleep(delays[attempt]);
  }
}
