const db = require("../util/db");
const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");

const sharp = require("sharp");

// const createOrder = async (req, res) => {
//   const { order, products, invoice } = req.body;

//   if (!order || !products || !invoice) {
//     return res.status(400).json({
//       message: "Order, products, and invoice data are required.",
//     });
//   }

//   const connection = await db.getConnection();

//   try {
//     await connection.beginTransaction();

//     // 1️⃣ Insert order
//     const [orderResult] = await connection.query(
//       "INSERT INTO orders (customer_name, phone, address, created_at) VALUES (?, ?, ?, NOW())",
//       [order.customer_name, order.phone, order.address]
//     );

//     const orderId = orderResult.insertId;

//     // 2️⃣ Insert products
//     for (const product of products) {
//       const [detailResult] = await connection.query(
//         `INSERT INTO order_details (
//           order_id, product_id, qty, weight, price, total_price,
//           totalPrice_of_product, weightDiamond, qtyDiamond,
//           total_order_price_of_product, sizeDiamond, typeDiamond,
//           unit_priceDiamond, totalPriceDiamond
//         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//         [
//           orderId,
//           product.product_id,
//           product.qty,
//           product.weight,
//           product.price,
//           product.total_price,
//           product.totalPrice_of_product,
//           product.weightDiamond || null,
//           product.qtyDiamond || null,
//           product.total_order_price_of_product || null,
//           product.sizeDiamond || null,
//           product.typeDiamond || null,
//           product.unit_priceDiamond || null,
//           product.totalPriceDiamond || null,
//         ]
//       );

//       const orderDetailId = detailResult.insertId;

//       if (Array.isArray(product.diamonds)) {
//         for (const diamond of product.diamonds) {
//           await connection.query(
//             `INSERT INTO order_diamonds (
//               order_detail_id, weightDiamond, sizeDiamond, qtyDiamond,
//               unit_priceDiamond, total_price_of_Diamond,
//               typeDiamond, totalPriceDiamond,
//               discountType, discountValue
//             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//             [
//               orderDetailId,
//               diamond.weightDiamond || null,
//               diamond.sizeDiamond || null,
//               diamond.qtyDiamond || null,
//               diamond.unit_priceDiamond || null,
//               diamond.total_price_of_Diamond || null,
//               diamond.typeDiamond || null,
//               diamond.totalPriceDiamond || null,
//               diamond.discountType || null,
//               diamond.discountValue || null,
//             ]
//           );
//         }
//       }
//     }

//     // 3️⃣ Insert invoice
//     await connection.query(
//       `INSERT INTO invoice (
//         order_id, deposit, lack_of_money, date_invoice,
//         discount, discount_money, totalpayment,
//         fees, feesDiscountType, feesDiscountValue, totalFeesPriceDiscount
//       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//       [
//         orderId,
//         invoice.deposit,
//         invoice.lack_of_money,
//         invoice.date_invoice,
//         invoice.discount,
//         invoice.discount_money,
//         invoice.totalpayment,
//         invoice.fees,
//         invoice.feesDiscountType,
//         invoice.feesDiscountValue,
//         invoice.totalFeesPriceDiscount,
//       ]
//     );

//     // ✅ Commit database first
//     await connection.commit();

//     // 🔥 4️⃣ Generate dynamic KHQR
//     const amount = parseFloat(invoice.totalpayment);
//     if (isNaN(amount) || amount <= 0) {
//       throw new Error("Invalid payment amount");
//     }

//     // Expiration timestamp: now + 30 minutes in seconds
//     // const expirationTimestamp = Math.floor(Date.now() / 1000) + 30 * 60;
//     // const expirationTimestamp = (Math.floor(Date.now() / 1000) + 30 * 60).toString();
//     const expiryTimestamp = Math.floor(Date.now() / 1000) + 30 * 60;

//     // KHQR optional data
//     const optionalData = {
//       currency: khqrData.currency.usd,
//       amount: amount,
//       billNumber: `ORDER-${orderId}`,
//       mobileNumber: order.phone || "",
//       storeLabel: "POS",
//       terminalLabel: "POS01",
//       purposeOfTransaction: "Order Payment",
//       languagePreference: "en",
//       merchantAlternateLanguagePreference: "km",
//       merchantNameAlternateLanguage: "ហាងលក់",
//       expiryTimestamp, // ✅ must be string, 10 digits
//     };

