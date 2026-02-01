// controller/payroll.controller.js
const db = require("../util/db");

const getAll = async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      status,
      staffId,
      page = 1,
      limit = 10,
    } = req.query;

    let whereConditions = [];
    let params = [];

    if (startDate && endDate) {
      whereConditions.push("p.pay_period_start >= ? AND p.pay_period_end <= ?");
      params.push(startDate, endDate);
    }

    if (status) {
      whereConditions.push("p.payment_status = ?");
      params.push(status);
    }

    if (staffId) {
      whereConditions.push("p.staff_id = ?");
      params.push(staffId);
    }

    const whereClause =
      whereConditions.length > 0
        ? "WHERE " + whereConditions.join(" AND ")
        : "";

    // Get total count
    const [countResult] = await db.query(
      `SELECT COUNT(*) as total FROM payroll p ${whereClause}`,
      params,
    );

    const total = countResult[0].total;
    const offset = (page - 1) * limit;

    // Get paginated data
    const [rows] = await db.query(
      `SELECT 
        p.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.staff_code,
        s.position,
        s.department,
        CONCAT(pb.first_name, ' ', pb.last_name) as paid_by_name
       FROM payroll p
       JOIN staff s ON s.id = p.staff_id
       LEFT JOIN staff pb ON pb.id = p.paid_by
       ${whereClause}
       ORDER BY p.payment_date DESC, p.created_at DESC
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
    console.error("Get all payroll error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch payroll", details: err.message });
  }
};

const getById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT 
        p.*,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        s.staff_code,
        s.position,
        s.department,
        s.phone,
        s.email,
        CONCAT(pb.first_name, ' ', pb.last_name) as paid_by_name
       FROM payroll p
       JOIN staff s ON s.id = p.staff_id
       LEFT JOIN staff pb ON pb.id = p.paid_by
       WHERE p.id = ?`,
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Payroll not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error("Get payroll by ID error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch payroll", details: err.message });
  }
};

const getByStaff = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { year, month } = req.query;

    let whereClause = "WHERE staff_id = ?";
    let params = [staffId];

    if (year) {
      whereClause += " AND YEAR(pay_period_start) = ?";
      params.push(year);
    }

    if (month) {
      whereClause += " AND MONTH(pay_period_start) = ?";
      params.push(month);
    }

    const [rows] = await db.query(
      `SELECT * FROM payroll 
       ${whereClause}
       ORDER BY pay_period_start DESC`,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Get payroll by staff error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch payroll", details: err.message });
  }
};

