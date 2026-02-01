const db = require("../util/db");
require("dotenv").config();

// Helper function to parse date filters
const getDateRange = (req) => {
  const { startDate, endDate, period } = req.query;

  let start = startDate;
  let end = endDate || new Date().toISOString().split("T")[0];

  // If period is specified, calculate date range
  if (period) {
    switch (period) {
      case "today":
        start = end = new Date().toISOString().split("T")[0];
        break;
      case "yesterday":
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        start = end = yesterday.toISOString().split("T")[0];
        break;
      case "last7days":
        const last7 = new Date();
        last7.setDate(last7.getDate() - 7);
        start = last7.toISOString().split("T")[0];
        break;
      case "last30days":
        const last30 = new Date();
        last30.setDate(last30.getDate() - 30);
        start = last30.toISOString().split("T")[0];
        break;
      case "thisMonth":
        const now = new Date();
        start = new Date(now.getFullYear(), now.getMonth(), 1)
          .toISOString()
          .split("T")[0];
        break;
      case "lastMonth":
        const lastMonth = new Date();
        lastMonth.setMonth(lastMonth.getMonth() - 1);
        start = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
          .toISOString()
          .split("T")[0];
        end = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)
          .toISOString()
          .split("T")[0];
        break;
    }
  }

  return { startDate: start, endDate: end };
};

