// controller/staff.controller.js
const db = require("../util/db");
const cloudinary = require("../../cloudinary");
const fs = require("fs");
// Helper function to generate staff code
const generateStaffCode = async () => {
  const [rows] = await db.query(
    "SELECT staff_code FROM staff ORDER BY id DESC LIMIT 1",
  );

  if (rows.length === 0) {
    return "STF0001";
  }

  const lastCode = rows[0].staff_code;
  const number = parseInt(lastCode.replace("STF", "")) + 1;
  return "STF" + number.toString().padStart(4, "0");
};

const getAll = async (req, res) => {
  try {
    const {
      company_id,
      status,
      department,
      position,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    let whereConditions = [];
    let params = [];

    // ✅ ROLE FILTER
    if (req.user.role !== "admin") {
      whereConditions.push("id = ?");
      params.push(req.user.id);
    }

    if (status) {
      whereConditions.push("status = ?");
      params.push(status);
    }
    if (company_id) {
      whereConditions.push("company_id = ?");
      params.push(company_id);
    }

    if (department) {
      whereConditions.push("department = ?");
      params.push(department);
    }

    if (position) {
      whereConditions.push("position = ?");
      params.push(position);
    }

    if (search) {
      whereConditions.push("first_name LIKE ?");
      params.push(`%${search}%`);
    }

    const whereClause =
      whereConditions.length > 0
        ? "WHERE " + whereConditions.join(" AND ")
        : "";

    // ✅ COUNT
    const [countResult] = await db.query(
      `SELECT COUNT(*) as total FROM staff ${whereClause}`,
      params,
    );

    const total = countResult[0].total;
    const offset = (page - 1) * limit;

    // ✅ DATA
    const [rows] = await db.query(
      `SELECT * FROM staff
       ${whereClause}
      
       ORDER BY created_at DESC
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
    console.error("Get staff error:", err);
    res.status(500).json({
      error: "Failed to fetch staff",
      details: err.message,
    });
  }
};

const getById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.query("SELECT * FROM staff WHERE id = ?", [id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: "Staff not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error("Get staff by ID error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch staff", details: err.message });
  }
};

const create = async (req, res) => {
  let image = null;

  try {
    const {
      first_name,
      last_name,
      gender,
      date_of_birth,
      phone,
      email,
      address,
      position,
      department,
      employment_type,
      hire_date,
      base_salary,
      salary_type,
      emergency_contact_name,
      emergency_contact_phone,
      emergency_contact_relationship,
      role,
      password,
      company_id,
    } = req.body;

    // ✅ hash password
    // const hashedPassword = await bcrypt.hash(password, 10);

    // ✅ generate staff code
    const staff_code = await generateStaffCode();

    // ✅ upload image to cloudinary
    if (req.file) {
      const fileBuffer = fs.readFileSync(req.file.path);
      const base64 = fileBuffer.toString("base64");

      const uploadResult = await cloudinary.uploader.upload(
        `data:${req.file.mimetype};base64,${base64}`,
        {
          folder: "staffs",
          transformation: [
            { width: 800, crop: "limit" },
            { quality: "auto" },
            { fetch_format: "auto" },
          ],
        },
      );

      image = uploadResult.secure_url;

      // remove local file
      fs.unlinkSync(req.file.path);
    }

    // ✅ INSERT (FIXED)
    const [result] = await db.query(
      `INSERT INTO staff (
      staff_code, first_name, last_name, gender, date_of_birth,
      phone, email, address, profile_image, position, department,
      employment_type, hire_date, base_salary, salary_type,
      emergency_contact_name, emergency_contact_phone, 
      emergency_contact_relationship, role, password, company_id, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      //                                                                       ^ added this ?
      [
        staff_code,
        first_name,
        last_name,
        gender,
        date_of_birth,
        phone,
        email,
        address,
        image,
        position,
        department,
        employment_type,
        hire_date,
        base_salary,
        salary_type,
        emergency_contact_name || null,
        emergency_contact_phone || null,
        emergency_contact_relationship || null,
        role,
        password,
        company_id, // ← this now has a matching ?
      ],
    );

    // ✅ create leave balance
    const currentYear = new Date().getFullYear();
    await db.query(`INSERT INTO leave_balance (staff_id, year) VALUES (?, ?)`, [
      result.insertId,
      currentYear,
    ]);

    res.status(201).json({
      message: "Staff created successfully",
      id: result.insertId,
      staff_code,
    });
  } catch (err) {
    console.error("Create staff error:", err);

    res.status(500).json({
      error: "Failed to create staff",
      details: err.message,
    });
  }
};

const update = async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(500).json({
      error: "warning",
      message: "You don't have permission for update staff ",
    });
  }
  let newImage = null;
  let connection;
  const {
    first_name,
    last_name,
    gender,
    date_of_birth,
    phone,
    email,
    address,
    position,
    department,
    employment_type,
    base_salary,
    salary_type,
    status,
    emergency_contact_name,
    emergency_contact_phone,
    emergency_contact_relationship,
    role,
    password,
  } = req.body;

  try {
    const { id } = req.params;
    connection = await db.getConnection();

    // 1️⃣ Get current image
    const [rows] = await connection.query(
      "SELECT profile_image FROM staff WHERE id = ?",
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        Error: true,
        message: `Staff with ID ${id} not found.`,
      });
    }

    const oldImage = rows[0].profile_image; // Cloudinary URL

    // 2️⃣ Upload new image to Cloudinary (if exists)
    if (req.file) {
      // const base64 = req.file.buffer.toString("base64");
      // const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const fileBuffer = fs.readFileSync(req.file.path);
      const base64 = fileBuffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "staffs",
        transformation: [
          { width: 800, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      });

      newImage = uploadResult.secure_url;

      // 🔥 Optional: delete old image from Cloudinary
      if (oldImage && oldImage.includes("cloudinary")) {
        const publicId = oldImage
          .split("/")
          .slice(-2)
          .join("/")
          .replace(/\.[^/.]+$/, "");

        await cloudinary.uploader.destroy(publicId);
      }
    }

    // Handle file upload
    const profile_image = req.file ? req.file.filename : undefined;

    let updateFields = [];
    let params = [];

    if (first_name !== undefined) {
      updateFields.push("first_name = ?");
      params.push(first_name);
    }
    if (last_name !== undefined) {
      updateFields.push("last_name = ?");
      params.push(last_name);
    }
    if (gender !== undefined) {
      updateFields.push("gender = ?");
      params.push(gender);
    }
    if (date_of_birth !== undefined) {
      updateFields.push("date_of_birth = ?");
      params.push(date_of_birth);
    }
    if (phone !== undefined) {
      updateFields.push("phone = ?");
      params.push(phone);
    }
    if (email !== undefined) {
      updateFields.push("email = ?");
      params.push(email);
    }
    if (address !== undefined) {
      updateFields.push("address = ?");
      params.push(address);
    }
    // if (profile_image !== undefined) {
    //   updateFields.push("profile_image = ?");
    //   params.push(profile_image);
    // }
    if (newImage) {
      updateFields.push("profile_image = ?");
      params.push(newImage);
    }
    if (position !== undefined) {
      updateFields.push("position = ?");
      params.push(position);
    }
    if (department !== undefined) {
      updateFields.push("department = ?");
      params.push(department);
    }
    if (employment_type !== undefined) {
      updateFields.push("employment_type = ?");
      params.push(employment_type);
    }
    if (base_salary !== undefined) {
      updateFields.push("base_salary = ?");
      params.push(base_salary);
    }
    if (salary_type !== undefined) {
      updateFields.push("salary_type = ?");
      params.push(salary_type);
    }
    if (status !== undefined) {
      updateFields.push("status = ?");
      params.push(status);
    }
    if (emergency_contact_name !== undefined) {
      updateFields.push("emergency_contact_name = ?");
      params.push(emergency_contact_name);
    }
    if (emergency_contact_phone !== undefined) {
      updateFields.push("emergency_contact_phone = ?");
      params.push(emergency_contact_phone);
    }
    if (emergency_contact_relationship !== undefined) {
      updateFields.push("emergency_contact_relationship = ?");
      params.push(emergency_contact_relationship);
    }
    if (role !== undefined) {
      updateFields.push("role = ?");
      params.push(role);
    }
    if (password !== undefined) {
      updateFields.push("password = ?");
      params.push(password);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    params.push(id);

    const [result] = await db.query(
      `UPDATE staff SET ${updateFields.join(", ")} WHERE id = ?`,
      params,
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Staff not found" });
    }

    res.json({ message: "Staff updated successfully" });
  } catch (err) {
    console.error("Update staff error:", err);
    res
      .status(500)
      .json({ error: "Failed to update staff", details: err.message });
  }
};

