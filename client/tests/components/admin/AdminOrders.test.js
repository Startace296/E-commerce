import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as admin from "@/services/adminOrder.service";
import { resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { orderOf } from "../../helpers/shop-mock";
import AdminOrderTable from "@/components/admin/AdminOrderTable";
import AdminOrderDetail from "@/components/admin/AdminOrderDetail";
import AdminSidebar from "@/components/admin/AdminSidebar";

vi.mock("next/navigation", async () => {
  const mod = await import("../../helpers/navigation-mock");
  return { ...mod.navigationMock(), useParams: () => ({ orderNumber: "DH261127ABCDEF" }), useSearchParams: await mod.liveSearchParamsHook() };
});
vi.mock("@/services/adminOrder.service", () => ({
  adminListOrders: vi.fn(),
  adminGetOrder: vi.fn(),
  adminUpdateOrderStatus: vi.fn(),
}));

const counts = { pending: 2, confirmed: 1, shipping: 0, delivered: 0, cancelled: 1 };
const row = (n, status = "pending") => ({
  _id: `o${n}`,
  orderNumber: `DH26112700000${n}`,
  status,
  total: 100000 * n,
  createdAt: "2026-11-27T10:00:00Z",
  itemCount: n,
  preview: [],
  moreItems: 0,
  customer: { name: `Khách ${n}`, email: `k${n}@test.com` },
  recipient: { fullName: `Người nhận ${n}`, phone: "0912345678" },
});

beforeEach(() => {
  resetNav({ pathname: "/admin/orders" });
  window.history.replaceState(null, "", "/admin/orders");
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("AdminSidebar", () => {
  it("có mục Đơn hàng", () => {
    render(<AdminSidebar />);
    expect(screen.getByRole("link", { name: "Đơn hàng" })).toHaveAttribute("href", "/admin/orders");
  });
});

describe("AdminOrderTable", () => {
  it("tab có số đơn theo trạng thái; bấm tab lọc lại; tìm kiếm gửi q", async () => {
    vi.mocked(admin.adminListOrders).mockResolvedValue({ items: [row(1), row(2)], page: 1, totalPages: 1, total: 2, counts });
    render(<AdminOrderTable />);
    expect(await screen.findAllByTestId("admin-order-row")).toHaveLength(2);
    expect(screen.getByRole("tab", { name: /Tất cả/ })).toHaveTextContent("4");
    expect(screen.getByRole("tab", { name: /Chờ xác nhận/ })).toHaveTextContent("2");
    expect(screen.getByRole("link", { name: "DH261127000001" })).toHaveAttribute("href", "/admin/orders/DH261127000001");
    expect(screen.getAllByTestId("admin-order-row")[0]).toHaveTextContent("Người nhận 1");

    await userEvent.click(screen.getByRole("tab", { name: /Đã hủy/ }));
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "cancelled" }));

    await userEvent.type(screen.getByLabelText("Tìm đơn hàng"), "0912");
    await userEvent.click(screen.getByRole("button", { name: "Tìm" }));
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "cancelled", q: "0912" }));
  });

  it("?status=pending trên URL chọn sẵn tab", async () => {
    window.history.replaceState(null, "", "/admin/orders?status=pending");
    vi.mocked(admin.adminListOrders).mockResolvedValue({ items: [], page: 1, totalPages: 0, total: 0, counts });
    render(<AdminOrderTable />);
    expect(await screen.findByText("Không có đơn hàng nào")).toBeInTheDocument();
    expect(admin.adminListOrders).toHaveBeenCalledWith({ page: 1, limit: 20, status: "pending" });
    expect(screen.getByRole("tab", { name: /Chờ xác nhận/ })).toHaveAttribute("aria-selected", "true");
  });
});

