export function airportMiddleware(handler) {
  return async (request, reply, next) => {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname;
    if (path !== '/api' && !path.startsWith('/api/')) return next();
    const controller = new AbortController();
    const cancel = () => { if (!reply.writableEnded) controller.abort(); };
    reply.on('close', cancel);
    try {
      const result = await handler({
        rawPath: path, rawQueryString: url.search.slice(1),
        requestContext: { http: { method: request.method } }, signal: controller.signal,
      });
      if (reply.destroyed) return;
      reply.writeHead(result.statusCode, result.headers);
      reply.end(result.body);
    } catch {
      if (!reply.destroyed) {
        reply.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        reply.end(JSON.stringify({ error: 'Request failed. Try again.' }));
      }
    } finally {
      reply.off('close', cancel);
    }
  };
}