const deleteStaff = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(500).json({
        error: "warning",
        message: "You don't have permission for delete staff ",
      });
    }

    const { id } = req.params;
    let connection;

    connection = await db.getConnection();

    // 1️⃣ Check if product exists
    const [exist] = await connection.query(
      "SELECT id, profile_image FROM staff WHERE id = ? ",
      [id],
    );

    if (exist.length === 0) {
      return res.status(404).json({
        Error: true,
        message: "រកមិនឃើញ Staff នេះទេ!",
      });
    }

    // 2️⃣ Delete image from Cloudinary (if exists)
    if (exist[0].profile_image) {
      const publicId = exist[0].profile_image
        .split("/")
        .slice(-2)
        .join("/")
        .replace(/\.[^/.]+$/, ""); // extract "products/filename"

      await cloudinary.uploader.destroy(publicId);
    }

    const [result] = await db.query("DELETE FROM staff WHERE id = ?", [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Staff not found" });
    }

    res.json({ message: "Staff deleted successfully" });
  } catch (err) {
    console.error("Delete staff error:", err);
    res
      .status(500)
      .json({ error: "Failed to delete staff", details: err.message });
  }
};

const search = async (req, res) => {
  try {
    const { keyword } = req.params;

    const [rows] = await db.query(
      `SELECT * FROM staff 
       WHERE first_name LIKE ? 
       OR last_name LIKE ? 
       OR staff_code LIKE ?
       OR phone LIKE ?
       OR email LIKE ?
       ORDER BY first_name`,
      [
        `%${keyword}%`,
        `%${keyword}%`,
        `%${keyword}%`,
        `%${keyword}%`,
        `%${keyword}%`,
      ],
    );

    res.json(rows);
  } catch (err) {
    console.error("Search staff error:", err);
    res
      .status(500)
      .json({ error: "Failed to search staff", details: err.message });
  }
};

