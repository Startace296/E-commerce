// Dữ liệu mẫu cho script seed. Giá tính bằng VND. Ảnh là ảnh giữ chỗ (placehold.co),
// publicId = null nên không bao giờ bị xóa khỏi Cloudinary.

export const categories = [
  { key: 'srm', name: 'Sữa rửa mặt', description: 'Làm sạch da dịu nhẹ, phù hợp từng loại da.' },
  { key: 'tay-trang', name: 'Tẩy trang', description: 'Nước tẩy trang, dầu tẩy trang, sáp tẩy trang.' },
  { key: 'toner', name: 'Toner', description: 'Cân bằng độ ẩm và pH sau bước làm sạch.' },
  { key: 'serum', name: 'Serum', description: 'Tinh chất đặc trị: dưỡng ẩm, sáng da, giảm mụn, chống lão hóa.' },
  { key: 'kem-duong', name: 'Kem dưỡng', description: 'Khóa ẩm, phục hồi hàng rào bảo vệ da.' },
  { key: 'kcn', name: 'Kem chống nắng', description: 'Bảo vệ da khỏi tia UVA, UVB mỗi ngày.' },
  { key: 'son', name: 'Son môi', description: 'Son thỏi, son kem, son tint nhiều màu.' },
  { key: 'nuoc-hoa', name: 'Nước hoa', description: 'Nước hoa nam, nữ và unisex.' },
  { key: 'toc', name: 'Chăm sóc tóc', description: 'Dầu gội, dầu xả, tinh dầu dưỡng tóc.' },
];

export const brands = [
  { key: 'lrp', name: 'La Roche-Posay', description: 'Dược mỹ phẩm Pháp cho da nhạy cảm.' },
  { key: 'cerave', name: 'CeraVe', description: 'Chăm sóc da với Ceramides, phát triển cùng bác sĩ da liễu.' },
  { key: 'bioderma', name: 'Bioderma', description: 'Dược mỹ phẩm Pháp, nổi tiếng với nước tẩy trang.' },
  { key: 'ordinary', name: 'The Ordinary', description: 'Hoạt chất đơn giản, giá dễ tiếp cận.' },
  { key: 'paula', name: "Paula's Choice", description: 'Chăm sóc da dựa trên nghiên cứu khoa học.' },
  { key: 'innisfree', name: 'Innisfree', description: 'Mỹ phẩm Hàn Quốc từ thiên nhiên đảo Jeju.' },
  { key: 'laneige', name: 'Laneige', description: 'Dưỡng ẩm chuyên sâu từ Hàn Quốc.' },
  { key: 'cocoon', name: 'Cocoon', description: 'Mỹ phẩm thuần chay Việt Nam.' },
  { key: 'klairs', name: 'Klairs', description: 'Mỹ phẩm Hàn Quốc dịu nhẹ cho da nhạy cảm.' },
  { key: 'anessa', name: 'Anessa', description: 'Chống nắng Nhật Bản.' },
  { key: 'romand', name: 'Romand', description: 'Trang điểm Hàn Quốc.' },
  { key: 'dior', name: 'Dior', description: 'Nước hoa và mỹ phẩm cao cấp Pháp.' },
];

