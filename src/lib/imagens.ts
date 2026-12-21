/**
 * Anexos em imagem guardados no Firestore (o plano gratuito do Firebase não guarda ficheiros):
 * reduzidos no browser para JPEG, lado maior 1600 px, e com um limite total por documento (máximo 1 MiB).
 */
export const LIMITE_ANEXOS = 900_000;

/** Dimensões depois de reduzir o lado maior a `max` (nunca aumenta). */
export function escala(l: number, a: number, max = 1600): { l: number; a: number } {
  const f = Math.min(1, max / Math.max(l, a));
  return { l: Math.round(l * f), a: Math.round(a * f) };
}

/** Os anexos (data URLs) cabem no documento? */
export const cabeNoLimite = (urls: string[], limite = LIMITE_ANEXOS) => urls.reduce((s, u) => s + u.length, 0) <= limite;

/** Lê uma fotografia ou imagem e devolve-a reduzida, em JPEG (data URL). */
export async function reduzirImagem(f: File, max = 1600, qualidade = 0.7): Promise<string> {
  if (!f.type.startsWith('image/')) throw new Error('Escolha uma fotografia ou imagem (PDF não é aceite).');
  const img = await createImageBitmap(f);
  const { l, a } = escala(img.width, img.height, max);
  const c = document.createElement('canvas');
  c.width = l; c.height = a;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Não foi possível preparar a imagem neste dispositivo.');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, l, a);
  ctx.drawImage(img, 0, 0, l, a);
  img.close();
  return c.toDataURL('image/jpeg', qualidade);
}
