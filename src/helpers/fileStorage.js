"use strict";

const fs = require("fs").promises;
const path = require("path");
const sharp = require("sharp");

class FileStorage {
  constructor() {
    this.uploadDir = path.join(process.cwd(), "uploads");
    this.allowedMimeTypes = {
      image: [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif",
      ],
      document: ["application/pdf"],
    };
    this.maxFileSize = 10 * 1024 * 1024; // 10MB
  }

  // Ensure upload directory exists
  async ensureUploadDir() {
    try {
      await fs.access(this.uploadDir);
    } catch {
      await fs.mkdir(this.uploadDir, { recursive: true });
    }
  }

  // Generate filename with original name and timestamp
  generateFilename(originalName, mimeType) {
    const extensions = {
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "application/pdf": "pdf",
    };

    const extension = extensions[mimeType] || "bin";
    const baseName = path.parse(originalName).name;
    const safeName = baseName
      .replace(/[^a-zA-Z0-9-_]/g, "-")
      .toLowerCase()
      .substring(0, 30);
    const finalName = safeName.length > 2 ? safeName : "file";

    return `${finalName}-${Date.now()}.${extension}`;
  }

  validateFile(buffer, mimeType) {
    // MIME type validation
    const allowedTypes = [
      ...this.allowedMimeTypes.image,
      ...this.allowedMimeTypes.document,
    ];

    if (!allowedTypes.includes(mimeType)) {
      throw new Error("Invalid file type");
    }

    // File size validation
    if (buffer.length > this.maxFileSize) {
      throw new Error("File size too large");
    }

    // Magic number validation
    this.validateMagicNumbers(buffer, mimeType);

    return true;
  }

  validateMagicNumbers(buffer, mimeType) {
    const magicNumbers = {
      "image/jpeg": [0xff, 0xd8, 0xff],
      "image/jpg": [0xff, 0xd8, 0xff],
      "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      "image/gif": [0x47, 0x49, 0x46, 0x38],
      "application/pdf": [0x25, 0x50, 0x44, 0x46],
    };

    const expectedMagic = magicNumbers[mimeType];
    if (expectedMagic) {
      for (let i = 0; i < expectedMagic.length; i++) {
        if (buffer[i] !== expectedMagic[i]) {
          throw new Error("Invalid file content");
        }
      }
    }
  }

  // Optimize images
  async optimizeImage(buffer, mimeType) {
    try {
      const image = sharp(buffer);
      const metadata = await image.metadata();

      // Resize if too large
      if (metadata.width > 1920 || metadata.height > 1080) {
        image.resize({
          width: metadata.width > 1920 ? 1920 : null,
          height: metadata.height > 1080 ? 1080 : null,
          withoutEnlargement: true,
          fit: "inside",
        });
      }

      let optimizedBuffer;
      switch (mimeType) {
        case "image/jpeg":
        case "image/jpg":
          optimizedBuffer = await image
            .jpeg({ quality: 80, progressive: true, mozjpeg: true })
            .toBuffer();
          break;

        case "image/png":
          optimizedBuffer = await image
            .png({ compressionLevel: 8, progressive: true })
            .toBuffer();
          break;

        case "image/webp":
          optimizedBuffer = await image
            .webp({ quality: 80, effort: 6 })
            .toBuffer();
          break;

        case "image/gif":
          optimizedBuffer = await image.gif().toBuffer();
          break;

        default:
          optimizedBuffer = buffer;
      }

      // Log optimization results
      const originalSize = buffer.length;
      const optimizedSize = optimizedBuffer.length;
      if (optimizedSize < originalSize) {
        const savings = (
          ((originalSize - optimizedSize) / originalSize) *
          100
        ).toFixed(1);
        console.log(
          `Image optimized: ${originalSize} → ${optimizedSize} bytes (${savings}% savings)`
        );
      }

      return optimizedBuffer;
    } catch (error) {
      console.warn("Image optimization failed, using original:", error.message);
      return buffer;
    }
  }

