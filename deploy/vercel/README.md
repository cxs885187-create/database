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

Before deployment, provision a private `origin.json` in this directory with `ip`, `key`
and `ca` fields matching the server origin. This file is excluded from Git and bundled
only with the server function. Never place it under `public/`, and never include the
LLM API key or vocabulary database in a Vercel deployment.

Deploy this directory rather than the repository root. The local application and the
submission ZIP are independent of this Vercel entry point. The returned deployment URL
does not rotate when the Ubuntu application restarts. Claim the project to manage its
ownership and future deployments.
