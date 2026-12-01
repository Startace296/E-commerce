import mongoose from 'mongoose';
import User, { ROLES } from '../models/User.js';
import Order from '../models/Order.js';
import AppError from '../utils/AppError.js';
import { escapeRegex } from '../utils/slugify.js';
import { revokeAllSessions } from './session.service.js';

const NOT_FOUND = 'Không tìm thấy người dùng';

// Số đơn, tổng đã chi (đơn đã giao), lần đặt gần nhất của từng user
async function orderStatsFor(userIds) {
  if (!userIds.length) return new Map();
  const rows = await Order.aggregate([
    { $match: { user: { $in: userIds } } },
    {
      $group: {
        _id: '$user',
        orderCount: { $sum: 1 },
        totalSpent: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$total', 0] } },
        lastOrderAt: { $max: '$createdAt' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

const publicFields = (u, stats) => ({
  _id: u._id,
  name: u.name,
  email: u.email,
  phone: u.phone ?? '',
  role: u.role,
  isLocked: Boolean(u.isLocked),
  lockedAt: u.lockedAt ?? null,
  lockReason: u.lockReason ?? '',
  createdAt: u.createdAt,
  orderCount: stats?.orderCount ?? 0,
  totalSpent: stats?.totalSpent ?? 0,
  lastOrderAt: stats?.lastOrderAt ?? null,
});

/** Danh sách người dùng: lọc trạng thái (active / locked) và vai trò, tìm theo tên / email / SĐT */
export async function adminListUsers({ page = 1, limit = 20, q = '', status = null, role = null } = {}) {
  const filter = {};
  if (status === 'locked') filter.isLocked = true;
  else if (status === 'active') filter.isLocked = { $ne: true };
  if (role && ROLES.includes(role)) filter.role = role;
  if (q) {
    const term = escapeRegex(q);
    filter.$or = [
      { name: { $regex: term, $options: 'i' } },
      { email: { $regex: term, $options: 'i' } },
      { phone: { $regex: escapeRegex(q.replace(/[\s.-]/g, '')) } },
    ];
  }

  const [users, total, lockedCount, allCount] = await Promise.all([
    User.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
    User.countDocuments({ isLocked: true }),
    User.countDocuments({}),
  ]);
  const stats = await orderStatsFor(users.map((u) => u._id));
  return {
    items: users.map((u) => publicFields(u, stats.get(String(u._id)))),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    counts: { all: allCount, active: allCount - lockedCount, locked: lockedCount },
  };
}

async function findUserOr404(id) {
  const user = mongoose.isValidObjectId(id) ? await User.findById(id) : null;
  if (!user) throw new AppError(NOT_FOUND, 404);
  return user;
}

/** Chi tiết: thông tin, thống kê mua hàng, 5 đơn gần nhất, sổ địa chỉ */
export async function adminGetUser(id) {
  const user = await findUserOr404(id);
  const [stats, recentOrders] = await Promise.all([
    orderStatsFor([user._id]),
    Order.find({ user: user._id }, { orderNumber: 1, status: 1, total: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);
  return {
    ...publicFields(user, stats.get(String(user._id))),
    addresses: user.addresses,
    recentOrders,
  };
}

/**
 * Khóa / mở khóa. Khóa: thu hồi mọi phiên (đăng xuất mọi thiết bị ngay), không đăng nhập lại được.
 * Không tự khóa chính mình, không khóa admin (tránh mất quyền quản trị).
 */
export async function setUserLocked(adminId, id, { locked, reason = '' }) {
  if (String(adminId) === String(id)) {
    throw new AppError('Không thể tự khóa hoặc mở khóa tài khoản của chính mình', 400);
  }
  const user = await findUserOr404(id);
  if (locked && user.role === 'admin') throw new AppError('Không thể khóa tài khoản admin', 409);

  if (locked) {
    user.set({ isLocked: true, lockedAt: new Date(), lockReason: reason });
    await user.save();
    await revokeAllSessions(user._id, 'locked');
  } else {
    user.set({ isLocked: false, lockedAt: null, lockReason: '' });
    await user.save();
  }
  return adminGetUser(user._id);
}
