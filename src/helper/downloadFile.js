// Download a file from any URL.
//
// Why not <a href download>? Browsers ignore the `download` attribute for files hosted on
// another domain (Cloudinary, S3, ...), so the file just opens in the tab. Fetching it as a
// blob and saving that works for every file type.
//
// Returns true if a download was started, false if the browser couldn't fetch the file
// (usually missing CORS headers on the file host).

const TYPE_TO_EXT = {
    "application/pdf": "pdf",
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

const extFromUrl = (url) => {
    try {
        const match = new URL(url, window.location.href).pathname.match(/\.([a-z0-9]{2,5})$/i);
        return match ? match[1].toLowerCase() : null;
    } catch {
        return null;
    }
};

const extFromType = (type) => TYPE_TO_EXT[(type || "").split(";")[0]] || null;

// Cloudinary can force a download from the server side: .../upload/fl_attachment/...
const cloudinaryDownloadUrl = (url) =>
    url.includes("res.cloudinary.com") && url.includes("/upload/")
        ? url.replace("/upload/", "/upload/fl_attachment/")
        : null;

const saveAs = (href, name) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = name;
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

export const downloadFile = async (url, baseName = "download") => {
    if (!url) return false;

    // Keep letters, accent marks and digits of any language, drop everything else
    const safeName = String(baseName).replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "_");

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const blob = await response.blob();
        const ext = extFromUrl(url) || extFromType(blob.type) || "pdf";
        const objectUrl = URL.createObjectURL(blob);

        saveAs(objectUrl, `${safeName}.${ext}`);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
        return true;
    } catch {
        // Fetch blocked (CORS) or failed. Cloudinary files can still download via the URL itself.
        const forced = cloudinaryDownloadUrl(url);
        if (forced) {
            saveAs(forced, safeName);
            return true;
        }
        return false;
    }
};