# Security Policy

## Reporting a Vulnerability

Please do not open a public GitHub issue for security vulnerabilities.
Report security issues privately via GitHub Security Advisories on `vaportown/vaportown` or email `security@vapor.town`.

## Public Repository Guarantees

- No production Cloudflare account IDs, D1 database IDs, API tokens, or session secrets are stored in git.
- All pull request CI runs with `permissions: contents: read` and zero access to deployment secrets.
- Production deployments run exclusively from `main` after passing CI, with SHA-pinned GitHub Actions and pre-mutation recovery receipts.
