// const serverless = require("serverless-http");
process.on("uncaughtException", (err) => {
  console.error("❌ ERROR:", err);
  console.log("Press any key to exit...");
  process.stdin.resume();
});

const express = require("express");
const app = express();
const sharp = require("sharp");
const cron = require("node-cron");
const multer = require("multer");
const fs = require("fs");
const bodyParser = require("body-parser");
const cors = require("cors");
const PORT = 3002;
const db = require("./src/util/db");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
app.use(cors());
app.use(bodyParser.json());
app.use(express.json()); // For JSON payloads
app.use(express.urlencoded({ extended: true })); // For form-encoded data
const nodemailer = require("nodemailer");
const crypto = require("crypto");
const JWT_SECRET = process.env.JWT_SECRET;
const saltRounds = 10;
const path = require("path");
const axios = require("axios");
const cloudinary = require('./cloudinary');

// Multer storage config
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, "uploads");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath);
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("Only image files allowed"), false);
    }
    cb(null, true);
  },
});
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const production = require("./src/route/product.route");
const company = require("./src/route/company.route");
const categories = require("./src/route/categories.route");
const invoice = require("./src/route/invoice.route");
const customers = require("./src/route/customer.route");
const moives = require("./src/route/movie.route");
const order = require("./src/route/order.route");
const summary = require("./src/route/report.route");
const staff = require("./src/route/staff.route");
invoice(app);
company(app);
order(app);
staff(app);
summary(app);
moives(app);
customers(app);
categories(app);
production(app);
const transporter = nodemailer.createTransport({
  service: "gmail",
  port: 465,
  secure: true,
  auth: {
    user: "mengkorngofficial2003@gmail.com", // Replace with your email
    pass: "vqxtbiejkntornjn", // Replace with your email password or app password
  },
});

app.get("/", async (req, res) => {
  res.json({ message: "HI node js express" });
});
app.post("/api/register", async (req, res) => {
  const { email, password, role = "staff", staff_id = null } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required." });
  }

  if (role === "staff" && !staff_id) {
    return res.status(400).json({
      error: "staff_id is required for staff role",
    });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    const query = `
      INSERT INTO userslogin (email, password, role, staff_id)
      VALUES (?, ?, ?, ?)
    `;

    db.query(
      query,
      [email, hashedPassword, role, staff_id],
      (err, results) => {
        if (err) {
          if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "email already exists." });
          }
          return res.status(500).json({
            error: "Database error.",
            details: err.message,
          });
        }

        res.status(201).json({
          message: "User registered successfully.",
          data: {
            id: results.insertId,
            email,
            role,
            staff_id,
          },
        });
      }
    );
  } catch (err) {
    res.status(500).json({ error: "Server error." });
  }
});


app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  let connection;

  try {
    connection = await db.getConnection();

    const [results] = await connection.query(
      "SELECT * FROM staff WHERE email = ?",
      [email]
    );

    if (results.length === 0) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = results[0];

    // const isPasswordValid = await bcrypt.compare(password, user.password);

    // if (!isPasswordValid) {
    //   return res.status(401).json({ error: "Invalid email or password." });
    // }

    // ✅ INCLUDE ROLE + STAFF_ID
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        staff_id: user.staff_id,
      },
      JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({
      message: "Login successful",
      token,
      user
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Internal server error." });
  } finally {
    if (connection) connection.release();
  }
});

