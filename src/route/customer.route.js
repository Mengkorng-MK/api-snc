const multer = require("multer");
// routes/customer.routes.js
const c = require("../controller/customer.controller");
const home = require("../controller/home.controller");
const upload = multer({
  storage: multer.memoryStorage(),
});
const customers = (app) => {
  app.get("/api/home", home.getHomeData);
  app.post("/api/customers", upload.single("image"), c.createCustomer);

  app.get("/api/customers", c.getCustomers);
  app.get("/api/customers/analytics", c.customerAnalytics);
  app.get("/api/customers/:id", c.getCustomerDetail);
  app.put("/api/customers/:id", c.updateCustomer);
  app.delete("/api/customers/:id", c.deleteCustomer);
};
module.exports = customers;