//     // Create IndividualInfo
//     const individualInfo = new IndividualInfo(
//       process.env.BAKONG_ACCOUNT_ID,
//       process.env.BAKONG_MERCHANT_NAME,
//       process.env.BAKONG_MERCHANT_CITY,
//       optionalData
//     );

//     // Generate KHQR
//     const khqrInstance = new BakongKHQR();
//     const response = khqrInstance.generateIndividual(individualInfo);

//     if (response.status.code !== 0 || !response.data?.qr) {
//       throw new Error(`KHQR generation failed: ${response.status.message}`);
//     }

//     const khqrString = response.data.qr;
//     const md5Hash = response.data.md5;

//     // Convert KHQR string to QR image (base64)
//     const qrImage = await QRCode.toDataURL(khqrString);

//     // 5️⃣ Return response to frontend
//     res.status(201).json({
//       message: "Order created successfully!",
//       orderId,
//       khqr: {
//         khqrString,
//         qrImage,
//         md5: md5Hash,
//         amount: amount.toFixed(2),
//         currency: process.env.BAKONG_CURRENCY || "USD",
//         expiresAt: new Date(expirationTimestamp * 1000).toISOString(),

//       },
//     });
//   } catch (error) {
//     await connection.rollback();
//     console.error("Error creating order:", error);

//     res.status(500).json({
//       message: "An error occurred while creating the order.",
//       error: error.message,
//     });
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
      [order.customer_name, order.phone, order.address],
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
        ],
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
            ],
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
      ],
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
  const { product_id, product_name, weight, details, category_id } = req.body;
  // const image = req.file ? `/uploads/products/${req.file.filename}` : null;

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
  (product_id, product_name, weight, image, details,category_id, is_deleted)
  VALUES ( ?, ?, ?, ?, ?, ?, ?)
`;
  let connection;
  let image = null;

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
    // 2️⃣ Process & compress image
    if (req.file) {
      const uploadDir = path.join(__dirname, "../../uploads/products");
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const filename =
        Date.now() + "-" + Math.round(Math.random() * 1e9) + ".jpg";
      const outputPath = path.join(uploadDir, filename);

      await sharp(req.file.buffer)
        .resize({ width: 800 }) // resize
        .jpeg({ quality: 70 }) // compress
        .toFile(outputPath);

      image = `/uploads/products/${filename}`;
    }
    const params = [
      product_id,
      product_name,
      weight,
      image,
      details,
      category_id,
      0, // is_deleted
    ];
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
        category_id,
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
      [weight, qty, size, type, unit_price, product_id],
    );

    const insertedId = result.insertId; // Get the last inserted ID

    // Fetch the newly inserted diamond
    const [newDiamond] = await connection.query(
      "SELECT * FROM diamonds WHERE id = ?",
      [insertedId],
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
  const limit = parseInt(req.query.limit) || 30;
  const offset = (page - 1) * limit;

  const { product_name, product_id, category_id } = req.query;

  const deleteInvalidProductsSql =
    "UPDATE products SET is_deleted = TRUE WHERE qty <= 0";

  // const baseSelectProductsSql =
  //   "SELECT * FROM products WHERE is_deleted = FALSE";
  const baseSelectProductsSql = `
  SELECT 
    p.*,
    c.name as category_name
  FROM products p
  LEFT JOIN categories c ON p.category_id = c.id
  WHERE p.is_deleted = FALSE