app.post("/api/forgot-password", (req, res) => {
  const { email } = req.body;

  const otp = crypto.randomBytes(3).toString("hex").toUpperCase();
  const expiryTime = new Date(Date.now() + 10 * 60 * 1000); // OTP expires in 10 minutes

  db.query(
    "UPDATE userslogin SET otp = ?, otp_expiry = ? WHERE email = ?",
    [otp, expiryTime, email],
    (err, result) => {
      if (err) return res.status(500).send("Error updating OTP.");
      if (result.affectedRows === 0)
        return res.status(404).send("User not found.");

      const mailOptions = {
        from: "mengkorngofficial2003@gmail.com",
        to: email,
        subject: "Password Recovery OTP",
        text: `Your OTP for password recovery is: ${otp}`,
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) return res.status(500).send("Error sending OTP.");
        res.status(200).send(`OTP sent to email:${email}`);
      });
    },
  );
});
app.post("/api/reset-password", async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!newPassword) {
    return res.status(400).json({ error: "New password is required" });
  }
  // Check OTP validity and expiry
  db.query(
    "SELECT * FROM userslogin WHERE email = ? AND otp = ? AND otp_expiry > NOW()",
    [email, otp],
    async (err, result) => {
      if (err) return res.status(500).send("Database error.");
      if (result.length === 0)
        return res.status(400).send("Invalid OTP or OTP expired");

      try {
        // Hash the new password with salt rounds
        const hashedPassword = await bcrypt.hash(newPassword, 10); // Ensure salt rounds (10) is passed here

        // Update the password in the database
        db.query(
          "UPDATE userslogin SET password = ?, otp = NULL, otp_expiry = NULL WHERE email = ?",
          [hashedPassword, email],
          (err, result) => {
            if (err) return res.status(500).send("Error resetting password.");
            res.status(200).send("Password successfully reset.");
          },
        );
      } catch (err) {
        res.status(500).send("Error hashing new password.");
      }
    },
  );
});
app.get("/api/stock-summary", async (req, res) => {
  try {
    const searchTerm = req.query.search || "";

    // Fetch Total Stock and Total Value
    const [totalResult] = await db.query(
      `SELECT SUM(qty) AS total_stock, SUM(qty * fees) AS total_value 
       FROM products 
       WHERE is_deleted = FALSE`,
    );

    const totalStock = totalResult[0]?.total_stock || 0;
    const totalValue = totalResult[0]?.total_value || 0;

    // Fetch Stock Per Product (with search filter)
    const [productResults] = await db.query(
      `SELECT product_name, qty, (qty * fees) AS product_value 
       FROM products 
       WHERE is_deleted = FALSE AND product_name LIKE ?`,
      [`%${searchTerm}%`],
    );

    // Fetch Value Per Category (with search filter)
    const [categoryResults] = await db.query(
      `SELECT category_id, SUM(qty * fees) AS category_value
       FROM products 
       WHERE is_deleted = FALSE AND category_id LIKE ?
       GROUP BY category_id`,
      [`%${searchTerm}%`],
    );

    res.json({
      totalStock,
      totalValue,
      products: productResults,
      categories: categoryResults,
    });
  } catch (error) {
    console.error("Database error:", error);
    res.status(500).json({ error: "Database error" });
  }
});
app.get("/api/sales-report", async (req, res) => {
  try {
    // Get filter parameters from query
    const { day, month, year, productName } = req.query;

    // Base query
    let query = `
      SELECT 
        DATE(i.date_invoice) AS sale_date,
        p.product_name,
        p.image,
        SUM(od.qty) AS total_qty_sold,
        SUM(od.total_price) AS total_revenue
      FROM invoice i
      INNER JOIN orders o ON i.order_id = o.order_id
      INNER JOIN order_details od ON od.order_id = o.order_id
      LEFT JOIN products p ON od.product_id = p.id  
      WHERE i.date_invoice IS NOT NULL AND p.is_deleted = FALSE
    `;

    // Add filters dynamically
    if (year) query += ` AND YEAR(i.date_invoice) = ${year}`;
    if (month) query += ` AND MONTH(i.date_invoice) = ${month}`;
    if (day) query += ` AND DAY(i.date_invoice) = ${day}`;
    if (productName) query += ` AND p.product_name = ${productName}`;

    query += ` GROUP BY sale_date, p.product_name ORDER BY sale_date DESC;`;

    // Query database
    const [rows] = await db.query(query);

    // Calculate total revenue
    const totalRevenue = rows.reduce(
      (sum, row) => sum + parseFloat(row.total_revenue),
      0,
    );

    if (rows.length === 0) {
      return res.json({ message: "No sales data found.", total_revenue: 0 });
    }

    res.json({ total_revenue: totalRevenue, data: rows });
  } catch (error) {
    console.error("Database Error:", error.message);
    res.status(500).json({ error: error.message });
  }
});
app.get("/api/invoice/pdf/:id", async (req, res) => {
  const invoiceId = req.params.id;
  let connection;

  try {
    connection = await db.getConnection();
    const sql = `
      SELECT 
        i.id AS invoice_id, i.date_invoice, i.totalpayment, 
        i.discount, i.discount_money, i.deposit, i.lack_of_money,
        o.customer_name, o.phone, o.address,
        od.qty, od.price, od.total_price, od.weight,
        COALESCE(p.product_name, 'Deleted Product') AS product_name
      FROM invoice i
      INNER JOIN orders o ON i.order_id = o.order_id
      INNER JOIN order_details od ON od.order_id = o.order_id
      LEFT JOIN products p ON od.product_id = p.id
      WHERE i.id = ?`;

    const [rows] = await connection.query(sql, [invoiceId]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    const invoice = rows[0];
    const filePath = path.join(INVOICE_DIR, `invoice-${invoiceId}.pdf`);
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header
    // doc.image("./assets/logo.png", 50, 50, { width: 80 });
    doc.fontSize(20).text("SNC JEWELRY", { align: "center" });
    doc.moveDown();
    doc
      .fontSize(12)
      .text("លេខវិក្កយបត្រ: " + invoice.invoice_id, { align: "right" });
    doc.text("កាលបរិច្ឆេទ: " + invoice.date_invoice, { align: "right" });
    doc.moveDown();

    // Customer Info
    doc.text("អតិថិជន: " + invoice.customer_name);
    doc.text("លេខទូរស័ព្ទ: " + invoice.phone);
    doc.text("អាសយដ្ឋាន: " + invoice.address);
    doc.moveDown();

    // Table Header
    doc.fontSize(12).text("ល.រ", 50, doc.y, { continued: true });
    doc.text("ឈ្មោះទំនិញ", 100, doc.y, { continued: true });
    doc.text("ចំនួន", 250, doc.y, { continued: true });
    doc.text("ទំងន់", 300, doc.y, { continued: true });
    doc.text("តម្លៃ", 370, doc.y, { continued: true });
    doc.text("សរុប", 450, doc.y);
    doc.moveDown();

    // Table Rows
    rows.forEach((row, index) => {
      doc.text(index + 1, 50, doc.y, { continued: true });
      doc.text(row.product_name, 100, doc.y, { continued: true });
      doc.text(row.qty, 250, doc.y, { continued: true });
      doc.text(row.weight, 300, doc.y, { continued: true });
      doc.text(`$${row.price}`, 370, doc.y, { continued: true });
      doc.text(`$${row.total_price}`, 450, doc.y);
      doc.moveDown();
    });

    // Summary
    doc.moveDown();
    doc.text("បញ្ចុះតម្លៃ: $" + invoice.discount_money, { align: "right" });
    doc.text("សរុប: $" + invoice.totalpayment, { align: "right" });
    doc.text("បង់ប្រាក់: $" + invoice.deposit, { align: "right" });
    doc.text("នៅខ្វះ: $" + invoice.lack_of_money, { align: "right" });
    doc.end();

    stream.on("finish", () => {
      res.download(filePath, `invoice-${invoiceId}.pdf`, () => {
        fs.unlinkSync(filePath);
      });
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  } finally {
    if (connection) connection.release();
  }
});
app.get("/api/invoiceTest/:id", async (req, res) => {
  const invoiceId = req.params.id;
  let connection;

  try {
    connection = await db.getConnection();
    const sql = `
      SELECT 
        i.id AS invoice_id, i.date_invoice, i.totalpayment, 
        i.discount, i.discount_money, i.deposit, i.lack_of_money,
        o.customer_name, o.phone, o.address,
        od.qty, od.price, od.total_price, od.weight,
        COALESCE(p.product_name, 'Deleted Product') AS product_name
      FROM invoice i
      INNER JOIN orders o ON i.order_id = o.order_id
      INNER JOIN order_details od ON od.order_id = o.order_id
      LEFT JOIN products p ON od.product_id = p.id
      WHERE i.id = ?`;

    const [rows] = await connection.query(sql, [invoiceId]);

    if (rows.length === 0) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  } finally {
    if (connection) connection.release();
  }
});

app.post("/api/upload-images", upload.array("images", 10), async (req, res) => {
  try {
    const { product_id } = req.body;

    if (!product_id) {
      return res.status(400).json({ error: "product_id is required" });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "No images uploaded" });
    }

    const insertImageSql = `
      INSERT INTO product_images (product_id, image)
      VALUES (?, ?)
    `;

    const uploadPromises = req.files.map(async (file) => {
      // Convert buffer to base64
      const base64 = file.buffer.toString("base64");
      const dataURI = `data:${file.mimetype};base64,${base64}`;

      // Upload to Cloudinary
      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "products",
        transformation: [
          { width: 800, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      });

      const imageUrl = uploadResult.secure_url;

      // Save Cloudinary URL to database
      return db.query(insertImageSql, [product_id, imageUrl]);
    });

    await Promise.all(uploadPromises);

    res.json({
      message: "Images uploaded successfully",
      total: req.files.length,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});


/* ---------------- TELEGRAM HELPERS ---------------- */

const TELEGRAM_API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;

async function sendMessage(text) {
  await axios.post(`${TELEGRAM_API}/sendMessage`, {
    chat_id: process.env.TELEGRAM_CHAT_ID,
    text,
  });
}

async function sendPhoto(photoUrl, caption = "") {
  await axios.post(`${TELEGRAM_API}/sendPhoto`, {
    chat_id: process.env.TELEGRAM_CHAT_ID,
    photo: photoUrl,
    caption,
  });
}

/* ---------------- ORDER ENDPOINT ---------------- */

app.post("/api/order", async (req, res) => {
  try {
    const { cartItems, customerInfo, invoiceInfo } = req.body;

    // Validation
    if (!customerInfo || !customerInfo) {
      return res.status(400).json({ message: "Invalid order data" });
    }

    // Build summary
    let summary = `🛒 NEW ORDER\n\n`;
    summary += `========================================\n\n`;
    summary += `👤 Name: ${customerInfo.customer_name}\n`;
    summary += `📞 Phone: ${customerInfo.phone}\n`;
    summary += ` Addrees: ${customerInfo.address}\n\n`;
    summary += `========================================\n\n`;

    let total = 0;
    for (const item of cartItems) {
      const sub = item.price * item.qty;
      total += sub;
      summary += `• ${item.product_name.slice(0, 10)} x${item.qty} (${item.product_id}) = $${sub}\n`;
    }
    summary += `\n💰 Total: $${total} \n\n`;
    summary += `========================================\n\n`;
    summary += ` Remark: ${customerInfo.remark}\n`;

    // Send summary to Telegram
    await sendMessage(summary);
    // res.json({ success: true });
    const telegramRedirect =
      "https://t.me/MengkorngDev?text=" +
      encodeURIComponent("Hello! I just sent my order successfully 🙏");

    res.json({
      success: true,
      message:
        " ការបញ្ជាទិញរបស់អ្នកត្រូវបានផ្ញើដោយជោគជ័យ! យើងនឹងទាក់ទងអ្នកក្នុងពេលឆាប់ៗនេះតាមរយៈ Telegram",
      redirect_url: telegramRedirect,
    });

    // Send images for each product
    for (const item of cartItems) {
      if (item.image) {
        await sendPhoto(
          item.image,
          `${item.product_name}\nQty: ${item.qty}\nPrice: $${item.product_id}`,
        );
      }
    }
    // res.json({ success: true });

    res.json({
      success: true,
      message:
        "✅ Your order has been sent successfully! We will contact you shortly via Telegram.",
      redirect_url: telegramRedirect,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to send order" });
  }
});

/* ---------------- TEST ROUTE ---------------- */

app.get("/api/test-telegram", async (req, res) => {
  try {
    await sendMessage("✅ Telegram bot connected successfully!");
    res.send("OK");
  } catch (err) {
    res.status(500).send("Failed");
  }
});

// Helper to get real IP
const getClientIp = (req) => {
  return (
    req.headers["x-forwarded-for"] ||
    req.connection.remoteAddress ||
    req.socket.remoteAddress ||
    (req.connection.socket ? req.connection.socket.remoteAddress : null)
  );
};

// Save visitor
app.post("/api/notify", async (req, res) => {
  const { page } = req.body;
  const ip = getClientIp(req);
  const userAgent = req.headers["user-agent"];

  try {
    await db.query(
      "INSERT INTO visits (page, ip, user_agent) VALUES (?, ?, ?)",
      [page, ip, userAgent],
    );
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Cron job - send daily summary at 23:59
cron.schedule("59 23 * * *", async () => {
  try {
    // Select unique visitors per page for today
    const [rows] = await db.query(`
      SELECT page, COUNT(DISTINCT ip) AS unique_visitors
      FROM visits
      WHERE DATE(created_at) = CURDATE()
      GROUP BY page
    `);

    if (rows.length === 0) return; // no visits today

    let message = `📊 Daily Website Visit Summary (${new Date().toLocaleDateString()})\n\n`;

    rows.forEach((r) => {
      message += `${r.page}: ${r.unique_visitors} unique visitors\n`;
    });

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
});

/* ---------------- START SERVER ---------------- */

// ✅ ONLY for local
// if (process.env.NODE_ENV !== "production") {
app.listen(3002, () => {
  console.log("Server running on http://localhost:3002");
});
// }

// ✅ REQUIRED for Vercel
// export default serverless(app);
// module.exports = serverless(app);

