# Automatic Cloudflare Quick Tunnel origin sync

The Windows host writes the current Leo API tunnel origin to:
%LOCALAPPDATA%\PolskiSwiatKids\leo-tunnel-url.txt.

Run the script once with -Configure to save the Cloudflare Account ID, Worker script name, and a dedicated API token. The token must be scoped to the account and have Workers Scripts Write permission. It is stored using Windows DPAPI for the current Windows user; it is never committed, printed, or logged.

Then run with -InstallTask. A separate hidden scheduled task checks the Leo API health endpoint and synchronizes the Worker LOCAL_AI_ORIGIN binding when the tunnel address changes. It does not modify the existing Watchdog or AutoUpdate tasks.

The updater validates that the URL is an HTTPS *.trycloudflare.com origin and that Leo reports a healthy model, Ollama connection, API proxy authentication, and data proxy authentication before changing Cloudflare. It changes only the Worker setting named LOCAL_AI_ORIGIN and verifies that all other returned bindings remain unchanged; the public website URL is not used as the API origin.\n\nSafety gate: if the Worker settings contain any secret_text or inherit binding, the script refuses to PATCH and reports the binding names. This is intentional: the legacy Script and Version Settings endpoint can inherit secrets only from the most recently uploaded version, which may not be the deployed version. The updater does not rewrite secret bindings to inherit/latest and does not attempt an automatic update in this case. Use a reviewed version-aware workflow or update LOCAL_AI_ORIGIN manually until that workflow is implemented.

Run once manually with -Once to test. Logs contain status messages only, never the API token.

Cloudflare API endpoint: PATCH Worker Script and Version Settings. Cloudflare currently marks this legacy endpoint deprecated; review the API before migrating to a newer Worker management API.