`;

  const countProductsSql =
    "SELECT COUNT(*) AS total FROM products WHERE is_deleted = FALSE";

  let connection;

  try {
    connection = await db.getConnection();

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

    if (category_id) {
      conditions.push("category_id = ?");
      params.push(category_id);
    }

    let selectProductsSql = baseSelectProductsSql;
    let countProductsWithConditionsSql = countProductsSql;

    if (conditions.length > 0) {
      const whereClause = conditions.join(" AND ");
      selectProductsSql += ` AND ${whereClause}`;
      countProductsWithConditionsSql += ` AND ${whereClause}`;
    }

    // Pagination
    selectProductsSql += " ORDER BY id DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    // 3. Fetch products
    const [products] = await connection.query(selectProductsSql, params);

    // 4. Fetch images for these products
    const productIds = products.map((p) => p.product_id);

    let imagesMap = [];
    if (productIds.length > 0) {
      const placeholders = productIds.map(() => "?").join(","); // ?,?,?
      const [imagesRows] = await connection.query(
        `SELECT product_id, image FROM product_images WHERE product_id IN (${placeholders})`,
        productIds, // pass array directly
      );

      // Map images
      imagesRows.forEach((img) => {
        if (!imagesMap[img.product_id]) imagesMap[img.product_id] = [];
        imagesMap[img.product_id].push(img.image);
      });
    }

    // 5. Attach images array to each product
    const result = products.map((p) => ({
      ...p,
      images: imagesMap[p.product_id] || [], // new field
    }));

    // 6. Fetch total count
    const [[countResult]] = await connection.query(
      countProductsWithConditionsSql,
      params.slice(0, -2),
    );
    const totalItems = countResult.total;
    const totalPages = Math.ceil(totalItems / limit);

    res.json({
      data: result,
      pagination: {
        currentPage: page,
        totalPages,
        totalItems,
        itemsPerPage: limit,
      },
    });
  } catch (error) {
    console.error("Error in getall:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};
const getRelatedByCategory = async (req, res) => {
  const { category_id } = req.params;
  let connection;

  try {
    connection = await db.getConnection();

    // 1. Get products in same category
    const [products] = await connection.query(
      `
      SELECT *
      FROM products
      WHERE category_id = ?
        AND is_deleted = FALSE
      ORDER BY id DESC
    `,
      [category_id],
    );

    if (products.length === 0) {
      return res.json({ data: [] });
    }

    // 2. Get images
    const productIds = products.map((p) => p.product_id);
    const placeholders = productIds.map(() => "?").join(",");

    const [imagesRows] = await connection.query(
      `
      SELECT product_id, image
      FROM product_images
      WHERE product_id IN (${placeholders})
    `,
      productIds,
    );

    // 3. Map images
    const imagesMap = {};
    imagesRows.forEach((row) => {
      if (!imagesMap[row.product_id]) imagesMap[row.product_id] = [];
      imagesMap[row.product_id].push(row.image);
    });

    // 4. Attach images
    const result = products.map((p) => ({
      ...p,
      images: imagesMap[p.product_id] || [],
    }));

    res.json({
      category_id,
      total: result.length,
      data: result,
    });
  } catch (error) {
    console.error("Error in getRelatedByCategory:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};

const getallProduct = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 30; // Default to 8 items per page
  const offset = (page - 1) * limit;

  const { product_name, product_id, category_id } = req.query;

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
    if (category_id) {
      conditions.push("category_id = ?");
      params.push(category_id);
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
      params.slice(0, -2), // Exclude limit and offset for the count query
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

    const [rows] = await connection.query(selectSql, [
      ...params,
      limit,
      offset,
    ]);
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
  const { product_id, product_name, weight, details, category_id } = req.body;
  // const newImage = req.file ? `/uploads/products/${req.file.filename}` : null;

  if (!product_name && !weight && !newImage) {
    return res.status(400).json({
      Error: true,
      message: "At least one field is required to update.",
    });
  }

  let connection;
  let newImage = null;
  try {
    connection = await db.getConnection();

    // 1️⃣ Get current image path from DB
    const [rows] = await connection.query(
      "SELECT image FROM products WHERE id = ? AND is_deleted = FALSE",
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        Error: true,
        message: `Product with ID ${id} not found or deleted.`,
      });
    }

    const oldImage = rows[0].image; // e.g., /uploads/products/old.jpg

    // 2️⃣ Compress & save new image (if uploaded)
    if (req.file) {
      const uploadDir = path.join(__dirname, "../../uploads/products");
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const filename =
        Date.now() + "-" + Math.round(Math.random() * 1e9) + ".jpg";
      const outputPath = path.join(uploadDir, filename);

      await sharp(req.file.buffer)
        .resize({ width: 800 })
        .jpeg({ quality: 70 })
        .toFile(outputPath);

      newImage = `/uploads/products/${filename}`;
    }
    // 2️⃣ Prepare updates
    const updates = [];
    const params = [];

    const isValidNumber = (val) =>
      val !== undefined && val !== null && val !== "" && !isNaN(val);

    if (product_name) {
      updates.push("product_name = ?");
      params.push(product_name);
    }

    if (product_id) {
      updates.push("product_id = ?");
      params.push(product_id);
    }

    if (isValidNumber(weight)) {
      updates.push("weight = ?");
      params.push(Number(weight));
    }

    if (details !== undefined && details !== null) {
      updates.push("details = ?");
      params.push(details);
    }
    if (category_id) {
      updates.push("category_id = ?");
      params.push(category_id);
    }

    if (newImage) {
      updates.push("image = ?");
      params.push(newImage);
    }

    // Ensure product is not marked deleted
    updates.push("is_deleted = ?");
    params.push(0);

    const sql = `UPDATE products SET ${updates.join(
      ", ",
    )} WHERE id = ? AND is_deleted = FALSE`;
    params.push(id);

    // 3️⃣ Execute update
    const [result] = await connection.query(sql, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: `Product with ID ${id} not found or deleted.`,
      });
    }

    // 4️⃣ Delete old image if a new one was uploaded
    if (newImage && oldImage) {
      const oldImagePath = path.join(__dirname, "../../", oldImage);
      fs.unlink(oldImagePath, (err) => {
        if (err) {
          console.warn("⚠️ Could not delete old image:", err.message);
        } else {
          console.log("✅ Old image deleted:", oldImagePath);
        }
      });
    }

    res.status(200).json({
      message: "Product updated successfully.",
      data: {
        id,
        product_name,
        weight,
        image: newImage || oldImage,
        details,
        category_id,
      },
    });
  } catch (error) {
    console.error("Error in update function:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};

const remove = async (req, res) => {
  const { id } = req.params;

  let connection;
  try {
    connection = await db.getConnection();

    // 1️⃣ Get the product's image path
    const [rows] = await connection.query(
      "SELECT image FROM products WHERE id = ?",
      [id],
    );
    if (rows.length === 0) {
      return res
        .status(404)
        .json({ Error: true, message: "Product not found." });
    }

    const imagePath = rows[0].image; // e.g., /uploads/products/xxx.jpg

    // 2️⃣ Mark product as deleted
    const [result] = await connection.query(
      "UPDATE products SET is_deleted = TRUE WHERE id = ?",
      [id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: "Product not found or already deleted.",
      });
    }

    // 3️⃣ Delete the image from local folder
    if (imagePath) {
      const fullPath = path.join(__dirname, "../../", imagePath); // adjust if needed
      fs.unlink(fullPath, (err) => {
        if (err) {
          console.warn("⚠️ Could not delete image:", err.message);
        } else {
          console.log("✅ Image deleted:", fullPath);
        }
      });
    }

    res.json({
      message: "Product marked as deleted and image removed successfully.",
      product_id: id,
    });
  } catch (error) {
    console.error("Error in remove function:", error);
    res.status(500).json({ Error: true, message: error.message });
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

const createByExcel = async (req, res) => {
  let connection;
  try {
    if (!req.file) {
      return res.status(400).json({
        Error: true,
        message: "Please upload an Excel file",
      });
    }
    // 1️⃣ Read Excel file
    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet);
    if (rows.length === 0) {
      return res.status(400).json({
        Error: true,
        message: "Excel file is empty",
      });
    }

    connection = await db.getConnection();

    const insertSql = `
      INSERT INTO products
      (product_id, product_name, weight, details, category_id, is_deleted)
      VALUES (?, ?, ?, ?, ?, 0)
    `;

    const checkSql =
      "SELECT id FROM products WHERE product_id = ? AND is_deleted = FALSE";

    let inserted = 0;
    let skipped = [];

    for (const row of rows) {
      const { product_id, product_name, weight, details, category_id } = row;

      // 2️⃣ Validation
      if (!product_name || !weight) {
        skipped.push({
          product_id,
          reason: "Missing product_name or weight",
        });
        continue;
      }

      // 3️⃣ Check duplicate
      if (product_id) {
        const [exists] = await connection.query(checkSql, [product_id]);
        if (exists.length > 0) {
          skipped.push({
            product_id,
            reason: "Duplicate product_id",
          });
          continue;
        }
      }

      // 4️⃣ Insert
      await connection.query(insertSql, [
        product_id || null,
        product_name,
        weight,
        details || null,
        category_id || null,
      ]);

      inserted++;
    }

    res.status(201).json({
      status: "success",
      message: "Excel import completed",
      inserted,
      skipped,
    });
  } catch (error) {
    console.error("Excel upload error:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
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
  getallProduct,
  createByExcel,
  getRelatedByCategory,
};
