// // const multer = require("multer");
// // const { CloudinaryStorage } = require("multer-storage-cloudinary");
// // const cloudinary = require("../../../cloudinary");

// // const storage = new CloudinaryStorage({
// //   cloudinary: cloudinary,
// //   params: {
// //     folder: "snc_jewelry",
// //     resource_type: "auto",
// //     allowed_formats: ["jpg", "jpeg", "png"],
// //   },
// // });

// // const upload = multer({
// //   storage,
// //   limits: { fileSize: 13 * 1024 * 1024 }, // 2MB file size limit
// // }).single("image");

// // module.exports = upload;
// const multer = require("multer");
// const path = require("path");
// const fs = require("fs");

// // Ensure upload folder exists
// const uploadDir = path.join(__dirname, "../../../uploads/products");
// if (!fs.existsSync(uploadDir)) {
//   fs.mkdirSync(uploadDir, { recursive: true });
// }

// // Multer local storage config
// const storage = multer.diskStorage({
//   destination: function (req, file, cb) {
//     cb(null, uploadDir);
//   },
//   filename: function (req, file, cb) {
//     const ext = path.extname(file.originalname);
//     const uniqueName = Date.now() + "-" + Math.round(Math.random() * 1e9);
//     cb(null, uniqueName + ext);
//   },
// });

// // File filter (only images)
// const fileFilter = (req, file, cb) => {
//   const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
//   if (allowedTypes.includes(file.mimetype)) {
//     cb(null, true);
//   } else {
//     cb(new Error("Only JPG, JPEG, PNG images are allowed"), false);
//   }
// };

// const upload = multer({
//   storage,
//   fileFilter,
//   limits: { fileSize: 13 * 1024 * 1024 }, // 13MB
// }).single("image");

// module.exports = upload;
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

const uploadProducts = multer({
  storage,
  fileFilter,
  limits: { fileSize: 13 * 1024 * 1024 }, // 13MB
}).single("image");

module.exports = uploadProducts;
