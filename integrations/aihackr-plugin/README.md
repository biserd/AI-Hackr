# AIHackr OAuth plugin package

MCP endpoint: `https://aihackr.com/mcp`, Streamable HTTP.

Select OAuth in an MCP client that supports account linking. The server's 401 challenge points to protected-resource discovery; the authorization server publishes authorization-code + S256 PKCE, token/refresh/revocation and client-registration endpoints. Sign in with your existing AIHackr email account, inspect the application's domain and callback destination, and explicitly approve the permissions. No application secret or customer token belongs in this package.

ChatGPT can use its public Client ID Metadata Document at `https://chatgpt.com/oauth/client.json`; DCR is available for compatible clients. AIHackr's CIMD trust policy currently accepts ChatGPT metadata URLs only. Other clients can register with DCR. Public clients use token endpoint auth `none`; confidential clients may use the library's supported secret methods but still require S256 PKCE at AIHackr. Native loopback callbacks are supported and clearly marked on the consent page.

Scopes: `account:read`, `web:read`, `crawl:read`, `crawl:write`. Optional `offline_access` allows rotating refresh tokens for up to 30 days. Access tokens expire after 15 minutes. Disconnect at https://aihackr.com/connections to revoke that application's access and refresh tokens immediately. Already-running requests may finish.

The MCP configuration declares OAuth with ChatGPT CIMD preference, the canonical resource and the permissions used by the browser and crawl tools. It follows the OpenAI submission configuration. Account linking also supports dynamic registration for compatible clients.

The server exposes the eight official Cloudflare OSS browser/crawl tools plus AIHackr's `get_account` profile tool. Upstream handlers remain unchanged at commit `a21972e219289337731a066befb5c66886b9ce7b`. OAuth uses the official `@cloudflare/workers-oauth-provider` library, with its KV-shaped storage interface backed by the existing SQLite Durable Object.

## Try one page

Ask “Summarize https://example.com in one sentence and cite the page.” One successful Markdown read costs one credit. No crawl or profile lookup is needed. For a single page, start with Markdown and reuse the result for follow-up questions.

Version 0.9.0 keeps the published endpoint and OAuth permissions. It updates tool selection, polling, error recovery and starter prompts. Contact hello@aitracker.com for support.
