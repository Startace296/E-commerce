"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import CatalogImage from "@/components/ui/CatalogImage";
import { fetchChatStatus } from "@/lib/chatStream";
import { toBlocks } from "@/lib/chatText";
import { formatPrice, formatPriceRange } from "@/lib/format";
import { productUrl } from "@/lib/catalog";
import { MAX_INPUT_CHARS, SLOW_TEXT, useChatStore } from "@/store/chatStore";

// Khung chat với trợ lý AI: nút tròn góc phải dưới, bấm mở khung chat.
// - Server tắt AI (AI_PROVIDER trống) -> không hiện gì
// - Ollama chưa sẵn sàng -> vẫn hiện, báo "đang bảo trì", không cho gửi
// - Không hiện ở trang quản trị

export const SUGGESTIONS = [
  "Da dầu dưới 300k dùng sữa rửa mặt nào?",
  "Serum nào giúp giảm mụn?",
  "Kem chống nắng cho da nhạy cảm",
];

const HIDDEN_PREFIXES = ["/admin"];

function Inline({ parts }) {
  return parts.map((p, i) =>
    p.bold ? (
      <strong key={i} className="font-semibold">
        {p.text}
      </strong>
    ) : (
      <Fragment key={i}>{p.text}</Fragment>
    )
  );
}

// Chữ trợ lý: đoạn văn + gạch đầu dòng, không có link (xem lib/chatText.js)
function AssistantText({ text }) {
  return toBlocks(text).map((b, i) =>
    b.type === "ul" ? (
      <ul key={i} className="my-1 list-disc space-y-1 pl-5">
        {b.items.map((parts, j) => (
          <li key={j}>
            <Inline parts={parts} />
          </li>
        ))}
      </ul>
    ) : (
      <p key={i} className="my-1">
        <Inline parts={b.parts} />
      </p>
    )
  );
}

function ProductMiniCard({ product, onNavigate }) {
  return (
    <Link
      href={productUrl(product.slug)}
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-white p-2 transition hover:border-rose-300"
      data-testid="chat-product"
    >
      <div className="relative size-12 shrink-0 overflow-hidden rounded bg-zinc-50">
        {product.image && <CatalogImage src={product.image} alt={product.name} fill sizes="48px" className="object-cover" />}
      </div>
      <div className="min-w-0">
        {product.brand && <p className="truncate text-[11px] uppercase tracking-wide text-zinc-500">{product.brand}</p>}
        <p className="line-clamp-2 text-xs font-medium text-zinc-900">{product.name}</p>
        <p className="text-xs font-semibold text-rose-700">
          {product.priceTo ? formatPriceRange(product.priceFrom, product.priceTo) : formatPrice(product.priceFrom)}
        </p>
      </div>
    </Link>
  );
}

