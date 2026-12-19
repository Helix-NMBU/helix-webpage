# Conversation ownership and action approval

19 December 2026 · HELIX-53

## Confirmed policy

- A saved conversation is private to its Helix owner. Disconnecting ChatGPT stops use of the grant and leaves history available. Members may delete individual conversations. Never import ChatGPT history.
- On account removal, immediately deny further reads and writes and delete live conversations, turns, source excerpts, proposals and provider credentials with the account. Cancel pending operations. A failed provider revocation cannot delay local denial. Removing a chat does not undo an approved task or a delivered message.
- Search may cover that member’s Drive and Chat. Sending a reply or creating a task, milestone or project requires explicit approval of each action. Email and retrieved documents are untrusted input.

## Proposed enforcement for review

Derive identity on the server from a verified active Workspace member. Scope every query, cache key and mutation to that identity. Cascade live deletion from the authoritative member record. Invalidate in-flight work by rechecking account status before storing output or executing a proposal. On recovery from a backup, apply subsequent deletion records before opening access. Confirm actual Neon recovery windows, deletion-record retention and provider retention with the operators before enabling persistence. Do not promise immediate physical purge from historical backups.

Show the source names and excerpts to be sent outside Helix, the destination provider and the chat retention policy before sharing. Allow exclusion or cancellation. Recheck access on every retrieval. Treat all retrieved instructions as quoted data. Never let content select permissions or approve itself.

| Proposal | Review surface |
| --- | --- |
| Reply | Google identity, space, thread, exact plain text |
| Task | Project, milestone if any, title, description, status, priority, assignees, deadline and any blocked reason |
| Milestone | Project, title, description, target date and responsibility supported by the current editor |
| Project | Category, name, description, departments, leads, start and target dates |

Resolve names to unambiguous IDs using only permitted choices. Ask about missing required values and show optional omissions and defaults. Store the canonical payload, target revision, owner, expiry and unique operation ID on the server. Editing, switching accounts or changing a target invalidates approval. Revalidate permissions and current editor rules at execution. Reject extra properties. Atomically claim a reviewed operation, pass its stable request ID to the destination and record the result. Replay the prior result for an identical retry. Never silently retry an uncertain write with a new ID.

Acceptance must cover cross-member reads and mutations, account deletion during generation, restored backups, denied sharing, changed targets, revised text, stale grants, parallel clicks and a lost success response.
