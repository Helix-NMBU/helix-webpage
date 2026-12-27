---
name: catch-up
description: Tell the user what changed since their last message and what needs their decision.
disable-model-invocation: true
---

# Catch up

The user has been away. Assume they remember their last message and nothing after it. This is read-only: do not change code, start work or post anything.

Check the current state of every PR, check and task this conversation touched before reporting it. Do not rely on what was true earlier.

## Reply

1. **One sentence** saying what is waiting for them, or that nothing is.
2. **What happened**, under 100 words. One plain line for each thing they asked for: done, still running, failed or not checked. Show screenshots of visible changes when they exist.
3. **Decisions**, riskiest first. For each: the question, your recommendation, what it changes for members, the evidence, the risk and the link. Include decisions still open from earlier. Mark anything that cannot be undone.
4. **What you can continue with** without them, in one line.

Use everyday words. Say "the tests pass", not "CI is green". Leave out file paths, hashes, commands and counts unless they need one to decide. A decision is something only the user can make. Do not invent one, and do not hand back work you can do yourself.
