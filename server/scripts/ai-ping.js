// Kiểm tra nhanh trợ lý AI ngay trên terminal (không cần chạy server).
// Dùng: npm run ai:ping                               -> hỏi câu mẫu
//       npm run ai:ping -- "Da khô nên dùng kem gì?"  -> hỏi câu của bạn
//       npm run ai:ping -- --no-tools "Chào bạn"      -> không gửi tool, chỉ xem model trả lời chữ
//       npm run ai:ping -- --no-db "..."              -> chỉ xem model gọi tool gì, không chạy tool
// Model được gửi kèm các tool thật (search_products, get_product). Nếu model gọi tool, script
// chạy tool trên MongoDB (cần `npm run db:up` + `npm run seed`) và in sản phẩm tìm được.
// Bước này chưa gửi kết quả tool lại cho model để viết câu trả lời (làm ở bước vòng lặp agent).
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { getAiStatus, getProvider } from '../src/services/ai/provider.js';
import { getToolDefinitions, runTool } from '../src/services/ai/tools/index.js';

const args = process.argv.slice(2);
const noTools = args.includes('--no-tools');
const noDb = args.includes('--no-db');
const question =
  args.filter((a) => !a.startsWith('--')).join(' ') ||
  'Da mình dầu, hay bị mụn, tầm dưới 400k thì nên dùng sữa rửa mặt nào?';

const money = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;

function printToolResult(result) {
  if (!result.ok) return console.log(`   Lỗi trả cho model: ${result.error}`);
  const d = result.data;
  if (!d.products) {
    console.log(`   ${d.name} (${d.brand}) | ${d.variants.map((v) => `${v.name} ${money(v.price)}`).join(', ')}`);
    return;
  }
  const f = Object.entries(d.appliedFilters).filter(([, v]) => v !== undefined);
  console.log(`   Bộ lọc: ${f.map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(' ') : v}`).join(' | ') || '(không)'}`);
  for (const p of d.products) {
    const variants = p.variants.map((v) => `${v.name} ${money(v.price)}`).join(', ');
    console.log(`   • ${p.name} [${p.brand}] ${variants} | ${p.skinTypes.join(', ')}`);
  }
  if (!d.products.length) console.log('   (không có sản phẩm)');
  for (const key of ['note', 'hints', 'warnings']) if (d[key]) console.log(`   ${key}: ${[].concat(d[key]).join('; ')}`);
  console.log(`   Kích thước gửi lại model: ${JSON.stringify(d).length} ký tự`);
}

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
let dbConnected = false;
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
    tools: noTools ? [] : getToolDefinitions(),
    onText: (piece) => process.stdout.write(piece),
  });

  if (!result.text) process.stdout.write('(không có chữ)');
  console.log('\n');
  for (const call of result.toolCalls) {
    console.log(`→ Gọi tool: ${call.name}(${JSON.stringify(call.arguments)})`);
    if (noDb) continue;
    if (!dbConnected) {
      await connectDB();
      dbConnected = true;
    }
    printToolResult(await runTool(call));
  }
  const u = result.usage;
  console.log(`\nToken vào: ${u.promptTokens} | Token ra: ${u.outputTokens} | Thời gian: ${u.durationMs} ms`);
} catch (err) {
  console.error(`\nLỗi (${err.statusCode || '-'}): ${err.message}`);
  process.exitCode = 1;
} finally {
  if (dbConnected) await disconnectDB();
}
