import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as admin from "@/services/adminOrder.service";
import { statsOf } from "../../helpers/stats-mock";
import { resetNav } from "../../helpers/navigation-mock";
import { formatCompactVnd, formatMonthLong, formatMonthShort } from "@/lib/format";
import AdminDashboard from "@/components/admin/AdminDashboard";
import RevenueChart from "@/components/admin/RevenueChart";
import AdminUserTable from "@/components/admin/AdminUserTable";
import { pageItems } from "@/components/admin/Pagination";
import AdminUserDetail from "@/components/admin/AdminUserDetail";
import { useAuthStore } from "@/store/authStore";
import { apiError } from "../../helpers/catalog-mock";

vi.mock("next/navigation", async () => {
  const mod = await import("../../helpers/navigation-mock");
  return { ...mod.navigationMock(), useParams: () => ({ id: "u1" }), useSearchParams: await mod.liveSearchParamsHook() };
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
  window.history.replaceState(null, "", "/admin/users");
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
    // Mã giảm giá: tóm tắt + bảng theo số lần dùng
    expect(screen.getByTestId("coupon-orders")).toHaveTextContent("12");
    expect(screen.getByText("15% số đơn")).toBeInTheDocument();
    expect(screen.getByTestId("coupon-discount")).toHaveTextContent("1.450.000");
    expect(screen.getByTestId("coupon-sales")).toHaveTextContent("9,8 tr");
    const couponRows = screen.getAllByTestId("coupon-stat-row");
    expect(couponRows[0]).toHaveTextContent("GIAM10");
    expect(couponRows[1].querySelector("[style]").style.width).toBe("50%");
    expect(screen.getByRole("link", { name: "Quản lý mã →" })).toHaveAttribute("href", "/admin/coupons");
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
        coupons: { orders: 0, eligibleOrders: 0, discount: 0, sales: 0, top: [] },
      })
    );
    render(<AdminDashboard />);
    expect(await screen.findByText("Chưa có doanh thu trong khoảng thời gian này.")).toBeInTheDocument();
    expect(screen.getByText("Chưa có đơn hàng trong khoảng thời gian này.")).toBeInTheDocument();
    expect(screen.getByText("Chưa có đơn nào dùng mã giảm giá trong khoảng thời gian này.")).toBeInTheDocument();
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

