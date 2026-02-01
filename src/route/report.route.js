const report_controller = require("../controller/report.controller");

const product = (app) => {
  app.get("/api/report/summary", report_controller.summary);
  app.get("/api/report/monthly-chart", report_controller.monthlyChart);
  app.get("/api/report/yearly-chart", report_controller.yearlyChart);
  app.get("/api/report/category-summary", report_controller.categorySummary);
  app.get("/api/report/top-products", report_controller.topProducts);
  app.get("/api/report/weekly-report", report_controller.weeklyReport);
  app.get("/api/report/daily-report", report_controller.dailyReport);
};
module.exports = product;
