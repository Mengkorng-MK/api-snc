const invoice_controller = require("../controller/invoice.controller");

const invoice = (app) => {
  app.get("/api/invoice", invoice_controller.getall);
  app.get("/api/all-invoice", invoice_controller.getAllInvoices);
  app.get("/api/invoice/:id", invoice_controller.getOneInvoice);
  // app.get("/api/searchInvoice", invoice_controller.getFilteredInvoices);
  app.get("/api/invoices/search", invoice_controller.searchInvoices);
};
module.exports = invoice;
