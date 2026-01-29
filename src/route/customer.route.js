// routes/customer.routes.js
const customer = require("../controller/customer.controller");
const home = require("../controller/home.controller");
const customers = (app) => {
  app.post("/api/customers", customer.create);
  app.get("/api/customers", customer.findAll);
  app.get("/api/customers/:id", customer.findOne);
  app.put("/api/customers/:id", customer.update);
  app.delete("/api/customers/:id", customer.remove);
  app.get("/api/home", home.getHomeData);
};
module.exports = customers;
