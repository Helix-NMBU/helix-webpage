# Per-member Drive and Chat search

19 December 2026 · HELIX-52

The maintainer chose search across the member’s Drive and Google Chat. No Workspace administrator approval, OAuth verification outcome or test grants have been established. No scopes have been granted. Keep the integration disabled until Workspace and provider reviews are complete.

## Authorization

Use incremental [Google web server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) bound to the authenticated Helix member, Google subject, one-time state, PKCE and an exact registered callback. Validate the returned Google identity against the verified Workspace account on the server. Refuse a personal or different account. Keep refresh tokens encrypted and scoped to the member and integration. Keep Gmail access independent. Avoid domain-wide delegation and shared service accounts.

| Member intent | Google methods and OAuth scopes | Limits and controls |
| --- | --- | --- |
| Find and summarize Drive files | [files.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) and [download or export](https://developers.google.com/workspace/drive/api/guides/manage-downloads) with drive.readonly | Enumerate shared drives within the user’s permissions. Follow page tokens and surface incomplete searches. Recheck capabilities.canDownload before reading. Native exports are limited to 10 MB. |
| Find relevant conversations | [spaces.list](https://developers.google.com/workspace/chat/api/reference/rest/v1/spaces/list) with chat.spaces.readonly, then [messages.list](https://developers.google.com/workspace/chat/api/reference/rest/v1/spaces.messages/list) with chat.messages.readonly | Search joined spaces only. Message listing filters by date and thread. Match text within a bounded window, paginate and show the coverage and missing spaces. |
| Reply in an existing thread | [messages.create](https://developers.google.com/workspace/chat/api/reference/rest/v1/spaces.messages/create) with chat.messages.create requested separately | Require approval of recipient, space, thread and exact text. Use REPLY_MESSAGE_OR_FAIL and the same requestId for an identical retry. |

All scopes above use the https://www.googleapis.com/auth/ prefix. The narrower drive.file scope only covers explicitly shared or app-created files and cannot meet general search. [Drive scope guidance](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) classifies drive.readonly as restricted. Confirm eligibility, internal audience, Workspace app controls, applicable verification and any security assessment for server transmission before processing data. Enable the Drive and Chat APIs only after approval.

## Proposed operating limits

Start with plain text, text-based PDF and Google Docs exported as text. Exclude attachments, shortcuts, password-protected files and unsupported formats. Prefer a smaller processing cap than the export ceiling. Ask the member to narrow broad queries. Show the source and request consent before sharing excerpts with the model. Source access must be checked again for every read. Discard snippets on account change or revocation.

On a denied scope, report which source was skipped. On an expired grant, refresh once. On revocation, delete local credentials and offer reconnection. Respect Retry-After and bounded backoff on quota or transient failures. Preserve partial-result warnings and never report inaccessible data as zero matches. Verify with two distinct test identities, a revoked file, a removed space membership and a denied send scope.
