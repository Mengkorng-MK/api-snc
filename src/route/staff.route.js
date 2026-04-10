// routes/staff.route.js
const staffController = require("../controller/staff.controller");
const timesheetController = require("../controller/timesheet.controller");
const payrollController = require("../controller/payroll.controller");
const requestController = require("../controller/request.controller");
const multer = require("multer");
const path = require("path");
const verifyToken = require("../util/middleware/verifyToken");

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/staff/");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const upload = multer({ storage: storage });

const staffRoutes = (app) => {
  // ===== STAFF CRUD =====
  app.get("/api/staff", verifyToken, staffController.getAll);
  app.get("/api/staff/:id", staffController.getById);
  app.post(
    "/api/staff",
    upload.single("profile_image"),
    staffController.create,
  );
  app.put(
    "/api/staff/:id",
    verifyToken,
    upload.single("profile_image"),
    staffController.update,
  );
  app.delete("/api/staff/:id", verifyToken, staffController.delete);
  app.get("/api/staff/search/:keyword", staffController.search);
  app.get("/api/staff/department/:department", staffController.getByDepartment);

  // ===== TIMESHEET =====
  app.get("/api/timesheet", verifyToken, timesheetController.getAll);
  app.get("/api/timesheet/staff/:staffId", timesheetController.getByStaff);
  app.get("/api/timesheet/:id", timesheetController.getById);
  app.post("/api/timesheet/clock-in", timesheetController.clockIn);
  app.post("/api/timesheet/clock-out", timesheetController.clockOut);
  app.post("/api/timesheet", timesheetController.create);
  // app.post("/api/creat-timesheet", timesheetController.createBulk);
  app.post("/api/creat-timesheet", verifyToken, timesheetController.createBulkTimesheet);
  app.put("/api/timesheet/:id", timesheetController.update);
  app.delete("/api/timesheet/:id", timesheetController.delete);
  app.put("/api/timesheet/:id/approve", timesheetController.approve);
  app.get("/api/timesheet/report/:staffId", timesheetController.getReport);

  // ===== PAYROLL =====
  app.get("/api/payroll", payrollController.getAll);
  app.get("/api/payroll/:id", payrollController.getById);
  app.get("/api/payroll/staff/:staffId", payrollController.getByStaff);
  app.post("/api/payroll/generate", payrollController.generate);
  app.post("/api/payroll", payrollController.create);
  app.put("/api/payroll/:id", payrollController.update);
  app.delete("/api/payroll/:id", payrollController.delete);
  app.put("/api/payroll/:id/mark-paid", payrollController.markAsPaid);
  app.get("/api/payroll/report/summary", payrollController.getSummary);

  // ===== REQUESTS =====
  app.get("/api/requests", verifyToken, requestController.getAll);
  app.get("/api/requests/:id", requestController.getById);
  app.get("/api/requests/staff/:staffId", requestController.getByStaff);
  app.get("/api/requests/pending", requestController.getPending);
  app.post(
    "/api/requests",
    upload.single("attachment"),
    requestController.create,
  );
  app.put("/api/requests/:id", verifyToken, requestController.update);
  app.delete("/api/requests/:id", requestController.delete);
  app.put("/api/requests/:id/approve", verifyToken, requestController.approve);
  app.put("/api/requests/:id/reject", requestController.reject);

  // ===== LEAVE BALANCE =====
  app.get("/api/leave-balance/:staffId", requestController.getLeaveBalance);

  // ===== DEPARTMENTS & POSITIONS =====
  app.get("/api/departments/:company_id", staffController.getDepartments);
  app.post("/api/departments", staffController.createDepartment);
  app.delete("/api/departments/:id/:name", staffController.deleteDepartment);
  app.put("/api/departments/:id", staffController.updateDepartment);
  app.get("/api/positions", staffController.getPositions);
};

module.exports = staffRoutes;
