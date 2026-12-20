import { toast } from "sonner";

export const canvasToPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("export failed"))), "image/png")
  );

// PNG is the one image type every browser's clipboard accepts.
export const blobToPng = async (blob: Blob) => {
  if (blob.type === "image/png") return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvasToPng(canvas);
};

// Takes the PNG as a promise so the clipboard write starts inside the click:
// Safari drops the user activation if it waits for the encode first.
export const copyImage = async (png: Promise<Blob>) => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Your browser blocked copying images. Use Download instead");
  }
};