describe("Người dùng: phân trang, tìm kiếm phía server, bộ lọc trên URL", () => {
  const page = (overrides) => ({
    items: [{ _id: "u1", name: "Hoa", email: "hoa@test.com", role: "user", isLocked: false, createdAt: "2026-01-10T00:00:00Z", orderCount: 0, totalSpent: 0 }],
    page: 1,
    limit: 20,
    total: 800,
    totalPages: 40,
    counts: { all: 800, active: 790, locked: 10 },
    ...overrides,
  });
  const goBack = () =>
    act(async () => {
      const popped = new Promise((r) => window.addEventListener("popstate", r, { once: true }));
      window.history.back();
      await popped;
    });

  it("số trang hiện: đầu, cuối, quanh trang hiện tại, khoảng trống thành …", () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(6, 40)).toEqual([1, "…", 4, 5, 6, 7, 8, "…", 40]);
    expect(pageItems(4, 40)).toEqual([1, 2, 3, 4, 5, 6, "…", 40]); // thiếu đúng 1 số (2) thì hiện số đó
    expect(pageItems(40, 40)).toEqual([1, "…", 38, 39, 40]);
  });

  it("đọc bộ lọc từ URL khi mở trang (tải lại / gửi link vẫn giữ)", async () => {
    window.history.replaceState(null, "", "/admin/users?status=locked&role=user&q=hoa&page=6&limit=50");
    vi.mocked(admin.adminListUsers).mockResolvedValue(page({ page: 6, limit: 50, total: 2000 }));
    render(<AdminUserTable />);
    await waitFor(() =>
      expect(admin.adminListUsers).toHaveBeenCalledWith({ page: 6, limit: 50, status: "locked", role: "user", q: "hoa" })
    );
    expect(screen.getByLabelText("Tìm người dùng")).toHaveValue("hoa");
    expect(screen.getByRole("tab", { name: /Đã khóa/ })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("pagination-summary")).toHaveTextContent("Hiển thị 251–300 trong 2.000 người dùng");
    expect(screen.getByRole("button", { name: "Trang 6" })).toHaveAttribute("aria-current", "page");
  });

  it("giá trị lạ trên URL -> về mặc định", async () => {
    window.history.replaceState(null, "", "/admin/users?status=xyz&role=root&page=-3&limit=7");
    vi.mocked(admin.adminListUsers).mockResolvedValue(page());
    render(<AdminUserTable />);
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenCalledWith({ page: 1, limit: 20 }));
  });

  it("bấm số trang / đổi số dòng: ghi lên URL, gọi API đúng trang; đổi bộ lọc thì về trang 1", async () => {
    vi.mocked(admin.adminListUsers).mockImplementation(async ({ page: p = 1, limit = 20 }) =>
      page({ page: p, limit, totalPages: Math.ceil(800 / limit) })
    );
    render(<AdminUserTable />);
    await userEvent.click(await screen.findByRole("button", { name: "Trang 2" }));
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 2, limit: 20 }));
    expect(window.location.search).toBe("?page=2");
    await waitFor(() => expect(screen.getByTestId("pagination-summary")).toHaveTextContent("Hiển thị 21–40 trong 800 người dùng"));

    await userEvent.selectOptions(screen.getByLabelText("Mỗi trang"), "50");
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 1, limit: 50 }));
    expect(window.location.search).toBe("?limit=50");

    await userEvent.click(await screen.findByRole("button", { name: "Trang 3" }));
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 3, limit: 50 }));
    await userEvent.click(screen.getByRole("tab", { name: /Đã khóa/ }));
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: "locked" }));
    expect(window.location.search).toBe("?limit=50&status=locked");
  });

  it("gõ tìm kiếm: tự tìm sau một nhịp, chỉ gọi API một lần cho cả chuỗi", async () => {
    vi.mocked(admin.adminListUsers).mockResolvedValue(page());
    render(<AdminUserTable />);
    await screen.findByTestId("pagination-summary");
    vi.mocked(admin.adminListUsers).mockClear();

    await userEvent.type(screen.getByLabelText("Tìm người dùng"), "nguyen hoa");
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenCalledWith({ page: 1, limit: 20, q: "nguyen hoa" }));
    expect(admin.adminListUsers).toHaveBeenCalledTimes(1);
    expect(new URLSearchParams(window.location.search).get("q")).toBe("nguyen hoa");
  });

  it("nút Back: bộ lọc và ô tìm quay về như trước", async () => {
    vi.mocked(admin.adminListUsers).mockResolvedValue(page());
    render(<AdminUserTable />);
    await userEvent.type(screen.getByLabelText("Tìm người dùng"), "lan");
    await userEvent.click(screen.getByRole("button", { name: "Tìm" }));
    await userEvent.click(screen.getByRole("tab", { name: /Đã khóa/ }));
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "locked", q: "lan" }));

    await goBack();
    await waitFor(() => expect(admin.adminListUsers).toHaveBeenLastCalledWith({ page: 1, limit: 20, q: "lan" }));
    expect(screen.getByRole("tab", { name: /Tất cả/ })).toHaveAttribute("aria-selected", "true");

    await goBack();
    await waitFor(() => expect(screen.getByLabelText("Tìm người dùng")).toHaveValue(""));
  });

  it("đang tải trang mới: giữ bảng cũ (làm mờ), không nháy Đang tải", async () => {
    let resolveNext;
    vi.mocked(admin.adminListUsers)
      .mockResolvedValueOnce(page())
      .mockImplementationOnce(() => new Promise((r) => (resolveNext = r)));
    render(<AdminUserTable />);
    await userEvent.click(await screen.findByRole("button", { name: "Trang 2" }));
    expect(screen.getByText("Hoa")).toBeInTheDocument();
    expect(screen.queryByText("Đang tải...")).not.toBeInTheDocument();
    expect(screen.getByRole("table").parentElement).toHaveAttribute("aria-busy", "true");
    // Tóm tắt vẫn khớp với bảng đang thấy (không ghép số trang mới với tổng cũ)
    expect(screen.getByTestId("pagination-summary")).toHaveTextContent("Hiển thị 1–20 trong 800");
    await act(async () => resolveNext(page({ page: 2, items: [{ ...page().items[0], _id: "u9", name: "Mai" }] })));
    expect(await screen.findByText("Mai")).toBeInTheDocument();
    expect(screen.getByRole("table").parentElement).toHaveAttribute("aria-busy", "false");
  });
});
