// Lọc chữ model stream ra trước khi tới tay khách. Chạy thật với Qwen thấy 2 kiểu lỗi:
// 1. Viết lan sang lượt sau: "...cho da.przednie\nuser\nTìm sản phẩm..." (tự bịa câu của khách).
//    -> Gặp dấu hiệu chuyển lượt thì dừng, cắt bỏ phần sau (và mẩu rác dính ngay trước nó).
// 2. Viết lần gọi tool thành chữ thay vì tool_calls: "<tool_call>{...}</tool_call>" hoặc chỉ một
//    khối JSON {"name": "search_products", "arguments": {...}}.
//    -> Không hiện cho khách; vòng lặp agent đọc lại thành lần gọi tool (parseTextToolCalls).
// Chữ được giữ lại vài ký tự cuối chưa gửi, vì dấu hiệu có thể bị cắt giữa 2 mẩu stream.

export const STOP_MARKERS = [
  '<|im_start|>',
  '<|im_end|>',
  '<|endoftext|>',
  '<tool_call>',
  '\nuser\n',
  '\nassistant\n',
  '\nuser:',
  '\nUser:',
  '\nKhách:',
  '\nTrợ lý:',
];
const HOLD = Math.max(...STOP_MARKERS.map((m) => m.length)) - 1;

// Dấu hiệu model viết lần gọi tool thành chữ: chỉ ngừng hiện chữ, KHÔNG hủy model (đang viết dở JSON)
const TOOL_MARKER = '<tool_call>';

// Mẩu rác dính sau câu cuối ngay trước chỗ cắt ("cho da.przednie"): một chữ liền, không có số.
// Không cắt giá "395.000đ" (dấu chấm giữa 2 chữ số).
function trimTrailingJunk(text) {
  const m = /(?<!\d)([.!?…])([^\s\d]{1,24})\s*$/.exec(text);
  return m ? text.slice(0, m.index + 1) : text.trimEnd();
}

/**
 * @param {(text: string) => void} emit  nhận phần chữ an toàn
 * @param {{ onStop?: () => void }} [opts]  gọi 1 lần khi gặp dấu hiệu dừng (để hủy request tới model)
 */
export function createTextGuard(emit = () => {}, { onStop } = {}) {
  let raw = ''; // toàn bộ chữ model viết (để đọc tool call dạng chữ)
  let pending = ''; // phần chưa gửi
  let sent = '';
  let stopped = false;
  let jsonMode = null; // null: chưa biết; true: câu trả lời bắt đầu bằng "{", giữ lại đến cuối

  function flush(text) {
    if (!text) return;
    sent += text;
    emit(text);
  }

  let muted = false; // đã ngừng hiện chữ (vẫn ghi raw nếu là tool call dạng chữ)

  function stop(at, marker) {
    muted = true;
    // Bỏ mẩu rác ngay trước chỗ cắt; chữ đã gửi thì thôi, chỉ cắt phần chưa gửi
    const before = sent + pending.slice(0, at);
    const keep = (marker === TOOL_MARKER ? before.trimEnd() : trimTrailingJunk(before)).slice(sent.length);
    pending = '';
    flush(keep);
    if (marker !== TOOL_MARKER) {
      stopped = true;
      onStop?.();
    }
  }

  return {
    push(piece) {
      if (stopped || !piece) return;
      raw += piece;
      if (muted) return;
      if (jsonMode === null && raw.trim()) jsonMode = raw.trimStart().startsWith('{');
      if (jsonMode) return; // chờ hết câu mới biết là tool call hay chữ thường
      pending += piece;
      let cut = -1;
      let hit = null;
      for (const marker of STOP_MARKERS) {
        const i = pending.indexOf(marker);
        if (i >= 0 && (cut < 0 || i < cut)) [cut, hit] = [i, marker];
      }
      if (cut >= 0) return stop(cut, hit);
      // Gửi phần chắc chắn không chứa đầu của một dấu hiệu dừng
      const safe = pending.length - HOLD;
      if (safe > 0) {
        flush(pending.slice(0, safe));
        pending = pending.slice(safe);
      }
    },
    // Hết stream: gửi nốt phần còn giữ lại. JSON tool call thì không gửi.
    end() {
      if (stopped || muted) return;
      if (jsonMode) {
        if (parseTextToolCalls(raw).length) return;
        pending = raw;
      }
      flush(pending.trimEnd());
      pending = '';
    },
    get text() {
      return sent;
    },
    get raw() {
      return raw;
    },
    // true: đã cắt vì model viết lan sang lượt khác (đã gọi onStop)
    get stopped() {
      return stopped;
    },
  };
}

// Đọc lần gọi tool model viết thành chữ. Trả [] nếu không có.
export function parseTextToolCalls(text = '') {
  const calls = [];
  const toCall = (json) => {
    try {
      const obj = JSON.parse(json);
      const args = obj.arguments ?? obj.parameters ?? {};
      if (obj && typeof obj.name === 'string' && args && typeof args === 'object') {
        calls.push({ name: obj.name, arguments: args });
      }
    } catch {
      /* không phải JSON */
    }
  };
  const tagged = [...text.matchAll(/<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>|$)/g)];
  if (tagged.length) tagged.forEach((m) => toCall(m[1]));
  else if (text.trim().startsWith('{')) toCall(text.trim());
  return calls;
}

// ---------- Cách xưng hô ----------
// Prompt dặn xưng "mình" nhưng model 3B vẫn hay viết "tôi". Đổi ngay trên chữ stream:
// chỉ đổi nguyên từ "tôi" / "Tôi" (không đụng chữ khác), chữ ghép như "chúng tôi" -> "chúng mình".
const NOT_LETTER = /[^\p{L}\p{M}]/u;
const TOI = /(?<![\p{L}\p{M}])([Tt])ôi(?![\p{L}\p{M}])/gu;

export function fixVoice(text = '') {
  return text.normalize('NFC').replace(TOI, (_, t) => (t === 'T' ? 'Mình' : 'mình'));
}

/**
 * Bọc hàm emit: đổi "tôi" -> "mình" trên từng mẩu chữ. Một từ có thể bị cắt giữa 2 mẩu
 * ("tô" + "i"), nên giữ lại phần chữ cái ở cuối mẩu cho tới khi gặp ký tự không phải chữ cái.
 */
export function createVoiceFixer(emit = () => {}) {
  let pending = '';
  return {
    push(piece) {
      if (!piece) return;
      pending += piece;
      let cut = pending.length;
      while (cut > 0 && !NOT_LETTER.test(pending[cut - 1])) cut--;
      if (cut === 0) return;
      emit(fixVoice(pending.slice(0, cut)));
      pending = pending.slice(cut);
    },
    end() {
      if (pending) emit(fixVoice(pending));
      pending = '';
    },
  };
}
