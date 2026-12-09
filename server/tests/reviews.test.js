import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyStorefront: vi.fn(async () => ({ ok: true })),
}));
vi.mock('../src/services/mail/mail.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendMail: vi.fn(async () => ({ ok: true })),
}));
vi.mock('../src/services/media/cloudinary.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isCloudinaryEnabled: vi.fn(() => true),
  uploadImage: vi.fn(async () => ({ url: 'https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/reviews/new.jpg', publicId: 'cosmetics-shop/reviews/new' })),
  deleteImages: vi.fn(async () => ({ deleted: [], failed: [] })),
}));

const { default: app } = await import('../src/app.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { default: Order } = await import('../src/models/order/Order.js');
const { default: Review } = await import('../src/models/catalog/Review.js');
const { displayName } = await import('../src/services/catalog/review.service.js');
const { notifyStorefront } = await import('../src/services/catalog/storefront.service.js');
const cloud = await import('../src/services/media/cloudinary.service.js');
const { sendMail } = await import('../src/services/mail/mail.service.js');
const { bearer, createAdmin } = await import('./helpers.js');
const { ADDRESS, createProductWithStock, loginAs } = await import('./shop.helpers.js');

let me;
let admin;
let serum;
beforeEach(async () => {
  me = await loginAs({ name: 'Nguyễn Thị Hòa', email: `hoa${Date.now()}@test.com` });
  admin = bearer((await createAdmin()).token);
  serum = await createProductWithStock({ name: 'Serum B5', variants: [{ name: '30ml', price: 200000, stock: 50 }] });
});

let seq = 0;
async function orderOf(who, product, status = 'delivered') {
  seq += 1;
  return Order.create({
    orderNumber: `DH261201REV${String(seq).padStart(3, '0')}`,
    user: who.user._id,
    status,
    items: [{ product: product._id, variant: product.variants[0]._id, name: product.name, slug: product.slug, variantName: '30ml', sku: 'S', price: 200000, quantity: 1, lineTotal: 200000 }],
    shippingAddress: ADDRESS,
    subtotal: 200000,
    shippingFee: 30000,
    total: 230000,
    deliveredAt: status === 'delivered' ? new Date() : null,
  });
}
const IMG = (n) => ({ url: `https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/reviews/r${n}.jpg`, publicId: `cosmetics-shop/reviews/r${n}` });
const write = (who, body, product = serum) => request(app).post(`/api/products/${product.slug}/reviews`).set(who.auth).send(body);
const mine = (who, product = serum) => request(app).get(`/api/products/${product.slug}/reviews/me`).set(who.auth);
const list = (qs = '', product = serum) => request(app).get(`/api/products/${product.slug}/reviews?${qs}`);
const ratingOf = async (product = serum) => Product.findById(product._id, { ratingAvg: 1, ratingCount: 1, updatedAt: 1 }).lean();

describe('Tên người đánh giá', () => {
  it('tên gọi + chữ cái đầu của họ, không lộ họ tên đầy đủ', () => {
    expect(displayName('Nguyễn Thị Hòa')).toBe('Hòa N.');
    expect(displayName('Lan')).toBe('Lan');
    expect(displayName('')).toBe('Khách hàng');
  });
});

describe('Viết đánh giá', () => {
  it('chưa đăng nhập 401; chưa mua hoặc đơn chưa giao -> không được đánh giá (403)', async () => {
    expect((await request(app).post(`/api/products/${serum.slug}/reviews`).send({ rating: 5 })).status).toBe(401);
    expect((await mine(me)).body).toMatchObject({ canReview: false, review: null, reason: expect.stringMatching(/đã mua và nhận hàng/) });
    await orderOf(me, serum, 'shipping');
    const res = await write(me, { rating: 5 });
    expect(res.status).toBe(403);
  });

  it('đã nhận hàng: đánh giá được (kèm phân loại đã mua), mỗi sản phẩm một lần', async () => {
    await orderOf(me, serum);
    expect((await mine(me)).body.canReview).toBe(true);
    const res = await write(me, { rating: 4, comment: '  Thấm nhanh, không bết  ', images: [IMG(1)] });
    expect(res.status).toBe(201);
    expect(res.body.review).toMatchObject({ rating: 4, comment: 'Thấm nhanh, không bết', variantName: '30ml', author: 'Hòa N.', isHidden: false });
    expect(notifyStorefront).toHaveBeenCalled();

    expect((await mine(me)).body).toMatchObject({ canReview: false, review: { rating: 4 } });
    expect((await write(me, { rating: 5 })).status).toBe(409);
  });

  it('dữ liệu sai: số sao ngoài 1–5 hoặc lẻ, nhận xét quá dài, quá 3 ảnh, ảnh không phải ảnh đánh giá của shop', async () => {
    await orderOf(me, serum);
    expect((await write(me, { rating: 0 })).body.errors.rating).toBeDefined();
    expect((await write(me, { rating: 4.5 })).body.errors.rating).toBeDefined();
    expect((await write(me, { rating: 5, comment: 'a'.repeat(1001) })).body.errors.comment).toBeDefined();
    expect((await write(me, { rating: 5, images: [IMG(1), IMG(2), IMG(3), IMG(4)] })).body.errors.images).toMatch(/Tối đa 3/);
    const productImage = { url: 'https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/abc.jpg', publicId: 'cosmetics-shop/abc' };
    expect((await write(me, { rating: 5, images: [productImage] })).body.errors.images).toBeDefined();
    const foreign = { url: 'https://evil.example/x.jpg', publicId: 'cosmetics-shop/reviews/x' };
    expect((await write(me, { rating: 5, images: [foreign] })).body.errors.images).toBeDefined();
  });

  it('upload ảnh đánh giá: cần đăng nhập, lưu vào thư mục reviews, ảnh nhỏ hơn ảnh sản phẩm', async () => {
    expect((await request(app).post('/api/reviews/images')).status).toBe(401);
    const res = await request(app).post('/api/reviews/images').set(me.auth).attach('image', Buffer.from('fake'), { filename: 'a.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
    expect(cloud.uploadImage).toHaveBeenCalledWith(expect.any(Buffer), { subfolder: 'reviews', maxSize: 1200 });
  });
});

describe('Điểm trung bình trên sản phẩm', () => {
  it('tính lại khi thêm / sửa / xóa / ẩn; không đổi updatedAt của sản phẩm (form admin đang mở không bị báo sửa chồng)', async () => {
    const before = await ratingOf();
    const others = [];
    for (const [name, rating] of [['An Lê', 5], ['Bình Võ', 3]]) {
      const u = await loginAs({ name });
      await orderOf(u, serum);
      others.push((await write(u, { rating })).body.review);
    }
    expect(await ratingOf()).toMatchObject({ ratingAvg: 4, ratingCount: 2 });

    await orderOf(me, serum);
    const mineRes = await write(me, { rating: 2 });
    expect(await ratingOf()).toMatchObject({ ratingAvg: 3.3, ratingCount: 3 });

    await request(app).put(`/api/reviews/${mineRes.body.review._id}`).set(me.auth).send({ rating: 4 });
    expect(await ratingOf()).toMatchObject({ ratingAvg: 4, ratingCount: 3 });

    await request(app).patch(`/api/admin/reviews/${others[1]._id}/visibility`).set(admin).send({ hidden: true, reason: 'Spam' });
    expect(await ratingOf()).toMatchObject({ ratingAvg: 4.5, ratingCount: 2 });

    await request(app).delete(`/api/reviews/${mineRes.body.review._id}`).set(me.auth);
    expect(await ratingOf()).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
    expect((await ratingOf()).updatedAt).toEqual(before.updatedAt);
  });

  it('sắp xếp sản phẩm "Đánh giá cao"', async () => {
    const toner = await createProductWithStock({ name: 'Toner' });
    await Product.updateOne({ _id: serum._id }, { ratingAvg: 4.2, ratingCount: 10 });
    await Product.updateOne({ _id: toner._id }, { ratingAvg: 4.8, ratingCount: 3 });
    const res = await request(app).get('/api/products?sort=top-rated');
    expect(res.body.items.map((p) => p.name)).toEqual(['Toner', 'Serum B5']);
    expect(res.body.items[0]).toMatchObject({ ratingAvg: 4.8, ratingCount: 3 });
  });
});

describe('Xem đánh giá (công khai)', () => {
  beforeEach(async () => {
    const data = [
      ['An Lê', 5, [IMG(1)]],
      ['Bình Võ', 5, []],
      ['Chi Đỗ', 4, []],
      ['Dũng Hồ', 1, [IMG(2)]],
    ];
    for (const [name, rating, images] of data) {
      const u = await loginAs({ name });
      await orderOf(u, serum);
      await write(u, { rating, comment: `Nhận xét của ${name}`, images });
    }
  });

  it('tổng hợp: điểm, phân bố sao, số đánh giá có ảnh; mới nhất trước; không lộ email', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ average: 3.8, count: 4, distribution: { 5: 2, 4: 1, 3: 0, 2: 0, 1: 1 }, withImages: 2 });
    expect(res.body.items.map((r) => r.author)).toEqual(['Hồ D.', 'Đỗ C.', 'Võ B.', 'Lê A.']);
    expect(res.body.items[0].images).toEqual([{ url: IMG(2).url }]); // không trả publicId
    expect(JSON.stringify(res.body)).not.toMatch(/@test\.com|email/);
  });

  it('lọc theo số sao, có ảnh; phân trang', async () => {
    expect((await list('rating=5')).body.items).toHaveLength(2);
    expect((await list('withImages=1')).body.items.map((r) => r.rating)).toEqual([1, 5]);
    const p = (await list('limit=3&page=2')).body;
    expect(p).toMatchObject({ page: 2, total: 4, totalPages: 2 });
    expect(p.items).toHaveLength(1);
    expect((await list('rating=9')).body.total).toBe(4); // giá trị lạ -> bỏ lọc
  });

  it('đánh giá bị ẩn không hiện, không tính; sản phẩm không tồn tại 404', async () => {
    const r = await Review.findOne({ rating: 1 });
    await request(app).patch(`/api/admin/reviews/${r._id}/visibility`).set(admin).send({ hidden: true });
    const res = await list();
    expect(res.body.summary).toMatchObject({ count: 3, average: 4.7, withImages: 1 });
    expect((await request(app).get('/api/products/khong-co/reviews')).status).toBe(404);
  });
});

