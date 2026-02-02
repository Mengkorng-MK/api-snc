// // controllers/customer.controller.js
const db = require("../util/db");

// /* CREATE */
// exports.create = async (req, res) => {
//   const { name, description } = req.body;

//   if (!name) {
//     return res.status(400).json({
//       error: true,
//       message: "Customer name is required",
//     });
//   }

//   const sql = `
//     INSERT INTO customers (name, description)
//     VALUES (?, ?)
//   `;

//   const [result] = await db.execute(sql, [name, description]);

//   res.json({
//     success: true,
//     customer_id: result.insertId,
//   });
// };

// /* READ ALL */
// exports.findAll = async (req, res) => {
//   const [rows] = await db.execute(
//     "SELECT * FROM customers ORDER BY customer_id DESC",
//   );
//   res.json(rows);
// };

// /* READ ONE */
// exports.findOne = async (req, res) => {
//   const { id } = req.params;

//   const [rows] = await db.execute(
//     "SELECT * FROM customers WHERE customer_id = ?",
//     [id],
//   );

//   if (rows.length === 0) {
//     return res.status(404).json({ message: "Customer not found" });
//   }

//   res.json(rows[0]);
// };

// /* UPDATE */
// exports.update = async (req, res) => {
//   const { id } = req.params;
//   const { name, description } = req.body;

//   const sql = `
//     UPDATE customers
//     SET name = ?, description = ?
//     WHERE customer_id = ?
//   `;

//   await db.execute(sql, [name, description, id]);

//   res.json({ success: true });
// };

// /* DELETE */
// exports.remove = async (req, res) => {
//   const { id } = req.params;

//   await db.execute("DELETE FROM customers WHERE customer_id = ?", [id]);

//   res.json({ success: true });
// };

// Helper: generate code
const genCode = () => "CUS" + Math.floor(10000 + Math.random() * 90000);

// 1. Create Customer
exports.createCustomer = async (req, res) => {
  try {
    const { full_name, phone, email, address, gender, birthday } = req.body;

    const [exist] = await db.query(
      "SELECT customer_id FROM customers WHERE phone=?",
      [phone],
    );
    if (exist.length)
      return res.status(400).json({ message: "Phone already exists" });

    const [result] = await db.query(
      `INSERT INTO customers 
      (customer_code, full_name, phone, email, address, gender, birthday)
      VALUES (?,?,?,?,?,?,?)`,
      [genCode(), full_name, phone, email, address, gender, birthday],
    );

    await db.query("INSERT INTO customer_loyalty (customer_id) VALUES (?)", [
      result.insertId,
    ]);

    res.json({ message: "Customer created", id: result.insertId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

// 2. Get All Customers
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

// 3. Get Customer Detail (Profile + History + Debt)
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

// 4. Update Customer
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

// 5. Delete Customer
exports.deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM customers WHERE customer_id=?", [id]);
    res.json({ message: "Deleted" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

// 6. Analytics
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
