const db = require("../util/db");
// const createOrder = async (req, res) => {
//   const { order, products, invoice } = req.body;

//   if (!order || !products || !invoice) {
//     return res
//       .status(400)
//       .json({ message: "Order, products, and invoice data are required." });
//   }

//   const connection = await db.getConnection();

//   try {
//     // Begin transaction
//     await connection.beginTransaction();

//     // Insert into `orders` table
//     const [orderResult] = await connection.query(
//       "INSERT INTO orders (customer_name, phone, address, created_at) VALUES (?, ?, ?, NOW())",
//       [order.customer_name, order.phone, order.address]
//     );
//     const orderId = orderResult.insertId;

//     // Insert into `order_details` table
//     const orderDetailsPromises = products.map((product) =>
//       connection.query(
//         "INSERT INTO order_details (order_id, product_id, qty, weight, price, total_price, totalPrice_of_product, weightDiamond, qtyDiamond, sizeDiamond, typeDiamond, unit_priceDiamond, totalPriceDiamond) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
//         [
//           orderId,
//           product.product_id,
//           product.qty,
//           product.weight,
//           product.price,
//           product.total_price,
//           product.totalPrice_of_product,
//           product.weightDiamond || null, // Set to NULL if not available
//           product.qtyDiamond || null,
//           product.sizeDiamond || null,
//           product.typeDiamond || null,
//           product.unit_priceDiamond || null,
//           product.totalPriceDiamond || null,
//         ]
//       )
//     );

//     await Promise.all(orderDetailsPromises);

//     // Insert into `invoice` table
//     await connection.query(
//       "INSERT INTO invoice (order_id, deposit, lack_of_money, date_invoice, discount, discount_money, totalpayment) VALUES (?, ?, ?, ?, ?, ?, ?)",
//       [
//         orderId,
//         invoice.deposit,
//         invoice.lack_of_money,
//         invoice.date_invoice,
//         invoice.discount,
//         invoice.discount_money,
//         invoice.totalpayment,
//       ]
//     );

//     // Commit transaction
//     await connection.commit();
//     res.status(201).json({ message: "Order created successfully!", orderId });
//   } catch (error) {
//     // Rollback transaction in case of error
//     await connection.rollback();
//     console.error(error);
//     res
//       .status(500)
//       .json({ message: "An error occurred while creating the order." });
//   } finally {
//     connection.release();
//   }
// };
const createOrder = async (req, res) => {
  const { order, products, invoice } = req.body;

  if (!order || !products || !invoice) {
    return res
      .status(400)
      .json({ message: "Order, products, and invoice data are required." });
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // Insert order
    const [orderResult] = await connection.query(
      "INSERT INTO orders (customer_name, phone, address, created_at) VALUES (?, ?, ?, NOW())",
      [order.customer_name, order.phone, order.address]
    );
    const orderId = orderResult.insertId;

    // Loop and insert products
    for (const product of products) {
      const [detailResult] = await connection.query(
        `INSERT INTO order_details (
          order_id, product_id, qty, weight, price, total_price,
          totalPrice_of_product, weightDiamond, qtyDiamond,total_order_price_of_product,
          sizeDiamond, typeDiamond, unit_priceDiamond, totalPriceDiamond
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?)`,
        [
          orderId,
          product.product_id,
          product.qty,
          product.weight,
          product.price,
          product.total_price,
          product.totalPrice_of_product,
          product.weightDiamond || null,
          product.qtyDiamond || null,
          product.total_order_price_of_product || null,
          product.sizeDiamond || null,
          product.typeDiamond || null,
          product.unit_priceDiamond || null,
          product.totalPriceDiamond || null,
        ]
      );

      const orderDetailId = detailResult.insertId;

      // If diamonds exist, insert them too
      if (Array.isArray(product.diamonds)) {
        for (const diamond of product.diamonds) {
          await connection.query(
            `INSERT INTO order_diamonds (
              order_detail_id, weightDiamond, sizeDiamond, qtyDiamond,
              unit_priceDiamond, total_price_of_Diamond,typeDiamond, totalPriceDiamond, discountType, discountValue
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?,?)`,
            [
              orderDetailId,
              diamond.weightDiamond || null,
              diamond.sizeDiamond || null,
              diamond.qtyDiamond || null,
              diamond.unit_priceDiamond || null,
              diamond.total_price_of_Diamond || null,
              diamond.typeDiamond || null,
              diamond.totalPriceDiamond || null,
              diamond.discountType || null,
              diamond.discountValue || null,
            ]
          );
        }
      }
    }

    // Insert invoice
    await connection.query(
      `INSERT INTO invoice (
        order_id, deposit, lack_of_money, date_invoice,
        discount, discount_money, totalpayment,fees,feesDiscountType,feesDiscountValue,totalFeesPriceDiscount
      ) VALUES (?, ?, ?, ?, ?, ?, ?,?,?,?,?)`,
      [
        orderId,
        invoice.deposit,
        invoice.lack_of_money,
        invoice.date_invoice,
        invoice.discount,
        invoice.discount_money,
        invoice.totalpayment,
        invoice.fees,
        invoice.feesDiscountType,
        invoice.feesDiscountValue,
        invoice.totalFeesPriceDiscount,
      ]
    );

    await connection.commit();
    res.status(201).json({ message: "Order created successfully!", orderId });
  } catch (error) {
    await connection.rollback();
    console.error("Error creating order:", error);
    res
      .status(500)
      .json({ message: "An error occurred while creating the order." });
  } finally {
    connection.release();
  }
};

