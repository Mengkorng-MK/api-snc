// controllers/customer.controller.js
const db = require("../util/db");

/* CREATE */
exports.create = async (req, res) => {
  const { name, description } = req.body;

  if (!name) {
    return res.status(400).json({
      error: true,
      message: "Customer name is required",
    });
  }

  const sql = `
    INSERT INTO customers (name, description)
    VALUES (?, ?)
  `;

  const [result] = await db.execute(sql, [name, description]);

  res.json({
    success: true,
    customer_id: result.insertId,
  });
};

/* READ ALL */
exports.findAll = async (req, res) => {
  const [rows] = await db.execute(
    "SELECT * FROM customers ORDER BY customer_id DESC",
  );
  res.json(rows);
};

/* READ ONE */
exports.findOne = async (req, res) => {
  const { id } = req.params;

  const [rows] = await db.execute(
    "SELECT * FROM customers WHERE customer_id = ?",
    [id],
  );

  if (rows.length === 0) {
    return res.status(404).json({ message: "Customer not found" });
  }

  res.json(rows[0]);
};

/* UPDATE */
exports.update = async (req, res) => {
  const { id } = req.params;
  const { name, description } = req.body;

  const sql = `
    UPDATE customers
    SET name = ?, description = ?
    WHERE customer_id = ?
  `;

  await db.execute(sql, [name, description, id]);

  res.json({ success: true });
};

/* DELETE */
exports.remove = async (req, res) => {
  const { id } = req.params;

  await db.execute("DELETE FROM customers WHERE customer_id = ?", [id]);

  res.json({ success: true });
};