const generate = async (req, res) => {
  try {
    const { staff_id, pay_period_start, pay_period_end, payment_date } =
      req.body;

    // Get staff information
    const [staff] = await db.query("SELECT * FROM staff WHERE id = ?", [
      staff_id,
    ]);

    if (staff.length === 0) {
      return res.status(404).json({ error: "Staff not found" });
    }

    const staffInfo = staff[0];

    // Get timesheet data for the period
    const [timesheet] = await db.query(
      `SELECT 
        SUM(total_hours) as total_hours,
        SUM(regular_hours) as regular_hours,
        SUM(overtime_hours) as overtime_hours
       FROM timesheet
       WHERE staff_id = ? 
       AND date BETWEEN ? AND ?
       AND status = 'approved'`,
      [staff_id, pay_period_start, pay_period_end],
    );

    const timesheetData = timesheet[0] || {
      total_hours: 0,
      regular_hours: 0,
      overtime_hours: 0,
    };

    // Calculate salary based on salary type
    let base_salary = 0;
    let overtime_pay = 0;

    if (staffInfo.salary_type === "monthly") {
      base_salary = parseFloat(staffInfo.base_salary);
    } else if (staffInfo.salary_type === "daily") {
      // Calculate working days in period
      const start = new Date(pay_period_start);
      const end = new Date(pay_period_end);
      const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
      base_salary = parseFloat(staffInfo.base_salary) * days;
    } else if (staffInfo.salary_type === "hourly") {
      base_salary =
        parseFloat(staffInfo.base_salary) *
        parseFloat(timesheetData.regular_hours || 0);
    }

    // Calculate overtime (1.5x hourly rate)
    const hourly_rate =
      staffInfo.salary_type === "hourly"
        ? parseFloat(staffInfo.base_salary)
        : parseFloat(staffInfo.base_salary) / 160; // Assuming 160 hours/month

    overtime_pay =
      hourly_rate * 1.5 * parseFloat(timesheetData.overtime_hours || 0);

    // Default values for other earnings and deductions
    const bonus = 0;
    const allowances = 0;
    const commission = 0;

    const gross_salary =
      base_salary + overtime_pay + bonus + allowances + commission;

    // Calculate deductions (example: 10% tax, 5% insurance)
    const tax = gross_salary * 0.1;
    const insurance = gross_salary * 0.05;
    const loan_deduction = 0;
    const other_deductions = 0;

    const total_deductions =
      tax + insurance + loan_deduction + other_deductions;
    const net_salary = gross_salary - total_deductions;

    // Insert payroll record
    const [result] = await db.query(
      `INSERT INTO payroll (
        staff_id, pay_period_start, pay_period_end, payment_date,
        base_salary, overtime_pay, bonus, allowances, commission, gross_salary,
        tax, insurance, loan_deduction, other_deductions, total_deductions, net_salary,
        total_hours_worked, regular_hours, overtime_hours,
        payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        staff_id,
        pay_period_start,
        pay_period_end,
        payment_date,
        base_salary,
        overtime_pay,
        bonus,
        allowances,
        commission,
        gross_salary,
        tax,
        insurance,
        loan_deduction,
        other_deductions,
        total_deductions,
        net_salary,
        timesheetData.total_hours,
        timesheetData.regular_hours,
        timesheetData.overtime_hours,
      ],
    );

    res.status(201).json({
      message: "Payroll generated successfully",
      id: result.insertId,
      payroll: {
        base_salary,
        overtime_pay,
        gross_salary,
        total_deductions,
        net_salary,
        hours: timesheetData,
      },
    });
  } catch (err) {
    console.error("Generate payroll error:", err);
    res
      .status(500)
      .json({ error: "Failed to generate payroll", details: err.message });
  }
};

const create = async (req, res) => {
  try {
    const {
      staff_id,
      pay_period_start,
      pay_period_end,
      payment_date,
      base_salary,
      overtime_pay,
      bonus,
      allowances,
      commission,
      tax,
      insurance,
      loan_deduction,
      other_deductions,
      total_hours_worked,
      regular_hours,
      overtime_hours,
      payment_method,
      notes,
    } = req.body;

    const gross_salary =
      parseFloat(base_salary || 0) +
      parseFloat(overtime_pay || 0) +
      parseFloat(bonus || 0) +
      parseFloat(allowances || 0) +
      parseFloat(commission || 0);

    const total_deductions =
      parseFloat(tax || 0) +
      parseFloat(insurance || 0) +
      parseFloat(loan_deduction || 0) +
      parseFloat(other_deductions || 0);

    const net_salary = gross_salary - total_deductions;

    const [result] = await db.query(
      `INSERT INTO payroll (
        staff_id, pay_period_start, pay_period_end, payment_date,
        base_salary, overtime_pay, bonus, allowances, commission, gross_salary,
        tax, insurance, loan_deduction, other_deductions, total_deductions, net_salary,
        total_hours_worked, regular_hours, overtime_hours,
        payment_method, payment_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        staff_id,
        pay_period_start,
        pay_period_end,
        payment_date,
        base_salary,
        overtime_pay,
        bonus,
        allowances,
        commission,
        gross_salary,
        tax,
        insurance,
        loan_deduction,
        other_deductions,
        total_deductions,
        net_salary,
        total_hours_worked,
        regular_hours,
        overtime_hours,
        payment_method,
        notes,
      ],
    );

    res.status(201).json({
      message: "Payroll created successfully",
      id: result.insertId,
    });
  } catch (err) {
    console.error("Create payroll error:", err);
    res
      .status(500)
      .json({ error: "Failed to create payroll", details: err.message });
  }
};

