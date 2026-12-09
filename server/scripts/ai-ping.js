// Kiểm tra nhanh trợ lý AI ngay trên terminal (không cần MongoDB, không cần chạy server).
// Dùng: npm run ai:ping                               -> hỏi câu mẫu
//       npm run ai:ping -- "Da khô nên dùng kem gì?"  -> hỏi câu của bạn
//       npm run ai:ping -- --no-tools "Chào bạn"      -> không gửi tool, chỉ xem model trả lời chữ
// Có gửi kèm 1 tool mẫu (search_products) để xem model có biết gọi tool không.
// Bước này chưa có dữ liệu thật: tool chỉ được in ra, không chạy.
import { env } from '../src/config/env.js';
import { getAiStatus, getProvider } from '../src/services/ai/provider.js';

const args = process.argv.slice(2);
const noTools = args.includes('--no-tools');
const question =
  args.filter((a) => !a.startsWith('--')).join(' ') ||
  'Da mình dầu, hay bị mụn, tầm dưới 400k thì nên dùng sữa rửa mặt nào?';

const DEMO_TOOLS = [
  {
    name: 'search_products',
    description: 'Tìm sản phẩm mỹ phẩm đang bán trong cửa hàng',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Từ khóa, vd: sữa rửa mặt, kem chống nắng' },
        skinType: { type: 'string', enum: ['dau', 'kho', 'hon-hop', 'nhay-cam', 'thuong'] },
        maxPrice: { type: 'number', description: 'Giá tối đa (VND)' },
      },
      required: ['query'],
    },
  },
];

if (!env.ai.provider) {
  console.error('Trợ lý AI đang tắt. Đặt AI_PROVIDER=ollama (hoặc mock) trong server/.env');
  process.exit(1);
}

const status = await getAiStatus();
console.log(`Provider: ${status.provider} | Model: ${status.model} | Sẵn sàng: ${status.ready ? 'có' : 'KHÔNG'}`);
if (!status.ready) {
  console.error(`Lý do: ${status.reason}`);
  if (status.models?.length) console.error(`Model đang có: ${status.models.join(', ')}`);
  process.exit(1);
}

console.log(`\nKhách: ${question}\nAI: `);
try {
  const result = await getProvider().chat({
    messages: [
      {
        role: 'system',
        content:
          'Bạn là trợ lý tư vấn của một cửa hàng mỹ phẩm, trả lời bằng tiếng Việt, ngắn gọn. ' +
          'Khi khách hỏi tìm sản phẩm, hãy gọi tool search_products, không tự bịa tên sản phẩm.',
      },
      { role: 'user', content: question },
    ],
    tools: noTools ? [] : DEMO_TOOLS,
    onText: (piece) => process.stdout.write(piece),
  });

  if (!result.text) process.stdout.write('(không có chữ)');
  console.log('\n');
  for (const call of result.toolCalls) {
    console.log(`→ Gọi tool: ${call.name}(${JSON.stringify(call.arguments)})`);
  }
  const u = result.usage;
  console.log(`Token vào: ${u.promptTokens} | Token ra: ${u.outputTokens} | Thời gian: ${u.durationMs} ms`);
} catch (err) {
  console.error(`\nLỗi (${err.statusCode || '-'}): ${err.message}`);
  process.exit(1);
}
