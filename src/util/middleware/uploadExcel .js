const multer = require("multer");

const uploadExcel = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (
            file.mimetype ===
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        ) {
            cb(null, true);
        } else {
            cb(new Error("Only Excel (.xlsx) files are allowed"), false);
        }
    },
});
