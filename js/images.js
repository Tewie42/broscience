const MAX_BYTES = 2 * 1024 * 1024;

function loadSource(file) {
    if (typeof createImageBitmap === "function") {
        return createImageBitmap(file).catch(() => loadImage(file));
    }
    return loadImage(file);
}

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Could not read that image. Use a JPEG, PNG, or WebP."));
        };
        image.src = url;
    });
}

function blobFrom(canvas, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export async function compressImage(file) {
    if (!file || !String(file.type || "").startsWith("image/")) {
        throw new Error("Choose an image.");
    }
    const source = await loadSource(file);
    const width = source.width || source.naturalWidth;
    const height = source.height || source.naturalHeight;
    const scale = Math.min(1, 1600 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    if (source.close) source.close();

    let quality = 0.85;
    let blob = await blobFrom(canvas, quality);
    while (blob && blob.size > MAX_BYTES && quality > 0.45) {
        quality = Math.round((quality - 0.1) * 100) / 100;
        blob = await blobFrom(canvas, quality);
    }
    if (!blob || blob.size > MAX_BYTES) {
        throw new Error("That image is still over 2 MB after compressing. Try a smaller one.");
    }
    return blob;
}
