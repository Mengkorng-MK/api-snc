const db = require("../util/db");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const cloudinary = require('../../cloudinary');

const create = async (req, res) => {
  const { name, description, special } = req.body;

  if (!name) {
    return res.status(400).json({
      Error: true,
      message: "សូមបញ្ជូលឈ្មោះប្រភេទផលិតផល!",
    });
  }

  let image = null;
  let connection;

  try {
    connection = await db.getConnection();

    // 1️⃣ Check duplicate category name
    const [exist] = await connection.query(
      "SELECT id FROM categories WHERE name = ? AND is_deleted = FALSE",
      [name],
    );

    if (exist.length > 0) {
      return res.status(409).json({
        Error: true,
        message: `ប្រភេទផលិតផល ${name} មានរួចហើយ`,
      });
    }

    // 2️⃣ Process & compress image
    // if (req.file) {
    //   const uploadDir = path.join(__dirname, "../../uploads/categories");
    //   if (!fs.existsSync(uploadDir)) {
    //     fs.mkdirSync(uploadDir, { recursive: true });
    //   }

    //   const filename =
    //     Date.now() + "-" + Math.round(Math.random() * 1e9) + ".jpg";
    //   const outputPath = path.join(uploadDir, filename);

    //   await sharp(req.file.buffer)
    //     .resize({ width: 800 }) // resize
    //     .jpeg({ quality: 70 }) // compress
    //     .toFile(outputPath);

    //   image = `/uploads/categories/${filename}`;
    // }
    // ✅ Upload image to Cloudinary
    if (req.file) {
      const base64 = req.file.buffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "catagory",
        transformation: [
          { width: 800, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      });

      image = uploadResult.secure_url;
    }

    // 3️⃣ Insert category
    const [result] = await connection.query(
      `INSERT INTO categories (name, description, image,special, is_deleted)
       VALUES (?, ?, ?, ?,?)`,
      [name, description || null, image, special, 0],
    );

    res.status(201).json({
      message: "Category created successfully",
      data: {
        id: result.insertId,
        name,
        description,
        image,
        special,
      },
    });
  } catch (error) {
    console.error("Create category error:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};
const getall = async (req, res) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      "SELECT * FROM categories WHERE is_deleted = FALSE ORDER BY id ASC",
    );
    res.json({
      message: "Categories fetched successfully",
      data: rows,
    });
  } catch (error) {
    console.error("Error in getall:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

const update = async (req, res) => {
  const { id } = req.params;
  const { name, description, special } = req.body;

  if (!name && !description && !special && !req.file) {
    return res.status(400).json({
      Error: true,
      message: "At least one field is required to update.",
    });
  }

  let connection;
  let newImage = null;

  try {
    connection = await db.getConnection();

    // 1️⃣ Get existing category
    const [rows] = await connection.query(
      "SELECT image FROM categories WHERE id = ? AND is_deleted = FALSE",
      [id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        Error: true,
        message: `Category with ID ${id} not found.`,
      });
    }



    // 2️⃣ Compress & save new image (if uploaded)
    // if (req.file) {
    //   const uploadDir = path.join(__dirname, "../../uploads/categories");
    //   if (!fs.existsSync(uploadDir)) {
    //     fs.mkdirSync(uploadDir, { recursive: true });
    //   }

    //   const filename =
    //     Date.now() + "-" + Math.round(Math.random() * 1e9) + ".jpg";
    //   const outputPath = path.join(uploadDir, filename);

    //   await sharp(req.file.buffer)
    //     .resize({ width: 800 })
    //     .jpeg({ quality: 70 })
    //     .toFile(outputPath);

    //   newImage = `/uploads/categories/${filename}`;
    // }
    const oldImage = rows[0].image; // Cloudinary URL

    // 2️⃣ Upload new image to Cloudinary (if exists)
    if (req.file) {
      const base64 = req.file.buffer.toString("base64");
      const dataURI = `data:${req.file.mimetype};base64,${base64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: "catagory",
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

    if (name) {
      updates.push("name = ?");
      params.push(name);
    }
    if (special !== undefined) {
      updates.push("special = ?");
      params.push(special);
    }

    if (description !== undefined) {
      updates.push("description = ?");
      params.push(description);
    }

    if (newImage) {
      updates.push("image = ?");
      params.push(newImage);
    }

    const sql = `
      UPDATE categories
      SET ${updates.join(", ")}
      WHERE id = ? AND is_deleted = FALSE
    `;
    params.push(id);

    const [result] = await connection.query(sql, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: "Update failed. Category not found.",
      });
    }

    // 4️⃣ Delete old image after successful update
    if (newImage && oldImage) {
      const oldImagePath = path.join(__dirname, "../../", oldImage);
      fs.unlink(oldImagePath, (err) => {
        if (err) {
          console.warn("⚠️ Old image not deleted:", err.message);
        }
      });
    }

    res.json({
      message: "Category updated successfully",
      data: {
        id,
        name,
        description,
        image: newImage || oldImage,
      },
    });
  } catch (error) {
    console.error("Error in update category:", error);
    res.status(500).json({
      Error: true,
      message: error.message,
    });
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
      "SELECT image FROM categories WHERE id = ?",
      [id],
    );
    if (rows.length === 0) {
      return res
        .status(404)
        .json({ Error: true, message: "Categories not found." });
    }

    const imagePath = rows[0].image; // e.g., /uploads/products/xxx.jpg

    // 2️⃣ Mark product as deleted
    const [result] = await connection.query(
      "UPDATE categories SET is_deleted = TRUE WHERE id = ?",
      [id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        Error: true,
        message: "Categories not found or already deleted.",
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
      id: id,
    });
  } catch (error) {
    console.error("Error in remove function:", error);
    res.status(500).json({ Error: true, message: error.message });
  } finally {
    if (connection) connection.release();
  }
};
module.exports = {
  create,
  getall,
  update,
  remove,
};
