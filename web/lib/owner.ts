import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

// Immutable GitHub user ID of JonathanAlexMasc.
export const ownerId = 94260151;
export const sessionName = '__Host-e90-owner';
export const lifetime = 8 * 60 * 60;
export const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };

export function credentials() {
    const id = process.env.GARAGE_GITHUB_CLIENT_ID;
    const secret = process.env.GARAGE_GITHUB_CLIENT_SECRET;
    if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') return null;
    return id && secret && secret.length >= 24 ? { id, secret } : null;
}

export function signSession(secret: string, expires: number) {
    const mac = createHmac('sha256', secret)
        .update('garage-owner-v1:' + ownerId + ':' + expires)
        .digest('base64url');
    return expires + '.' + mac;
}

export function isOwner() {
    const config = credentials();
    const token = cookies().get(sessionName)?.value;
    if (!config || !token) return false;
    const expires = Number(token.split('.')[0]);
    if (!Number.isSafeInteger(expires) || expires <= Date.now()) return false;
    const expected = Buffer.from(signSession(config.secret, expires));
    const received = Buffer.from(token);
    return received.length === expected.length && timingSafeEqual(received, expected);
}

export function validAction(request: Request) {
    // Custom header requires a preflight on cross-origin requests. No CORS grants.
    return (
        request.headers.get('x-garage-action') === '1' &&
        (!request.headers.has('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin')
    );
}

export function denyUnlessOwner(request: Request) {
    if (!validAction(request) || !isOwner()) {
        return NextResponse.json(
            { error: 'Owner sign-in required. Refresh and sign in again.' },
            { status: 403 },
        );
    }
    return null;
}
