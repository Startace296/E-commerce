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
  { key: 'ck', name: 'Calvin Klein', description: 'Nước hoa Mỹ tối giản, giá dễ tiếp cận.' },
  { key: 'versace', name: 'Versace', description: 'Nước hoa Ý phong cách sang trọng.' },
  { key: 'tsubaki', name: 'Tsubaki', description: 'Chăm sóc tóc Nhật Bản với tinh dầu hoa trà.' },
  { key: 'kerastase', name: 'Kérastase', description: 'Chăm sóc tóc chuyên nghiệp cao cấp từ Pháp.' },
];

// [tên, brand, category, [[biến thể, giá, tồn kho, giá gốc?], ...], [loại da]]
// Loại da: key trong SKIN_TYPES (server/src/models/catalog/Product.js); [] = không dành riêng cho da
export const products = [
  ['Sữa rửa mặt tạo bọt Effaclar cho da dầu mụn', 'lrp', 'srm', [['200ml', 395000, 40], ['400ml', 595000, 25]], ['dau', 'hon-hop']],
  ['Gel rửa mặt Toleriane Hydrating Gentle Cleanser', 'lrp', 'srm', [['200ml', 380000, 30], ['400ml', 560000, 12]], ['nhay-cam', 'kho', 'thuong']],
  ['Sữa rửa mặt Foaming Cleanser cho da thường đến dầu', 'cerave', 'srm', [['88ml', 165000, 60], ['236ml', 325000, 45], ['473ml', 455000, 20]], ['thuong', 'dau', 'hon-hop']],
  ['Sữa rửa mặt Hydrating Cleanser cho da khô', 'cerave', 'srm', [['236ml', 335000, 35], ['473ml', 465000, 18]], ['kho', 'thuong']],
  ['Gel rửa mặt bí đao Cocoon', 'cocoon', 'srm', [['140ml', 175000, 80], ['310ml', 295000, 40]], ['dau', 'hon-hop']],
  ['Sữa rửa mặt trà xanh Green Tea Foam', 'innisfree', 'srm', [['150ml', 210000, 50]], ['dau', 'hon-hop', 'thuong']],

  ['Nước tẩy trang Sensibio H2O cho da nhạy cảm', 'bioderma', 'tay-trang', [['100ml', 165000, 70], ['250ml', 315000, 60], ['500ml', 495000, 40, 550000]], ['nhay-cam', 'kho', 'thuong']],
  ['Nước tẩy trang Sébium H2O cho da dầu', 'bioderma', 'tay-trang', [['250ml', 315000, 45], ['500ml', 495000, 30]], ['dau', 'hon-hop']],
  ['Nước tẩy trang Micellar Ultra cho da nhạy cảm', 'lrp', 'tay-trang', [['200ml', 360000, 25], ['400ml', 520000, 15]], ['nhay-cam', 'kho']],
  ['Nước tẩy trang hoa hồng Cocoon', 'cocoon', 'tay-trang', [['140ml', 155000, 55], ['500ml', 345000, 22]], ['thuong', 'kho', 'hon-hop']],

  ['Toner không cồn Supple Preparation', 'klairs', 'toner', [['180ml', 345000, 40]], ['nhay-cam', 'kho', 'thuong']],
  ['Nước cân bằng BHA 2% Skin Perfecting Liquid Exfoliant', 'paula', 'toner', [['30ml', 340000, 30], ['118ml', 890000, 20]], ['dau', 'hon-hop']],
  ['Toner Glycolic Acid 7% Exfoliating', 'ordinary', 'toner', [['100ml', 290000, 35], ['240ml', 495000, 18]], ['dau', 'hon-hop', 'thuong']],
  ['Nước hoa hồng Cream Skin Toner & Moisturizer', 'laneige', 'toner', [['150ml', 690000, 22], ['170ml', 750000, 10, 820000]], ['kho', 'nhay-cam', 'thuong']],
  ['Toner bí đao Cocoon', 'cocoon', 'toner', [['140ml', 175000, 60], ['310ml', 295000, 30]], ['dau', 'hon-hop']],

  ['Serum Niacinamide 10% + Zinc 1%', 'ordinary', 'serum', [['30ml', 260000, 90], ['60ml', 420000, 40]], ['dau', 'hon-hop']],
  ['Serum Hyaluronic Acid 2% + B5', 'ordinary', 'serum', [['30ml', 270000, 70], ['60ml', 440000, 35]], ['dau', 'kho', 'hon-hop', 'nhay-cam', 'thuong']],
  ['Serum Effaclar Serum giảm mụn', 'lrp', 'serum', [['30ml', 990000, 20]], ['dau', 'hon-hop']],
  ['Serum Hyalu B5 phục hồi da', 'lrp', 'serum', [['30ml', 1050000, 18], ['50ml', 1450000, 10, 1590000]], ['nhay-cam', 'kho', 'thuong']],
  ['Serum vitamin C Freshly Juiced Vitamin Drop', 'klairs', 'serum', [['35ml', 365000, 45]], ['thuong', 'hon-hop', 'nhay-cam']],
  ['Serum 10% Niacinamide Booster', 'paula', 'serum', [['20ml', 1150000, 15]], ['dau', 'hon-hop', 'thuong']],
  ['Tinh chất trà xanh Green Tea Seed Serum', 'innisfree', 'serum', [['30ml', 395000, 30], ['80ml', 695000, 20]], ['kho', 'thuong', 'hon-hop']],
  ['Serum nghệ Hưng Yên Cocoon', 'cocoon', 'serum', [['30ml', 295000, 40]], ['thuong', 'hon-hop', 'dau']],

  ['Kem dưỡng ẩm Moisturizing Cream', 'cerave', 'kem-duong', [['50ml', 215000, 50], ['340g', 455000, 30], ['454g', 545000, 20]], ['kho', 'thuong', 'nhay-cam']],
  ['Kem dưỡng phục hồi Cicaplast Baume B5+', 'lrp', 'kem-duong', [['15ml', 135000, 80], ['40ml', 335000, 60], ['100ml', 595000, 25]], ['nhay-cam', 'kho']],
  ['Kem dưỡng Water Bank Blue Hyaluronic Cream', 'laneige', 'kem-duong', [['20ml', 320000, 30], ['50ml', 795000, 22]], ['kho', 'thuong', 'hon-hop']],
  ['Mặt nạ ngủ môi Lip Sleeping Mask', 'laneige', 'kem-duong', [['3g', 120000, 60], ['20g', 395000, 45]], []],
  ['Kem dưỡng Natural Moisturizing Factors + HA', 'ordinary', 'kem-duong', [['30ml', 230000, 40], ['100ml', 360000, 25]], ['dau', 'kho', 'hon-hop', 'nhay-cam', 'thuong']],
  ['Kem dưỡng Midnight Blue Calming Cream', 'klairs', 'kem-duong', [['30ml', 390000, 28], ['60ml', 650000, 14]], ['nhay-cam', 'kho']],

  ['Kem chống nắng Anthelios UVMune 400 Invisible Fluid SPF50+', 'lrp', 'kcn', [['50ml', 545000, 55]], ['nhay-cam', 'dau', 'hon-hop', 'thuong']],
  ['Sữa chống nắng Perfect UV Sunscreen Skincare Milk SPF50+', 'anessa', 'kcn', [['20ml', 245000, 40], ['60ml', 545000, 50, 620000], ['90ml', 715000, 20]], ['dau', 'hon-hop', 'thuong']],
  ['Gel chống nắng Perfect UV Sunscreen Skincare Gel', 'anessa', 'kcn', [['32g', 345000, 35], ['90g', 545000, 25]], ['kho', 'thuong', 'nhay-cam']],
  ['Kem chống nắng Daily Mineral Sunscreen SPF40', 'innisfree', 'kcn', [['50ml', 325000, 30]], ['nhay-cam', 'thuong']],
  ['Kem chống nắng bí đao Cocoon SPF50+', 'cocoon', 'kcn', [['50ml', 265000, 45]], ['dau', 'hon-hop']],

  ['Son tint bóng Juicy Lasting Tint', 'romand', 'son', [['#06 Figfig', 199000, 40], ['#09 Litchi Coral', 199000, 35], ['#13 Eat Dotori', 199000, 30]], []],
  ['Son kem lì Zero Velvet Tint', 'romand', 'son', [['#02 Joyful', 189000, 30], ['#17 Pumpkin Brown', 189000, 25]], []],
  ['Son dưỡng Rouge Dior Forever', 'dior', 'son', [['#999 Velvet', 1150000, 12], ['#720 Icone', 1150000, 10]], []],

  ['Nước hoa Miss Dior Blooming Bouquet EDT', 'dior', 'nuoc-hoa', [['30ml', 2350000, 10], ['50ml', 3150000, 8], ['100ml', 4450000, 5]], []],
  ['Nước hoa Sauvage Eau de Parfum', 'dior', 'nuoc-hoa', [['60ml', 2850000, 8], ['100ml', 3650000, 6]], []],
  ['Nước hoa unisex CK One EDT', 'ck', 'nuoc-hoa', [['100ml', 1150000, 20], ['200ml', 1650000, 10]], []],
  ['Nước hoa nam CK Eternity for Men EDT', 'ck', 'nuoc-hoa', [['50ml', 950000, 15], ['100ml', 1350000, 12, 1550000]], []],
  ['Nước hoa nữ Versace Bright Crystal EDT', 'versace', 'nuoc-hoa', [['30ml', 1450000, 12], ['90ml', 2450000, 8]], []],
  ['Nước hoa nam Versace Pour Homme EDT', 'versace', 'nuoc-hoa', [['50ml', 1550000, 10], ['100ml', 2150000, 6]], []],

  ['Dầu gội bưởi Cocoon giảm gãy rụng', 'cocoon', 'toc', [['310ml', 185000, 40], ['500ml', 265000, 25]], []],
  ['Tinh dầu bưởi Pomelo Hair Tonic', 'cocoon', 'toc', [['140ml', 165000, 50], ['310ml', 285000, 20]], []],
  ['Dầu xả trà xanh My Hair Recipe', 'innisfree', 'toc', [['330ml', 245000, 30]], []],
  ['Dầu gội sạch gàu bạc hà My Hair Recipe', 'innisfree', 'toc', [['330ml', 245000, 35]], []],
  ['Dầu gội phục hồi tóc hư tổn Tsubaki Premium Repair', 'tsubaki', 'toc', [['490ml', 235000, 45]], []],
  ['Dầu xả phục hồi tóc hư tổn Tsubaki Premium Repair', 'tsubaki', 'toc', [['490ml', 235000, 40]], []],
  ['Dầu gội cho da đầu dầu Kérastase Specifique Bain Divalent', 'kerastase', 'toc', [['250ml', 950000, 15]], []],
  ['Kem ủ tóc bưởi Cocoon', 'cocoon', 'toc', [['200ml', 145000, 50]], []],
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

// Nội dung tab "Thành phần" / "Cách dùng" theo danh mục (dữ liệu mẫu, không phải thông tin
// chính thức của hãng). Hoạt chất nổi bật được dò theo tên sản phẩm (activeHighlights).
export const categoryContent = {
  srm: {
    ingredients: 'Aqua, Glycerin, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Sodium Chloride, Panthenol, Citric Acid, Phenoxyethanol.',
    usage: '1. Làm ướt mặt với nước ấm.\n2. Lấy một lượng vừa đủ, tạo bọt trong lòng bàn tay.\n3. Massage nhẹ nhàng khắp mặt khoảng 30 giây, tránh vùng mắt.\n4. Rửa sạch lại với nước. Dùng sáng và tối.',
  },
  'tay-trang': {
    ingredients: 'Aqua, PEG-6 Caprylic/Capric Glycerides, Cucumis Sativus Fruit Extract, Mannitol, Xylitol, Rhamnose, Cetrimonium Bromide, Disodium EDTA.',
    usage: '1. Thấm sản phẩm ra bông tẩy trang.\n2. Đặt lên vùng mắt, môi vài giây để lớp trang điểm tan ra.\n3. Lau nhẹ nhàng theo chiều từ trong ra ngoài, thay bông đến khi bông sạch.\n4. Rửa lại bằng sữa rửa mặt.',
  },
  toner: {
    ingredients: 'Aqua, Butylene Glycol, Glycerin, Propanediol, Sodium Hyaluronate, Allantoin, Panthenol, 1,2-Hexanediol.',
    usage: '1. Sau bước rửa mặt, lấy toner ra lòng bàn tay hoặc bông tẩy trang.\n2. Vỗ nhẹ hoặc lau đều khắp mặt và cổ.\n3. Chờ thẩm thấu rồi dùng serum, kem dưỡng.',
  },
  serum: {
    ingredients: 'Aqua, Glycerin, Propanediol, Pentylene Glycol, Sodium Hyaluronate, Xanthan Gum, Ethoxydiglycol, Phenoxyethanol.',
    usage: '1. Dùng sau toner, sáng và/hoặc tối.\n2. Lấy 2-3 giọt ra đầu ngón tay, chấm đều lên mặt.\n3. Vỗ nhẹ cho thẩm thấu rồi dùng kem dưỡng.\n4. Ban ngày luôn dùng kem chống nắng.',
  },
  'kem-duong': {
    ingredients: 'Aqua, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Dimethicone, Shea Butter, Ceramide NP, Tocopherol.',
    usage: '1. Dùng ở bước cuối của chu trình dưỡng da, sáng và tối.\n2. Lấy lượng bằng hạt đậu, chấm lên 5 điểm trên mặt.\n3. Tán đều và massage nhẹ đến khi thẩm thấu.',
  },
  kcn: {
    ingredients: 'Aqua, Homosalate, Ethylhexyl Salicylate, Octocrylene, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Zinc Oxide, Glycerin, Silica.',
    usage: '1. Lắc đều trước khi dùng (dạng sữa).\n2. Thoa một lượng đủ (khoảng 2 đốt ngón tay cho mặt) ở bước cuối buổi sáng, 15 phút trước khi ra nắng.\n3. Thoa lại sau mỗi 2-3 giờ, sau khi bơi hoặc ra nhiều mồ hôi.',
  },
  son: {
    ingredients: 'Dimethicone, Isododecane, Polyglyceryl-2 Triisostearate, Synthetic Wax, Silica, Tocopheryl Acetate, Fragrance, CI 15850, CI 77491.',
    usage: '1. Thoa trực tiếp lên môi từ giữa ra hai bên.\n2. Có thể thoa lớp mỏng để tạo hiệu ứng tint, hoặc thoa dày để lên màu chuẩn.\n3. Tẩy trang môi trước khi ngủ.',
  },
  'nuoc-hoa': {
    ingredients: 'Alcohol, Parfum (Fragrance), Aqua, Limonene, Linalool, Citronellol, Geraniol, Coumarin.',
    usage: '1. Xịt cách da 15-20 cm lên các điểm mạch đập: cổ tay, sau tai, cổ.\n2. Không chà xát sau khi xịt để giữ tầng hương.\n3. Bảo quản nơi khô ráo, tránh ánh nắng trực tiếp.',
  },
  toc: {
    ingredients: 'Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Panthenol, Polyquaternium-10, Citric Acid, Fragrance.',
    usage: '1. Làm ướt tóc.\n2. Lấy lượng vừa đủ, massage nhẹ nhàng da đầu và thân tóc 1-2 phút.\n3. Xả sạch với nước. Dùng 2-3 lần mỗi tuần hoặc hằng ngày tùy nhu cầu.',
  },
};

// Từ khóa trong tên -> hoạt chất nổi bật (thêm vào đầu tab Thành phần)
export const activeHighlights = [
  [/niacinamide/i, 'Niacinamide giúp kiềm dầu, thu nhỏ lỗ chân lông và làm đều màu da.'],
  [/hyaluronic|hyalu|\bHA\b/i, 'Hyaluronic Acid cấp ẩm sâu, giúp da căng mọng.'],
  [/BHA/i, 'BHA (Salicylic Acid) làm sạch sâu lỗ chân lông, giảm mụn đầu đen.'],
  [/glycolic/i, 'Glycolic Acid (AHA) tẩy tế bào chết dịu nhẹ, giúp da sáng mịn.'],
  [/vitamin c/i, 'Vitamin C chống oxy hóa, làm sáng da và mờ thâm.'],
  [/B5/i, 'Panthenol (Vitamin B5) làm dịu và phục hồi hàng rào bảo vệ da.'],
  [/trà xanh|green tea/i, 'Chiết xuất trà xanh Jeju chống oxy hóa, cân bằng độ ẩm.'],
  [/bí đao/i, 'Chiết xuất bí đao giúp giảm dầu thừa và làm dịu mụn.'],
  [/nghệ/i, 'Tinh dầu nghệ Hưng Yên giúp làm sáng da, mờ thâm mụn.'],
  [/bạc hà|mint/i, 'Tinh dầu bạc hà làm mát da đầu, giảm ngứa và gàu.'],
  [/bưởi|pomelo/i, 'Tinh dầu vỏ bưởi giúp giảm gãy rụng, kích thích mọc tóc.'],
  [/ceramide|moisturizing cream|cleanser/i, '3 loại Ceramides thiết yếu giúp củng cố hàng rào bảo vệ da.'],
  [/hoa hồng/i, 'Nước cất hoa hồng làm dịu và cấp ẩm nhẹ nhàng.'],
];

// Số đã bán mẫu cho mục "Bán chạy": cố định theo tên (chạy lại seed ra cùng số)
export function sampleSoldCount(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return 20 + (h % 980);
}
