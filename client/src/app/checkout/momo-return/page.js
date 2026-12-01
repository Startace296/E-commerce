import { Suspense } from "react";
import MomoReturn from "@/components/checkout/MomoReturn";

export const metadata = { title: "Kết quả thanh toán" };

// MoMo chuyển khách về đây sau khi thanh toán. useSearchParams cần nằm trong Suspense.
export default function MomoReturnPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <Suspense>
        <MomoReturn />
      </Suspense>
    </main>
  );
}
