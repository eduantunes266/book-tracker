import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import multer from "multer";

// backend/uploads (works from src/ with tsx and from dist/ after build)
export const UPLOADS_DIR = path.join(__dirname, "..", "..", "uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

// Allowed image types and the extension we save them with
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const INVALID_IMAGE_MESSAGE = "Only JPG, PNG, WEBP or GIF images are allowed";

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  // Unique random name, so two covers never overwrite each other
  filename: (req, file, cb) => {
    const name = crypto.randomUUID() + ALLOWED_TYPES[file.mimetype];
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  // First check, before saving: the MIME type sent by the client.
  // The content is checked after saving (see checkCoverContent).
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error(INVALID_IMAGE_MESSAGE));
    }
  },
});

// Finds the real type of an image from its first bytes (every image format
// starts with a fixed signature). Returns null if it is not an allowed image.
const detectImageType = async (filePath: string): Promise<string | null> => {
  const bytes = Buffer.alloc(12);
  const file = await fs.promises.open(filePath, "r");
  try {
    await file.read(bytes, 0, bytes.length, 0);
  } finally {
    await file.close();
  }

  const start = bytes.toString("latin1"); // 1 character = 1 byte
  if (start.startsWith("\xFF\xD8\xFF")) return "image/jpeg";
  if (start.startsWith("\x89PNG\r\n\x1A\n")) return "image/png";
  if (start.startsWith("GIF87a") || start.startsWith("GIF89a")) return "image/gif";
  if (start.startsWith("RIFF") && start.startsWith("WEBP", 8)) return "image/webp";
  return null;
};

// Reads the optional image in the "cover" field of a multipart form and saves it.
// Multer errors are turned into clear 400 JSON messages.
const receiveCover = (req: Request, res: Response, next: NextFunction) => {
  upload.single("cover")(req, res, (error: unknown) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "Cover image must be at most 5 MB" });
      }
      if (error.code === "LIMIT_UNEXPECTED_FILE") {
        return res
          .status(400)
          .json({ message: 'The image must be sent in the "cover" field' });
      }
      return res.status(400).json({ message: error.message });
    }

    // The file could not be saved (e.g. the disk is full). Only system errors
    // have "syscall". It is a server error (500), not a mistake of the client.
    if ((error as NodeJS.ErrnoException).syscall) {
      return next(error);
    }

    if (error instanceof Error) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  });
};

// The MIME type is chosen by the client, so any file can be sent as "image/png".
// Checks the content of the saved file and deletes it if it is not an image.
const checkCoverContent = async (req: Request, res: Response, next: NextFunction) => {
  const file = req.file;
  if (!file) return next(); // the cover is optional

  try {
    const realType = await detectImageType(file.path);
    if (!realType) {
      await deleteCoverFile(file.filename);
      return res.status(400).json({ message: INVALID_IMAGE_MESSAGE });
    }

    // A real image with the wrong extension (e.g. a WEBP named photo.jpg) is
    // accepted, but saved with the extension of its real type
    if (realType !== file.mimetype) {
      const realName = path.parse(file.filename).name + ALLOWED_TYPES[realType];
      await fs.promises.rename(file.path, path.join(UPLOADS_DIR, realName));
      file.filename = realName;
    }
  } catch (error) {
    await deleteCoverFile(file.filename);
    return next(error);
  }
  return next();
};

// Used by the book routes: receive the cover first, then check its content
export const uploadCover = [receiveCover, checkCoverContent];

// Deletes a cover file from the uploads folder.
// It never throws: the book was already saved or deleted (or the request already
// failed), so a file that stays on the disk must not change the response.
export const deleteCoverFile = async (filename?: string | null) => {
  if (!filename) return;
  try {
    // path.basename prevents paths like "../something"
    await fs.promises.unlink(path.join(UPLOADS_DIR, path.basename(filename)));
  } catch (error) {
    // ENOENT = the file was already gone, so there is nothing to do
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;

    // Any other error (e.g. no permission) leaves an unused file in the uploads
    // folder: log it, so the problem is visible and the file can be removed
    console.error(`Could not delete cover file "${filename}":`, error);
  }
};
