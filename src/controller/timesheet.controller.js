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
    const {
      startDate,
      endDate,
      status,
      staffId,
      staffName,
      department,
      company_id,
    } = req.query;

    let whereConditions = [];
    let params = [];
    console.log(req.user);
    // return

    if (req.user.role !== "admin") {
      whereConditions.push("t.staff_id = ?");
      params.push(req.user.id);
    }
    if (endDate) {
      whereConditions.push("t.date = ?");
      params.push(endDate);
    }

    // ✅ 2. Optional filters
    if (status) {
      whereConditions.push("t.status = ?");
      params.push(status);
    }

    // if (staffId) {
    //   whereConditions.push("t.staff_id = ?");
    //   params.push(staffId);
    // }
    if (staffName) {
      whereConditions.push("t.staff_name = ?");
      params.push(staffName);
    }
    if (department) {
      whereConditions.push("t.department = ?");
      params.push(department);
    }
    if (company_id) {
      whereConditions.push("t.company_id = ?");
      params.push(company_id);
    }

    const whereClause = "WHERE " + whereConditions.join(" AND ");

    const [rows] = await db.query(
      `SELECT 
        t.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.profile_image as image,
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
    console.error("Get timesheet error:", err);
    res.status(500).json({
      error: "Failed to fetch timesheet",
      details: err.message,
    });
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

    // const [rows] = await db.query(
    //   `SELECT * FROM timesheet
    //    ${whereClause}
    //    ORDER BY date DESC`,
    //   params,
    // );
    const [rows] = await db.query(
      `SELECT
        t.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.profile_image as image,
        s.staff_code,
        s.position,
        s.department
       FROM timesheet t
       JOIN staff s ON s.id = t.staff_id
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
  let connection;

  try {
    let {
      staff_id,
      staff_name,
      date,
      clock_in,
      clock_out,
      break_start,
      break_end,
      notes,
      company_id,
    } = req.body;

    // ✅ Required fields
    if (!staff_id || !date) {
      return res.status(400).json({
        error: "staff_id and date are required",
      });
    }

    // ✅ Normalize empty string → null
    const normalizeTime = (val) => (val === "" ? null : val);

    clock_in = normalizeTime(clock_in);
    clock_out = normalizeTime(clock_out);
    break_start = normalizeTime(break_start);
    break_end = normalizeTime(break_end);

    // ✅ Default hours
    let hours = {
      total_hours: 0,
      regular_hours: 0,
      overtime_hours: 0,
      break_hours: 0,
    };

    // ✅ Only calculate if both exist
    if (clock_in && clock_out) {
      const toMinutes = (time) => {
        if (!time) return null;
        const parts = time.split(":").map(Number);
        if (parts.length < 2 || parts.some(isNaN)) return null;

        const [h, m, s = 0] = parts;
        return h * 60 + m + s / 60;
      };

      const calculateHours = (clockIn, clockOut, breakStart, breakEnd) => {
        let start = toMinutes(clockIn);
        let end = toMinutes(clockOut);

        if (start === null || end === null) {
          throw new Error("Invalid clock_in or clock_out format");
        }

        // overnight shift
        if (end < start) end += 24 * 60;

        let breakMinutes = 0;

        if (breakStart && breakEnd) {
          let bStart = toMinutes(breakStart);
          let bEnd = toMinutes(breakEnd);

          if (bStart !== null && bEnd !== null) {
            if (bEnd < bStart) bEnd += 24 * 60;
            breakMinutes = bEnd - bStart;
          }
        }

        const totalMinutes = end - start - breakMinutes;

        const total_hours = totalMinutes / 60;
        const regular_hours = Math.min(total_hours, 8);
        const overtime_hours = Math.max(total_hours - 8, 0);
        const break_hours = breakMinutes / 60;

        return {
          total_hours,
          regular_hours,
          overtime_hours,
          break_hours,
        };
      };

      hours = calculateHours(clock_in, clock_out, break_start, break_end);
    }

    // ✅ Format datetime (if using DATETIME in MySQL)
    const formatDateTime = (date, time) => {
      if (!time) return null;
      return `${date} ${time}`;
    };

    connection = await db.getConnection();

    const [result] = await connection.query(
      `INSERT INTO timesheet (
        staff_id,staff_name, date, clock_in, clock_out,
        break_start, break_end,
        total_hours, regular_hours, overtime_hours, break_hours, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?)`,
      [
        staff_id,
        staff_name,
        date,
        formatDateTime(date, clock_in),
        formatDateTime(date, clock_out),
        formatDateTime(date, break_start),
        formatDateTime(date, break_end),
        hours.total_hours,
        hours.regular_hours,
        hours.overtime_hours,
        hours.break_hours,
        notes || null,
        company_id,
      ],
    );

    return res.status(201).json({
      message: "Timesheet created successfully",
      id: result.insertId,
      data: {
        staff_id,
        date,
        clock_in,
        clock_out,
        break_start,
        break_end,
        ...hours,
        notes,
        company_id,
      },
    });
  } catch (err) {
    console.error("❌ Create timesheet error:", err);

    return res.status(500).json({
      error: "Failed to create timesheet",
      details: err.message,
    });
  } finally {
    if (connection) connection.release();
  }
};
const createBulk = async (req, res) => {
  let connection;

  try {
    let {
      staff_ids,
      staff_name,
      department,
      month, // format: YYYY-MM
      clock_in,
      clock_out,
      break_start,
      break_end,
      notes,
      company_id,
    } = req.body;

    // ✅ Validate
    if (!staff_ids || !Array.isArray(staff_ids) || staff_ids.length === 0) {
      return res.status(400).json({ error: "staff_ids is required" });
    }

    if (!month) {
      return res.status(400).json({ error: "month is required (YYYY-MM)" });
    }

    // ✅ Normalize time
    const normalizeTime = (val) => (val === "" ? null : val);

    clock_in = normalizeTime(clock_in);
    clock_out = normalizeTime(clock_out);
    break_start = normalizeTime(break_start);
    break_end = normalizeTime(break_end);

    // ✅ Generate all dates in month
    const getDaysInMonth = (monthStr) => {
      const [year, month] = monthStr.split("-").map(Number);
      const days = new Date(year, month, 0).getDate();

      const dates = [];
      for (let i = 1; i <= days; i++) {
        const day = String(i).padStart(2, "0");
        dates.push(`${year}-${String(month).padStart(2, "0")}-${day}`);
      }
      return dates;
    };

    const dates = getDaysInMonth(month);

    // ✅ Format datetime
    const formatDateTime = (date, time) => {
      if (!time) return null;
      return `${date} ${time}`;
    };

    // ✅ Default hours (draft = 0)
    const defaultHours = {
      total_hours: 0,
      regular_hours: 0,
      overtime_hours: 0,
      break_hours: 0,
    };

    connection = await db.getConnection();
    await connection.beginTransaction();

    let insertValues = [];

    // 🔁 Loop staff + dates
    for (const staff_id of staff_ids) {
      for (const date of dates) {
        insertValues.push([
          staff_id,
          date,
          formatDateTime(date, clock_in),
          formatDateTime(date, clock_out),
          formatDateTime(date, break_start),
          formatDateTime(date, break_end),
          defaultHours.total_hours,
          defaultHours.regular_hours,
          defaultHours.overtime_hours,
          defaultHours.break_hours,
          notes || null,
        ]);
      }
    }

    // ✅ Bulk Insert
    const [result] = await connection.query(
      `INSERT INTO timesheet (
        staff_id, date, clock_in, clock_out,
        break_start, break_end,
        total_hours, regular_hours, overtime_hours, break_hours, notes
      ) VALUES ?`,
      [insertValues],
    );

    await connection.commit();

    return res.status(201).json({
      message: "Bulk timesheet created successfully",
      inserted: result.affectedRows,
      staff_count: staff_ids.length,
      days_per_staff: dates.length,
    });
  } catch (err) {
    if (connection) await connection.rollback();

    console.error("❌ Bulk create timesheet error:", err);

    return res.status(500).json({
      error: "Failed to create bulk timesheet",
      details: err.message,
    });
  } finally {
    if (connection) connection.release();
  }
};
// File: controllers/timesheetController.js

const createBulkTimesheet = async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(500).json({
      error: "warning",
      message: "You don't have permission for create timesheet ",
    });
  }

  let connection;

  try {
    let {
      staff_ids,
      staff_name,
      department,
      month, // format YYYY-MM
      clock_in,
      clock_out,
      break_start,
      break_end,
      notes,
      company_id,
    } = req.body;

    // ✅ Validate
    if (
      !staff_ids ||
      !Array.isArray(staff_ids) ||
      staff_ids.length === 0 ||
      !staff_name ||
      !Array.isArray(staff_name) ||
      staff_name.length !== staff_ids.length ||
      !department ||
      !Array.isArray(department) ||
      department.length !== staff_ids.length
    ) {
      return res.status(400).json({
        error:
          "staff_ids, staff_name, and department arrays are required and must have the same length",
      });
    }

    if (!month) {
      return res.status(400).json({ error: "month is required (YYYY-MM)" });
    }

    // ✅ Normalize time
    const normalizeTime = (val) => (val === "" ? null : val);
    clock_in = normalizeTime(clock_in);
    clock_out = normalizeTime(clock_out);
    break_start = normalizeTime(break_start);
    break_end = normalizeTime(break_end);

    // ✅ Generate all dates in month
    const getDaysInMonth = (monthStr) => {
      const [year, month] = monthStr.split("-").map(Number);
      const days = new Date(year, month, 0).getDate();
      const dates = [];
      for (let i = 1; i <= days; i++) {
        const day = String(i).padStart(2, "0");
        dates.push(`${year}-${String(month).padStart(2, "0")}-${day}`);
      }
      return dates;
    };

    const dates = getDaysInMonth(month);

    // ✅ Format datetime
    const formatDateTime = (date, time) => (time ? `${date} ${time}` : null);

    // ✅ Default hours
    const defaultHours = {
      total_hours: 0,
      regular_hours: 0,
      overtime_hours: 0,
      break_hours: 0,
    };

    // ✅ Start transaction
    connection = await db.getConnection();
    await connection.beginTransaction();

    const insertValues = [];

    // 🔁 Loop staff + dates
    for (let i = 0; i < staff_ids.length; i++) {
      const staff_id = staff_ids[i];
      const staffName = staff_name[i];
      const dept = department[i];

      for (const date of dates) {
        insertValues.push([
          staff_id,
          staffName,
          dept,
          date,
          formatDateTime(date, clock_in),
          formatDateTime(date, clock_out),
          formatDateTime(date, break_start),
          formatDateTime(date, break_end),
          defaultHours.total_hours,
          defaultHours.regular_hours,
          defaultHours.overtime_hours,
          defaultHours.break_hours,
          notes || null,
          company_id,
        ]);
      }
    }

    // ✅ Bulk insert
    const [result] = await connection.query(
      `INSERT INTO timesheet (
        staff_id,staff_name,department, date, clock_in, clock_out,
        break_start, break_end,
        total_hours, regular_hours, overtime_hours, break_hours, notes,company_id
      ) VALUES ?`,
      [insertValues],
    );

    await connection.commit();

    return res.status(201).json({
      message: "Bulk timesheet created successfully",
      inserted: result.affectedRows,
      staff_count: staff_ids.length,
      days_per_staff: dates.length,
    });
  } catch (err) {
    if (connection) await connection.rollback();

    console.error("❌ Bulk create timesheet error:", err);

    return res.status(500).json({
      error: "Failed to create bulk timesheet",
      details: err.message,
    });
  } finally {
    if (connection) connection.release();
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
  createBulk,
  createBulkTimesheet,
};