describe('Sửa / xóa đánh giá của mình', () => {
  it('bỏ ảnh khi sửa / xóa đánh giá -> xóa ảnh trên Cloudinary; không sửa / xóa được đánh giá người khác', async () => {
    await orderOf(me, serum);
    const { review } = (await write(me, { rating: 5, images: [IMG(1), IMG(2)] })).body;
    const res = await request(app).put(`/api/reviews/${review._id}`).set(me.auth).send({ rating: 3, comment: 'Sửa lại', images: [IMG(2)] });
    expect(res.status).toBe(200);
    expect(res.body.review).toMatchObject({ rating: 3, comment: 'Sửa lại', edited: true });
    expect(cloud.deleteImages).toHaveBeenLastCalledWith(['cosmetics-shop/reviews/r1']);

    const other = await loginAs({ name: 'Khác' });
    expect((await request(app).put(`/api/reviews/${review._id}`).set(other.auth).send({ rating: 1 })).status).toBe(404);
    expect((await request(app).delete(`/api/reviews/${review._id}`).set(other.auth)).status).toBe(404);

    expect((await request(app).delete(`/api/reviews/${review._id}`).set(me.auth)).status).toBe(204);
    expect(cloud.deleteImages).toHaveBeenLastCalledWith(['cosmetics-shop/reviews/r2']);
    expect((await mine(me)).body.canReview).toBe(true); // xóa rồi thì viết lại được
  });
});

