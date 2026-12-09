// Hỏi thử trợ lý AI ngay trên terminal, chạy đúng luồng thật (không cần chạy server):
// model gọi tool -> tool đọc MongoDB -> model đọc kết quả rồi trả lời -> chọn thẻ sản phẩm.
// Cần MongoDB có dữ liệu: npm run db:up && npm run seed
// Dùng: npm run ai:ping                               -> hỏi câu mẫu
//       npm run ai:ping -- "Da khô nên dùng kem gì?"  -> hỏi câu của bạn
//       npm run ai:ping -- --verbose "..."            -> in thêm tham số tool và thẻ sản phẩm đầy đủ
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { getAiStatus } from '../src/services/ai/provider.js';
import { runChat } from '../src/services/ai/chat.service.js';
import { formatPrice } from '../src/services/ai/tools/present.js';

const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const question =
  args.filter((a) => !a.startsWith('--')).join(' ') ||
  'Da mình dầu, hay bị mụn, tầm dưới 400k thì nên dùng sữa rửa mặt nào?';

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

const started = Date.now();
let firstText = null;
try {
  await connectDB();
  console.log(`\nKhách: ${question}\n`);
  let atLineStart = true;
  const result = await runChat({
    messages: [{ role: 'user', content: question }],
    onEvent: (e) => {
      if (e.type === 'text') {
        if (firstText === null) {
          firstText = Date.now() - started;
          process.stdout.write('AI: ');
        }
        process.stdout.write(e.text);
        atLineStart = e.text.endsWith('\n');
      } else if (e.type === 'tool') {
        if (!atLineStart) process.stdout.write('\n');
        console.log(`  [đang gọi ${e.name}${verbose ? ` ${JSON.stringify(e.arguments)}` : ''}]`);
        atLineStart = true;
      }
    },
  });

  console.log('\n');
  if (result.products.length) {
    console.log('Thẻ sản phẩm hiển thị:');
    for (const p of result.products) {
      const price = p.priceTo ? `${formatPrice(p.priceFrom)} - ${formatPrice(p.priceTo)}` : formatPrice(p.priceFrom);
      console.log(`  ▣ ${p.name} | ${price} | ${p.url}${verbose ? ` | ${p.image}` : ''}`);
    }
  }
  const tools = result.toolCalls.map((c) => `${c.name}${c.ok ? '' : ' (lỗi)'}`).join(', ') || 'không';
  const u = result.usage;
  console.log(
    `\nVòng gọi model: ${result.rounds} | Tool: ${tools} | Token vào: ${u.promptTokens} | Token ra: ${u.outputTokens}` +
      `\nChữ đầu tiên sau: ${firstText ?? '-'} ms | Tổng: ${Date.now() - started} ms`
  );
} catch (err) {
  console.error(`\nLỗi (${err.statusCode || '-'}): ${err.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
