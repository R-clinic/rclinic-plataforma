"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SaleDialog } from "./SaleDialog";

/** «Nova venda» na página da Caixa: a mesma venda do botão redondo da agenda. */
export function NewSaleButton({
  canCreateClient,
}: {
  canCreateClient: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid="cash-new-sale"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[#083050] px-3.5 text-[13px] font-bold text-white hover:bg-[#0b3d66]"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        Nova venda
      </button>
      {open ? (
        <SaleDialog
          client={null}
          canCreateClient={canCreateClient}
          onClose={() => setOpen(false)}
          onDone={() => router.refresh()}
        />
      ) : null}
    </>
  );
}
