
const db = require("../util/db");
const cloudinary = require("../../cloudinary");
const fs = require("fs");
const createCompany = async (req, res) => {
  let image = null;
  try {
    const {
      company_name,
      company_address,
      company_location,
      company_phone,
      company_email,
      company_description,
      staff_id,
    } = req.body;
    // handle image upload
    if (req.file) {
      const fileBuffer = fs.readFileSync(req.file.path);
      const base64 = fileBuffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;
      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "company",
        transformation: [
          { width: 800, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      });
      image = uploadResult.secure_url;
    }
    const [result] = await db.query(
      `INSERT INTO company (
        company_name,
        company_image,
        company_address,
        company_location,
        company_phone,
        company_email,
        company_description,
        staff_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        company_name,
        image,
        company_address,
        company_location,
        company_phone,
        company_email,
        company_description,
        staff_id,
      ]
    );

    res.status(201).json({
      message: "Company created successfully",
      id: result.insertId,
      company_name,
      image
    });
  } catch (err) {
    res.status(500).json({
      error: "Failed to create company",
      details: err.message,
    });
  }
};
const getCompanies = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT * FROM company  ORDER BY id DESC`
    );

    res.json({
      message: "Success",
      data: rows,
    });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch companies",
      details: err.message,
    });
  }
};
const getCompanyById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT * FROM company WHERE id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Company not found" });
    }

    res.json({
      message: "Success",
      data: rows[0],
    });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch company",
      details: err.message,
    });
  }
};
const getCompanyByStaff = async (req, res) => {
  try {
    const { staff_id } = req.params;

    const [rows] = await db.query(
      `SELECT * FROM company WHERE staff_id = ?`,
      [staff_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Company not found" });
    }

    res.json({
      message: "Success",
      data: rows,
    });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch company",
      details: err.message,
    });
  }
};

module.exports = {
  createCompany,
  getCompanies,
  getCompanyById,
  getCompanyByStaff
};