const update = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      base_salary,
      overtime_pay,
      bonus,
      allowances,
      commission,
      tax,
      insurance,
      loan_deduction,
      other_deductions,
      payment_method,
      payment_status,
      notes,
    } = req.body;

    let updateFields = [];
    let params = [];

    if (base_salary !== undefined) {
      updateFields.push("base_salary = ?");
      params.push(base_salary);
    }
    if (overtime_pay !== undefined) {
      updateFields.push("overtime_pay = ?");
      params.push(overtime_pay);
    }
    if (bonus !== undefined) {
      updateFields.push("bonus = ?");
      params.push(bonus);
    }
    if (allowances !== undefined) {
      updateFields.push("allowances = ?");
      params.push(allowances);
    }
    if (commission !== undefined) {
      updateFields.push("commission = ?");
      params.push(commission);
    }
    if (tax !== undefined) {
      updateFields.push("tax = ?");
      params.push(tax);
    }
    if (insurance !== undefined) {
      updateFields.push("insurance = ?");
      params.push(insurance);
    }
    if (loan_deduction !== undefined) {
      updateFields.push("loan_deduction = ?");
      params.push(loan_deduction);
    }
    if (other_deductions !== undefined) {
      updateFields.push("other_deductions = ?");
      params.push(other_deductions);
    }
    if (payment_method !== undefined) {
      updateFields.push("payment_method = ?");
      params.push(payment_method);
    }
    if (payment_status !== undefined) {
      updateFields.push("payment_status = ?");
      params.push(payment_status);
    }
    if (notes !== undefined) {
      updateFields.push("notes = ?");
      params.push(notes);
    }

    // Recalculate gross, deductions, and net if any amount changed
    if (
      base_salary !== undefined ||
      overtime_pay !== undefined ||
      bonus !== undefined ||
      allowances !== undefined ||
      commission !== undefined ||
      tax !== undefined ||
      insurance !== undefined ||
      loan_deduction !== undefined ||
      other_deductions !== undefined
    ) {
      const [current] = await db.query("SELECT * FROM payroll WHERE id = ?", [
        id,
      ]);

      if (current.length > 0) {
        const curr = current[0];

        const gross_salary =
          parseFloat(
            base_salary !== undefined ? base_salary : curr.base_salary,
          ) +
          parseFloat(
            overtime_pay !== undefined ? overtime_pay : curr.overtime_pay,
          ) +
          parseFloat(bonus !== undefined ? bonus : curr.bonus) +
          parseFloat(allowances !== undefined ? allowances : curr.allowances) +
          parseFloat(commission !== undefined ? commission : curr.commission);

        const total_deductions =
          parseFloat(tax !== undefined ? tax : curr.tax) +
          parseFloat(insurance !== undefined ? insurance : curr.insurance) +
          parseFloat(
            loan_deduction !== undefined ? loan_deduction : curr.loan_deduction,
          ) +
          parseFloat(
            other_deductions !== undefined
              ? other_deductions
              : curr.other_deductions,
          );

        const net_salary = gross_salary - total_deductions;

        updateFields.push(
          "gross_salary = ?",
          "total_deductions = ?",
          "net_salary = ?",
        );
        params.push(gross_salary, total_deductions, net_salary);
      }
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    params.push(id);

    const [result] = await db.query(
      `UPDATE payroll SET ${updateFields.join(", ")} WHERE id = ?`,
      params,
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Payroll not found" });
    }

    res.json({ message: "Payroll updated successfully" });
  } catch (err) {
    console.error("Update payroll error:", err);
    res
      .status(500)
      .json({ error: "Failed to update payroll", details: err.message });
  }
};