  extractFilenameFromUrl(url) {
    if (!url) return null;
    return url.split("/").pop();
  }

  async deleteFileByUrl(url) {
    try {
      const filename = this.extractFilenameFromUrl(url);
      if (!filename) {
        console.warn("No filename found in URL:", url);
        return false;
      }
      return await this.deleteFile(filename);
    } catch (error) {
      console.warn("File deletion by URL failed:", error.message);
      return false;
    }
  }

  async uploadFile(buffer, originalName, mimeType, optimizeImages = true) {
    await this.ensureUploadDir();

    this.validateFile(buffer, mimeType, originalName);

    let finalBuffer = buffer;

    // Optimize only images
    if (optimizeImages && this.allowedMimeTypes.image.includes(mimeType)) {
      finalBuffer = await this.optimizeImage(buffer, mimeType);
    }

    const filename = this.generateFilename(originalName, mimeType);
    const filePath = path.join(this.uploadDir, filename);

    // Path traversal protection
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(this.uploadDir))) {
      throw new Error("Invalid file path");
    }

    // Save file
    await fs.writeFile(filePath, finalBuffer);

    return `/api/v1/uploads/${filename}`;
  }

  async deleteFile(filename) {
    try {
      const filePath = path.join(this.uploadDir, filename);
      const resolvedPath = path.resolve(filePath);

      if (!resolvedPath.startsWith(path.resolve(this.uploadDir))) {
        throw new Error("Invalid file path");
      }

      await fs.unlink(filePath);
      console.log(`✅ File deleted: ${filename}`);
      return true;
    } catch (error) {
      console.warn("File deletion failed:", error.message);
      return false;
    }
  }

  async getFileStream(filename) {
    const filePath = path.join(this.uploadDir, filename);
    const resolvedPath = path.resolve(filePath);

    if (!resolvedPath.startsWith(path.resolve(this.uploadDir))) {
      throw new Error("Invalid file path");
    }

    try {
      await fs.access(filePath);
      return fs.createReadStream(filePath);
    } catch {
      throw new Error("File not found");
    }
  }

  async getFileInfo(filename) {
    const filePath = path.join(this.uploadDir, filename);
    const resolvedPath = path.resolve(filePath);

    if (!resolvedPath.startsWith(path.resolve(this.uploadDir))) {
      throw new Error("Invalid file path");
    }

    try {
      const stats = await fs.stat(filePath);
      return {
        filename,
        path: filePath,
        size: stats.size,
        modified: stats.mtime,
        url: `/api/v1/uploads/${filename}`,
      };
    } catch {
      throw new Error("File not found");
    }
  }

  async getStorageInfo() {
    await this.ensureUploadDir();

    const files = await fs.readdir(this.uploadDir);
    let totalSize = 0;

    for (const file of files) {
      try {
        const filePath = path.join(this.uploadDir, file);
        const stats = await fs.stat(filePath);
        totalSize += stats.size;
      } catch (error) {
        console.warn(`Could not read file stats for ${file}:`, error.message);
      }
    }

    return {
      totalFiles: files.length,
      totalSize,
      totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
      uploadDir: this.uploadDir,
    };
  }

  async cleanupTemporaryFiles(maxAgeHours = 24) {
    try {
      const files = await fs.readdir(this.uploadDir);
      const cutoffTime = Date.now() - maxAgeHours * 60 * 60 * 1000;
      let deletedCount = 0;

      for (const file of files) {
        try {
          const filePath = path.join(this.uploadDir, file);
          const stats = await fs.stat(filePath);

          if (stats.mtime.getTime() < cutoffTime) {
            await fs.unlink(filePath);
            deletedCount++;
          }
        } catch (error) {
          console.warn(`Could not process file ${file}:`, error.message);
        }
      }

      console.log(`Cleanup completed: ${deletedCount} files deleted`);
      return { deletedCount, totalFiles: files.length };
    } catch (error) {
      console.error("Cleanup failed:", error.message);
      throw error;
    }
  }
}

module.exports = new FileStorage();
