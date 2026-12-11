import https from 'node:https';
// Only origin connection settings are stored on Vercel. The LLM key and SQLite
// data stay on the Ubuntu server.
const origin = {
  ip: process.env.VOCABULARY_ORIGIN_IP,
  key: process.env.VOCABULARY_ORIGIN_KEY,
  ca: process.env.VOCABULARY_ORIGIN_CA,
};
if (!origin.ip || !origin.key || !origin.ca) throw new Error('Missing vocabulary origin configuration');
const hopHeaders = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
]);

export default async function proxy(req, res) {
  const host = req.headers.host || '';
  if (!/^[a-z0-9-]+\.vercel\.app$/i.test(host)) {
    res.statusCode = 400;
    res.end('Invalid website host');
    return;
  }

  const url = new URL(req.url, `https://${host}`);
  const path = String(req.query?.__vocabulary_path ?? url.searchParams.get('__vocabulary_path') ?? '');
  url.searchParams.delete('__vocabulary_path');
  const query = url.searchParams.toString();
  const requestPath = '/' + path.replace(/^\/+/, '') + (query ? '?' + query : '');

  const headers = {};
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined && !hopHeaders.has(name) && !name.startsWith('x-vercel-')) {
      headers[name] = value;
    }
  }
  headers.host = 'vocabulary-origin.internal';
  headers['x-vocabulary-origin-key'] = origin.key;
  headers['x-vocabulary-forwarded-host'] = host;
  headers['x-forwarded-proto'] = 'https';
  headers['accept-encoding'] = 'identity';
  delete headers['content-length'];

  // Vercel may supply a parsed body; otherwise consume the original incoming stream.
  let body;
  if (req.body !== undefined) {
    body = Buffer.isBuffer(req.body) ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  } else {
    const chunks = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    body = Buffer.concat(chunks);
  }
  if (body.length) headers['content-length'] = body.length;

  await new Promise((resolve) => {
    const upstream = https.request({
      hostname: origin.ip,
      port: 443,
      servername: 'vocabulary-origin.internal',
      ca: origin.ca,
      rejectUnauthorized: true,
      method: req.method,
      path: requestPath,
      headers,
      timeout: 280_000,
    }, (response) => {
      res.statusCode = response.statusCode || 502;
      for (const [name, value] of Object.entries(response.headers)) {
        if (value !== undefined && !hopHeaders.has(name)) res.setHeader(name, value);
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.flushHeaders();
      response.pipe(res);
      response.on('end', resolve);
      response.on('error', () => { res.destroy(); resolve(); });
    });
    upstream.on('timeout', () => upstream.destroy(new Error('Origin timeout')));
    upstream.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ detail: 'The database server is temporarily unavailable. Please retry.' }));
      } else res.destroy();
      resolve();
    });
    res.on('close', () => { upstream.destroy(); resolve(); });
    upstream.end(body);
  });
}
