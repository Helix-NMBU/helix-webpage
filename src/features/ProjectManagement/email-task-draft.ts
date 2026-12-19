import type { TaskInput } from "./types";

type DraftText = Pick<TaskInput, "title" | "description">;

// A pasted excerpt is untrusted text. Only the two editable text fields can
// change here. Project, assignment, dates and submission stay in the composer.
export function emailTaskDraft(
  current: DraftText,
  message: string,
  sender: string,
  source: string,
): DraftText {
  if (message.length > 20_000) throw new Error("Paste a shorter excerpt from the email.");
  const lines = message.trim().split(/\r?\n/);
  let from = sender.trim();
  let subject = "";
  let start = 0;
  while (start < lines.length) {
    const header = /^(from|to|cc|bcc|subject|sent|date|reply-to):\s*(.*)$/i.exec(lines[start].trim());
    if (!header) break;
    if (header[1].toLowerCase() === "from" && !from) {
      from = header[2].split("<")[0].trim().replace(/^"|"$/g, "");
      if (from.includes("@")) from = "";
    }
    if (header[1].toLowerCase() === "subject") subject = header[2].trim();
    start++;
    // Mail clients can wrap a long recipient list over multiple lines.
    if (/^(to|cc|bcc|reply-to)$/i.test(header[1])) {
      while (start < lines.length && /^[ \t]+\S/.test(lines[start]) && lines[start].includes("@")) start++;
    }
  }
  const body = lines.slice(start);
  const history = body.findIndex(line =>
    /^(?:>|--$|-{2,}\s*(?:original message|forwarded message|opprinnelig melding)|on .+ wrote:$|den .+ skrev .+:$)/i.test(line.trim()),
  );
  const excerpt = body.slice(0, history < 0 ? lines.length : history).join("\n").trim();
  if (!excerpt) throw new Error("Paste the part of the message that needs a follow-up.");
  const link = source.trim();
  if (link && !/^https:\/\/mail\.google\.com\/mail\/(?:u\/\d+\/)?#(?:inbox|all|sent|starred|important)\/[\w-]+$/.test(link)) {
    throw new Error("Use a Gmail message link from the inbox or leave the link blank.");
  }

  const call = /(?:^|[.!?,]\s+)(?:(?:can|could|would) you )?(?:please )?(?:call me|ring meg)\b/im.test(excerpt);
  const suggestion = call ? (from ? "Call " + from : "Return phone call")
    : subject || (from ? "Follow up with " + from : excerpt.split("\n")[0]);
  const description = [
    current.description.trim(),
    from ? "Email from " + from + "\n" + excerpt : excerpt,
    link && "Source email: " + link,
  ].filter(Boolean).join("\n\n");
  if (description.length > 2000) {
    throw new Error("Shorten the excerpt so the full task description fits within 2,000 characters.");
  }
  return { title: current.title.trim() ? current.title : suggestion.slice(0, 200), description };
}
