// routes/customer.routes.js
const c = require("../controller/customer.controller");
const home = require("../controller/home.controller");
const customers = (app) => {
  // app.post("/api/customers", customer.create);
  // app.get("/api/customers", customer.findAll);
  // app.get("/api/customers/:id", customer.findOne);
  // app.put("/api/customers/:id", customer.update);
  // app.delete("/api/customers/:id", customer.remove);
  // app.get("/api/home", home.getHomeData);
  app.get("/api/home", home.getHomeData);
  app.post("/api/customers", c.createCustomer);
  app.get("/api/customers", c.getCustomers);
  app.get("/api/customers/analytics", c.customerAnalytics);
  app.get("/api/customers/:id", c.getCustomerDetail);
  app.put("/api/customers/:id", c.updateCustomer);
  app.delete("/api/customers/:id", c.deleteCustomer);
};
module.exports = customers;
