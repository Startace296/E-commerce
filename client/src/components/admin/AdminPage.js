// Khung chung của 1 trang admin: tiêu đề, mô tả, nút hành động bên phải
export default function AdminPage({ title, description, actions, children }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-zinc-600">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}
