const db = require("../util/db");
const cloudinary = require("../../cloudinary");
const fs = require("fs");
const genCode = () => "CUS" + Math.floor(10000 + Math.random() * 90000);

exports.createCustomer = async (req, res) => {
  let image = null;
  try {
    const { full_name, phone, email, address, gender, birthday } = req.body;

    const [exist] = await db.query(
      "SELECT customer_id FROM customers WHERE phone=?",
      [phone],
    );
    if (exist.length)
      return res.status(400).json({ message: "Phone already exists" });
    // ✅ Upload image to Cloudinary
    if (req.file) {
      const fileBuffer = fs.readFileSync(req.file.path);
      const base64 = fileBuffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "customers",
        transformation: [
          { width: 800, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      });

      image = uploadResult.secure_url;
    }
    const [result] = await db.query(
      `INSERT INTO customers 
      (customer_code, full_name, phone, email, address, gender, birthday,image2)
      VALUES (?,?,?,?,?,?,?,?)`,
      [genCode(), full_name, phone, email, address, gender, birthday, image],
    );

    await db.query("INSERT INTO customer_loyalty (customer_id) VALUES (?)", [
      result.insertId,
    ]);

    res.json({ message: "Customer created", id: result.insertId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

exports.getCustomers = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT c.*, l.points, l.level, l.total_spent
      FROM customers c
      LEFT JOIN customer_loyalty l
      ON c.customer_id = l.customer_id
      ORDER BY c.customer_id DESC
    `);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

exports.getCustomerDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const [[customer]] = await db.query(
      `
      SELECT c.*, l.points, l.level, l.total_spent
      FROM customers c
      LEFT JOIN customer_loyalty l
      ON c.customer_id = l.customer_id
      WHERE c.customer_id = ?
    `,
      [id],
    );

    const [history] = await db.query(
      `
      SELECT i.id invoice_id, i.date_invoice,
             i.totalpayment, i.deposit, i.lack_of_money
      FROM orders o
      JOIN invoice i ON o.order_id = i.order_id
      WHERE o.customer_id = ?
      ORDER BY i.id DESC
    `,
      [id],
    );

    const [[debt]] = await db.query(
      `
      SELECT SUM(i.lack_of_money) AS total_debt
      FROM orders o
      JOIN invoice i ON o.order_id = i.order_id
      WHERE o.customer_id = ?
    `,
      [id],
    );

    res.json({ customer, history, debt });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

exports.updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, email, address, gender, birthday } = req.body;

    await db.query(
      `UPDATE customers
       SET full_name=?, email=?, address=?, gender=?, birthday=?
       WHERE customer_id=?`,
      [full_name, email, address, gender, birthday, id],
    );

    res.json({ message: "Updated" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

exports.deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM customers WHERE customer_id=?", [id]);
    res.json({ message: "Deleted" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

exports.customerAnalytics = async (req, res) => {
  try {
    const [top] = await db.query(`
      SELECT c.full_name, SUM(i.totalpayment) total_spent
      FROM customers c
      JOIN orders o ON c.customer_id = o.customer_id
      JOIN invoice i ON o.order_id = i.order_id
      GROUP BY c.customer_id
      ORDER BY total_spent DESC
      LIMIT 10
    `);

    const [inactive] = await db.query(`
      SELECT c.full_name, MAX(i.date_invoice) last_buy
      FROM customers c
      JOIN orders o ON c.customer_id = o.customer_id
      JOIN invoice i ON o.order_id = i.order_id
      GROUP BY c.customer_id
      HAVING last_buy < DATE_SUB(NOW(), INTERVAL 3 MONTH)
    `);

    res.json({ top, inactive });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
