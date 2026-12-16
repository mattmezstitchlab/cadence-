export async function callHandler(handler, request) {
  const url = new URL(request.url);
  const query = {};
  for (const [key, value] of url.searchParams) query[key] = value;
  const headers = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  let body = {};
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const raw = await request.text();
    if (raw.length > 6_000_000)
      return Response.json({ error: 'Envoi trop volumineux.' }, { status: 413 });
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return Response.json({ error: 'Requête illisible.' }, { status: 400 });
      }
    }
  }
  const req = { method: request.method, query, body, headers, url: request.url };
  let status = 200;
  const sent = new Headers();
  let payload;
  let ended = false;
  const res = {
    status(code) {
      status = code;
      return this;
    },
    setHeader(key, value) {
      sent.set(key, value);
      return this;
    },
    json(data) {
      payload = JSON.stringify(data);
      if (!sent.has('content-type')) sent.set('content-type', 'application/json; charset=utf-8');
      ended = true;
      return this;
    },
    end() {
      ended = true;
      return this;
    },
  };
  await handler(req, res);
  if (!ended) {
    status = 500;
    payload = JSON.stringify({ error: 'Réponse vide.' });
    sent.set('content-type', 'application/json; charset=utf-8');
  }
  return new Response(status === 204 ? null : payload, { status, headers: sent });
}
