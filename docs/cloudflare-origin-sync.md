# Automatic Cloudflare Quick Tunnel origin sync

The Windows host writes the current Leo API tunnel origin to:
%LOCALAPPDATA%\PolskiSwiatKids\leo-tunnel-url.txt.

Run the script once with `-Configure` to save the Cloudflare Account ID, Worker script name, and a dedicated API token. The token must be scoped to the account and have Workers Scripts Write permission. It is stored using Windows DPAPI for the current Windows user; it is never committed, printed, or logged.

Then run with `-InstallTask`. A separate hidden scheduled task checks the Leo API health endpoint and synchronizes the Worker `LOCAL_AI_ORIGIN` binding when the tunnel address changes. It does not modify the existing Watchdog or AutoUpdate tasks.

The updater validates that the URL is an HTTPS `*.trycloudflare.com` origin and that Leo reports a healthy model, Ollama connection, API proxy authentication, and data proxy authentication before contacting Cloudflare. It targets only the Worker setting named `LOCAL_AI_ORIGIN`; the public website URL is never used as the API origin.

## Fail-closed behavior

The legacy Script and Version Settings endpoint can inherit secrets only from the most recently uploaded version, which may differ from the deployed version. Therefore, if the Worker settings contain any `secret_text` or `inherit` binding, the script refuses to PATCH and reports only binding names. It does not rewrite secret bindings, send secret values, or change any Cloudflare settings in that case.

This means automatic origin updates are currently supported only for Workers without secret or inherited bindings. For a Worker that uses secrets, update `LOCAL_AI_ORIGIN` manually until a version-aware workflow has been implemented and tested. Do not install this task expecting it to update a secret-bearing production Worker automatically.

When an update is allowed, the script verifies the returned `LOCAL_AI_ORIGIN` value and checks that all other returned bindings are unchanged. A successful health check alone never authorizes a Cloudflare update if the binding safety gate fails.

Run once manually with `-Once` to test. Logs contain status messages only, never the API token.

Cloudflare currently marks the legacy settings endpoint as deprecated. Migration to the newer Worker management/version API is a separate follow-up and must preserve deployed-version bindings explicitly.
