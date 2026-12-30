// Firestore の1件の上限(1MiB)に、他の項目のぶんの余裕を見た文字数
const MAX_DATA_URL_LENGTH = 950_000;
// A5 縦を 300 / 240 / 200 dpi で印刷するときの高さ(px)
const PAGE_HEIGHTS = [2480, 1984, 1654];
const JPEG_QUALITIES = [0.9, 0.8, 0.7];

// 1ページ大の画像を、印刷に使える大きさを保ちながら保存できる大きさまで縮める
export async function compressPageImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error("画像を読み込めませんでした。PNG か JPG を選んでください"));
      element.src = objectUrl;
    });

    for (const pageHeight of PAGE_HEIGHTS) {
      const scale = Math.min(pageHeight / image.height, 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("画像を処理できませんでした");
      // 透明な部分が黒くならないよう、白を敷いてから描く
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of JPEG_QUALITIES) {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl;
      }
    }
    throw new Error("画像が細かすぎて登録できませんでした");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
