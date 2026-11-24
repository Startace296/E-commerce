"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";

export default function ServerStatus() {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    api
      .get("/health")
      .then((res) => setState({ data: res.data }))
      .catch((err) => setState({ error: err.response?.data?.message || err.message }));
  }, []);

  if (state.loading) return <p className="text-sm text-zinc-500">Đang kiểm tra server...</p>;
  if (state.error) return <p className="text-sm text-red-600">Lỗi kết nối server: {state.error}</p>;

  const ok = state.data.db === "connected";
  return (
    <p className={`text-sm ${ok ? "text-emerald-600" : "text-amber-600"}`}>
      API: {state.data.status} · Database: {state.data.db}
    </p>
  );
}
