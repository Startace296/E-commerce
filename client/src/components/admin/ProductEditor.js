"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ProductForm from "./ProductForm";
import { adminGetProduct } from "@/services/catalog.service";
import { parseApiError } from "@/lib/api";

// Tải sản phẩm theo id trên URL rồi mở form sửa
export default function ProductEditor() {
  const { id } = useParams();
  const [state, setState] = useState({ product: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    adminGetProduct(id)
      .then((product) => !cancelled && setState({ product, error: "" }))
      .catch((err) => !cancelled && setState({ product: null, error: parseApiError(err).message }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
        {state.error}
      </p>
    );
  }
  if (!state.product) return <p className="text-sm text-zinc-500">Đang tải sản phẩm...</p>;
  // key: đổi sản phẩm -> form khởi tạo lại từ đầu
  return <ProductForm key={state.product._id} product={state.product} />;
}
