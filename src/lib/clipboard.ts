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
  // Tell a failed export (e.g. a canvas past the browser's size limit) apart
  // from the browser refusing the clipboard write.
  let exportFailed = false;
  const pending = png.catch((err: unknown) => {
    exportFailed = true;
    throw err;
  });
  // The write can reject before the export settles; keep that rejection handled.
  pending.catch(() => {});

  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    toast.error("Your browser can't copy images. Use Download instead");
    return;
  }

  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": pending })]);
    toast.success("Copied to clipboard");
  } catch {
    if (exportFailed) {
      toast.error("Export failed", {
        description: "Couldn't create the image to copy. Try a smaller size",
      });
    } else {
      toast.error("Your browser blocked copying images. Use Download instead");
    }
  }
};