const getByDepartment = async (req, res) => {
  try {
    const { department } = req.params;

    const [rows] = await db.query(
      'SELECT * FROM staff WHERE department = ? AND status = "active" ORDER BY first_name',
      [department],
    );

    res.json(rows);
  } catch (err) {
    console.error("Get by department error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch staff", details: err.message });
  }
};

const getDepartments2 = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT DISTINCT department FROM staff WHERE status = "active" ORDER BY department',
    );

    res.json(rows.map((r) => r.department));
  } catch (err) {
    console.error("Get departments error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch departments", details: err.message });
  }
};
const getDepartments = async (req, res) => {
  try {
    const { company_id } = req.params;

    const [rows] = await db.query(
      "SELECT id, name, description, manager_id FROM departments where company_id =? ORDER BY name",
      [company_id],
    );

    res.json(rows); // ✅ return full data
  } catch (err) {
    console.error("Get departments error:", err);
    res.status(500).json({
      error: "Failed to fetch departments",
      details: err.message,
    });
  }
};
const createDepartment = async (req, res) => {
  try {
    const { name, description, manager_id, company_id } = req.body;

    // ✅ validation
    if (!name) {
      return res.status(400).json({ error: "Department name is required" });
    }
    if (!company_id) {
      return res.status(400).json({ error: "Company Id is required" });
    }

    // ✅ insert into DB
    const [result] = await db.query(
      `INSERT INTO departments (name, description, manager_id,company_id,status)
       VALUES (?, ?, ?,?,?)`,
      [
        name,
        description || null,
        manager_id || null,
        company_id || null,
        "active",
      ],
    );

    res.status(201).json({
      message: "Department created successfully",
      department_id: result.insertId,
    });
  } catch (err) {
    console.error("Create department error:", err);
    res.status(500).json({
      error: "Failed to create department",
      details: err.message,
    });
  }
};
const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, manager_id, company_id } = req.body;

    // ✅ validation
    if (!name) {
      return res.status(400).json({ error: "Department name is required" });
    }
    if (!company_id) {
      return res.status(400).json({ error: "Company Id  is required" });
    }

    // ✅ check exists
    const [existing] = await db.query(
      "SELECT id FROM departments WHERE id = ?",
      [id],
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: "Department not found" });
    }

    // ✅ update
    await db.query(
      `UPDATE departments 
       SET name = ?, description = ?, manager_id = ?
       WHERE id = ?`,
      [name, description || null, manager_id || null, id, company_id || null],
    );

    res.json({ message: "Department updated successfully" });
  } catch (err) {
    console.error("Update department error:", err);
    res.status(500).json({
      error: "Failed to update department",
      details: err.message,
    });
  }
};
const deleteDepartment = async (req, res) => {
  try {
    const { id, name } = req.params;

    // ✅ check exists
    const [existing] = await db.query(
      "SELECT id FROM departments WHERE id = ?",
      [id],
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: "Department not found" });
    }

    // ⚠️ optional: check if used in staff table
    const [used] = await db.query(
      "SELECT id FROM staff WHERE department = ? LIMIT 1",
      [name],
    );

    if (used.length > 0) {
      return res.status(400).json({
        error: "Cannot delete department. It is assigned to staff.",
      });
    }

    // ✅ delete
    await db.query("DELETE FROM departments WHERE id = ?", [id]);

    res.json({ message: "Department deleted successfully" });
  } catch (err) {
    console.error("Delete department error:", err);
    res.status(500).json({
      error: "Failed to delete department",
      details: err.message,
    });
  }
};

const getPositions = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT DISTINCT position FROM staff WHERE status = "active" ORDER BY position',
    );

    res.json(rows.map((r) => r.position));
  } catch (err) {
    console.error("Get positions error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch positions", details: err.message });
  }
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  delete: deleteStaff,
  search,
  getByDepartment,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getPositions,
};
