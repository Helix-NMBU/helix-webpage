export type ChatSummary = { id: string; title: string };
export type ChatMessage = { question: string; scope: string; model: string };
export type Chat = ChatSummary & { turns: (ChatMessage & { reply: string })[] };
export const chatPageSize = 30;
export function chatTitle(message: string) {
  return Array.from(message.trim().replace(/\s+/g, " ")).slice(0, 80).join("");
}

// Built-in templates only. Never imply that a provider or team data was queried.
export function chatReply(question: string) {
  if (/sponsor/i.test(question))
    return "Hi [name],\n\nThanks for supporting Helix NMBU. This month, we completed [milestone]. Your support helped us [result].\n\nNext up is [next step]. We’d love to show you the progress at [event] on [date].\n\nBest,\nHelix NMBU";
  if (/campaign|kampanje/i.test(question))
    return "Start with one audience and one goal.\n\n1. Pick the story you want to tell and the action you want readers to take.\n2. Assign a writer, a photographer and a reviewer.\n3. Set a publication date and a deadline for the first draft.\n4. Review the results a week after launch.";
  if (/approv|godkjen/i.test(question))
    return "Open Notifications for review requests. In Tasks, check your assignments and upcoming deadlines.";
  if (/production|produksjon/i.test(question))
    return "Open Projects and select the relevant project to review its milestones. For a production meeting, list the next deadline, the person responsible and any parts still needed.";
  if (/update|oppdater/i.test(question))
    return "Here’s a format for a short team update.\n\nCompleted — [milestone and result]\nNext — [task, owner and date]\nBlocked — [decision or help needed]";
  return "I can offer built-in templates for sponsor updates, team updates and campaigns. A model connection is needed for open-ended questions.";
}
