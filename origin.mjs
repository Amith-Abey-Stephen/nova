// Loaded before the theme's dev/seed.mjs (node --import ./origin.mjs). The seed sends its LOCAL_URL as the
// Origin header, and Ghost refuses one with a path in it, such as http://localhost:2369/nova. Send just the origin.
const send = globalThis.fetch;

globalThis.fetch = (input, init = {}) => {
    const headers = new Headers(init.headers);
    const origin = headers.get('origin');
    if (!origin) return send(input, init);
    headers.set('origin', new URL(origin).origin);
    return send(input, { ...init, headers });
};
