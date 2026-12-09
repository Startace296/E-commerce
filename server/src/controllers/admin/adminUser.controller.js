import { adminGetUser, adminListUsers, setUserLocked } from '../../services/admin/adminUser.service.js';
import { getDashboardStats } from '../../services/admin/stats.service.js';
import { parseAdminUserQuery, parseStatsQuery } from '../../validators/order/shop.validator.js';

// Admin: người dùng và số liệu tổng quan (router admin đã có protect + isAdmin)

export async function adminListUsersHandler(req, res) {
  res.json(await adminListUsers(parseAdminUserQuery(req.query)));
}

export async function adminGetUserHandler(req, res) {
  res.json({ user: await adminGetUser(req.params.id) });
}

export async function adminLockUserHandler(req, res) {
  res.json({ user: await setUserLocked(req.user._id, req.params.id, req.body) });
}

export async function adminStatsHandler(req, res) {
  res.json(await getDashboardStats(parseStatsQuery(req.query)));
}
