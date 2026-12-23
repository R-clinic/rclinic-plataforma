import { fitWithin, PHOTO_MAX_BYTES, PHOTO_MAX_SIDE } from "./photos";

/**
 * Reduz a fotografia no navegador (lado maior até 1600 px) e grava-a de novo em JPEG.
 * Assim fica leve, roda conforme a câmara a tirou e perde os dados da câmara
 * (localização GPS, modelo do telemóvel). Só corre no navegador.
 */
export async function resizePhoto(
  file: File,
): Promise<{ blob: Blob; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      "Não foi possível abrir a fotografia. Experimenta um ficheiro JPEG ou PNG.",
    );
  }
  const { width, height } = fitWithin(
    bitmap.width,
    bitmap.height,
    PHOTO_MAX_SIDE,
  );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new Error("Este navegador não consegue reduzir a fotografia.");
  ctx.fillStyle = "#ffffff"; // PNG com transparência fica com fundo branco
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const quality of [0.85, 0.75, 0.65, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= PHOTO_MAX_BYTES) return { blob, width, height };
  }
  throw new Error("A fotografia continua grande demais depois de reduzida.");
}
