# Reporting a security problem

Please use the repository's **Security → Report a vulnerability** feature when available. If private reporting is unavailable, open a minimal issue requesting a private contact method and omit technical details until a private channel is available.

Share the affected version, operating system, observed impact and the smallest safe reproduction privately. Do not share passwords, tokens, browser profiles, session.url or unredacted history files.

The current release line is the primary target for fixes. Older builds can be reported, but support for older releases is not guaranteed.

## Local behavior

The Windows UI uses a local loopback service. The session URL is private to the current process. Treat exported data as potentially sensitive because it includes image references and platform information. The application checks metadata. It does not establish that a registry, image or its contents are trustworthy.

See [Data and migration](docs/data.md) for storage details.
