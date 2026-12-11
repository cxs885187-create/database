# Vercel entry point

This deployment provides a fixed HTTPS entry point for the existing vocabulary application.
The FastAPI application, spaCy model, MCP processes and persistent SQLite database continue
to run on the Ubuntu server. Cloudflare Tunnel is not required.

All browser routes pass through `api/proxy.mjs`. The proxy streams responses, preserves
HTTP Basic authentication, and connects to a separate Nginx virtual host using TLS and
a private origin credential. The origin certificate is explicitly trusted rather than
disabling certificate verification. Existing Nginx virtual hosts are left unchanged.

The server needs the Vercel host in its `ALLOWED_HOSTS` setting. Nginx supplies the public
HTTPS hostname to FastAPI so the existing same-origin write protection still works.

Before deployment, configure `VOCABULARY_ORIGIN_IP`, `VOCABULARY_ORIGIN_KEY` and
`VOCABULARY_ORIGIN_CA` as encrypted Vercel environment variables matching the server
origin. Do not commit origin credentials or place them under `public/`. Never include
the LLM API key or vocabulary database in a Vercel deployment.

Deploy this directory rather than the repository root. The local application and the
submission ZIP are independent of this Vercel entry point. The returned deployment URL
does not rotate when the Ubuntu application restarts. The project is managed in the
owner's Vercel account and the public project domain is `database-cxs885187.vercel.app`.

The Vercel project uses this directory as its repository root and
`codex/database-vercel` as its production branch. GitHub `master` is unchanged.
On the server, `vocabulary.service` remains enabled and `vocabulary-tunnel.service`
is disabled. Only the dedicated `vocabulary-vercel` Nginx virtual host is added;
the existing HippoArk site configurations are retained.

The migration was checked with a real browser: HTTP Basic login, the full vocabulary
table with 106 words, model health and a live Agent ranking request all worked
through the fixed Vercel domain after the old tunnel was stopped.