function Message({ message, streaming, toolLabel, slow, onRetry, onNavigate }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-rose-600 px-3 py-2 text-sm text-white">
          {message.content}
        </p>
      </div>
    );
  }
  const waiting = streaming && !message.content;
  return (
    <div className="flex flex-col gap-2">
      {(message.content || waiting) && (
        <div className="max-w-[90%] break-words rounded-2xl rounded-bl-sm bg-zinc-100 px-3 py-2 text-sm text-zinc-800">
          {waiting ? (
            <p className="text-zinc-500" role="status">
              {slow ? SLOW_TEXT : toolLabel || "Đang suy nghĩ…"}
            </p>
          ) : (
            <>
              <AssistantText text={message.content} />
              {streaming && toolLabel && (
                <p className="mt-1 text-xs text-zinc-500" role="status">
                  {toolLabel}
                </p>
              )}
            </>
          )}
        </div>
      )}
      {message.products?.length > 0 && (
        <div className="flex max-w-[90%] flex-col gap-2">
          {message.products.map((p) => (
            <ProductMiniCard key={p.slug} product={p} onNavigate={onNavigate} />
          ))}
        </div>
      )}
      {message.error && (
        <div className="max-w-[90%] rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          <p>{message.error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="mt-1 text-xs font-medium underline">
              Thử lại
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8M8 14h5m-9 6 1.5-4A8 8 0 1 1 12 20a8 8 0 0 1-3.6-.9L4 20Z" />
    </svg>
  );
}

export default function ChatWidget() {
  const pathname = usePathname() || "/";
  const [availability, setAvailability] = useState(null); // null: đang kiểm tra
  const open = useChatStore((s) => s.open);
  const messages = useChatStore((s) => s.messages);
  const status = useChatStore((s) => s.status);
  const toolLabel = useChatStore((s) => s.toolLabel);
  const slow = useChatStore((s) => s.slow);
  const { setOpen, toggle, send, stop, reset, retry } = useChatStore.getState();
  const [input, setInput] = useState("");
  const listRef = useRef(null);
  const inputRef = useRef(null);

  const hidden = HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const streaming = status === "streaming";

  useEffect(() => {
    useChatStore.persist?.rehydrate();
    let alive = true;
    fetchChatStatus().then((s) => alive && setAvailability(s));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, toolLabel, slow, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    // Esc đóng khung, kể cả khi focus đã rơi ra ngoài (vd. vừa bấm nút biến mất)
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (hidden || !availability?.enabled) return null;
  const ready = availability.ready;
  const lastId = messages.at(-1)?.id;

  const submit = (text) => {
    if (!ready || streaming || !text.trim()) return;
    send(text);
    setInput("");
  };

  const onKeyDown = (e) => {
    // Enter gửi, Shift+Enter xuống dòng; đang gõ tiếng Việt (IME) thì không gửi
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit(input);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          role="dialog"
          aria-label="Trợ lý mỹ phẩm"
          className="flex h-[min(34rem,calc(100dvh-6rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl sm:w-96"
        >
          <header className="flex items-center gap-2 border-b border-zinc-200 bg-rose-600 px-4 py-3 text-white">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">Trợ lý mỹ phẩm</h2>
              <p className="text-xs text-rose-100">Tư vấn sản phẩm theo loại da, tầm giá</p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={reset}
                className="rounded px-2 py-1 text-xs font-medium text-rose-50 hover:bg-rose-500"
              >
                Cuộc trò chuyện mới
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng trợ lý"
              className="rounded p-1 text-xl leading-none hover:bg-rose-500"
            >
              ×
            </button>
          </header>

          <div ref={listRef} role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {!ready && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="alert">
                Trợ lý đang bảo trì, bạn quay lại sau ít phút nhé.
              </p>
            )}
            {messages.length === 0 && ready && (
              <div className="space-y-3 text-sm text-zinc-600">
                <p>Chào bạn! Mình có thể gợi ý sản phẩm theo loại da và tầm giá của bạn.</p>
                <div className="flex flex-col items-start gap-2">
                  {SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => submit(q)}
                      className="rounded-full border border-rose-200 px-3 py-1 text-left text-xs text-rose-700 hover:bg-rose-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <Message
                key={m.id}
                message={m}
                streaming={streaming && m.id === lastId}
                toolLabel={toolLabel}
                slow={slow}
                onRetry={m.id === lastId && !streaming && ready ? retry : null}
                onNavigate={() => setOpen(false)}
              />
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(input);
            }}
            className="border-t border-zinc-200 p-3"
          >
            <div className="flex items-end gap-2">
              <label htmlFor="chat-input" className="sr-only">
                Nhập câu hỏi
              </label>
              <textarea
                id="chat-input"
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={MAX_INPUT_CHARS}
                disabled={!ready}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Hỏi về sản phẩm, loại da…"
                className="max-h-28 min-h-9 flex-1 resize-none rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-rose-400 disabled:bg-zinc-100"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={stop}
                  className="h-9 shrink-0 rounded-xl border border-zinc-300 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Dừng
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!ready || !input.trim()}
                  className="h-9 shrink-0 rounded-xl bg-rose-600 px-3 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Gửi
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-400">
              Trợ lý AI có thể nhầm. Giá và tồn kho chính xác xem ở trang sản phẩm.
            </p>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? "Đóng trợ lý" : "Mở trợ lý tư vấn"}
        className="flex size-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-700"
      >
        {open ? <span className="text-2xl leading-none">×</span> : <ChatIcon />}
      </button>
    </div>
  );
}
