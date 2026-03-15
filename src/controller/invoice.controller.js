const db = require("../util/db");

const getall = async (req, res) => {
  let connection;
  try {
    connection = await db.getConnection();

    // 1. Fetch all orders with details and invoice (without diamonds)
    const [orders] = await connection.query(`
     SELECT 
    i.id AS invoice_id,
    i.date_invoice,
    i.totalpayment,
    i.discount,
    i.discount_money,
    i.deposit,
    i.lack_of_money,
    i.fees,
    o.customer_name,
    o.phone,
    o.address,
    od.product_id,
    COALESCE(p.product_name, 'Deleted Product') AS product_name,
    d.qtyDiamond,
    d.weightDiamond,
    d.sizeDiamond,
    d.typeDiamond,
    d.unit_priceDiamond,
    d.totalPriceDiamond
FROM invoice i
INNER JOIN orders o ON i.order_id = o.order_id
INNER JOIN order_details od ON od.order_id = o.order_id
LEFT JOIN order_diamonds d ON d.order_detail_id = od.order_detail_id
LEFT JOIN products p ON p.id = od.product_id
ORDER BY i.id DESC;

    `);

    // 2. Fetch all diamonds separately
    const [diamonds] = await connection.query(`
      SELECT * FROM order_diamonds
    `);
    const diamondsByProductId = {};
    for (const d of diamonds) {
      if (!diamondsByProductId[d.product_id]) {
        diamondsByProductId[d.product_id] = [];
      }
      diamondsByProductId[d.product_id].push(d);
    }

    // Then assign diamonds to each order detail
    const ordersWithDiamonds = orders.map((row) => {
      return {
        ...row,
        diamonds: diamondsByProductId[row.product_id] || [],
      };
    });

    // Send result
    res.json({ list: ordersWithDiamonds });
  } catch (err) {
    res.status(500).json({ Error: true, message: err.message });
  } finally {
    if (connection) connection.release();
  }
};
const getAllInvoices = async (req, res) => {
  let connection;
  try {
    connection = await db.getConnection();

    // Fetch invoice + product + diamond info
    const [rows] = await connection.query(`
  SELECT 
    i.id AS invoice_id,
    i.date_invoice,
    i.totalpayment,
    i.discount,
    i.discount_money,
    i.deposit,
    i.lack_of_money,
    i.fees,
    i.feesDiscountType,
    i.feesDiscountValue,
    i.totalFeesPriceDiscount,

    -- Customer info from customers table
    c.full_name,
    c.phone,
    c.address,

    od.price,
    od.total_price,
    od.totalPrice_of_product,
    od.total_order_price_of_product,
    od.weight,
    od.qty,

    od.product_id,
    COALESCE(p.product_name, 'Deleted Product') AS product_name,

    d.qtyDiamond,
    d.weightDiamond,
    d.sizeDiamond,
    d.typeDiamond,
    d.unit_priceDiamond,
    d.totalPriceDiamond,
    d.total_price_of_Diamond,
    d.discountType,
    d.discountValue

  FROM invoice i
  INNER JOIN orders o 
    ON i.order_id = o.order_id
  INNER JOIN order_details od 
    ON od.order_id = o.order_id
  LEFT JOIN products p 
    ON p.product_id = od.product_id
  LEFT JOIN order_diamonds d 
    ON d.order_detail_id = od.order_detail_id
  LEFT JOIN customers c
    ON c.customer_id = o.customer_id
  ORDER BY i.id DESC
`);
    if (!rows.length) return res.json({ list: [] });

    // Group into invoices
    const invoicesMap = {};

    for (const row of rows) {
      if (!invoicesMap[row.invoice_id]) {
        invoicesMap[row.invoice_id] = {
          invoice_id: row.invoice_id,
          date_invoice: row.date_invoice,
          totalpayment: row.totalpayment,
          discount: row.discount,
          discount_money: row.discount_money,
          deposit: row.deposit,
          lack_of_money: row.lack_of_money,
          fees: row.fees,
          feesDiscountType: rows[0].feesDiscountType,
          feesDiscountValue: rows[0].feesDiscountValue,
          totalFeesPriceDiscount: rows[0].totalFeesPriceDiscount,
          customer_name: row.full_name,
          phone: row.phone,
          address: row.address,
          products: [],
        };
      }

      const invoice = invoicesMap[row.invoice_id];

      // Find existing product in this invoice
      let product = invoice.products.find(
        (p) => p.product_id === row.product_id,
      );
      if (!product) {
        product = {
          product_id: row.product_id,
          product_name: row.product_name,
          price: row.price,
          total_price: row.total_price,
          totalPrice_of_product: row.totalPrice_of_product,
          total_order_price_of_product: row.total_order_price_of_product,
          weight: row.weight,
          qty: row.qty,
          diamonds: [],
        };
        invoice.products.push(product);
      }

      // Add diamond data if exists
      if (
        row.qtyDiamond !== null ||
        row.weightDiamond !== null ||
        row.sizeDiamond !== null
      ) {
        product.diamonds.push({
          qty: row.qtyDiamond,
          weight: row.weightDiamond,
          size: row.sizeDiamond,
          type: row.typeDiamond,
          unit_price: row.unit_priceDiamond,
          total_price: row.totalPriceDiamond,
          total_price_of_Diamond: row.total_price_of_Diamond,
          discountType: row.discountType,
          discountValue: row.discountValue,
        });
      }
    }

    const invoices = Object.values(invoicesMap);

    res.json({ list: invoices });
  } catch (error) {
    res.status(500).json({ error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};

const getOneInvoice = async (req, res) => {
  let connection;
  try {
    const { id } = req.params;

    connection = await db.getConnection();

    const [rows] = await connection.query(
      `
      SELECT 
        i.id AS invoice_id,
        i.date_invoice,
        i.totalpayment,
        i.discount,
        i.discount_money,
        i.deposit,
        i.lack_of_money,
        i.fees,
        i.feesDiscountType,
        i.feesDiscountValue,
        i.totalFeesPriceDiscount,

        c.full_name,
        c.phone,
        c.address,

        od.price,
        od.total_price,
        od.totalPrice_of_product,
        od.total_order_price_of_product,
        od.weight,
        od.qty,
        od.fees,
        od.discount_fees,
        od.discount_fees_type,

        od.product_id,
        COALESCE(p.product_name, 'Deleted Product') AS product_name,

        d.qtyDiamond,
        d.weightDiamond,
        d.sizeDiamond,
        d.typeDiamond,
        d.unit_priceDiamond,
        d.totalPriceDiamond,
        d.total_price_of_Diamond,
        d.discountType,
        d.discountValue

      FROM invoice i
      INNER JOIN orders o 
        ON i.order_id = o.order_id
      INNER JOIN order_details od 
        ON od.order_id = o.order_id
      LEFT JOIN products p 
        ON p.product_id = od.product_id
      LEFT JOIN order_diamonds d 
        ON d.order_detail_id = od.order_detail_id
      LEFT JOIN customers c
        ON c.customer_id = o.customer_id
      WHERE i.id = ?
      `,
      [id],
    );

    if (!rows.length) {
      return res.status(404).json({
        error: true,
        message: "Invoice not found",
      });
    }

    const invoice = {
      invoice_id: rows[0].invoice_id,
      date_invoice: rows[0].date_invoice,
      totalpayment: rows[0].totalpayment,
      discount: rows[0].discount,
      discount_money: rows[0].discount_money,
      deposit: rows[0].deposit,
      lack_of_money: rows[0].lack_of_money,
      fees: rows[0].fees,
      feesDiscountType: rows[0].feesDiscountType,
      feesDiscountValue: rows[0].feesDiscountValue,
      totalFeesPriceDiscount: rows[0].totalFeesPriceDiscount,
      customer_name: rows[0].full_name,
      phone: rows[0].phone,
      address: rows[0].address,
      products: [],
    };

    for (const row of rows) {
      // console.log(row, "row");

      let product = invoice.products.find(
        (p) => p.product_id === row.product_id,
      );

      if (!product) {
        product = {
          product_id: row.product_id,
          product_name: row.product_name,
          fees: row.fees,
          price: row.price,
          discount_fees: row.discount_fees,
          discount_fees_type: row.discount_fees_type,
          total_price: row.total_price,
          totalPrice_of_product: row.totalPrice_of_product,
          total_order_price_of_product: row.total_order_price_of_product,
          weight: row.weight,
          qty: row.qty,
          diamonds: [],
        };

        invoice.products.push(product);
      }

      if (
        row.qtyDiamond !== null ||
        row.weightDiamond !== null ||
        row.sizeDiamond !== null
      ) {
        product.diamonds.push({
          qty: row.qtyDiamond,
          weight: row.weightDiamond,
          size: row.sizeDiamond,
          type: row.typeDiamond,
          unit_price: row.unit_priceDiamond,
          total_price: row.totalPriceDiamond,
          total_price_of_Diamond: row.total_price_of_Diamond,
          discountType: row.discountType,
          discountValue: row.discountValue,
        });
      }
    }

    res.json({ data: invoice });
  } catch (error) {
    res.status(500).json({
      error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

const getFilteredInvoices = async (req, res) => {
  const search = req.query.search || ""; // e.g. /invoices?search=John

  let connection;

  try {
    connection = await db.getConnection();

    // Use % wildcard to allow partial matching
    const searchTerm = `%${search}%`;

    const [rows] = await connection.query(
      `
      SELECT 
        i.id AS invoice_id,
        i.date_invoice,
        i.totalpayment,
        i.discount,
        i.discount_money,
        i.deposit,
        i.lack_of_money,
        i.fees,
        o.customer_name,
        o.phone,
        o.address,
        od.product_id,
        COALESCE(p.product_name, 'Deleted Product') AS product_name,
        od.qtyDiamond,
        od.weightDiamond,
        od.sizeDiamond,
        od.typeDiamond,
        od.unit_priceDiamond,
        od.totalPriceDiamond
      FROM invoice i
      INNER JOIN orders o ON i.order_id = o.order_id
      INNER JOIN order_details od ON od.order_id = o.order_id
      LEFT JOIN products p ON p.id = od.product_id
      WHERE o.customer_name LIKE ? OR o.phone LIKE ? OR i.date_invoice LIKE ?
      ORDER BY i.id DESC
    `,
      [searchTerm, searchTerm, searchTerm],
    );

    if (!rows.length) {
      return res.json({ list: [] });
    }

    // Group invoices with products and diamonds same as before
    const invoicesMap = {};

    for (const row of rows) {
      if (!invoicesMap[row.invoice_id]) {
        invoicesMap[row.invoice_id] = {
          invoice_id: row.invoice_id,
          date_invoice: row.date_invoice,
          totalpayment: row.totalpayment,
          discount: row.discount,
          discount_money: row.discount_money,
          deposit: row.deposit,
          lack_of_money: row.lack_of_money,
          fees: row.fees,
          customer_name: row.customer_name,
          phone: row.phone,
          address: row.address,
          products: [],
        };
      }

      const invoice = invoicesMap[row.invoice_id];

      let product = invoice.products.find(
        (p) => p.product_id === row.product_id,
      );
      if (!product) {
        product = {
          product_id: row.product_id,
          product_name: row.product_name,
          diamonds: [],
        };
        invoice.products.push(product);
      }

      if (row.qtyDiamond || row.weightDiamond) {
        product.diamonds.push({
          qty: row.qtyDiamond,
          weight: row.weightDiamond,
          size: row.sizeDiamond,
          type: row.typeDiamond,
          unit_price: row.unit_priceDiamond,
          total_price: row.totalPriceDiamond,
        });
      }
    }

    res.json({ list: Object.values(invoicesMap) });
  } catch (err) {
    res.status(500).json({ error: true, message: err.message });
  } finally {
    if (connection) connection.release();
  }
};
const searchInvoices = async (req, res) => {
  let connection;
  try {
    connection = await db.getConnection();
    const { q, date_invoice } = req.query;

    const conditions = [];
    const values = [];

    if (q) {
      conditions.push(
        `(o.customer_name LIKE ? OR o.phone LIKE ? OR i.id LIKE ?)`,
      );
      values.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    if (date_invoice) {
      conditions.push(`DATE(i.date_invoice) = ?`);
      values.push(date_invoice);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const [rows] = await connection.query(
      `
      SELECT 
        i.id AS invoice_id,
        i.date_invoice,
        i.totalpayment,
        i.discount,
        i.discount_money,
        i.deposit,
        i.lack_of_money,
        i.fees,
        i.feesDiscountType,
        i.feesDiscountValue,
        i.totalFeesPriceDiscount,
        o.customer_name,
        o.phone,
        o.address,
        od.price,
        od.total_price,
        od.totalPrice_of_product,
        od.total_order_price_of_product,
        od.weight,
        od.qty,
        od.product_id,
        COALESCE(p.product_name, 'Deleted Product') AS product_name,
        d.qtyDiamond,
        d.weightDiamond,
        d.sizeDiamond,
        d.typeDiamond,
        d.unit_priceDiamond,
        d.totalPriceDiamond,
        d.total_price_of_Diamond,
        d.discountType,
        d.discountValue
      FROM invoice i
      INNER JOIN orders o ON i.order_id = o.order_id
      INNER JOIN order_details od ON od.order_id = o.order_id
      LEFT JOIN products p ON p.product_id = od.product_id
      LEFT JOIN order_diamonds d ON d.order_detail_id = od.order_detail_id
      ${whereClause}
      ORDER BY i.id DESC
      `,
      values,
    );

    if (!rows.length) return res.json({ list: [] });

    // Group results same as before
    const invoicesMap = {};
    for (const row of rows) {
      if (!invoicesMap[row.invoice_id]) {
        invoicesMap[row.invoice_id] = {
          invoice_id: row.invoice_id,
          date_invoice: row.date_invoice,
          totalpayment: row.totalpayment,
          discount: row.discount,
          discount_money: row.discount_money,
          deposit: row.deposit,
          lack_of_money: row.lack_of_money,
          fees: row.fees,
          feesDiscountType: row.feesDiscountType,
          feesDiscountValue: row.feesDiscountValue,
          totalFeesPriceDiscount: row.totalFeesPriceDiscount,
          customer_name: row.customer_name,
          phone: row.phone,
          address: row.address,
          products: [],
        };
      }

      const invoice = invoicesMap[row.invoice_id];
      let product = invoice.products.find(
        (p) => p.product_id === row.product_id,
      );
      if (!product) {
        product = {
          product_id: row.product_id,
          product_name: row.product_name,
          price: row.price,
          total_price: row.total_price,
          totalPrice_of_product: row.totalPrice_of_product,
          total_order_price_of_product: row.total_order_price_of_product,
          weight: row.weight,
          qty: row.qty,
          diamonds: [],
        };
        invoice.products.push(product);
      }

      if (
        row.qtyDiamond !== null ||
        row.weightDiamond !== null ||
        row.sizeDiamond !== null
      ) {
        product.diamonds.push({
          qty: row.qtyDiamond,
          weight: row.weightDiamond,
          size: row.sizeDiamond,
          type: row.typeDiamond,
          unit_price: row.unit_priceDiamond,
          total_price: row.totalPriceDiamond,
          total_price_of_Diamond: row.total_price_of_Diamond,
          discountType: row.discountType,
          discountValue: row.discountValue,
        });
      }
    }

    res.json({ list: Object.values(invoicesMap) });
  } catch (error) {
    res.status(500).json({ error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};

module.exports = {
  getall,
  getOneInvoice,
  getFilteredInvoices,
  getAllInvoices,
  searchInvoices,
};
