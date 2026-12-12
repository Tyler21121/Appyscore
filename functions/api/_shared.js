
export function allowed(request, env) {
    try {
        const configured = new URL(
            env.SITE_ORIGIN.trim()
        ).origin;

        const actual = new URL(request.url).origin;
        const origin = request.headers.get('Origin');
        const contentType =
            request.headers.get('Content-Type') || '';

        return actual === configured
            && origin === configured
            && contentType.toLowerCase()
                .startsWith('application/json');
    } catch {
        return false;
    }
}
