// controller/request.controller.js
const db = require("../util/db");

const getAll = async (req, res) => {
  console.log(req.user);

  try {
    const {
      status,
      request_type,
      start_date,
      endDate,
      staff_name,
      company_id,
      page = 1,
      limit = 10,

    } = req.query;

    let whereConditions = [];
    let params = [];
    if (req.user.role !== "admin") {
      whereConditions.push("staff_id = ?");
      params.push(req.user.id);
    }
    if (status) {
      whereConditions.push("r.status = ?");
      params.push(status);
    }

    if (request_type) {
      whereConditions.push("r.request_type = ?");
      params.push(request_type);
    }

    // if (startDate && endDate) {
    //   whereConditions.push("r.start_date >= ? AND r.end_date <= ?");
    //   params.push(startDate, endDate);
    // }
    if (start_date) {
      whereConditions.push("r.start_date=?");
      params.push(start_date);
    }
    if (staff_name) {
      whereConditions.push("r.staff_name=?");
      params.push(staff_name);
    }
    if (company_id) {
      whereConditions.push("r.company_id = ?");
      params.push(company_id);
    }
    const whereClause =
      whereConditions.length > 0
        ? "WHERE " + whereConditions.join(" AND ")
        : "";

    // Get total count
    const [countResult] = await db.query(
      `SELECT COUNT(*) as total FROM staff_requests r ${whereClause}`,
      params,
    );

    const total = countResult[0].total;
    const offset = (page - 1) * limit;

    // Get paginated data
    const [rows] = await db.query(
      `SELECT 
        r.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.staff_code,
        s.position,
        s.department,
        s.profile_image,
        CONCAT(rb.first_name, ' ', rb.last_name) as reviewed_by_name
       FROM staff_requests r
       JOIN staff s ON s.id = r.staff_id
       LEFT JOIN staff rb ON rb.id = r.reviewed_by
       ${whereClause}
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), parseInt(offset)],
    );

    res.json({
      data: rows,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error("Get all requests error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch requests", details: err.message });
  }
};

const getById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT 
        r.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.staff_code,
        s.position,
        s.department,
        s.phone,
        s.email,
        CONCAT(rb.first_name, ' ', rb.last_name) as reviewed_by_name
       FROM staff_requests r
       JOIN staff s ON s.id = r.staff_id
       LEFT JOIN staff rb ON rb.id = r.reviewed_by
       WHERE r.id = ?`,
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error("Get request by ID error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch request", details: err.message });
  }
};