describe('Admin: đánh giá', () => {
  it('khách thường 403; danh sách kèm sản phẩm, người viết, đếm hiện / ẩn; lọc; ẩn kèm lý do rồi hiện lại', async () => {
    expect((await request(app).get('/api/admin/reviews').set(me.auth)).status).toBe(403);
    await orderOf(me, serum);
    const { review } = (await write(me, { rating: 1, comment: 'Hàng giả, lừa đảo' })).body;

    const res = await request(app).get('/api/admin/reviews').set(admin);
    expect(res.body.items[0]).toMatchObject({
      rating: 1,
      user: { name: 'Nguyễn Thị Hòa' },
      product: { name: 'Serum B5', slug: serum.slug },
    });
    expect(res.body.counts).toEqual({ all: 1, visible: 1, hidden: 0 });

    const hide = await request(app).patch(`/api/admin/reviews/${review._id}/visibility`).set(admin).send({ hidden: true, reason: 'Ngôn từ không phù hợp' });
    expect(hide.body.review).toMatchObject({ isHidden: true, hiddenReason: 'Ngôn từ không phù hợp' });
    expect((await request(app).get('/api/admin/reviews?status=hidden').set(admin)).body.total).toBe(1);
    expect((await request(app).get('/api/admin/reviews?q=serum').set(admin)).body.total).toBe(1);
    expect((await request(app).get('/api/admin/reviews?q=lừa đảo').set(admin)).body.total).toBe(1);
    expect((await request(app).get('/api/admin/reviews?rating=5').set(admin)).body.total).toBe(0);
    // Khách thấy đánh giá của mình đang bị ẩn và lý do
    expect((await mine(me)).body.review).toMatchObject({ isHidden: true, hiddenReason: 'Ngôn từ không phù hợp' });

    const show = await request(app).patch(`/api/admin/reviews/${review._id}/visibility`).set(admin).send({ hidden: false });
    expect(show.body.review).toMatchObject({ isHidden: false, hiddenReason: '', editedAt: null });
    // Admin ẩn / hiện không làm đánh giá bị gắn "Đã sửa"
    expect((await mine(me)).body.review.edited).toBe(false);
    expect((await request(app).patch('/api/admin/reviews/abc/visibility').set(admin).send({ hidden: true })).status).toBe(404);
  });
});

