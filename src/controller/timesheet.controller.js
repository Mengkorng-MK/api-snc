// controller/timesheet.controller.js
const db = require("../util/db");

const calculateHours = (clockIn, clockOut, breakStart, breakEnd) => {
  if (!clockIn || !clockOut) return { total_hours: 0, break_hours: 0 };

  const start = new Date(clockIn);
  const end = new Date(clockOut);

  let totalMinutes = (end - start) / (1000 * 60);
  let breakMinutes = 0;

  if (breakStart && breakEnd) {
    const breakStartTime = new Date(breakStart);
    const breakEndTime = new Date(breakEnd);
    breakMinutes = (breakEndTime - breakStartTime) / (1000 * 60);
  }

  const workMinutes = totalMinutes - breakMinutes;
  const totalHours = (workMinutes / 60).toFixed(2);
  const breakHours = (breakMinutes / 60).toFixed(2);

  // Calculate overtime (assuming 8 hours regular)
  const regularHours = Math.min(workMinutes / 60, 8).toFixed(2);
  const overtimeHours = Math.max(workMinutes / 60 - 8, 0).toFixed(2);

  return {
    total_hours: parseFloat(totalHours),
    regular_hours: parseFloat(regularHours),
    overtime_hours: parseFloat(overtimeHours),
    break_hours: parseFloat(breakHours),
  };
};

const getAll = async (req, res) => {
  try {
    const { startDate, endDate, status, staffId } = req.query;

    let whereConditions = [];
    let params = [];

    if (startDate && endDate) {
      whereConditions.push("t.date BETWEEN ? AND ?");
      params.push(startDate, endDate);
    }

    if (status) {
      whereConditions.push("t.status = ?");
      params.push(status);
    }

    if (staffId) {
      whereConditions.push("t.staff_id = ?");
      params.push(staffId);
    }

    const whereClause =
      whereConditions.length > 0
        ? "WHERE " + whereConditions.join(" AND ")
        : "";

    const [rows] = await db.query(
      `SELECT 
        t.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.staff_code,
        s.position,
        s.department
       FROM timesheet t
       JOIN staff s ON s.id = t.staff_id
       ${whereClause}
       ORDER BY t.date DESC, t.clock_in DESC`,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Get all timesheet error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch timesheet", details: err.message });
  }
};

const getById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT 
        t.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.staff_code
       FROM timesheet t
       JOIN staff s ON s.id = t.staff_id
       WHERE t.id = ?`,
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error("Get timesheet by ID error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch timesheet", details: err.message });
  }
};

const getByStaff = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { startDate, endDate } = req.query;

    let whereClause = "WHERE staff_id = ?";
    let params = [staffId];

    if (startDate && endDate) {
      whereClause += " AND date BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `SELECT * FROM timesheet 
       ${whereClause}
       ORDER BY date DESC`,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Get timesheet by staff error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch timesheet", details: err.message });
  }
};

const clockIn = async (req, res) => {
  try {
    const { staff_id, location } = req.body;
    const today = new Date().toISOString().split("T")[0];

    // Check if already clocked in today
    const [existing] = await db.query(
      "SELECT * FROM timesheet WHERE staff_id = ? AND date = ?",
      [staff_id, today],
    );

    if (existing.length > 0 && existing[0].clock_in) {
      return res.status(400).json({ error: "Already clocked in today" });
    }

    const clockInTime = new Date();

    if (existing.length > 0) {
      // Update existing record
      await db.query(
        "UPDATE timesheet SET clock_in = ?, clock_in_location = ? WHERE id = ?",
        [clockInTime, location, existing[0].id],
      );

      res.json({
        message: "Clocked in successfully",
        id: existing[0].id,
        clock_in: clockInTime,
      });
    } else {
      // Create new record
      const [result] = await db.query(
        "INSERT INTO timesheet (staff_id, date, clock_in, clock_in_location) VALUES (?, ?, ?, ?)",
        [staff_id, today, clockInTime, location],
      );

      res.status(201).json({
        message: "Clocked in successfully",
        id: result.insertId,
        clock_in: clockInTime,
      });
    }
  } catch (err) {
    console.error("Clock in error:", err);
    res.status(500).json({ error: "Failed to clock in", details: err.message });
  }
};

const clockOut = async (req, res) => {
  try {
    const { staff_id, location } = req.body;
    const today = new Date().toISOString().split("T")[0];

    const [existing] = await db.query(
      "SELECT * FROM timesheet WHERE staff_id = ? AND date = ?",
      [staff_id, today],
    );

    if (existing.length === 0 || !existing[0].clock_in) {
      return res.status(400).json({ error: "Must clock in first" });
    }

    if (existing[0].clock_out) {
      return res.status(400).json({ error: "Already clocked out today" });
    }

    const clockOutTime = new Date();
    const hours = calculateHours(
      existing[0].clock_in,
      clockOutTime,
      existing[0].break_start,
      existing[0].break_end,
    );

    await db.query(
      `UPDATE timesheet 
       SET clock_out = ?, 
           clock_out_location = ?,
           total_hours = ?,
           regular_hours = ?,
           overtime_hours = ?,
           break_hours = ?
       WHERE id = ?`,
      [
        clockOutTime,
        location,
        hours.total_hours,
        hours.regular_hours,
        hours.overtime_hours,
        hours.break_hours,
        existing[0].id,
      ],
    );

    res.json({
      message: "Clocked out successfully",
      clock_out: clockOutTime,
      hours,
    });
  } catch (err) {
    console.error("Clock out error:", err);
    res
      .status(500)
      .json({ error: "Failed to clock out", details: err.message });
  }
};

const create = async (req, res) => {
  try {
    const {
      staff_id,
      date,
      clock_in,
      clock_out,
      break_start,
      break_end,
      notes,
    } = req.body;

    const hours = calculateHours(clock_in, clock_out, break_start, break_end);

    const [result] = await db.query(
      `INSERT INTO timesheet (
        staff_id, date, clock_in, clock_out, break_start, break_end,
        total_hours, regular_hours, overtime_hours, break_hours, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        staff_id,
        date,
        clock_in,
        clock_out,
        break_start,
        break_end,
        hours.total_hours,
        hours.regular_hours,
        hours.overtime_hours,
        hours.break_hours,
        notes,
      ],
    );

    res.status(201).json({
      message: "Timesheet created successfully",
      id: result.insertId,
    });
  } catch (err) {
    console.error("Create timesheet error:", err);
    res
      .status(500)
      .json({ error: "Failed to create timesheet", details: err.message });
  }
};

