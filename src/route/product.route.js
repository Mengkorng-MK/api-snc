const product_controller = require("../controller/product.controller");
const JWT_SECRET = process.env.JWT_SECRET;
const jwt = require("jsonwebtoken");
const uploadProducts = require("../util/middleware/upload");

function verifyToken(req, res, next) {
  const authHeader = req.headers["authorization"];

  if (!authHeader) {
    return res.status(403).json({ error: "No token provided." });
  }
  // const token = authHeader.split(" ")[1];
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role, // ✅ ADD THIS
    },
    JWT_SECRET,
    { expiresIn: "24h" }
  );
  if (!token) {
    return res.status(403).json({ error: "Token format invalid." });
  }
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({ error: "Invalid token." });
    }
    req.user = decoded;
    next();
  });
}
const multer = require("multer");
const upload = multer({
  storage: multer.memoryStorage(),
});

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


const product = (app) => {
  app.get("/api/send-summary-now", product_controller.sendDailySummary);
  app.get("/api/product", product_controller.getall);
  app.post("/api/telegram-order", product_controller.sendOrderToTelegram);
  app.get("/api/suggestions", product_controller.getProductSuggestions);
  app.get(
    "/api/products/:category_id/related",
    product_controller.getRelatedByCategory,
  );
  app.get("/api/all-product", product_controller.getallProduct);
  app.get("/api/productPublice", product_controller.getall);
  app.get("/api/oneProduct/:id", product_controller.getOne);
  app.get("/api/product/:id", product_controller.getOneProduct);
  app.post("/api/product", upload.single("image"), product_controller.create);
  app.post("/api/copy-product", product_controller.copyProduct);
  app.post(
    "/api/cutStrokProduct",
    upload.single("image"),
    product_controller.cutStockProduct,
  );
  app.post("/api/orderProducts", product_controller.createOrder);
  app.post("/api/orderProducts2", product_controller.createOrder2);
  app.post("/api/diamond", product_controller.createDiamond);
  app.put(
    "/api/product/:id",
    upload.single("image"),
    product_controller.update,
  );
  app.delete("/api/product/:id", product_controller.remove);
  app.get("/api/search", product_controller.search);
  app.post(
    "/api/import-excel",
    uploadExcel.single("file"),
    product_controller.createByExcel,
  );
};
module.exports = product;