const create = async (req, res) => {
  const {
    product_id,
    product_name,
    // qty,
    weight,
    // fees,
    details,
    // category_id,
    // diamod_id,
  } = req.body;
  const image = req.file ? req.file.path : null;

  if (!product_name) {
    return res.status(400).json({
      Error: true,
      message: "សូមបញ្ជូលឈ្មោះផលិតផល!",
    });
  } else if (!weight) {
    return res.status(400).json({
      Error: true,
      message: "សូមបញ្ជូលទម្ងន់ផលិតផល!",
    });
  }

  const checkProductSql =
    "SELECT * FROM products WHERE product_id = ? AND is_deleted = FALSE";
  const insertProductSql = `
  INSERT INTO products
  (product_id, product_name, weight, image, details, is_deleted)
  VALUES ( ?, ?, ?, ?, ?, ?)
`;

  const params = [
    product_id,
    product_name,
    weight,
    image,
    details,
    0, // is_deleted
  ];

  let connection;
  try {
    connection = await db.getConnection();

    if (product_id && product_id.trim() !== "") {
      const [rows] = await connection.query(checkProductSql, [product_id]);

      if (rows.length > 0) {
        return res.status(201).json({
          status: "success",
          Error: true,
          message: `ផលិតផលដែលមានលេខកូដ ${product_id} នេះមានរួចហើយ.`,
        });
      }
    }

    const [result] = await connection.query(insertProductSql, params);
    res.status(201).json({
      status: "success",
      message: "Data inserted successfully.",
      data: {
        id: result.insertId,
        product_id,
        product_name,
        weight,
        image,
        details,

      },
    });
  } catch (error) {
    console.error("Error in create function:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};
////////////////Inset Data to Table Diamonds
const createDiamond = async (req, res) => {
  const { weight, qty, size, type, unit_price, product_id } = req.body;

  if (!weight || !qty || !size || !type || !unit_price || !product_id) {
    return res.status(400).json({ message: "All fields are required." });
  }

  const connection = await db.getConnection();

  try {
    // Insert new diamond
    const [result] = await connection.query(
      "INSERT INTO diamonds (weight, qty, size, type, unit_price, product_id) VALUES (?, ?, ?, ?, ?, ?)",
      [weight, qty, size, type, unit_price, product_id]
    );

    const insertedId = result.insertId; // Get the last inserted ID

    // Fetch the newly inserted diamond
    const [newDiamond] = await connection.query(
      "SELECT * FROM diamonds WHERE id = ?",
      [insertedId]
    );

    res.status(201).json({
      message: "Diamond added successfully!",
      diamond: newDiamond[0], // Return only the newly inserted diamond
    });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "An error occurred while adding the diamond." });
  } finally {
    connection.release();
  }
};

const cutStockProduct = async (req, res) => {
  const { product_id, qty } = req.body;
  const sqlCheckProduct =
    "SELECT qty FROM products WHERE id = ? AND is_deleted = FALSE";
  const sqlUpdateStock =
    "UPDATE products SET qty = qty - ? WHERE id = ? AND is_deleted = FALSE";

  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(sqlCheckProduct, [product_id]);

    if (rows.length === 0) {
      return res.status(404).json({
        Error: true,
        message: "Product not found or has been deleted.",
      });
    }

    const currentQty = rows[0].qty;

    if (currentQty < qty) {
      return res.status(400).json({
        Error: true,
        message: `ផលិតផលដែលមានលេខកូដ ${product_id} ក្នុងស្តុកមាន ${currentQty} មិនអាចទិញលើសបានទេ`,
      });
    }

    await connection.query(sqlUpdateStock, [qty, product_id]);
    res.status(200).json({
      message: "Stock updated successfully.",
      product_id,
      qty_reduced: qty,
    });
  } catch (error) {
    console.error("Error in cutStockProduct function:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};

const getall = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 8; // Default to 8 items per page
  const offset = (page - 1) * limit;

  const { product_name, product_id, max_price, min_price } = req.query;

  const deleteInvalidProductsSql =
    "UPDATE products SET is_deleted = TRUE WHERE qty <= 0";
  const baseSelectProductsSql =
    "SELECT * FROM products WHERE is_deleted = FALSE";
  const countProductsSql =
    "SELECT COUNT(*) AS total FROM products WHERE is_deleted = FALSE";
  const insertAlertSql =
    "INSERT INTO alerts (product_id, message) VALUES (?, ?)";

  let connection;

  try {
    connection = await db.getConnection(); // Get connection from the pool

    // 1. Update invalid products
    await connection.query(deleteInvalidProductsSql);

    // 2. Build dynamic WHERE conditions
    const conditions = [];
    const params = [];

    if (product_name) {
      conditions.push("product_name LIKE ?");
      params.push(`%${product_name}%`);
    }

    if (product_id) {
      conditions.push("product_id = ?");
      params.push(product_id);
    }

    if (max_price) {
      conditions.push("price <= ?");
      params.push(max_price);
    }

    if (min_price) {
      conditions.push("price >= ?");
      params.push(min_price);
    }

    // Add conditions to the base SQL query
    let selectProductsSql = baseSelectProductsSql;
    let countProductsWithConditionsSql = countProductsSql;

    if (conditions.length > 0) {
      const whereClause = conditions.join(" AND ");
      selectProductsSql += ` AND ${whereClause}`;
      countProductsWithConditionsSql += ` AND ${whereClause}`;
    }

    // Add pagination to the query for product selection
    selectProductsSql += " ORDER BY id DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    // 3. Fetch products with pagination
    const [rows] = await connection.query(selectProductsSql, params);

    // 4. Generate and insert alert messages for low-stock products

    // 5. Fetch total count of valid products with conditions (no pagination)
    const [[countResult]] = await connection.query(
      countProductsWithConditionsSql,
      params.slice(0, -2) // Exclude limit and offset for the count query
    );
    const totalItems = countResult.total;
    const totalPages = Math.ceil(totalItems / limit);

    // Respond with data, pagination info, and alert info
    res.json({
      data: rows,
      pagination: {
        currentPage: page,
        totalPages: totalPages,
        totalItems: totalItems,
        itemsPerPage: limit,
      },
    });
  } catch (error) {
    console.error("Error in getall:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) {
      connection.release(); // Release the connection back to the pool
    }
  }
};

const getallPublic = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const offset = (page - 1) * limit;

  const { product_name, product_id, max_price, min_price } = req.query;

  // Queries
  const deleteInvalidProductsSql =
    "UPDATE products SET is_deleted = TRUE WHERE qty <= 0";
  const baseSelectProductsSql =
    "SELECT * FROM products WHERE is_deleted = FALSE";
  const countProductsSql =
    "SELECT COUNT(*) AS total FROM products WHERE is_deleted = FALSE";
  const insertAlertSql =
    "INSERT INTO alerts (product_id, message) SELECT ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM alerts WHERE product_id = ? AND message = ?)";

  let connection;

  try {
    connection = await db.getConnection();

    // 1. Cleanup (should ideally move to cron job, but keeping for now)
    await connection.query(deleteInvalidProductsSql);

    // 2. Build conditions
    const conditions = [];
    const params = [];

    if (product_name) {
      conditions.push("product_name LIKE ?");
      params.push(`%${product_name}%`);
    }
    if (product_id) {
      conditions.push("product_id = ?");
      params.push(product_id);
    }
    if (max_price) {
      conditions.push("price <= ?");
      params.push(max_price);
    }
    if (min_price) {
      conditions.push("price >= ?");
      params.push(min_price);
    }

    let whereClause = "";
    if (conditions.length > 0) {
      whereClause = ` AND ${conditions.join(" AND ")}`;
    }

    // 3. Fetch products
    const selectSql = `${baseSelectProductsSql} ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`;
    const countSql = `${countProductsSql} ${whereClause}`;

    const [rows] = await connection.query(selectSql, [...params, limit, offset]);
    const [[countResult]] = await connection.query(countSql, params);

    // 4. Low stock alerts
    const alertMessages = [];
    for (const product of rows) {
      if (product.qty <= 5) {
        const alertMessage = `Product ID ${product.product_id} has low stock (qty <= 5).`;
        alertMessages.push({
          product_id: product.product_id,
          message: alertMessage,
        });

        await connection.query(insertAlertSql, [
          product.product_id,
          alertMessage,
          product.product_id,
          alertMessage,
        ]);
      }
    }

    // 5. Respond
    res.json({
      data: rows,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(countResult.total / limit),
        totalItems: countResult.total,
        itemsPerPage: limit,
      },
      alert: alertMessages.length ? alertMessages : null,
      totalAlerts: alertMessages.length,
    });
  } catch (error) {
    console.error("Error in getallPublic:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};


const getOne = async (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({
      Error: true,
      message: "Product ID is required.",
    });
  }

  const sql = "SELECT * FROM products WHERE id = ? AND is_deleted = FALSE";

  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(sql, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        Error: true,
        message: `Product with ID ${id} not found or has been deleted.`,
      });
    }

    res.json({
      data: rows[0],
      message: "Product retrieved successfully.",
    });
  } catch (error) {
    console.error("Error in getOne function:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};

// Update an existing product by ID
const update = async (req, res) => {
  const { id } = req.params;
  const { product_id, product_name, weight, details } = req.body;
  const image = req.file ? req.file.path : null;

  if (!product_name && !weight) {
    return res.status(400).json({
      Error: true,
      message: "At least one field is required to update.",
    });
  }

  const updates = [];
  const params = [];

  // Helper: is valid input for numbers
  const isValidNumber = (val) =>
    val !== undefined && val !== null && val !== "" && !isNaN(val);

  if (
    product_name !== undefined &&
    product_name !== null &&
    product_name !== ""
  ) {
    updates.push("product_name = ?");
    params.push(product_name);
  }



  if (product_id !== undefined && product_id !== null && product_id !== "") {
    updates.push("product_id = ?");
    params.push(product_id);
  }

  if (isValidNumber(weight)) {
    updates.push("weight = ?");
    params.push(Number(weight));
  }



  if (image) {
    updates.push("image = ?");
    params.push(image);
  }

  if (details !== undefined && details !== null) {
    updates.push("details = ?");
    params.push(details);
  }
  updates.push("is_deleted = ?");
  params.push(0);

  const sql = `UPDATE products SET ${updates.join(
    ", "
  )} WHERE id = ? AND is_deleted = FALSE`;
  params.push(id);

  let connection;
  try {
    connection = await db.getConnection();
    const [result] = await connection.query(sql, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: `Product with ID ${id} not found or has been deleted.`,
      });
    }

    res.status(200).json({
      message: "Product updated successfully.",
      data: { id, product_name, weight, image, details },
    });
  } catch (error) {
    console.error("Error in update function:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

const remove = async (req, res) => {
  const sql = "UPDATE products SET is_deleted = TRUE WHERE id = ?";
  const { id } = req.params;

  let connection;
  try {
    connection = await db.getConnection();
    const [result] = await connection.query(sql, [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: "Product not found or already deleted.",
      });
    }

    res.json({
      message: "Product marked as deleted successfully.",
      product_id: id,
    });
  } catch (error) {
    console.error("Error in remove function:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

const search = async (req, res) => {
  const { name, minPrice, maxPrice } = req.query;

  try {
    // Get a connection from the pool
    const connection = await new Promise((resolve, reject) => {
      db.getConnection((err, conn) => {
        if (err) reject(err);
        resolve(conn);
      });
    });

    let sql = "SELECT * FROM products WHERE is_deleted = FALSE"; // Exclude deleted products
    const params = [];

    if (name) {
      sql += " AND product_name LIKE ?";
      params.push(`%${name}%`);
    }
    if (minPrice) {
      sql += " AND price >= ?";
      params.push(parseFloat(minPrice));
    }
    if (maxPrice) {
      sql += " AND price <= ?";
      params.push(parseFloat(maxPrice));
    }

    // Add LIMIT to avoid returning too many records
    sql += " LIMIT 50"; // Limit to 50 products

    // Query the database using async/await with the connection
    const rows = await new Promise((resolve, reject) => {
      connection.query(sql, params, (err, rows) => {
        // Release the connection back to the pool after the query
        connection.release();
        if (err) reject(err);
        resolve(rows);
      });
    });

    // Return the result to the client
    res.json({
      data: rows,
      message: rows.length
        ? "Products retrieved successfully."
        : "No products found matching the criteria.",
    });
  } catch (err) {
    // Handle any errors
    res.status(500).json({
      Error: true,
      message: err.message || "An error occurred while processing the request.",
    });
  }
};

module.exports = {
  create,
  getall,
  update,
  remove,
  search,
  getOne,
  cutStockProduct,
  getallPublic,
  createDiamond,
  createOrder,
};