const deletePayroll = async (req, res) => {
  try {
    const { id } = req.params;

    // Only allow deleting pending payrolls
    const [payroll] = await db.query(
      "SELECT payment_status FROM payroll WHERE id = ?",
      [id],
    );

    if (payroll.length === 0) {
      return res.status(404).json({ error: "Payroll not found" });
    }

    if (payroll[0].payment_status === "paid") {
      return res.status(400).json({ error: "Cannot delete paid payroll" });
    }

    const [result] = await db.query("DELETE FROM payroll WHERE id = ?", [id]);

    res.json({ message: "Payroll deleted successfully" });
  } catch (err) {
    console.error("Delete payroll error:", err);
    res
      .status(500)
      .json({ error: "Failed to delete payroll", details: err.message });
  }
};

const markAsPaid = async (req, res) => {
  try {
    const { id } = req.params;
    const { paid_by } = req.body;

    const [result] = await db.query(
      `UPDATE payroll 
       SET payment_status = 'paid', paid_by = ?
       WHERE id = ?`,
      [paid_by, id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Payroll not found" });
    }

    res.json({ message: "Payroll marked as paid successfully" });
  } catch (err) {
    console.error("Mark as paid error:", err);
    res
      .status(500)
      .json({ error: "Failed to mark payroll as paid", details: err.message });
  }
};

const getSummary = async (req, res) => {
  try {
    const { startDate, endDate, department } = req.query;

    let whereConditions = ['p.payment_status = "paid"'];
    let params = [];

    if (startDate && endDate) {
      whereConditions.push("p.payment_date BETWEEN ? AND ?");
      params.push(startDate, endDate);
    }

    if (department) {
      whereConditions.push("s.department = ?");
      params.push(department);
    }

    const whereClause = "WHERE " + whereConditions.join(" AND ");

    // Overall summary
    const [summary] = await db.query(
      `SELECT 
        COUNT(DISTINCT p.id) as total_payrolls,
        COUNT(DISTINCT p.staff_id) as total_staff,
        SUM(p.gross_salary) as total_gross,
        SUM(p.total_deductions) as total_deductions,
        SUM(p.net_salary) as total_net,
        SUM(p.overtime_pay) as total_overtime,
        SUM(p.bonus) as total_bonus,
        AVG(p.net_salary) as avg_net_salary
       FROM payroll p
       JOIN staff s ON s.id = p.staff_id
       ${whereClause}`,
      params,
    );

    // By department
    const [byDepartment] = await db.query(
      `SELECT 
        s.department,
        COUNT(DISTINCT p.id) as payroll_count,
        COUNT(DISTINCT p.staff_id) as staff_count,
        SUM(p.net_salary) as total_net,
        AVG(p.net_salary) as avg_net
       FROM payroll p
       JOIN staff s ON s.id = p.staff_id
       ${whereClause}
       GROUP BY s.department
       ORDER BY total_net DESC`,
      params,
    );

    // By month
    const [byMonth] = await db.query(
      `SELECT 
        DATE_FORMAT(p.payment_date, '%Y-%m') as month,
        COUNT(DISTINCT p.id) as payroll_count,
        SUM(p.net_salary) as total_net,
        SUM(p.overtime_pay) as total_overtime
       FROM payroll p
       JOIN staff s ON s.id = p.staff_id
       ${whereClause}
       GROUP BY DATE_FORMAT(p.payment_date, '%Y-%m')
       ORDER BY month DESC`,
      params,
    );

    res.json({
      summary: summary[0],
      byDepartment,
      byMonth,
    });
  } catch (err) {
    console.error("Get payroll summary error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch payroll summary", details: err.message });
  }
};

module.exports = {
  getAll,
  getById,
  getByStaff,
  generate,
  create,
  update,
  delete: deletePayroll,
  markAsPaid,
  getSummary,
};
