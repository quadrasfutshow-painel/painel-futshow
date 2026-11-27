"use client";

// Reduz a foto do celular (3–8 MB) para ~200–400 KB antes de enviar:
// lado maior de até 1600 px, JPEG qualidade 0,8. Cabe muito mais no plano gratuito.
export async function comprimirImagem(arquivo: File, ladoMaximo = 1600): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
  const largura = Math.round(imagem.width * escala);
  const altura = Math.round(imagem.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  ctx.drawImage(imagem, 0, 0, largura, altura);
  imagem.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Falha ao comprimir a imagem."))),
      "image/jpeg",
      0.8,
    ),
  );
}
