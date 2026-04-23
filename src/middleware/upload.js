const multer = require("multer");
const fs = require("fs");
const path = require("path");

const UPLOAD_DIR = process.env.UPLOAD_BASE_DIR
  ? path.resolve(process.env.UPLOAD_BASE_DIR)
  : path.join(__dirname, "..", "..", "uploads");

// Ensure upload folder exists at runtime.
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function makeFilename(originalname) {
  const ext = path.extname(originalname || "").toLowerCase();
  const rand = Math.floor(Math.random() * 1e9);
  return `${Date.now()}-${rand}${ext}`;
}

const leaseDocumentStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, makeFilename(file.originalname)),
});

const maintenanceStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, makeFilename(file.originalname)),
});

function isPdf(file) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  return file.mimetype === "application/pdf" || ext === ".pdf";
}

function isMedia(file) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const okMime =
    (file.mimetype && file.mimetype.startsWith("image/")) ||
    (file.mimetype && file.mimetype.startsWith("video/"));
  const okExt = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".mp4", ".mov", ".mkv", ".webm"].includes(ext);
  return okMime || okExt;
}

const uploadLeaseDocument = multer({
  storage: leaseDocumentStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!isPdf(file)) return cb(new Error("Only PDF lease documents are allowed."));
    cb(null, true);
  },
});

const uploadMaintenanceFiles = multer({
  storage: maintenanceStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!isMedia(file)) return cb(new Error("Only image/video files are allowed."));
    cb(null, true);
  },
});

module.exports = {
  uploadLeaseDocument,
  uploadMaintenanceFiles,
};