const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { clock_in, clock_out, break_start, break_end, notes, status } =
      req.body;

    let updateFields = [];
    let params = [];

    if (clock_in !== undefined) {
      updateFields.push("clock_in = ?");
      params.push(clock_in);
    }
    if (clock_out !== undefined) {
      updateFields.push("clock_out = ?");
      params.push(clock_out);
    }
    if (break_start !== undefined) {
      updateFields.push("break_start = ?");
      params.push(break_start);
    }
    if (break_end !== undefined) {
      updateFields.push("break_end = ?");
      params.push(break_end);
    }
    if (notes !== undefined) {
      updateFields.push("notes = ?");
      params.push(notes);
    }
    if (status !== undefined) {
      updateFields.push("status = ?");
      params.push(status);
    }

    // Recalculate hours if time fields updated
    if (
      clock_in !== undefined ||
      clock_out !== undefined ||
      break_start !== undefined ||
      break_end !== undefined
    ) {
      const [current] = await db.query("SELECT * FROM timesheet WHERE id = ?", [
        id,
      ]);

      if (current.length > 0) {
        const hours = calculateHours(
          clock_in || current[0].clock_in,
          clock_out || current[0].clock_out,
          break_start !== undefined ? break_start : current[0].break_start,
          break_end !== undefined ? break_end : current[0].break_end,
        );

        updateFields.push(
          "total_hours = ?",
          "regular_hours = ?",
          "overtime_hours = ?",
          "break_hours = ?",
        );
        params.push(
          hours.total_hours,
          hours.regular_hours,
          hours.overtime_hours,
          hours.break_hours,
        );
      }
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    params.push(id);

    const [result] = await db.query(
      `UPDATE timesheet SET ${updateFields.join(", ")} WHERE id = ?`,
      params,
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    res.json({ message: "Timesheet updated successfully" });
  } catch (err) {
    console.error("Update timesheet error:", err);
    res
      .status(500)
      .json({ error: "Failed to update timesheet", details: err.message });
  }
};

const deleteTimesheet = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.query("DELETE FROM timesheet WHERE id = ?", [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    res.json({ message: "Timesheet deleted successfully" });
  } catch (err) {
    console.error("Delete timesheet error:", err);
    res
      .status(500)
      .json({ error: "Failed to delete timesheet", details: err.message });
  }
};

const approve = async (req, res) => {
  try {
    const { id } = req.params;
    const { approved_by } = req.body;

    const [result] = await db.query(
      `UPDATE timesheet 
       SET status = 'approved', approved_by = ?, approved_at = NOW()
       WHERE id = ?`,
      [approved_by, id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    res.json({ message: "Timesheet approved successfully" });
  } catch (err) {
    console.error("Approve timesheet error:", err);
    res
      .status(500)
      .json({ error: "Failed to approve timesheet", details: err.message });
  }
};

const getReport = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { startDate, endDate } = req.query;

    const [rows] = await db.query(
      `SELECT 
        DATE(date) as date,
        SUM(total_hours) as total_hours,
        SUM(regular_hours) as regular_hours,
        SUM(overtime_hours) as overtime_hours,
        COUNT(*) as days_worked
       FROM timesheet
       WHERE staff_id = ? AND date BETWEEN ? AND ?
       GROUP BY DATE(date)
       ORDER BY date`,
      [staffId, startDate, endDate],
    );

    const [summary] = await db.query(
      `SELECT 
        SUM(total_hours) as total_hours,
        SUM(regular_hours) as total_regular_hours,
        SUM(overtime_hours) as total_overtime_hours,
        COUNT(DISTINCT date) as total_days_worked,
        AVG(total_hours) as avg_hours_per_day
       FROM timesheet
       WHERE staff_id = ? AND date BETWEEN ? AND ?`,
      [staffId, startDate, endDate],
    );

    res.json({
      daily: rows,
      summary: summary[0],
    });
  } catch (err) {
    console.error("Get timesheet report error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch report", details: err.message });
  }
};

module.exports = {
  getAll,
  getById,
  getByStaff,
  clockIn,
  clockOut,
  create,
  update,
  delete: deleteTimesheet,
  approve,
  getReport,
};
