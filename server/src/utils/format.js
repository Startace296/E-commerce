const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

// 365000 -> "365.000 ₫" (dùng trong thông báo lỗi gửi cho khách)
export const formatVnd = (value) => vnd.format(value);
