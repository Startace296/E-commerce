import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import AppError from '../src/utils/AppError.js';
import { SYSTEM_PROMPT } from '../src/services/ai/prompt.js';
import { TOOL_NAMES } from '../src/services/ai/tools/index.js';
import { warmUpAi } from '../src/services/ai/warmup.js';
import * as mock from '../src/services/ai/providers/mock.provider.js';

const original = structuredClone(env.ai);
const fetchMock = vi.fn();

beforeEach(() => {
  mock.reset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  env.ai = structuredClone(original);
});

const tags = (names) => new Response(JSON.stringify({ models: names.map((name) => ({ name })) }));

describe('warmUpAi: khởi động sẵn model', () => {
  it('AI tắt -> không gọi model', async () => {
    env.ai.provider = '';
    expect(await warmUpAi()).toBeNull();
    expect(mock.calls).toHaveLength(0);
  });

  it('gửi đúng system prompt và tool như câu hỏi thật', async () => {
    env.ai.provider = 'mock';
    expect(await warmUpAi()).toEqual({ ok: true, durationMs: expect.any(Number) });
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0].messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT });
    expect(mock.calls[0].tools).toEqual(TOOL_NAMES);
  });

  it('model lỗi -> trả lý do, không throw', async () => {
    env.ai.provider = 'mock';
    mock.enqueue({ error: new AppError('GPU lỗi', 502) });
    expect(await warmUpAi()).toEqual({ ok: false, reason: 'GPU lỗi' });
  });

  it('Ollama: cùng num_ctx với câu hỏi thật (khác là phải nạp lại), chỉ sinh 1 token', async () => {
    env.ai.provider = 'ollama';
    fetchMock
      .mockResolvedValueOnce(tags([env.ai.ollama.model]))
      .mockResolvedValueOnce(new Response(`${JSON.stringify({ done: true })}\n`));
    expect((await warmUpAi()).ok).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.options).toEqual({ num_ctx: env.ai.ollama.numCtx, num_predict: 1 });
    expect(body.keep_alive).toBe(env.ai.ollama.keepAlive);
  });

  it('Ollama chưa chạy -> trả lý do, không thử nạp model', async () => {
    env.ai.provider = 'ollama';
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    expect(await warmUpAi()).toEqual({ ok: false, reason: expect.stringMatching(/Không kết nối được Ollama/) });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
