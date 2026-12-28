# Member assistant scope

19 December 2026 · HELIX-24

The New chat page (`/chats`) currently uses built-in responses and temporary conversations. The repository in `src/features/MemberPlatform/chat-repository.ts` keeps them in memory. A refresh discards them. The maintainer chose to keep the hosted ChatGPT connection disabled pending approval. No shared API billing or live Google access is authorized.

| Issue | Intended member experience | Gate |
| --- | --- | --- |
| HELIX-51 | Use a personally authorized ChatGPT plan | Written hosted eligibility, models, limits and terms |
| HELIX-52 | Search the member’s Drive and Google Chat | Workspace and Google approval, separate user grants |
| HELIX-53 | Private history and reviewed actions | Delete chats with account removal, confirm backup and sharing rules |
| HELIX-54 | Create, resume and delete only your own saved conversations, even after disconnecting | 51 and 53 |
| HELIX-55 | Summarize permitted Drive results with source references | 52–54 and tested revocation |
| HELIX-56 | Read permitted chats and approve each exact reply | 52–54 and tested thread targeting |
| HELIX-57 | Review and create individual tasks, milestones and projects | 53–54 and current project permissions |
| HELIX-58 | Verify the complete journey with two identities | 54–57 and approved test participants |

Use the existing member shell, shared notifications, server-side authorization and Neon. Stay within eleven functions. Keep Knowledge DB ownership separate. There is no permission to crawl a shared index, import ChatGPT history or send unsolicited test messages. Disconnection leaves saved chats intact. Account removal ends access immediately and deletes live chat data. A rollout requires fresh authorization.
