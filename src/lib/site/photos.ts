/**
 * Fotografias do site (espaço e equipa). A fotografia é reduzida no navegador antes de
 * ser enviada (lado maior até 1600 px, JPEG): fica leve para o site e perde os dados da
 * câmara (localização GPS, modelo). O servidor confirma que é mesmo um JPEG e lê o
 * tamanho verdadeiro da imagem (não confia no que o navegador diz).
 */

/** Lado maior da fotografia guardada. */
export const PHOTO_MAX_SIDE = 1600;
/** Tamanho máximo guardado (a base de dados também limita). */
export const PHOTO_MAX_BYTES = 1_500_000;
/** Fotografias do espaço à vista ao mesmo tempo (a base de dados também limita). */
export const SPACE_PHOTOS_MAX = 12;
/** Tamanho mínimo aceite (lado menor), para não ficar desfocada no site. */
export const PHOTO_MIN_SIDE = 200;
export const ALT_MIN = 3;
export const ALT_MAX = 160;

/** Endereço público da fotografia (a imagem não muda: fica em cache). */
export function photoUrl(id: string): string {
  return `/fotos/${id}`;
}

export const PHOTO_PREFIX = "/fotos/";

/** Tamanho para caber em `max` × `max` sem aumentar a imagem. */
export function fitWithin(
  width: number,
  height: number,
  max = PHOTO_MAX_SIDE,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const scale = Math.min(1, max / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/**
 * Largura e altura de um JPEG, pelo cabeçalho (marcadores SOF). null = não é um JPEG
 * que se consiga ler.
 */
export function jpegSize(
  bytes: Uint8Array,
): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    // Enchimento (0xFF repetido) e marcadores sem tamanho.
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      i += 2;
      continue;
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2) return null;
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      if (!width || !height) return null;
      return { width, height };
    }
    if (marker === 0xd9 || marker === 0xda) return null; // fim / início dos dados sem SOF
    i += 2 + len;
  }
  return null;
}

/** Descrição da fotografia (para quem não vê a imagem e para o Google). */
export function parseAlt(
  raw: unknown,
): { ok: true; alt: string } | { ok: false; message: string } {
  const alt = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (alt.length < ALT_MIN)
    return {
      ok: false,
      message: "Escreve o que mostra a fotografia (ex.: «Sala de Pilates»).",
    };
  if (alt.length > ALT_MAX)
    return { ok: false, message: `A descrição tem até ${ALT_MAX} caracteres.` };
  return { ok: true, alt };
}

/** Confirma o ficheiro recebido: JPEG, tamanho e dimensões aceites. */
export function checkPhotoBytes(
  bytes: Uint8Array,
):
  { ok: true; width: number; height: number } | { ok: false; message: string } {
  if (bytes.length < 1000 || bytes.length > PHOTO_MAX_BYTES)
    return {
      ok: false,
      message: "A fotografia tem de ter até 1,5 MB depois de reduzida.",
    };
  const size = jpegSize(bytes);
  if (!size) return { ok: false, message: "O ficheiro não é uma fotografia." };
  if (Math.min(size.width, size.height) < PHOTO_MIN_SIDE)
    return {
      ok: false,
      message: "A fotografia é muito pequena: escolhe uma com mais qualidade.",
    };
  if (Math.max(size.width, size.height) > PHOTO_MAX_SIDE + 1)
    return {
      ok: false,
      message: "A fotografia não foi reduzida: tenta outra vez.",
    };
  return { ok: true, ...size };
}

/** Mensagem para a pessoa a partir do erro da base de dados. */
export function photoErrorMessage(err: {
  code?: string;
  hint?: string;
}): string {
  if (err.code === "42501") return "Não tens permissão para mudar o site.";
  if (err.hint === "site_photos_max")
    return `No máximo ${SPACE_PHOTOS_MAX} fotografias do espaço à vista: esconde uma primeiro.`;
  if (err.hint === "site_photo_fixed")
    return "A fotografia não muda: acrescenta outra e esconde esta.";
  return "Não foi possível guardar a fotografia.";
}

/** Conteúdo `bytea` vindo da API («\x…» em hexadecimal) para bytes. */
export function byteaToBuffer(value: unknown): Buffer {
  if (typeof value !== "string") return Buffer.alloc(0);
  return value.startsWith("\\x")
    ? Buffer.from(value.slice(2), "hex")
    : Buffer.from(value, "base64");
}
