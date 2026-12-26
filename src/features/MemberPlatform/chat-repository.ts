import { chatPageSize, chatReply, chatTitle, type Chat, type ChatMessage } from "./member-chat";

// Keep conversations within the signed-in workspace. No browser storage or remote writes.
export function chatRepository() {
  let chats: Chat[] = [];

  function find(id: string) {
    const chat = chats.find(item => item.id === id);
    if (!chat) throw new Error("Chat not found");
    return chat;
  }

  return {
    async list(offset: number) {
      return chats.slice(offset, offset + chatPageSize).map(({ id, title }) => ({ id, title }));
    },
    async read(id: string) {
      return find(id);
    },
    async send(id: string | undefined, message: ChatMessage) {
      const previous = id ? find(id) : { id: crypto.randomUUID(), title: chatTitle(message.question), turns: [] };
      const chat = {
        ...previous,
        turns: [...previous.turns, { ...message, reply: chatReply(message.question) }],
      };
      chats = [chat, ...chats.filter(item => item.id !== chat.id)];
      return chat;
    },
    async rename(id: string, title: string) {
      const chat = find(id);
      chats = chats.map(item => item === chat ? { ...chat, title } : item);
    },
    async remove(id: string) {
      chats = chats.filter(item => item.id !== id);
    },
  };
}