const getByStaff = async (req, res) => {

  try {
    const { staffId } = req.params;
    const { status, year } = req.query;

    let whereClause = "WHERE staff_id = ?";
    let params = [staffId];

    if (status) {
      whereClause += " AND status = ?";
      params.push(status);
    }

    if (year) {
      whereClause += " AND YEAR(start_date) = ?";
      params.push(year);
    }

    const [rows] = await db.query(
      `SELECT * FROM staff_requests 
       ${whereClause}
       ORDER BY created_at DESC`,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Get requests by staff error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch requests", details: err.message });
  }
};

const getPending = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
          r.*,
          CONCAT(s.first_name, ' ', s.last_name) as staff_name,
          s.staff_code,
          s.position,
          s.department,
          s.profile_image
         FROM staff_requests r
         JOIN staff s ON s.id = r.staff_id
         WHERE r.status = 'pending'
         ORDER BY r.created_at ASC`,
    );

    res.json(rows);
  } catch (err) {
    console.error("Get pending requests error:", err);
    res.status(500).json({
      error: "Failed to fetch pending requests",
      details: err.message,
    });
  }
};

const create = async (req, res) => {
  try {
    const { staff_id, staff_name, request_type, leave_type, start_date, end_date, reason, company_id } =
      req.body;

    // Calculate days count
    const start = new Date(start_date);
    const end = new Date(end_date);
    const days_count = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

    // Handle file upload
    const attachment = req.file ? req.file.filename : null;

    // Check leave balance if it's a leave request
    if (request_type === "leave" && leave_type) {
      const currentYear = new Date().getFullYear();

      const [balance] = await db.query(
        "SELECT * FROM leave_balance WHERE staff_id = ? AND year = ?",
        [staff_id, currentYear],
      );

      if (balance.length === 0) {
        // Initialize leave balance
        await db.query(
          "INSERT INTO leave_balance (staff_id, year) VALUES (?, ?)",
          [staff_id, currentYear],
        );
      }

      // Check if enough leave balance
      const balanceData = balance[0] || {
        annual_leave_balance: 12,
        sick_leave_balance: 7,
      };

      if (
        leave_type === "annual" &&
        days_count > balanceData.annual_leave_balance
      ) {
        return res.status(400).json({
          error: "Insufficient annual leave balance",
          available: balanceData.annual_leave_balance,
          requested: days_count,
        });
      }

      if (
        leave_type === "sick" &&
        days_count > balanceData.sick_leave_balance
      ) {
        return res.status(400).json({
          error: "Insufficient sick leave balance",
          available: balanceData.sick_leave_balance,
          requested: days_count,
        });
      }
    }
    const finalLeaveType =
      request_type === "leave" ? leave_type : null;
    const [result] = await db.query(
      `INSERT INTO staff_requests (
    staff_id,
    staff_name,
    request_type,
    leave_type,
    start_date,
    end_date,
    days_count,
    reason,
    attachment,
    status,
    company_id
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        staff_id,
        staff_name,
        request_type,
        finalLeaveType,
        start_date,
        end_date,
        days_count,
        reason,
        attachment,
        company_id, // ✅ now correctly mapped
      ]
    );

    res.status(201).json({
      message: "Request created successfully",
      id: result.insertId,
    });
  } catch (err) {
    console.error("Create request error:", err);
    res
      .status(500)
      .json({ error: "Failed to create request", details: err.message });
  }
};

const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { start_date, end_date, reason, status } = req.body;

    // Check if request can be updated
    const [current] = await db.query(
      "SELECT status FROM staff_requests WHERE id = ?",
      [id],
    );

    if (current.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }

    if (current[0].status !== "pending") {
      return res
        .status(400)
        .json({ error: "Cannot update non-pending request" });
    }

    let updateFields = [];
    let params = [];

    if (start_date !== undefined) {
      updateFields.push("start_date = ?");
      params.push(start_date);
    }
    if (end_date !== undefined) {
      updateFields.push("end_date = ?");
      params.push(end_date);
    }
    if (reason !== undefined) {
      updateFields.push("reason = ?");
      params.push(reason);
    }
    if (status !== undefined) {
      updateFields.push("status = ?");
      params.push(status);
    }

    // Recalculate days if dates changed
    if (start_date !== undefined || end_date !== undefined) {
      const [req_data] = await db.query(
        "SELECT * FROM staff_requests WHERE id = ?",
        [id],
      );

      if (req_data.length > 0) {
        const start = new Date(start_date || req_data[0].start_date);
        const end = new Date(end_date || req_data[0].end_date);
        const days_count = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

        updateFields.push("days_count = ?");
        params.push(days_count);
      }
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    params.push(id);

    const [result] = await db.query(
      `UPDATE staff_requests SET ${updateFields.join(", ")} WHERE id = ?`,
      params,
    );

    res.json({ message: "Request updated successfully" });
  } catch (err) {
    console.error("Update request error:", err);
    res
      .status(500)
      .json({ error: "Failed to update request", details: err.message });
  }
};

const deleteRequest = async (req, res) => {
  try {
    const { id } = req.params;

    // Only allow deleting pending requests
    const [request] = await db.query(
      "SELECT status FROM staff_requests WHERE id = ?",
      [id],
    );

    if (request.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }

    if (request[0].status !== "pending") {
      return res
        .status(400)
        .json({ error: "Cannot delete non-pending request" });
    }

    const [result] = await db.query("DELETE FROM staff_requests WHERE id = ?", [
      id,
    ]);

    res.json({ message: "Request deleted successfully" });
  } catch (err) {
    console.error("Delete request error:", err);
    res
      .status(500)
      .json({ error: "Failed to delete request", details: err.message });
  }
};

