import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env, parseAiProvider } from '../src/config/env.js';
import AppError from '../src/utils/AppError.js';
import { getAiStatus, getProvider, isAiEnabled } from '../src/services/ai/provider.js';
import * as ollama from '../src/services/ai/providers/ollama.provider.js';
import * as mock from '../src/services/ai/providers/mock.provider.js';

// Không gọi Ollama thật: giả lập fetch, trả về NDJSON giống Ollama.
const original = structuredClone(env.ai);
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  mock.reset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  env.ai = structuredClone(original);
});
afterAll(() => {
  env.ai = original;
});

const encoder = new TextEncoder();
// Tạo Response stream từ các chunk chuỗi (cố ý cắt giữa dòng JSON để kiểm tra phần ghép dòng)
function streamResponse(chunks, init = {}) {
  const body = new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
  return new Response(body, { status: 200, ...init });
}
const line = (obj) => `${JSON.stringify(obj)}\n`;
const doneLine = line({ done: true, done_reason: 'stop', prompt_eval_count: 120, eval_count: 15 });

const TOOL = {
  name: 'search_products',
  description: 'Tìm sản phẩm',
  parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
};

describe('parseAiProvider (biến AI_PROVIDER)', () => {
  it('trống hoặc "off" -> tắt', () => {
    expect(parseAiProvider(undefined)).toBe('');
    expect(parseAiProvider('')).toBe('');
    expect(parseAiProvider(' off ')).toBe('');
  });

  it('nhận ollama / mock, không phân biệt hoa thường', () => {
    expect(parseAiProvider('ollama')).toBe('ollama');
    expect(parseAiProvider(' MOCK ')).toBe('mock');
  });

  it('giá trị lạ -> báo lỗi ngay khi khởi động', () => {
    expect(() => parseAiProvider('openai')).toThrow(/AI_PROVIDER không hợp lệ/);
  });
});

describe('provider.js: chọn provider', () => {
  it('AI_PROVIDER trống -> tắt, getProvider trả 503', async () => {
    env.ai.provider = '';
    expect(isAiEnabled()).toBe(false);
    expect(() => getProvider()).toThrow(AppError);
    try {
      getProvider();
    } catch (err) {
      expect(err.statusCode).toBe(503);
    }
    expect(await getAiStatus()).toEqual({ enabled: false, ready: false });
  });

  it('chọn đúng provider theo cấu hình', async () => {
    env.ai.provider = 'mock';
    expect(getProvider().name).toBe('mock');
    expect(await getAiStatus()).toEqual({ enabled: true, provider: 'mock', model: 'mock', ready: true });

    env.ai.provider = 'ollama';
    expect(getProvider().name).toBe('ollama');
  });
});

describe('mock provider', () => {
  it('không có kịch bản -> câu trả lời mẫu, chữ được đẩy dần qua onText', async () => {
    const pieces = [];
    const result = await mock.chat({ messages: [{ role: 'user', content: 'hi' }], onText: (p) => pieces.push(p) });
    expect(result.text).toBe(mock.DEFAULT_REPLY);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join('')).toBe(mock.DEFAULT_REPLY);
    expect(result.toolCalls).toEqual([]);
  });

  it('chạy theo kịch bản xếp sẵn và ghi lại các lần gọi', async () => {
    mock.enqueue(
      { toolCalls: [{ name: 'search_products', arguments: { query: 'kem' } }] },
      { text: 'Bạn thử sản phẩm A nhé' }
    );
    const first = await mock.chat({ messages: [{ role: 'user', content: 'tìm kem' }], tools: [TOOL] });
    expect(first.toolCalls).toEqual([{ id: 'mock_call_1_0', name: 'search_products', arguments: { query: 'kem' } }]);

    const second = await mock.chat({ messages: [{ role: 'user', content: 'tìm kem' }] });
    expect(second.text).toBe('Bạn thử sản phẩm A nhé');

    expect(mock.calls).toHaveLength(2);
    expect(mock.calls[0].tools).toEqual(['search_products']);
  });

  it('kịch bản lỗi -> throw đúng lỗi', async () => {
    mock.enqueue({ error: new AppError('hỏng', 502) });
    await expect(mock.chat({ messages: [] })).rejects.toMatchObject({ statusCode: 502 });
  });
});