// [tên, brand, category, [[biến thể, giá, tồn kho, giá gốc?], ...]]
export const products = [
  ['Sữa rửa mặt tạo bọt Effaclar cho da dầu mụn', 'lrp', 'srm', [['200ml', 395000, 40], ['400ml', 595000, 25]]],
  ['Gel rửa mặt Toleriane Hydrating Gentle Cleanser', 'lrp', 'srm', [['200ml', 380000, 30], ['400ml', 560000, 12]]],
  ['Sữa rửa mặt Foaming Cleanser cho da thường đến dầu', 'cerave', 'srm', [['88ml', 165000, 60], ['236ml', 325000, 45], ['473ml', 455000, 20]]],
  ['Sữa rửa mặt Hydrating Cleanser cho da khô', 'cerave', 'srm', [['236ml', 335000, 35], ['473ml', 465000, 18]]],
  ['Gel rửa mặt bí đao Cocoon', 'cocoon', 'srm', [['140ml', 175000, 80], ['310ml', 295000, 40]]],
  ['Sữa rửa mặt trà xanh Green Tea Foam', 'innisfree', 'srm', [['150ml', 210000, 50]]],

  ['Nước tẩy trang Sensibio H2O cho da nhạy cảm', 'bioderma', 'tay-trang', [['100ml', 165000, 70], ['250ml', 315000, 60], ['500ml', 495000, 40, 550000]]],
  ['Nước tẩy trang Sébium H2O cho da dầu', 'bioderma', 'tay-trang', [['250ml', 315000, 45], ['500ml', 495000, 30]]],
  ['Nước tẩy trang Micellar Ultra cho da nhạy cảm', 'lrp', 'tay-trang', [['200ml', 360000, 25], ['400ml', 520000, 15]]],
  ['Nước tẩy trang hoa hồng Cocoon', 'cocoon', 'tay-trang', [['140ml', 155000, 55], ['500ml', 345000, 22]]],

  ['Toner không cồn Supple Preparation', 'klairs', 'toner', [['180ml', 345000, 40]]],
  ['Nước cân bằng BHA 2% Skin Perfecting Liquid Exfoliant', 'paula', 'toner', [['30ml', 340000, 30], ['118ml', 890000, 20]]],
  ['Toner Glycolic Acid 7% Exfoliating', 'ordinary', 'toner', [['100ml', 290000, 35], ['240ml', 495000, 18]]],
  ['Nước hoa hồng Cream Skin Toner & Moisturizer', 'laneige', 'toner', [['150ml', 690000, 22], ['170ml', 750000, 10, 820000]]],
  ['Toner bí đao Cocoon', 'cocoon', 'toner', [['140ml', 175000, 60], ['310ml', 295000, 30]]],

  ['Serum Niacinamide 10% + Zinc 1%', 'ordinary', 'serum', [['30ml', 260000, 90], ['60ml', 420000, 40]]],
  ['Serum Hyaluronic Acid 2% + B5', 'ordinary', 'serum', [['30ml', 270000, 70], ['60ml', 440000, 35]]],
  ['Serum Effaclar Serum giảm mụn', 'lrp', 'serum', [['30ml', 990000, 20]]],
  ['Serum Hyalu B5 phục hồi da', 'lrp', 'serum', [['30ml', 1050000, 18], ['50ml', 1450000, 10, 1590000]]],
  ['Serum vitamin C Freshly Juiced Vitamin Drop', 'klairs', 'serum', [['35ml', 365000, 45]]],
  ['Serum 10% Niacinamide Booster', 'paula', 'serum', [['20ml', 1150000, 15]]],
  ['Tinh chất trà xanh Green Tea Seed Serum', 'innisfree', 'serum', [['30ml', 395000, 30], ['80ml', 695000, 20]]],
  ['Serum nghệ Hưng Yên Cocoon', 'cocoon', 'serum', [['30ml', 295000, 40]]],

  ['Kem dưỡng ẩm Moisturizing Cream', 'cerave', 'kem-duong', [['50ml', 215000, 50], ['340g', 455000, 30], ['454g', 545000, 20]]],
  ['Kem dưỡng phục hồi Cicaplast Baume B5+', 'lrp', 'kem-duong', [['15ml', 135000, 80], ['40ml', 335000, 60], ['100ml', 595000, 25]]],
  ['Kem dưỡng Water Bank Blue Hyaluronic Cream', 'laneige', 'kem-duong', [['20ml', 320000, 30], ['50ml', 795000, 22]]],
  ['Mặt nạ ngủ môi Lip Sleeping Mask', 'laneige', 'kem-duong', [['3g', 120000, 60], ['20g', 395000, 45]]],
  ['Kem dưỡng Natural Moisturizing Factors + HA', 'ordinary', 'kem-duong', [['30ml', 230000, 40], ['100ml', 360000, 25]]],
  ['Kem dưỡng Midnight Blue Calming Cream', 'klairs', 'kem-duong', [['30ml', 390000, 28], ['60ml', 650000, 14]]],

  ['Kem chống nắng Anthelios UVMune 400 Invisible Fluid SPF50+', 'lrp', 'kcn', [['50ml', 545000, 55]]],
  ['Sữa chống nắng Perfect UV Sunscreen Skincare Milk SPF50+', 'anessa', 'kcn', [['20ml', 245000, 40], ['60ml', 545000, 50, 620000], ['90ml', 715000, 20]]],
  ['Gel chống nắng Perfect UV Sunscreen Skincare Gel', 'anessa', 'kcn', [['32g', 345000, 35], ['90g', 545000, 25]]],
  ['Kem chống nắng Daily Mineral Sunscreen SPF40', 'innisfree', 'kcn', [['50ml', 325000, 30]]],
  ['Kem chống nắng bí đao Cocoon SPF50+', 'cocoon', 'kcn', [['50ml', 265000, 45]]],

  ['Son tint bóng Juicy Lasting Tint', 'romand', 'son', [['#06 Figfig', 199000, 40], ['#09 Litchi Coral', 199000, 35], ['#13 Eat Dotori', 199000, 30]]],
  ['Son kem lì Zero Velvet Tint', 'romand', 'son', [['#02 Joyful', 189000, 30], ['#17 Pumpkin Brown', 189000, 25]]],
  ['Son dưỡng Rouge Dior Forever', 'dior', 'son', [['#999 Velvet', 1150000, 12], ['#720 Icone', 1150000, 10]]],

  ['Nước hoa Miss Dior Blooming Bouquet EDT', 'dior', 'nuoc-hoa', [['30ml', 2350000, 10], ['50ml', 3150000, 8], ['100ml', 4450000, 5]]],
  ['Nước hoa Sauvage Eau de Parfum', 'dior', 'nuoc-hoa', [['60ml', 2850000, 8], ['100ml', 3650000, 6]]],

  ['Dầu gội bưởi Cocoon giảm gãy rụng', 'cocoon', 'toc', [['310ml', 185000, 40], ['500ml', 265000, 25]]],
  ['Tinh dầu bưởi Pomelo Hair Tonic', 'cocoon', 'toc', [['140ml', 165000, 50], ['310ml', 285000, 20]]],
  ['Dầu xả trà xanh My Hair Recipe', 'innisfree', 'toc', [['330ml', 245000, 30]]],
];

// Màu nền ảnh giữ chỗ theo danh mục
export const categoryColors = {
  srm: ['dbeafe', '1e3a8a'],
  'tay-trang': ['e0f2fe', '075985'],
  toner: ['dcfce7', '166534'],
  serum: ['fef3c7', '92400e'],
  'kem-duong': ['fce7f3', '9d174d'],
  kcn: ['ffedd5', '9a3412'],
  son: ['ffe4e6', '9f1239'],
  'nuoc-hoa': ['ede9fe', '5b21b6'],
  toc: ['ecfccb', '3f6212'],
};
