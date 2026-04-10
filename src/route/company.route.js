
const companyController = require("../controller/company.controller");
const multer = require("multer");
const verifyToken = require("../util/middleware/verifyToken");
const upload = multer({
  storage: multer.memoryStorage(),
});
const company = (app) => {
  app.get("/api/company", verifyToken, companyController.getCompanies);
  app.get("/api/company/:id", verifyToken, companyController.getCompanyById);
  app.get("/api/company-by-staff/:staff_id", verifyToken, companyController.getCompanyByStaff);
  app.post(
    "/api/company", verifyToken,
    upload.single("compay_image"),
    companyController.createCompany,
  );
};

module.exports = company;
