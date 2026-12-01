import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as admin from "@/services/adminOrder.service";
import { statsOf } from "../../helpers/stats-mock";
import { resetNav } from "../../helpers/navigation-mock";
import { formatCompactVnd, formatMonthLong, formatMonthShort } from "@/lib/format";
import AdminDashboard from "@/components/admin/AdminDashboard";
import RevenueChart from "@/components/admin/RevenueChart";
import AdminUserTable from "@/components/admin/AdminUserTable";
import AdminUserDetail from "@/components/admin/AdminUserDetail";
import { useAuthStore } from "@/store/authStore";
import { apiError } from "../../helpers/catalog-mock";

vi.mock("next/navigation", async () => {
  const mod = await import("../../helpers/navigation-mock");
  return { ...mod.navigationMock(), useParams: () => ({ id: "u1" }) };
});
vi.mock("@/services/catalog.service", async () => (await import("../../helpers/catalog-mock")).catalogMock());
vi.mock("@/services/adminOrder.service", () => ({
  adminListOrders: vi.fn(async () => ({ total: 9, counts: { pending: 3 } })),
  adminGetStats: vi.fn(),
  adminListUsers: vi.fn(),
  adminGetUser: vi.fn(),
  adminSetUserLocked: vi.fn(),
}));

beforeEach(async () => {
  resetNav({ pathname: "/admin" });
  const catalog = await import("@/services/catalog.service");
  vi.mocked(catalog.adminListProducts).mockResolvedValue({ total: 42 });
  vi.mocked(catalog.adminListCategories).mockResolvedValue([]);
  vi.mocked(catalog.adminListBrands).mockResolvedValue([]);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("định dạng số cho dashboard", () => {
  it("rút gọn tiền: nghìn / tr / tỷ", () => {
    expect(formatCompactVnd(950000)).toBe("950 nghìn");
    expect(formatCompactVnd(12_500_000)).toBe("12,5 tr");
    expect(formatCompactVnd(2_300_000_000)).toBe("2,3 tỷ");
    expect(formatCompactVnd(0)).toBe("0");
    expect(formatCompactVnd(NaN)).toBe("—");
  });
  it("nhãn tháng", () => {
    expect(formatMonthShort("2026-03")).toBe("T3/26");
    expect(formatMonthLong("2026-03")).toBe("Tháng 3/2026");
  });
});

describe("AdminDashboard", () => {
  it("hàng chỉ số, top sản phẩm (thanh theo tỉ lệ), đơn theo trạng thái có link lọc", async () => {
    vi.mocked(admin.adminGetStats).mockResolvedValue(statsOf(12));
    render(<AdminDashboard />);
    await waitFor(() => expect(screen.getByTestId("stat-revenue")).toHaveTextContent("78.000.000"));
    expect(admin.adminGetStats).toHaveBeenCalledWith(12);
    expect(screen.getByText("Doanh thu 12 tháng")).toBeInTheDocument();
    expect(screen.getByTestId("stat-orders")).toHaveTextContent("83");
    expect(screen.getByTestId("stat-customers")).toHaveTextContent("25");
    expect(screen.getByText(/40 tài khoản/)).toBeInTheDocument();
    expect(screen.getByTestId("stat-aov")).toHaveTextContent("1 tr");

    const top = screen.getAllByTestId("top-product");
    expect(top[0]).toHaveTextContent("1.Nước tẩy trang Sensibio40 sp · 12,6 tr");
    // Thanh dài nhất = 100%, thanh sau theo tỉ lệ số lượng
    expect(top[1].querySelector("[style]").style.width).toBe("50%");
    expect(within(top[0]).getByRole("link")).toHaveAttribute("href", "/products/sensibio");

    expect(screen.getByTestId("status-count-pending")).toHaveTextContent("2");
    expect(screen.getByTestId("status-count-pending").closest("a")).toHaveAttribute("href", "/admin/orders?status=pending");
    // Thẻ cửa hàng vẫn còn
    expect(screen.getByTestId("stat-products")).toHaveTextContent("42");
  });

  it("đổi khoảng thời gian: gọi lại API, mọi số liệu theo khoảng mới", async () => {
    vi.mocked(admin.adminGetStats).mockImplementation(async (m) => statsOf(m));
    render(<AdminDashboard />);
    await waitFor(() => expect(screen.getByTestId("stat-revenue")).toHaveTextContent("78.000.000"));
    await userEvent.click(screen.getByRole("button", { name: "3 tháng" }));
    expect(admin.adminGetStats).toHaveBeenLastCalledWith(3);
    await waitFor(() => expect(screen.getByTestId("stat-revenue")).toHaveTextContent("6.000.000"));
    expect(screen.getByRole("button", { name: "3 tháng" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Doanh thu 3 tháng")).toBeInTheDocument();
  });

  it("chưa có đơn: biểu đồ báo chưa có doanh thu, top sản phẩm trống", async () => {
    vi.mocked(admin.adminGetStats).mockResolvedValue(
      statsOf(6, {
        revenueByMonth: statsOf(6).revenueByMonth.map((m) => ({ ...m, revenue: 0, orders: 0 })),
        topProducts: [],
      })
    );
    render(<AdminDashboard />);
    expect(await screen.findByText("Chưa có doanh thu trong khoảng thời gian này.")).toBeInTheDocument();
    expect(screen.getByText("Chưa có đơn hàng trong khoảng thời gian này.")).toBeInTheDocument();
  });

  it("API lỗi -> hiện thông báo", async () => {
    vi.mocked(admin.adminGetStats).mockRejectedValue(apiError(500, { message: "Lỗi máy chủ" }));
    render(<AdminDashboard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Lỗi máy chủ");
  });
});

describe("RevenueChart", () => {
  it("tiêu đề nêu tháng cao nhất; có bản bảng (đủ tháng + tổng) để đọc số liệu", async () => {
    const data = statsOf(3).revenueByMonth;
    render(<RevenueChart data={data} />);
    expect(screen.getByText(/Cao nhất: Tháng 12\/2026 \(3 tr\)/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Xem dạng bảng" }));
    const rows = within(screen.getByTestId("revenue-table")).getAllByRole("row").map((r) => r.textContent.replace(/\s+/g, " "));
    expect(rows).toHaveLength(5); // tiêu đề + 3 tháng + tổng
    expect(rows[1]).toMatch(/^Tháng 10\/2026 ?1 ?1\.000\.000 ₫$/);
    expect(rows[3]).toMatch(/^Tháng 12\/2026 ?3 ?3\.000\.000 ₫$/);
    expect(rows[4]).toMatch(/^Tổng ?6 ?6\.000\.000 ₫$/);
    expect(screen.getByRole("button", { name: "Xem biểu đồ" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Quản lý người dùng", () => {
  const user = (overrides) => ({
    _id: "u1",
    name: "Nguyễn Thị Hoa",
    email: "hoa@test.com",
    phone: "0912345678",
    role: "user",
    isLocked: false,
    lockedAt: null,
    lockReason: "",
    createdAt: "2026-01-10T00:00:00Z",
    orderCount: 3,
    totalSpent: 500000,
    lastOrderAt: "2026-11-20T00:00:00Z",
    addresses: [],
    recentOrders: [{ _id: "o1", orderNumber: "DH261120ABCDEF", status: "delivered", total: 300000, createdAt: "2026-11-20T00:00:00Z" }],
    ...overrides,
  });

  it("danh sách: tab trạng thái có số lượng, lọc vai trò, tìm kiếm, link chi tiết", async () => {
    vi.mocked(admin.adminListUsers).mockResolvedValue({ items: [user(), user({ _id: "u2", name: "Lan", isLocked: true })], page: 1, totalPages: 1, counts: { all: 2, active: 1, locked: 1 } });
    render(<AdminUserTable />);
    const rows = await screen.findAllByTestId("admin-user-row");
    expect(rows[0]).toHaveTextContent("Nguyễn Thị Hoa");
    expect(rows[0]).toHaveTextContent("500.000");
    expect(rows[1]).toHaveTextContent("Đã khóa");
    expect(screen.getByRole("link", { name: "Nguyễn Thị Hoa" })).toHaveAttribute("href", "/admin/users/u1");
    expect(screen.getByRole("tab", { name: /Đã khóa/ })).toHaveTextContent("1");

    await userEvent.click(screen.getByRole("tab", { name: /Đã khóa/ }));
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "locked" }));
    await userEvent.selectOptions(screen.getByLabelText("Vai trò"), "user");
    await userEvent.type(screen.getByLabelText("Tìm người dùng"), "hoa");
    await userEvent.click(screen.getByRole("button", { name: "Tìm" }));
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "locked", role: "user", q: "hoa" }));
  });

  it("chi tiết: thống kê, đơn gần đây; khóa kèm lý do sau khi xác nhận; mở khóa", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "admin1", role: "admin" } });
    vi.mocked(admin.adminGetUser).mockResolvedValue(user());
    vi.mocked(admin.adminSetUserLocked)
      .mockResolvedValueOnce(user({ isLocked: true, lockedAt: "2026-12-01T00:00:00Z", lockReason: "Bom hàng" }))
      .mockResolvedValueOnce(user());
    render(<AdminUserDetail />);
    expect(await screen.findByTestId("user-order-count")).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: "DH261120ABCDEF" })).toHaveAttribute("href", "/admin/orders/DH261120ABCDEF");

    await userEvent.type(screen.getByLabelText(/Lý do/), "Bom hàng");
    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("đăng xuất khỏi mọi thiết bị"));
    expect(admin.adminSetUserLocked).toHaveBeenCalledWith("u1", { locked: true, reason: "Bom hàng" });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã khóa tài khoản");
    expect(screen.getByText(/Lý do: Bom hàng/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Mở khóa tài khoản" }));
    expect(admin.adminSetUserLocked).toHaveBeenLastCalledWith("u1", { locked: false, reason: "" });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã mở khóa tài khoản");
  });

  it("không hiện nút khóa với chính mình / admin khác", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "u1", role: "admin" } });
    vi.mocked(admin.adminGetUser).mockResolvedValue(user({ role: "admin" }));
    render(<AdminUserDetail />);
    expect(await screen.findByText("Không thể tự khóa tài khoản của chính mình.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Khóa tài khoản" })).not.toBeInTheDocument();
  });

  it("bấm Hủy ở hộp xác nhận -> không gọi API", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "admin1", role: "admin" } });
    vi.mocked(admin.adminGetUser).mockResolvedValue(user());
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    render(<AdminUserDetail />);
    await userEvent.click(await screen.findByRole("button", { name: "Khóa tài khoản" }));
    expect(admin.adminSetUserLocked).not.toHaveBeenCalled();
  });
});
