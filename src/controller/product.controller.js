const db = require("../util/db");
// const fs = require("fs");
// const path = require("path");
const XLSX = require("xlsx");
const axios = require("axios");
require("dotenv").config();
// const sharp = require("sharp");
const cloudinary = require("../../cloudinary");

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
const createOrder2 = async (req, res) => {
  const { order, products, invoice } = req.body;

  if (!order || !products || !invoice) {
    return res.status(400).json({
      message: "Order, products, and invoice data are required.",
    });
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // 1️⃣ Find or Create Customer by phone
    let customerId;

    const [existingCustomer] = await connection.query(
      "SELECT customer_id FROM customers WHERE phone = ?",
      [order.phone],
    );

    if (existingCustomer.length) {
      customerId = existingCustomer[0].customer_id;
    } else {
      const [newCustomer] = await connection.query(
        `INSERT INTO customers 
        (customer_code, full_name, phone, address,image2)
        VALUES (CONCAT('CUS', FLOOR(RAND()*99999)), ?, ?, ?,?)`,
        [order.customer_name, order.phone, order.address, order.image2],
      );

      customerId = newCustomer.insertId;

      await connection.query(
        "INSERT INTO customer_loyalty (customer_id) VALUES (?)",
        [customerId],
      );
    }

    // 2️⃣ Insert Order with customer_id
    const [orderResult] = await connection.query(
      "INSERT INTO orders (customer_id, created_at) VALUES (?, NOW())",
      [customerId],
    );

    const orderId = orderResult.insertId;

    // 3️⃣ Insert order details (your old logic keep same)
    for (const product of products) {
      const [detailResult] = await connection.query(
        `INSERT INTO order_details (
          order_id, product_id, qty, weight, price,fees,discount_fees_type,discount_fees, total_price,
          totalPrice_of_product, weightDiamond, qtyDiamond,
          total_order_price_of_product, sizeDiamond, typeDiamond,
          unit_priceDiamond, totalPriceDiamond
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?,?,?)`,
        [
          orderId,
          product.product_id,
          product.qty,
          product.weight,
          product.price,
          product.fees || 0,
          product.discount_fees_type || "",
          product.discount_fees || 0,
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

      if (Array.isArray(product.diamonds)) {
        for (const diamond of product.diamonds) {
          await connection.query(
            `INSERT INTO order_diamonds (
              order_detail_id, weightDiamond, sizeDiamond, qtyDiamond,
              unit_priceDiamond, total_price_of_Diamond,
              typeDiamond, totalPriceDiamond,
              discountType, discountValue,color
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?)`,
            [
              orderDetailId,
              diamond.weightDiamond || null,
              diamond.sizeDiamond || null,
              diamond.qtyDiamond || null,
              // diamond.fees || null,
              diamond.unit_priceDiamond || null,
              diamond.total_price_of_Diamond || null,
              diamond.typeDiamond || null,
              diamond.totalPriceDiamond || null,
              diamond.discountType || null,
              diamond.discountValue || null,
              diamond.color || "",
            ],
          );
        }
      }
    }

    // 4️⃣ Insert Invoice
    await connection.query(
      `INSERT INTO invoice (
        order_id, deposit, lack_of_money, date_invoice,
        discount, discount_money, totalpayment,
        fees, feesDiscountType, feesDiscountValue, totalFeesPriceDiscount,status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?)`,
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
        invoice.deposit < invoice.totalpayment ? "Pending" : "Paid"
      ],
    );

    // 5️⃣ Update Loyalty (important)
    await connection.query(
      `UPDATE customer_loyalty
       SET 
         total_spent = total_spent + ?,
         points = points + FLOOR(? / 10)
       WHERE customer_id = ?`,
      [invoice.totalpayment, invoice.totalpayment, customerId],
    );

    // Update level
    await connection.query(`
      UPDATE customer_loyalty
      SET level =
        CASE
          WHEN total_spent > 20000 THEN 'VVIP'
          WHEN total_spent > 5000 THEN 'VIP'
          ELSE 'Normal'
        END
      WHERE customer_id = ${customerId}
    `);

    await connection.commit();

    res.status(201).json({
      message: "Order created successfully!",
      orderId,
    });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    connection.release();
  }
};
const PDFDocument = require("pdfkit");
const fs = require("fs");

const createOrderPdf = async (req, res) => {
  const { order, products, invoice } = req.body;

  if (!order || !products || !invoice) {
    return res.status(400).json({
      message: "Order, products, and invoice data are required.",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    // -------------------------------
    // 1️⃣ Find or Create Customer
    // -------------------------------
    let customerId;

    const [existingCustomer] = await connection.query(
      "SELECT customer_id FROM customers WHERE phone = ?",
      [order.phone],
    );

    if (existingCustomer.length) {
      customerId = existingCustomer[0].customer_id;
    } else {
      const [newCustomer] = await connection.query(
        `INSERT INTO customers 
        (customer_code, full_name, phone, address)
        VALUES (CONCAT('CUS', FLOOR(RAND()*99999)), ?, ?, ?)`,
        [order.customer_name, order.phone, order.address],
      );
      customerId = newCustomer.insertId;

      await connection.query(
        "INSERT INTO customer_loyalty (customer_id) VALUES (?)",
        [customerId],
      );
    }

    // -------------------------------
    // 2️⃣ Insert Order
    // -------------------------------
    const [orderResult] = await connection.query(
      "INSERT INTO orders (customer_id, created_at) VALUES (?, NOW())",
      [customerId],
    );
    const orderId = orderResult.insertId;

    // -------------------------------
    // 3️⃣ Insert Order Details + Diamonds
    // -------------------------------
    for (const product of products) {
      const [detailResult] = await connection.query(
        `INSERT INTO order_details (
          order_id, product_id, qty, weight, price, total_price,
          totalPrice_of_product, weightDiamond, qtyDiamond,
          total_order_price_of_product, sizeDiamond, typeDiamond,
          unit_priceDiamond, totalPriceDiamond
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          product.product_id,
          product.qty,
          product.weight,
          product.price,
          product.total_price,
          product.total_order_price_of_product || null,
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

      if (Array.isArray(product.diamonds)) {
        for (const diamond of product.diamonds) {
          await connection.query(
            `INSERT INTO order_diamonds (
              order_detail_id, weightDiamond, sizeDiamond, qtyDiamond,
              unit_priceDiamond, total_price_of_Diamond,
              typeDiamond, totalPriceDiamond,
              discountType, discountValue
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

    // -------------------------------
    // 4️⃣ Insert Invoice
    // -------------------------------
    await connection.query(
      `INSERT INTO invoice (
        order_id, deposit, lack_of_money, date_invoice,
        discount, discount_money, totalpayment,
        fees, feesDiscountType, feesDiscountValue, totalFeesPriceDiscount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

    // -------------------------------
    // 5️⃣ Update Loyalty
    // -------------------------------
    await connection.query(
      `UPDATE customer_loyalty
       SET 
         total_spent = total_spent + ?,
         points = points + FLOOR(? / 10)
       WHERE customer_id = ?`,
      [invoice.totalpayment, invoice.totalpayment, customerId],
    );

    // Update level
    await connection.query(
      `UPDATE customer_loyalty
       SET level =
         CASE
           WHEN total_spent > 20000 THEN 'VVIP'
           WHEN total_spent > 5000 THEN 'VIP'
           ELSE 'Normal'
         END
       WHERE customer_id = ?`,
      [customerId],
    );

    // -------------------------------
    // 6️⃣ Commit Transaction
    // -------------------------------
    await connection.commit();

    // -------------------------------
    // 7️⃣ Stream PDF to Frontend
    // -------------------------------
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=invoice_${orderId}.pdf`,
    );

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);

    // ===== PDF Content =====
    doc.fontSize(20).text("INVOICE", { align: "center" });
    doc.moveDown();
    doc.fontSize(12).text(`Order ID: ${orderId}`);
    doc.text(`Customer: ${order.customer_name}`);
    doc.text(`Phone: ${order.phone}`);
    doc.text(`Date: ${new Date().toLocaleDateString()}`);
    doc.moveDown();

    doc.text("Products:");
    products.forEach((product, index) => {
      doc.text(`${index + 1}. Product ID: ${product.product_id}`);
      doc.text(`   Qty: ${product.qty}`);
      doc.text(`   Price: $${product.price}`);
      doc.text(`   Total: $${product.total_price}`);
      doc.moveDown(0.5);
    });

    doc.moveDown();
    doc.text(`Deposit: $${invoice.deposit}`);
    doc.text(`Total Payment: $${invoice.totalpayment}`);
    doc.text(`Lack of Money: $${invoice.lack_of_money}`);

    doc.end();
  } catch (error) {
    // -------------------------------
    // 8️⃣ Rollback if error occurs
    // -------------------------------
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Rollback failed:", rollbackError);
      }
    }
    console.error(error);
    if (!res.headersSent) {
      res.status(500).json({ message: error.message });
    }
  } finally {
    // -------------------------------
    // 9️⃣ Always release connection
    // -------------------------------
    if (connection) connection.release();
  }
};

/* ---------------- TELEGRAM HELPERS ---------------- */

const TELEGRAM_API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;

async function sendTelegramMessage(text) {
  await axios.post(`${TELEGRAM_API}/sendMessage`, {
    chat_id: process.env.TELEGRAM_CHAT_ID,
    text,
  });
}

async function sendTelegramPhoto(photoUrl, caption = "") {
  await axios.post(`${TELEGRAM_API}/sendPhoto`, {
    chat_id: process.env.TELEGRAM_CHAT_ID,
    photo: photoUrl,
    caption,
  });
}

/* ---------------- TELEGRAM-ONLY ORDER ---------------- */

const sendOrderToTelegram = async (req, res) => {
  const { order, products, invoice } = req.body;

  if (!order || !products || !invoice) {
    return res
      .status(400)
      .json({ message: "Order, products, and invoice data are required." });
  }

  try {
    // 1️⃣ Build order text
    let text = `🛒 NEW ORDER\n\n`;
    text += `👤 Name: ${order.customer_name}\n`;
    text += `📞 Phone: ${order.phone}\n`;
    text += `🏠 Address: ${order.address || "N/A"}\n\n`;

    let total = 0;
    for (const product of products) {
      const productTotal = product.total_price || product.price * product.qty;
      total += productTotal;

      text += `• ${product.product_name || product.name} x${product.qty} = $${productTotal}\n`;

      // Optional diamond details
      if (Array.isArray(product.diamonds) && product.diamonds.length > 0) {
        product.diamonds.forEach((d, i) => {
          text += `   - Diamond ${i + 1}: ${d.weightDiamond || 0}ct, $${d.totalPriceDiamond || 0}\n`;
        });
      }
    }

    text += `\n💰 Total Payment: $${invoice.totalpayment || total}`;
    text += `\nDeposit: $${invoice.deposit || 0}`;
    text += `\nRemaining: $${invoice.lack_of_money || 0}`;

    // 2️⃣ Send main order text
    await sendTelegramMessage(text);

    // 3️⃣ Send product images (if any)
    for (const product of products) {
      if (product.image) {
        const caption = `${product.product_name || product.name}\nQty: ${product.qty}\nPrice: $${product.total_price}`;
        await sendTelegramPhoto(product.image, caption);
      }
    }

    res.status(200).json({ message: "Order sent to Telegram successfully!" });
  } catch (err) {
    console.error("Error sending order to Telegram:", err);
    res.status(500).json({ message: "Failed to send order to Telegram." });
  }
};

// const create = async (req, res) => {
//   const { product_id, product_name, weight, details, category_id } = req.body;

//   if (!product_name) {
//     return res.status(400).json({
//       Error: true,
//       message: "សូមបញ្ជូលឈ្មោះផលិតផល!",
//     });
//   } else if (!weight) {
//     return res.status(400).json({
//       Error: true,
//       message: "សូមបញ្ជូលទម្ងន់ផលិតផល!",
//     });
//   }

//   const checkProductSql =
//     "SELECT * FROM products WHERE product_id = ? AND is_deleted = FALSE";
//   const insertProductSql = `
//   INSERT INTO products
//   (product_id, product_name, weight, image, details,category_id,best_seller, is_deleted)
//   VALUES ( ?, ?, ?, ?, ?, ?,?, ?)
// `;
//   let connection;
//   let image = null;

//   try {
//     connection = await db.getConnection();

//     if (product_id && product_id.trim() !== "") {
//       const [rows] = await connection.query(checkProductSql, [product_id]);
//       if (rows.length > 0) {
//         return res.status(201).json({
//           status: "success",
//           Error: true,
//           message: `ផលិតផលដែលមានលេខកូដ ${product_id} នេះមានរួចហើយ.`,
//         });
//       }
//     }
//     // 2️⃣ Process & compress image
//     if (req.file) {
//       const uploadDir = path.join(__dirname, "../../uploads/products");
//       if (!fs.existsSync(uploadDir)) {
//         fs.mkdirSync(uploadDir, { recursive: true });
//       }

//       const filename =
//         Date.now() + "-" + Math.round(Math.random() * 1e9) + ".jpg";
//       const outputPath = path.join(uploadDir, filename);

//       await sharp(req.file.buffer)
//         .resize({ width: 800 }) // resize
//         .jpeg({ quality: 70 }) // compress
//         .toFile(outputPath);

//       image = `/uploads/products/${filename}`;
//     }
//     const params = [
//       product_id,
//       product_name,
//       weight,
//       image,
//       details,
//       category_id,
//       0, // is_deleted
//     ];
//     const [result] = await connection.query(insertProductSql, params);
//     res.status(201).json({
//       status: "success",
//       message: "Data inserted successfully.",
//       data: {
//         id: result.insertId,
//         product_id,
//         product_name,
//         weight,
//         image,
//         details,
//         category_id,
//       },
//     });
//   } catch (error) {
//     console.error("Error in create function:", error);
//     res.status(500).json({ Error: true, message: error.message });
//   } finally {
//     if (connection) connection.release();
//   }
// };

////////////////Inset Data to Table Diamonds

const create = async (req, res) => {
  const { product_id, product_name, weight, details, category_id, material } =
    req.body;

  if (!product_name) {
    return res.status(400).json({
      Error: true,
      message: "សូមបញ្ជូលឈ្មោះផលិតផល!",
    });
  }

  if (!weight) {
    return res.status(400).json({
      Error: true,
      message: "សូមបញ្ជូលទម្ងន់ផលិតផល!",
    });
  }

  const checkProductSql =
    "SELECT * FROM products WHERE product_id = ? AND is_deleted = FALSE";

  const insertProductSql = `
    INSERT INTO products
    (product_id, product_name, weight, image, details, category_id, best_seller,material, is_deleted)
    VALUES (?, ?, ?, ?, ?, ?, ?,?, ?)
  `;

  let connection;
  let image = null;

  try {
    connection = await db.getConnection();

    // Check duplicate product_id
    if (product_id?.trim()) {
      const [rows] = await connection.query(checkProductSql, [product_id]);
      if (rows.length > 0) {
        return res.status(409).json({
          Error: true,
          message: `ផលិតផលដែលមានលេខកូដ ${product_id} នេះមានរួចហើយ.`,
        });
      }
    }

    // ✅ Upload image to Cloudinary
    if (req.file) {
      const base64 = req.file.buffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "products",
        transformation: [
          { width: 800, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      });

      image = uploadResult.secure_url;
    }

    const params = [
      product_id,
      product_name,
      weight,
      image,
      details,
      1,
      // category_id,
      0, // best_seller
      material,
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
        material,
      },
    });
  } catch (error) {
    console.error("Error in create function:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};
const copyProduct = async (req, res) => {
  const { product_id } = req.body;

  if (!product_id) {
    return res.status(400).json({
      Error: true,
      message: "Product ID is required",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    // 1️⃣ Get original product
    const [rows] = await connection.query(
      "SELECT * FROM products WHERE product_id = ? AND is_deleted = FALSE",
      [product_id],
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        Error: true,
        message: "Product not found",
      });
    }

    const original = rows[0];

    // 2️⃣ Generate new product_id clean way
    const newProductId = `${original.product_id}-COPY-${original.product_id.split("-COPY-").length}`;

    const newProductName = `${original.product_name} (Copy)`;

    // 3️⃣ Insert copied product
    const [insertResult] = await connection.query(
      `
      INSERT INTO products
      (product_id, product_name, weight, image, details, category_id, best_seller, material, is_deleted)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        newProductId,
        newProductName,
        original.weight,
        original.image,
        original.details,
        original.category_id,
        original.best_seller,
        original.material,
        0,
      ],
    );

    // 4️⃣ Get full inserted row (IMPORTANT for Zustand)
    const [newRows] = await connection.query(
      "SELECT * FROM products WHERE id = ?",
      [insertResult.insertId],
    );

    await connection.commit();

    res.status(201).json({
      status: "success",
      message: "Product copied successfully",
      data: newRows[0], // 👈 full product object
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Copy product error:", error);

    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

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

  const { product_name, product_id, category_id, material } = req.query;

  const deleteInvalidProductsSql =
    "UPDATE products SET is_deleted = TRUE WHERE qty <= 0";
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
    if (material) {
      conditions.push("material = ?");
      params.push(material);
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
const getOneProduct = async (req, res) => {
  // const { product_id } = req.params;
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({
      error: true,
      message: "id is required",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();

    // 1️⃣ Get product
    const [products] = await connection.query(
      `
      SELECT 
        p.*,
        c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = ? AND p.is_deleted = FALSE
      LIMIT 1
      `,
      [id],
    );

    if (products.length === 0) {
      return res.status(404).json({
        error: true,
        message: "Product not found",
      });
    }

    const product = products[0];

    // 2️⃣ Get product images
    const [images] = await connection.query(
      `SELECT product_id, image FROM product_images WHERE product_id = ?`,
      [product.product_id],
    );

    product.images = images.map((img) => img.image);

    res.json({
      data: product,
    });
  } catch (error) {
    console.error("Error in getOne:", error);
    res.status(500).json({
      error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

const getProductSuggestions = async (req, res) => {
  const { q } = req.query;

  if (!q) {
    return res.json([]);
  }

  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.query(
      `
      SELECT product_id, product_name
      FROM products
      WHERE is_deleted = FALSE
        AND product_name LIKE ?
      ORDER BY product_name ASC
      LIMIT 8
      `,
      [`%${q}%`],
    );

    res.json(rows);
  } catch (error) {
    console.error("Error in getProductSuggestions:", error);
    res.status(500).json({ error: true, message: error.message });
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

// const update = async (req, res) => {
//   const { id } = req.params;
//   const {
//     product_id,
//     product_name,
//     weight,
//     details,
//     category_id,
//     best_seller,
//   } = req.body;
//   // const newImage = req.file ? `/uploads/products/${req.file.filename}` : null;

//   if (!product_name && !weight && !newImage) {
//     return res.status(400).json({
//       Error: true,
//       message: "At least one field is required to update.",
//     });
//   }

//   let connection;
//   let newImage = null;
//   try {
//     connection = await db.getConnection();

//     // 1️⃣ Get current image path from DB
//     const [rows] = await connection.query(
//       "SELECT image FROM products WHERE id = ? AND is_deleted = FALSE",
//       [id],
//     );

//     if (rows.length === 0) {
//       return res.status(404).json({
//         Error: true,
//         message: `Product with ID ${id} not found or deleted.`,
//       });
//     }

//     const oldImage = rows[0].image; // e.g., /uploads/products/old.jpg

//     // 2️⃣ Compress & save new image (if uploaded)
//     if (req.file) {
//       const uploadDir = path.join(__dirname, "../../uploads/products");
//       if (!fs.existsSync(uploadDir)) {
//         fs.mkdirSync(uploadDir, { recursive: true });
//       }

//       const filename =
//         Date.now() + "-" + Math.round(Math.random() * 1e9) + ".jpg";
//       const outputPath = path.join(uploadDir, filename);

//       await sharp(req.file.buffer)
//         .resize({ width: 800 })
//         .jpeg({ quality: 70 })
//         .toFile(outputPath);

//       newImage = `/uploads/products/${filename}`;
//     }
//     // 2️⃣ Prepare updates
//     const updates = [];
//     const params = [];

//     const isValidNumber = (val) =>
//       val !== undefined && val !== null && val !== "" && !isNaN(val);

//     if (product_name) {
//       updates.push("product_name = ?");
//       params.push(product_name);
//     }
//     if (best_seller) {
//       updates.push("best_seller = ?");
//       params.push(best_seller);
//     }

//     if (product_id) {
//       updates.push("product_id = ?");
//       params.push(product_id);
//     }

//     if (isValidNumber(weight)) {
//       updates.push("weight = ?");
//       params.push(Number(weight));
//     }

//     if (details !== undefined && details !== null) {
//       updates.push("details = ?");
//       params.push(details);
//     }
//     if (category_id) {
//       updates.push("category_id = ?");
//       params.push(category_id);
//     }

//     if (newImage) {
//       updates.push("image = ?");
//       params.push(newImage);
//     }

//     // Ensure product is not marked deleted
//     updates.push("is_deleted = ?");
//     params.push(0);

//     const sql = `UPDATE products SET ${updates.join(
//       ", ",
//     )} WHERE id = ? AND is_deleted = FALSE`;
//     params.push(id);

//     // 3️⃣ Execute update
//     const [result] = await connection.query(sql, params);

//     if (result.affectedRows === 0) {
//       return res.status(404).json({
//         Error: true,
//         message: `Product with ID ${id} not found or deleted.`,
//       });
//     }

//     // 4️⃣ Delete old image if a new one was uploaded
//     if (newImage && oldImage) {
//       const oldImagePath = path.join(__dirname, "../../", oldImage);
//       fs.unlink(oldImagePath, (err) => {
//         if (err) {
//           console.warn("⚠️ Could not delete old image:", err.message);
//         } else {
//           console.log("✅ Old image deleted:", oldImagePath);
//         }
//       });
//     }

//     res.status(200).json({
//       message: "Product updated successfully.",
//       data: {
//         id,
//         product_name,
//         weight,
//         image: newImage || oldImage,
//         details,
//         category_id,
//       },
//     });
//   } catch (error) {
//     console.error("Error in update function:", error);
//     res.status(500).json({ Error: true, message: error.message });
//   } finally {
//     if (connection) connection.release();
//   }
// };

const update = async (req, res) => {
  const { id } = req.params;
  const {
    product_id,
    product_name,
    weight,
    details,
    category_id,
    best_seller,
    material,
  } = req.body;

  if (
    !product_name &&
    !weight &&
    !details &&
    !category_id &&
    !best_seller &&
    !material &&
    !req.file
  ) {
    return res.status(400).json({
      Error: true,
      message: "At least one field is required to update.",
    });
  }

  let connection;
  let newImage = null;

  try {
    connection = await db.getConnection();

    // 1️⃣ Get current image
    const [rows] = await connection.query(
      "SELECT image FROM products WHERE id = ? AND is_deleted = FALSE",
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        Error: true,
        message: `Product with ID ${id} not found.`,
      });
    }

    const oldImage = rows[0].image; // Cloudinary URL

    // 2️⃣ Upload new image to Cloudinary (if exists)
    if (req.file) {
      const base64 = req.file.buffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "products",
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

    // 3️⃣ Build update query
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

    if (details !== undefined) {
      updates.push("details = ?");
      params.push(details);
    }

    if (category_id) {
      updates.push("category_id = ?");
      params.push(category_id);
    }

    if (best_seller !== undefined) {
      updates.push("best_seller = ?");
      params.push(best_seller);
    }
    if (material !== undefined) {
      updates.push("material = ?");
      params.push(material);
    }

    if (newImage) {
      updates.push("image = ?");
      params.push(newImage);
    }

    updates.push("is_deleted = ?");
    params.push(0);

    const sql = `
      UPDATE products
      SET ${updates.join(", ")}
      WHERE id = ? AND is_deleted = FALSE
    `;
    params.push(id);

    // 4️⃣ Execute update
    const [result] = await connection.query(sql, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: `Product with ID ${id} not found.`,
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
        best_seller,
        material,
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

    // 1️⃣ Check if product exists
    const [exist] = await connection.query(
      "SELECT id, image FROM products WHERE id = ? AND is_deleted = FALSE",
      [id],
    );

    if (exist.length === 0) {
      return res.status(404).json({
        Error: true,
        message: "រកមិនឃើញផលិតផលនេះទេ!",
      });
    }

    // 2️⃣ Delete image from Cloudinary (if exists)
    if (exist[0].image) {
      const publicId = exist[0].image
        .split("/")
        .slice(-2)
        .join("/")
        .replace(/\.[^/.]+$/, ""); // extract "products/filename"

      await cloudinary.uploader.destroy(publicId);
    }

    // 3️⃣ Soft delete product
    await connection.query(
      "UPDATE products SET is_deleted = TRUE WHERE id = ?",
      [id],
    );

    res.status(200).json({
      message: "Product deleted successfully",
      data: { id: parseInt(id) },
    });
  } catch (error) {
    console.error("Delete product error:", error);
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

const sendDailySummary = async () => {
  try {
    // Query today's unique visitors per page
    const [rows] = await db.query(`
      SELECT page, COUNT(DISTINCT ip) AS unique_visitors
      FROM visits
      WHERE DATE(created_at) = CURDATE()
      GROUP BY page
    `);

    if (rows.length === 0) {
      console.log("No visits today");
      return;
    }

    // Build message
    let message = `📊 Daily Website Visit Summary (${new Date().toLocaleDateString()})\n\n`;
    rows.forEach((r) => {
      message += `${r.page}: ${r.unique_visitors} unique visitors\n`;
    });

    // Send to Telegram
    await axios.post(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        chat_id: process.env.TELEGRAM_CHAT_ID,
        text: message,
      },
    );

    console.log("✅ Daily summary sent!");
  } catch (err) {
    console.error("Error sending daily summary:", err.message);
  }
};

module.exports = {
  copyProduct,
  sendDailySummary,
  getProductSuggestions,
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
  createOrder2,
  getallProduct,
  createByExcel,
  getRelatedByCategory,
  sendOrderToTelegram,
  getOneProduct,
};
