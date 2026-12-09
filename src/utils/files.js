export async function readAttachments(fileList) {
  const files = Array.from(fileList || []).slice(0, 4);
  const results = [];

  for (const file of files) {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error(`"${file.name}" is larger than 5 MB.`);
    }

    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const commaIndex = result.indexOf(",");
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
      };
      reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`));
      reader.readAsDataURL(file);
    });

    const isImage = file.type.startsWith("image/");
    results.push({
      name: file.name,
      mimeType: file.type || "text/plain",
      data: base64Data,
      previewUrl: isImage ? URL.createObjectURL(file) : null,
    });
  }

  return results;
}

export function stripMarkdownForSpeech(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#*_~>|]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
