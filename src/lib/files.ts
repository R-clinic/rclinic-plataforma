/** Tipo real de um ficheiro pelos primeiros bytes (não confiar no que o navegador diz). */
export function sniffMime(
  bytes: Uint8Array,
): "application/pdf" | "image/jpeg" | "image/png" | null {
  const b = (i: number) => bytes[i];
  if (
    bytes.length >= 5 &&
    b(0) === 0x25 &&
    b(1) === 0x50 &&
    b(2) === 0x44 &&
    b(3) === 0x46 &&
    b(4) === 0x2d
  )
    return "application/pdf"; // %PDF-
  if (bytes.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff)
    return "image/jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b(i) === v)
  )
    return "image/png";
  return null;
}

/** Nome de ficheiro seguro para guardar e mostrar. */
export function safeFilename(name: string, fallback = "ficheiro"): string {
  return name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) || fallback;
}
