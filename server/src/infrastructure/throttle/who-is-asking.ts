export function whoIsAsking(req: { headers?: Record<string, unknown>; body?: unknown; ip?: string }): string {
    const auth = req.headers?.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        const sub = jwtSubject(auth.slice('Bearer '.length));
        if (sub) return `user:${sub}`;
    }
    const initData = (req.body as { initData?: unknown } | undefined)?.initData;
    if (typeof initData === 'string') {
        const telegramId = telegramUserId(initData);
        if (telegramId) return `telegram:${telegramId}`;
    }
    return `ip:${req.ip ?? 'unknown'}`;
}

function jwtSubject(token: string): string | null {
    try {
        const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString());
        return payload?.sub != null ? String(payload.sub) : null;
    } catch {
        return null;
    }
}

function telegramUserId(initData: string): string | null {
    try {
        const id = JSON.parse(new URLSearchParams(initData).get('user') ?? 'null')?.id;
        return id != null ? String(id) : null;
    } catch {
        return null;
    }
}