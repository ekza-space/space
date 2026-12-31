# Reporting a security issue

Use the repository's **Security → Report a vulnerability** option when available. If it is unavailable, contact the project maintainers privately through [Ekza](https://ekza.io/) to request a secure reporting channel. Keep sensitive details out of public issues, discussions and pull requests.

Include the affected component, revision, impact and a minimal local reproduction with synthetic data. Remove authentication headers, cookies, tokens, private keys, personal details and chat transcripts. Do not test against other users or live services.

The Compute pilot uses ephemeral credentials, an isolated PostgreSQL instance and loopback HTTP. Keep it on a trusted local machine. The pilot has no public enrolment or financial settlement endpoint.
