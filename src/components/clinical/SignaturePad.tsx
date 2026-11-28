"use client";

import { useEffect, useRef, useState } from "react";

/** Área para assinar com o dedo, caneta ou rato. Devolve um PNG (base64) ou null. */
export function SignaturePad({
  onChange,
}: {
  onChange: (pngBase64: string | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current!;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b1f33";
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const url = ref.current!.toDataURL("image/png");
    onChange(url.slice(url.indexOf(",") + 1));
  };

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={ref}
        role="img"
        aria-label="Área de assinatura"
        className="h-48 w-full touch-none rounded-xl border-2 border-dashed border-[#8a9bad] bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const ctx = ref.current!.getContext("2d")!;
          const p = pos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 0.1, p.y + 0.1);
          ctx.stroke();
          setEmpty(false);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = ref.current!.getContext("2d")!;
          const p = pos(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={finish}
        onPointerLeave={finish}
      />
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">
          {empty ? "Assine dentro do retângulo." : "Assinatura feita."}
        </span>
        <button
          type="button"
          className="underline"
          onClick={() => {
            const c = ref.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            setEmpty(true);
            onChange(null);
          }}
        >
          Limpar
        </button>
      </div>
    </div>
  );
}