const summary = async (req, res) => {
  try {
    const { startDate, endDate } = getDateRange(req);

    let dateCondition = "";
    const params = [];

    if (startDate && endDate) {
      dateCondition = "WHERE DATE(i.date_invoice) BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `
      SELECT
        -- Today Sales
        SUM(CASE WHEN DATE(i.date_invoice) = CURDATE() THEN i.totalpayment ELSE 0 END) AS today_sales,
        
        -- Today Pax (orders count)
        COUNT(DISTINCT CASE WHEN DATE(i.date_invoice) = CURDATE() THEN o.order_id END) AS today_pax,
        
        -- Last 7 days
        SUM(CASE WHEN i.date_invoice >= CURDATE() - INTERVAL 7 DAY THEN i.totalpayment ELSE 0 END) AS last7days_sales,
        
        -- Current Month
        SUM(CASE 
          WHEN MONTH(i.date_invoice) = MONTH(CURDATE())
          AND YEAR(i.date_invoice) = YEAR(CURDATE())
          THEN i.totalpayment ELSE 0 
        END) AS current_month_sales,
        
        -- Last Month
        SUM(CASE 
          WHEN MONTH(i.date_invoice) = MONTH(CURDATE() - INTERVAL 1 MONTH)
          AND YEAR(i.date_invoice) = YEAR(CURDATE() - INTERVAL 1 MONTH)
          THEN i.totalpayment ELSE 0 
        END) AS last_month_sales,
        
        -- Filtered Period (if dates provided)
        SUM(CASE 
          WHEN ? IS NULL OR (DATE(i.date_invoice) BETWEEN ? AND ?)
          THEN i.totalpayment ELSE 0 
        END) AS filtered_sales,
        
        COUNT(DISTINCT CASE 
          WHEN ? IS NULL OR (DATE(i.date_invoice) BETWEEN ? AND ?)
          THEN o.order_id 
        END) AS filtered_pax,
        
        -- Average Sales per day
        ROUND(AVG(CASE 
          WHEN MONTH(i.date_invoice) = MONTH(CURDATE())
          THEN i.totalpayment 
        END), 2) AS avg_sales

      FROM invoice i
      JOIN orders o ON o.order_id = i.order_id
    `,
      [startDate, startDate, endDate, startDate, startDate, endDate],
    );

    res.json(rows[0]);
  } catch (err) {
    console.error("Summary error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch summary", details: err.message });
  }
};

const monthlyChart = async (req, res) => {
  try {
    const { startDate, endDate } = getDateRange(req);

    let whereClause = `
      WHERE MONTH(i.date_invoice) = MONTH(CURDATE())
      AND YEAR(i.date_invoice) = YEAR(CURDATE())
    `;
    const params = [];

    if (startDate && endDate) {
      whereClause = "WHERE DATE(i.date_invoice) BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `
      SELECT
        DATE(i.date_invoice) as date,
        SUM(i.totalpayment) as total,
        COUNT(DISTINCT i.order_id) as order_count
      FROM invoice i
      ${whereClause}
      GROUP BY DATE(i.date_invoice)
      ORDER BY date
    `,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Monthly chart error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch monthly chart", details: err.message });
  }
};

const yearlyChart = async (req, res) => {
  try {
    const { startDate, endDate } = getDateRange(req);

    let whereClause = "WHERE i.date_invoice >= CURDATE() - INTERVAL 7 DAY";
    const params = [];

    if (startDate && endDate) {
      whereClause = "WHERE DATE(i.date_invoice) BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `
      SELECT
        DATE(i.date_invoice) as date,
        DAYNAME(i.date_invoice) as day,
        SUM(i.totalpayment) as total,
        COUNT(DISTINCT i.order_id) as order_count
      FROM invoice i
      ${whereClause}
      GROUP BY DATE(i.date_invoice), DAYNAME(i.date_invoice)
      ORDER BY date
    `,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Yearly chart error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch yearly chart", details: err.message });
  }
};

const categorySummary = async (req, res) => {
  try {
    const { startDate, endDate } = getDateRange(req);

    let whereClause = "";
    const params = [];

    if (startDate && endDate) {
      whereClause = "WHERE DATE(i.date_invoice) BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `
      SELECT
        c.id,
        c.name,
        c.image,
        SUM(od.qty) AS total_qty,
        SUM(od.qty * od.price) AS total_sales,
        COUNT(DISTINCT od.order_id) AS order_count
      FROM order_details od
      JOIN products p ON p.product_id = od.product_id
      JOIN categories c ON c.id = p.category_id
      JOIN invoice i ON i.order_id = od.order_id
      ${whereClause}
      GROUP BY c.id, c.name, c.image
      ORDER BY total_sales DESC
    `,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Category summary error:", err);
    res.status(500).json({
      error: "Failed to fetch category summary",
      details: err.message,
    });
  }
};

const topProducts = async (req, res) => {
  try {
    const { startDate, endDate } = getDateRange(req);
    const limit = req.query.limit || 5;

    let whereClause = "";
    const params = [];

    if (startDate && endDate) {
      whereClause = `
        JOIN invoice i ON i.order_id = od.order_id
        WHERE DATE(i.date_invoice) BETWEEN ? AND ?
      `;
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `
      SELECT
        p.product_id,
        p.product_name,
        p.image,
        SUM(od.qty) AS total_qty,
        SUM(od.qty * od.price) AS total_sales
      FROM order_details od
      JOIN products p ON p.product_id = od.product_id
      ${whereClause}
      GROUP BY p.product_id, p.product_name, p.image
      ORDER BY total_qty DESC
      LIMIT ?
    `,
      [...params, parseInt(limit)],
    );

    res.json(rows);
  } catch (err) {
    console.error("Top products error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch top products", details: err.message });
  }
};

const weeklyReport = async (req, res) => {
  try {
    const { startDate, endDate } = getDateRange(req);

    let whereClause = "WHERE i.date_invoice >= CURDATE() - INTERVAL 7 DAY";
    const params = [];

    if (startDate && endDate) {
      whereClause = "WHERE DATE(i.date_invoice) BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }

    const [rows] = await db.query(
      `
      SELECT
        DATE(i.date_invoice) as date,
        DAYNAME(i.date_invoice) as day,
        SUM(i.totalpayment) as total,
        COUNT(DISTINCT i.order_id) as order_count,
        ROUND(AVG(i.totalpayment), 2) as avg_order_value
      FROM invoice i
      ${whereClause}
      GROUP BY DATE(i.date_invoice), DAYNAME(i.date_invoice)
      ORDER BY date
    `,
      params,
    );

    res.json(rows);
  } catch (err) {
    console.error("Weekly report error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch weekly report", details: err.message });
  }
};

const dailyReport = async (req, res) => {
  try {
    const { startDate } = getDateRange(req);
    const targetDate = startDate || new Date().toISOString().split("T")[0];

    const [rows] = await db.query(
      `
      SELECT 
        HOUR(i.date_invoice) AS hour,
        SUM(i.totalpayment) AS total_sales,
        COUNT(DISTINCT i.order_id) AS order_count,
        ROUND(AVG(i.totalpayment), 2) as avg_order_value
      FROM invoice i
      WHERE DATE(i.date_invoice) = ?
      GROUP BY HOUR(i.date_invoice)
      ORDER BY hour
    `,
      [targetDate],
    );

    res.json(rows);
  } catch (err) {
    console.error("Daily report error:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch daily report", details: err.message });
  }
};

module.exports = {
  summary,
  monthlyChart,
  yearlyChart,
  categorySummary,
  topProducts,
  weeklyReport,
  dailyReport,
};