const approve = async (req, res) => {
  try {
    const { id } = req.params;
    const { reviewed_by, review_notes } = req.body;

    // Get request details
    const [request] = await db.query(
      "SELECT * FROM staff_requests WHERE id = ?",
      [id],
    );

    if (request.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }

    const requestData = request[0];

    if (requestData.status !== "pending") {
      return res.status(400).json({ error: "Request is not pending" });
    }

    // Update request status
    await db.query(
      `UPDATE staff_requests 
       SET status = 'approved', reviewed_by = ?, reviewed_at = NOW(), review_notes = ?
       WHERE id = ?`,
      [reviewed_by, review_notes, id],
    );

    // Update leave balance if it's a leave request
    if (requestData.request_type === "leave" && requestData.leave_type) {
      const currentYear = new Date().getFullYear();

      if (requestData.leave_type === "annual") {
        await db.query(
          `UPDATE leave_balance 
           SET annual_leave_used = annual_leave_used + ?,
               annual_leave_balance = annual_leave_balance - ?
           WHERE staff_id = ? AND year = ?`,
          [
            requestData.days_count,
            requestData.days_count,
            requestData.staff_id,
            currentYear,
          ],
        );
      } else if (requestData.leave_type === "sick") {
        await db.query(
          `UPDATE leave_balance 
           SET sick_leave_used = sick_leave_used + ?,
               sick_leave_balance = sick_leave_balance - ?
           WHERE staff_id = ? AND year = ?`,
          [
            requestData.days_count,
            requestData.days_count,
            requestData.staff_id,
            currentYear,
          ],
        );
      } else {
        await db.query(
          `UPDATE leave_balance 
           SET other_leave_used = other_leave_used + ?
           WHERE staff_id = ? AND year = ?`,
          [requestData.days_count, requestData.staff_id, currentYear],
        );
      }
    }

    res.json({ message: "Request approved successfully" });
  } catch (err) {
    console.error("Approve request error:", err);
    res
      .status(500)
      .json({ error: "Failed to approve request", details: err.message });
  }
};

const reject = async (req, res) => {
  try {
    const { id } = req.params;
    const { reviewed_by, review_notes } = req.body;

    const [request] = await db.query(
      "SELECT status FROM staff_requests WHERE id = ?",
      [id],
    );

    if (request.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }

    if (request[0].status !== "pending") {
      return res.status(400).json({ error: "Request is not pending" });
    }

    await db.query(
      `UPDATE staff_requests 
       SET status = 'rejected', reviewed_by = ?, reviewed_at = NOW(), review_notes = ?
       WHERE id = ?`,
      [reviewed_by, review_notes, id],
    );

    res.json({ message: "Request rejected successfully" });
  } catch (err) {
    console.error("Reject request error:", err);
    res
      .status(500)
      .json({ error: "Failed to reject request", details: err.message });
  }
};

const getLeaveBalance = async (req, res) => {
  try {
    const { staffId } = req.params;
    const year = req.query.year || new Date().getFullYear();

    const [balance] = await db.query(
      "SELECT * FROM leave_balance WHERE staff_id = ? AND year = ?",
      [staffId, year],
    );

    if (balance.length === 0) {
      // Initialize leave balance
      await db.query(
        "INSERT INTO leave_balance (staff_id, year) VALUES (?, ?)",
        [staffId, year],
      );

      const [newBalance] = await db.query(
        "SELECT * FROM leave_balance WHERE staff_id = ? AND year = ?",
        [staffId, year],
      );

      return res.json(newBalance[0]);
    }

    res.json(balance[0]);
  } catch (err) {
    console.error("Get leave balance error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch leave balance", details: err.message });
  }
};

module.exports = {
  getAll,
  getById,
  getByStaff,
  getPending,
  create,
  update,
  delete: deleteRequest,
  approve,
  reject,
  getLeaveBalance,
};
