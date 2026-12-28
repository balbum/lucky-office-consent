# Lucky Office OAuth 2.1 Consent UI

Static HTTPS OAuth 2.1 authorization & consent frontend for **럭키 비서실**, hosted on GitHub Pages.

## Endpoints

- Landing / Account Status: `https://balbum.github.io/lucky-office-consent/`
- OAuth 2.1 Consent Screen: `https://balbum.github.io/lucky-office-consent/oauth/consent`

## Architecture

- Zero-build static HTML/CSS/ESM (`@supabase/supabase-js@2` via `esm.sh`).
- Uses only public Supabase client configuration (`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`).
- Serves `oauth/consent.html` directly at `/lucky-office-consent/oauth/consent` (without a conflicting `oauth/consent/` directory) so `?authorization_id=...` is preserved without trailing-slash redirects.
- Includes `404.html` fallback to redirect `/lucky-office-consent/oauth/consent/` (with trailing slash) to `/lucky-office-consent/oauth/consent` while preserving `location.search`.
