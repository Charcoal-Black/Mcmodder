/** 加载图片；`source` 可以是 Data URL 或可直接访问的图片地址 */
function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = source;
  });
}

/** 用 canvas 以最近邻方式把图片绘制为指定尺寸，并导出为 PNG Data URL */
function drawImageNearest(source: CanvasImageSource, width: number, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建 canvas 上下文");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

/** 把图片以最近邻方式缩放到指定尺寸，返回 PNG Data URL */
export async function resizeImageNearest(source: string, width: number, height = width) {
  const img = await loadImage(source);
  return drawImageNearest(img, width, height);
}

/** 图片不是目标尺寸时以最近邻方式缩放为指定边长；已经是目标尺寸则原样返回 */
export async function resizeImageNearestIfNeeded(source: string, size: number) {
  const img = await loadImage(source);
  if (img.naturalWidth === size && img.naturalHeight === size) return source;
  return drawImageNearest(img, size, size);
}
