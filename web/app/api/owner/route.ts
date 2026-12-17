import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
    credentials,
    cookieOptions,
    lifetime,
    ownerId,
    sessionName,
    signSession,
    validAction,
} from '@/lib/owner';

export const dynamic = 'force-dynamic';
const handshake = '__Host-e90-login';
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };

function redirect(location: string) {
    return new NextResponse(null, { status: 303, headers: { ...headers, Location: location } });
}

function finish(message: string, secret?: string) {
    const response = redirect(message ? '/?login=' + message : '/');
    response.cookies.set(handshake, '', { ...cookieOptions, maxAge: 0 });
    response.cookies.set(sessionName, secret ? signSession(secret, Date.now() + lifetime * 1000) : '', {
        ...cookieOptions,
        maxAge: secret ? lifetime : 0,
    });
    return response;
}

export async function GET(request: Request) {
    const config = credentials();
    if (!config) return finish('setup');
    const params = new URL(request.url).searchParams;
    if (params.has('start')) {
        const verifier = randomBytes(32).toString('base64url');
        const state = randomBytes(32).toString('base64url');
        // GitHub uses the single callback URL registered for this OAuth app.
        const query = new URLSearchParams({
            client_id: config.id,
            state,
            scope: '',
            code_challenge_method: 'S256',
            code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        });
        const response = redirect('https://github.com/login/oauth/authorize?' + query);
        response.cookies.set(handshake, state + '.' + verifier, { ...cookieOptions, maxAge: 600 });
        return response;
    }
    const [state, verifier] = cookies().get(handshake)?.value.split('.') ?? [];
    const code = params.get('code');
    if (!code || !state || !verifier || params.get('state') !== state) return finish('failed');
    try {
        const token = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            cache: 'no-store',
            redirect: 'error',
            headers: { Accept: 'application/json' },
            body: new URLSearchParams({
                client_id: config.id,
                client_secret: config.secret,
                code,
                code_verifier: verifier,
            }),
        });
        if (!token.ok) return finish('failed');
        const { access_token } = await token.json();
        if (!access_token) return finish('failed');
        const profile = await fetch('https://api.github.com/user', {
            cache: 'no-store',
            redirect: 'error',
            headers: { Authorization: 'Bearer ' + access_token, 'User-Agent': 'E90-Garage' },
        });
        if (!profile.ok) return finish('failed');
        if ((await profile.json()).id !== ownerId) return finish('denied');
        return finish('', config.secret);
    } catch {
        return finish('failed');
    }
}

export async function POST(request: Request) {
    if (!validAction(request)) return new NextResponse(null, { status: 403 });
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(sessionName, '', { ...cookieOptions, maxAge: 0 });
    return response;
}
