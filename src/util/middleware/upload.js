const multer = require("multer");
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const cloudinary = require("../../../cloudinary");

// Cloudinary storage configuration
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: "snc_jewelry",
    resource_type: "auto",
    allowed_formats: ["jpg", "jpeg", "png"],
  },
});

// Multer middleware
const upload = multer({
  storage,
  limits: { fileSize: 13 * 1024 * 1024 }, // 2MB file size limit
}).single("image");

module.exports = upload;
