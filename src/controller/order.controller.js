const db = require("../util/db");

const create = async (req, res) => {
  const { order, products, invoice } = req.body;

  if (!/^[0-9]{1,9}$/.test(order.phone)) {
    return res.status(400).json({ error: "លេខទូរស័ព្ទត្រូវតែមាន 1-9 ខ្ទង់" });
  }

  let connection;

  try {
    // Get a connection from the pool
    connection = await db.getConnection();

    // Start transaction
    await connection.beginTransaction();

    // Insert into orders table
    const [orderResult] = await connection.query(
      `INSERT INTO orders (customer_name, phone, address) VALUES (?, ?, ?)`,
      [order.customer_name, order.phone, order.address]
    );
    const orderId = orderResult.insertId;

    // Insert products into order_details table
    const productValues = products.map((product) => [
      orderId,
      product.product_id,
      product.qty,
      product.weight || 0,
      product.price || 0,
      product.total_price || 0,
      product.totalPrice_of_product || 0,
    ]);
    await connection.query(
      `INSERT INTO order_details (order_id, product_id, qty, weight, price, total_price, totalPrice_of_product) VALUES ?`,
      [productValues]
    );

    // Insert into invoice table
    await connection.query(
      `INSERT INTO invoice (order_id, deposit, lack_of_money, date_invoice, discount, discount_money, totalpayment) 
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        invoice.deposit || null,
        invoice.lack_of_money || null,
        invoice.date_invoice || null,
        invoice.discount || null,
        invoice.discount_money || null,
        invoice.totalpayment || null,
      ]
    );

    // Commit transaction
    await connection.commit();
    res.json({ message: "Order created successfully", orderId });
  } catch (err) {
    console.error("Error during transaction:", err);

    if (connection) {
      await connection.rollback(); // Rollback on error
    }

    res
      .status(500)
      .json({ error: "Failed to create order", details: err.message });
  } finally {
    if (connection) {
      connection.release(); // Always release connection
    }
  }
};
module.exports = { create };