describe('Admin trả lời đánh giá', () => {
  it('trả lời hiện dưới đánh giá (công khai + khách thấy), sửa, xóa; không đổi updatedAt / không gắn "Đã sửa"; không lộ admin', async () => {
    await orderOf(me, serum);
    const { review } = (await write(me, { rating: 3, comment: 'Hơi khô' })).body;
    const before = await Review.findById(review._id).lean();
    const reply = (body) => request(app).put(`/api/admin/reviews/${review._id}/reply`).set(admin).send(body);

    expect((await request(app).put(`/api/admin/reviews/${review._id}/reply`).set(me.auth).send({ text: 'x' })).status).toBe(403);
    const res = await reply({ text: '  Cảm ơn chị, chị thử dùng thêm kem dưỡng ẩm sau khi rửa mặt nhé!  ' });
    expect(res.status).toBe(200);
    expect(res.body.review.reply).toMatchObject({ text: 'Cảm ơn chị, chị thử dùng thêm kem dưỡng ẩm sau khi rửa mặt nhé!' });

    const pub = (await list()).body.items[0];
    expect(pub.reply.text).toMatch(/^Cảm ơn chị/);
    expect(pub.reply).not.toHaveProperty('by');
    expect(pub.edited).toBe(false);
    expect((await mine(me)).body.review.reply.text).toMatch(/^Cảm ơn chị/);
    expect((await request(app).get('/api/admin/reviews').set(admin)).body.items[0].reply.text).toMatch(/^Cảm ơn chị/);
    expect((await Review.findById(review._id).lean()).updatedAt).toEqual(before.updatedAt);

    await reply({ text: 'Đã sửa câu trả lời' });
    expect((await list()).body.items[0].reply.text).toBe('Đã sửa câu trả lời');
    await reply({ text: '   ' });
    expect((await list()).body.items[0].reply).toBeNull();

    expect((await reply({ text: 'a'.repeat(1001) })).status).toBe(400);
    expect((await request(app).put('/api/admin/reviews/abc/reply').set(admin).send({ text: 'x' })).status).toBe(404);
  });
});

describe('Email báo khách khi cửa hàng trả lời', () => {
  it('lần đầu trả lời: gửi email (escape HTML, link về mục đánh giá); sửa câu trả lời / xóa thì không gửi lại', async () => {
    await orderOf(me, serum);
    const { review } = (await write(me, { rating: 2, comment: '<b>Hơi khô</b>' })).body;
    const reply = (text) => request(app).put(`/api/admin/reviews/${review._id}/reply`).set(admin).send({ text });

    await reply('Cảm ơn chị <3, shop sẽ tư vấn thêm ạ');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const mail = vi.mocked(sendMail).mock.calls[0][0];
    expect(mail.to).toBe(me.user.email);
    expect(mail.subject).toBe('Cosmetics Shop đã trả lời đánh giá của bạn về Serum B5');
    expect(mail.html).toContain('Cảm ơn chị &lt;3, shop sẽ tư vấn thêm ạ');
    expect(mail.html).toContain('&lt;b&gt;Hơi khô&lt;/b&gt;');
    expect(mail.html).toContain(`/products/${serum.slug}#reviews`);
    expect(mail.html).toContain('★★☆☆☆');
    expect(mail.text).toContain('Cảm ơn chị <3');

    await reply('Sửa lại câu trả lời');
    await reply('');
    await new Promise((r) => setTimeout(r, 50));
    expect(sendMail).toHaveBeenCalledTimes(1);

    // Xóa rồi trả lời lại = lần đầu mới -> gửi
    await reply('Trả lời mới');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
  });

  it('email lỗi vẫn lưu câu trả lời', async () => {
    vi.mocked(sendMail).mockRejectedValueOnce(new Error('SMTP down'));
    await orderOf(me, serum);
    const { review } = (await write(me, { rating: 5 })).body;
    const res = await request(app).put(`/api/admin/reviews/${review._id}/reply`).set(admin).send({ text: 'Cảm ơn!' });
    expect(res.status).toBe(200);
    expect(res.body.review.reply.text).toBe('Cảm ơn!');
  });
});
