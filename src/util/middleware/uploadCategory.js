// util/middleware/uploadCategory.js
const multer = require("multer");

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPG, JPEG, PNG images are allowed"), false);
  }
};

const uploadCategory = multer({
  storage,
  fileFilter,
  limits: { fileSize: 13 * 1024 * 1024 }, // 13MB
}).single("image");

module.exports = uploadCategory;
