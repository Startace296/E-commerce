import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ChatError, streamChat } from "@/lib/chatStream";

// Cuộc trò chuyện với trợ lý AI. Server không lưu lịch sử chat: mỗi lần hỏi, client gửi lại
// các tin gần nhất. Lưu trong sessionStorage: chuyển trang / tải lại vẫn còn, đóng tab là hết
// (không để lại câu hỏi về da, đơn hàng... trên máy dùng chung).
//
// Tin nhắn: { id, role: "user" | "assistant", content, products?, error?, stopped? }

export const MAX_INPUT_CHARS = 500; // giống validator của server
export const MAX_SENT_MESSAGES = 20; // server chỉ dùng 10 tin gần nhất, gửi dư 1 chút
const MAX_ASSISTANT_CHARS = 4000;
const MAX_STORED_MESSAGES = 40;
const STOPPED_TEXT = "Đã dừng.";
// Chờ lâu chưa có chữ nào: thường là model đang nạp, báo để khách không tưởng bị treo
export const SLOW_AFTER_MS = 8000;
export const SLOW_TEXT = "Trợ lý đang khởi động, lần đầu có thể mất khoảng 1 phút…";

let controller = null; // request đang chạy (không để trong state: không lưu được)
let nextId = 0;
const newId = () => `${Date.now().toString(36)}-${(nextId++).toString(36)}`;

// Lịch sử gửi cho server: bỏ tin lỗi / rỗng, cắt độ dài như server cho phép
export function toHistory(messages) {
  return messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && !m.error && m.content?.trim())
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, m.role === "user" ? MAX_INPUT_CHARS : MAX_ASSISTANT_CHARS),
    }))
    .slice(-MAX_SENT_MESSAGES);
}

export const useChatStore = create()(
  persist(
    (set, get) => {
      // Sửa tin trả lời đang viết (luôn là tin cuối)
      const patchLast = (fn) =>
        set((s) => {
          const messages = s.messages.slice();
          const last = messages.at(-1);
          if (last?.role === "assistant") messages[messages.length - 1] = { ...last, ...fn(last) };
          return { messages };
        });

      return {
        open: false,
        messages: [],
        status: "idle", // idle | streaming
        toolLabel: "", // "Đang tìm sản phẩm…" trong lúc trợ lý gọi tool
        slow: false, // chờ quá SLOW_AFTER_MS mà chưa có chữ nào

        setOpen: (open) => set({ open }),
        toggle: () => set((s) => ({ open: !s.open })),

        async send(input) {
          const content = String(input ?? "").trim().slice(0, MAX_INPUT_CHARS);
          if (!content || get().status === "streaming") return;

          const history = toHistory([...get().messages, { role: "user", content }]);
          set((s) => ({
            status: "streaming",
            toolLabel: "",
            slow: false,
            messages: [
              ...s.messages,
              { id: newId(), role: "user", content },
              { id: newId(), role: "assistant", content: "", products: [] },
            ].slice(-MAX_STORED_MESSAGES),
          }));

          controller = new AbortController();
          const mine = controller;
          const slowTimer = setTimeout(() => controller === mine && set({ slow: true }), SLOW_AFTER_MS);
          try {
            await streamChat({
              messages: history,
              signal: mine.signal,
              onEvent: (e) => {
                if (e.type === "text") {
                  clearTimeout(slowTimer);
                  set({ toolLabel: "", slow: false });
                  patchLast((m) => ({ content: m.content + e.text }));
                } else if (e.type === "tool") {
                  set({ toolLabel: e.label || "Đang tra cứu…" });
                } else if (e.type === "products") {
                  patchLast(() => ({ products: e.products || [] }));
                }
              },
            });
          } catch (err) {
            if (mine.signal.aborted) {
              patchLast((m) => ({ stopped: true, content: m.content || STOPPED_TEXT }));
            } else {
              const message = err instanceof ChatError ? err.message : "Trợ lý đang gặp sự cố. Bạn thử lại sau nhé.";
              // Đã có chữ thì giữ lại, báo lỗi bên dưới
              patchLast(() => ({ error: message }));
            }
          } finally {
            clearTimeout(slowTimer);
            if (controller === mine) controller = null;
            set({ status: "idle", toolLabel: "", slow: false });
          }
        },

        // Hỏi lại câu cuối sau khi lỗi
        retry() {
          const { messages, status } = get();
          if (status === "streaming") return;
          const lastUser = messages.findLastIndex((m) => m.role === "user");
          if (lastUser < 0) return;
          const { content } = messages[lastUser];
          set({ messages: messages.slice(0, lastUser) });
          return get().send(content);
        },

        stop() {
          controller?.abort();
        },

        reset() {
          controller?.abort();
          controller = null;
          set({ messages: [], status: "idle", toolLabel: "", slow: false });
        },
      };
    },
    {
      name: "chat",
      storage: createJSONStorage(() => sessionStorage),
      // Chỉ lưu tin nhắn; đang stream dở lúc tải lại trang thì coi như đã dừng
      partialize: (s) => ({ messages: s.messages.slice(-MAX_STORED_MESSAGES), open: s.open }),
      // Đọc sessionStorage sau khi trang đã hiện (ChatWidget gọi rehydrate), tránh lệch HTML server / client
      skipHydration: true,
      merge: (saved, current) => ({
        ...current,
        open: Boolean(saved?.open),
        messages: Array.isArray(saved?.messages)
          ? saved.messages.map((m, i, all) =>
              i === all.length - 1 && m.role === "assistant" && !m.content && !m.error
                ? { ...m, content: STOPPED_TEXT, stopped: true }
                : m
            )
          : [],
      }),
    }
  )
);
