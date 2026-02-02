const db = require("../util/db");

exports.getHomeData = async (req, res) => {
  try {
    // Run queries in parallel (faster)
    // const [[customerCommend], [featuredCollections], [bestSeller]] =
    const [ [featuredCollections], [bestSeller]] =
      await Promise.all([
        //   db.execute(`
        //   SELECT customer_id, name, description
        //   FROM customers
        //   ORDER BY customer_id DESC
        //   LIMIT 6
        // `),

        db.execute(`
        SELECT id, name, image
        FROM categories
        WHERE special = 1
        ORDER BY id DESC
      `),

        db.execute(`
        SELECT *
        FROM products
        WHERE best_seller = 1
        ORDER BY product_id DESC
      `),
      ]);

    res.json({
      data: {
        // customer_commend: customerCommend,
        featured_collections: featuredCollections,
        best_seller: bestSeller,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: true,
      message: "Failed to load homepage data",
    });
  }
};