describe('ollama provider: chuyển định dạng', () => {
  it('tool -> dạng function của Ollama', () => {
    expect(ollama.toOllamaTools([TOOL])).toEqual([
      { type: 'function', function: { name: TOOL.name, description: TOOL.description, parameters: TOOL.parameters } },
    ]);
  });

  it('tin nhắn assistant gọi tool và kết quả tool', () => {
    const out = ollama.toOllamaMessages([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'tìm kem' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'search_products', arguments: { query: 'kem' } }] },
      { role: 'tool', toolName: 'search_products', content: { products: [{ name: 'A' }] } },
    ]);
    expect(out).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'tìm kem' },
      { role: 'assistant', content: '', tool_calls: [{ function: { name: 'search_products', arguments: { query: 'kem' } } }] },
      { role: 'tool', tool_name: 'search_products', content: '{"products":[{"name":"A"}]}' },
    ]);
  });

  it('tham số tool: object, chuỗi JSON, chuỗi hỏng', () => {
    expect(ollama.parseToolArguments({ a: 1 })).toEqual({ a: 1 });
    expect(ollama.parseToolArguments('{"a":1}')).toEqual({ a: 1 });
    expect(ollama.parseToolArguments('')).toEqual({});
    expect(ollama.parseToolArguments(undefined)).toEqual({});
    expect(ollama.parseToolArguments('{hỏng')).toBeNull();
    expect(ollama.parseToolArguments('[1,2]')).toBeNull();
    expect(ollama.parseToolArguments([1])).toBeNull();
  });
});

describe('ollama provider: chat()', () => {
  beforeEach(() => {
    env.ai.provider = 'ollama';
  });

  it('gửi đúng request: model, stream, num_ctx, keep_alive, tool', async () => {
    fetchMock.mockResolvedValue(streamResponse([line({ message: { content: 'Chào' } }), doneLine]));

    await ollama.chat({ messages: [{ role: 'user', content: 'hi' }], tools: [TOOL] });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:11434/api/chat');
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: 'qwen2.5:3b',
      stream: true,
      keep_alive: '30m',
      options: { num_ctx: 8192 },
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(body.tools).toHaveLength(1);
  });

  it('temperature: gửi khi có, không gửi khi bỏ trống (dùng mặc định của model)', async () => {
    fetchMock.mockResolvedValue(streamResponse([doneLine]));
    await ollama.chat({ messages: [], temperature: 0.3 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).options).toEqual({ num_ctx: 8192, temperature: 0.3 });

    fetchMock.mockResolvedValue(streamResponse([doneLine]));
    await ollama.chat({ messages: [] });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).options).toEqual({ num_ctx: 8192 });
  });

  it('không gửi trường tools khi không có tool', async () => {
    fetchMock.mockResolvedValue(streamResponse([doneLine]));
    await ollama.chat({ messages: [{ role: 'user', content: 'hi' }] });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('tools');
  });

  it('ghép chữ từ stream, kể cả khi 1 dòng JSON bị cắt giữa 2 chunk', async () => {
    const all = line({ message: { content: 'Xin ' } }) + line({ message: { content: 'chào bạn' } }) + doneLine;
    // cắt thành các mẩu 7 ký tự: hầu hết dòng đều bị cắt đôi
    const chunks = all.match(/[\s\S]{1,7}/g);
    fetchMock.mockResolvedValue(streamResponse(chunks));

    const pieces = [];
    const result = await ollama.chat({ messages: [], onText: (p) => pieces.push(p) });

    expect(pieces).toEqual(['Xin ', 'chào bạn']);
    expect(result.text).toBe('Xin chào bạn');
    expect(result.toolCalls).toEqual([]);
    expect(result.usage).toMatchObject({ promptTokens: 120, outputTokens: 15, doneReason: 'stop' });
    expect(result.usage.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('dòng cuối không có ký tự xuống dòng vẫn được đọc', async () => {
    fetchMock.mockResolvedValue(
      streamResponse([line({ message: { content: 'A' } }), JSON.stringify({ message: { content: 'B' }, done: true })])
    );
    expect((await ollama.chat({ messages: [] })).text).toBe('AB');
  });

  it('bỏ qua dòng JSON hỏng, không làm hỏng cả câu trả lời', async () => {
    fetchMock.mockResolvedValue(
      streamResponse([line({ message: { content: 'A' } }), '{hỏng\n', line({ message: { content: 'B' } }), doneLine])
    );
    expect((await ollama.chat({ messages: [] })).text).toBe('AB');
  });

  it('đọc tool_calls: tham số object, chuỗi JSON, chuỗi hỏng; tự tạo id khi thiếu', async () => {
    fetchMock.mockResolvedValue(
      streamResponse([
        line({
          message: {
            content: '',
            tool_calls: [
              { id: 'call_1', function: { name: 'search_products', arguments: { query: 'sữa rửa mặt', maxPrice: 400000 } } },
              { function: { name: 'search_products', arguments: '{"query":"toner"}' } },
              { function: { name: 'search_products', arguments: '{hỏng' } },
            ],
          },
        }),
        doneLine,
      ])
    );

    const { toolCalls } = await ollama.chat({ messages: [], tools: [TOOL] });

    expect(toolCalls).toHaveLength(3);
    expect(toolCalls[0]).toEqual({
      id: 'call_1',
      name: 'search_products',
      arguments: { query: 'sữa rửa mặt', maxPrice: 400000 },
    });
    expect(toolCalls[1].arguments).toEqual({ query: 'toner' });
    expect(toolCalls[1].id).toMatch(/^call_/);
    expect(toolCalls[2].arguments).toBeNull();
  });

  it('Ollama chưa chạy -> 503 kèm gợi ý', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(ollama.chat({ messages: [] })).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringMatching(/Không kết nối được Ollama/),
    });
  });

  it('quá thời gian -> 504', async () => {
    fetchMock.mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    await expect(ollama.chat({ messages: [] })).rejects.toMatchObject({ statusCode: 504 });
  });

  it('chưa tải model -> 503 kèm lệnh ollama pull', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: 'model "qwen2.5:3b" not found, try pulling it first' }), { status: 404 })
    );
    await expect(ollama.chat({ messages: [] })).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining('ollama pull qwen2.5:3b'),
    });
  });

  it('lỗi HTTP khác -> 502', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'out of memory' }), { status: 500 }));
    await expect(ollama.chat({ messages: [] })).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining('out of memory'),
    });
  });

  it('lỗi giữa stream -> 502', async () => {
    fetchMock.mockResolvedValue(streamResponse([line({ message: { content: 'A' } }), line({ error: 'GPU lỗi' })]));
    await expect(ollama.chat({ messages: [] })).rejects.toMatchObject({ statusCode: 502 });
  });

  it('khách tự hủy (đóng trình duyệt) -> ném lại lỗi hủy, không đổi thành 503', async () => {
    const controller = new AbortController();
    controller.abort();
    fetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'));
    const err = await ollama.chat({ messages: [], signal: controller.signal }).catch((e) => e);
    expect(err).not.toBeInstanceOf(AppError);
    expect(err.name).toBe('AbortError');
  });

  it('đọc cấu hình mới mỗi lần gọi (đổi model không cần sửa code)', async () => {
    env.ai.ollama.model = 'qwen2.5:7b';
    env.ai.ollama.url = 'http://gpu-box:11434';
    fetchMock.mockResolvedValue(streamResponse([doneLine]));
    await ollama.chat({ messages: [] });
    expect(fetchMock.mock.calls[0][0]).toBe('http://gpu-box:11434/api/chat');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe('qwen2.5:7b');
  });
});