describe("AdminOrderTable: phân trang, bộ lọc trên URL", () => {
  const pageOf = (p, limit = 20) => ({ items: [row(p)], page: p, limit, total: 800, totalPages: Math.ceil(800 / limit), counts });
  const goBack = () =>
    act(async () => {
      const popped = new Promise((r) => window.addEventListener("popstate", r, { once: true }));
      window.history.back();
      await popped;
    });

  it("mở trang với bộ lọc trên URL (tải lại / gửi link); giá trị lạ về mặc định", async () => {
    window.history.replaceState(null, "", "/admin/orders?status=shipping&q=0912&page=3&limit=50&bogus=1");
    vi.mocked(admin.adminListOrders).mockImplementation(async ({ page: p, limit }) => pageOf(p, limit));
    render(<AdminOrderTable />);
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenCalledWith({ page: 3, limit: 50, status: "shipping", q: "0912" }));
    expect(screen.getByLabelText("Tìm đơn hàng")).toHaveValue("0912");
    expect(screen.getByRole("tab", { name: /Đang giao/ })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("pagination-summary")).toHaveTextContent("Hiển thị 101–150 trong 800 đơn hàng");
  });

  it("bấm số trang, đổi số dòng, đổi tab -> ghi lên URL; tab về trang 1; gõ tìm chỉ gọi API một lần; Back quay lại", async () => {
    vi.mocked(admin.adminListOrders).mockImplementation(async ({ page: p = 1, limit = 20 }) => pageOf(p, limit));
    render(<AdminOrderTable />);
    await userEvent.click(await screen.findByRole("button", { name: "Trang 2" }));
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenLastCalledWith({ page: 2, limit: 20 }));
    expect(window.location.search).toBe("?page=2");

    await userEvent.click(screen.getByRole("tab", { name: /Chờ xác nhận/ }));
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "pending" }));
    expect(window.location.search).toBe("?status=pending");

    await userEvent.selectOptions(screen.getByLabelText("Mỗi trang"), "100");
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenLastCalledWith({ page: 1, limit: 100, status: "pending" }));

    vi.mocked(admin.adminListOrders).mockClear();
    await userEvent.type(screen.getByLabelText("Tìm đơn hàng"), "DH2611");
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenCalledWith({ page: 1, limit: 100, status: "pending", q: "DH2611" }));
    expect(admin.adminListOrders).toHaveBeenCalledTimes(1);

    await goBack(); // gõ tìm dùng replace -> Back về trước khi đổi số dòng
    await waitFor(() => expect(admin.adminListOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: "pending" }));
    await waitFor(() => expect(screen.getByLabelText("Tìm đơn hàng")).toHaveValue(""));
  });

  it("đơn MoMo hiện trạng thái thanh toán trong danh sách", async () => {
    vi.mocked(admin.adminListOrders).mockResolvedValue({
      items: [{ ...row(1), paymentMethod: "momo", paymentStatus: "unpaid" }, { ...row(2), paymentMethod: "momo", paymentStatus: "paid" }, row(3)],
      page: 1,
      totalPages: 1,
      total: 3,
      counts,
    });
    render(<AdminOrderTable />);
    const rows = await screen.findAllByTestId("admin-order-row");
    expect(rows[0]).toHaveTextContent("MoMo · chưa trả");
    expect(rows[1]).toHaveTextContent("MoMo · đã trả");
    expect(rows[2]).not.toHaveTextContent("MoMo");
  });
});

describe("AdminOrderDetail", () => {
  const detail = (overrides) => orderOf({ user: { name: "Khách Hoa", email: "hoa@test.com" }, ...overrides });

  it("Chờ xác nhận: nút Xác nhận / Bắt đầu giao / Hủy; xác nhận gửi kèm ghi chú, cập nhật trạng thái và lịch sử", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValue(detail());
    vi.mocked(admin.adminUpdateOrderStatus).mockResolvedValue(
      detail({
        status: "confirmed",
        statusHistory: [...orderOf().statusHistory, { status: "confirmed", at: "2026-11-27T11:00:00Z", by: "admin", note: "Đã gọi khách" }],
      })
    );
    render(<AdminOrderDetail />);
    const actions = await screen.findByRole("region", { name: "Xử lý đơn hàng" });
    expect(within(actions).getAllByRole("button").map((b) => b.textContent)).toEqual(["Xác nhận đơn", "Bắt đầu giao hàng", "Hủy đơn"]);
    expect(screen.getByText("hoa@test.com")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Ghi chú/), "Đã gọi khách");
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận đơn" }));
    expect(admin.adminUpdateOrderStatus).toHaveBeenCalledWith("DH261127ABCDEF", { status: "confirmed", note: "Đã gọi khách" });
    expect(await screen.findByRole("status")).toHaveTextContent('Đã chuyển sang "Đã xác nhận"');
    expect(screen.getByText(/Cửa hàng · Đã gọi khách/)).toBeInTheDocument();
    // Đã xác nhận: bước tiếp là giao hàng
    expect(screen.getByRole("button", { name: "Bắt đầu giao hàng" })).toBeInTheDocument();
  });

  it("hủy đơn cần xác nhận; bấm Hủy ở hộp thoại thì không gọi API", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValue(detail({ status: "shipping" }));
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    render(<AdminOrderDetail />);
    await userEvent.click(await screen.findByRole("button", { name: "Hủy đơn" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("hoàn lại kho"));
    expect(admin.adminUpdateOrderStatus).not.toHaveBeenCalled();
  });

  it("đơn đã giao / đã hủy: không còn nút xử lý", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValue(detail({ status: "delivered" }));
    render(<AdminOrderDetail />);
    await screen.findByTestId("admin-order-item");
    expect(screen.queryByRole("region", { name: "Xử lý đơn hàng" })).not.toBeInTheDocument();
  });

  it("chuyển thất bại (khách vừa hủy) -> báo lỗi và tải lại đơn", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValueOnce(detail()).mockResolvedValueOnce(detail({ status: "cancelled" }));
    vi.mocked(admin.adminUpdateOrderStatus).mockRejectedValue(
      apiError(409, { message: 'Không thể chuyển đơn từ "Đã hủy" sang "Đã xác nhận"' })
    );
    render(<AdminOrderDetail />);
    await userEvent.click(await screen.findByRole("button", { name: "Xác nhận đơn" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không thể chuyển đơn");
    await waitFor(() => expect(screen.getByTestId("order-status")).toHaveTextContent("Đã hủy"));
  });
});
