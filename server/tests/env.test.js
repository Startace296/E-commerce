import { describe, expect, it } from 'vitest';
import { parsePublicSiteUrl } from '../src/config/env.js';

describe('PUBLIC_SITE_URL', () => {
  it.each([undefined, '', 'http://localhost:3000', 'https://LOCALHOST', 'http://127.0.0.1:3000', 'http://[::1]:3000', 'shop.com', 'https://'])(
    'production từ chối: %s',
    (value) => {
      expect(() => parsePublicSiteUrl(value, true)).toThrow(/PUBLIC_SITE_URL/);
    }
  );

  it('production nhận tên miền thật, bỏ dấu / ở cuối', () => {
    expect(parsePublicSiteUrl('https://shop.com/', true)).toBe('https://shop.com');
  });

  it('dev: để trống dùng localhost:3000', () => {
    expect(parsePublicSiteUrl('', false)).toBe('http://localhost:3000');
    expect(parsePublicSiteUrl('http://localhost:4000/', false)).toBe('http://localhost:4000');
  });
});