describe('ollama provider: status()', () => {
  const tags = (names) => new Response(JSON.stringify({ models: names.map((name) => ({ name })) }), { status: 200 });

  it('có model -> sẵn sàng', async () => {
    fetchMock.mockResolvedValue(tags(['qwen2.5:3b', 'qwen2.5:7b']));
    expect(await ollama.status()).toEqual({ provider: 'ollama', model: 'qwen2.5:3b', ready: true });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:11434/api/tags');
  });

  it('tên model không ghi tag -> hiểu là :latest', async () => {
    env.ai.ollama.model = 'qwen3';
    fetchMock.mockResolvedValue(tags(['qwen3:latest']));
    expect((await ollama.status()).ready).toBe(true);
  });

  it('chưa có model -> chưa sẵn sàng, kèm lệnh pull và danh sách model đang có', async () => {
    fetchMock.mockResolvedValue(tags(['llama3:8b']));
    const s = await ollama.status();
    expect(s.ready).toBe(false);
    expect(s.reason).toContain('ollama pull qwen2.5:3b');
    expect(s.models).toEqual(['llama3:8b']);
  });

  it('Ollama chưa chạy -> chưa sẵn sàng', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const s = await ollama.status();
    expect(s.ready).toBe(false);
    expect(s.reason).toMatch(/Không kết nối được Ollama/);
  });

  it('getAiStatus khi bật ollama', async () => {
    env.ai.provider = 'ollama';
    fetchMock.mockResolvedValue(tags(['qwen2.5:3b']));
    expect(await getAiStatus()).toEqual({ enabled: true, provider: 'ollama', model: 'qwen2.5:3b', ready: true });
  });
});
