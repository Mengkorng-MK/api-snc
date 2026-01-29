const db = require("../util/db");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const create = async (req, res) => {
    const { movie_name, link_url } = req.body;

    if (!movie_name || !link_url) {
        return res.status(400).json({
            Error: true,
            message: "សូមបញ្ជូលឈ្មោះរឿងឬ Link url!",
        });
    }

    let image = null;
    let connection;

    try {
        connection = await db.getConnection();

        // 1️⃣ Check duplicate category name
        const [exist] = await connection.query(
            "SELECT id FROM movie WHERE movie_name = ? AND is_deleted = FALSE",
            [movie_name],
        );

        if (exist.length > 0) {
            return res.status(409).json({
                Error: true,
                message: `ប្រភេទរឿង ${link_url} មានរួចហើយ`,
            });
        }

        // 2️⃣ Process & compress image
        if (req.file) {
            const uploadDir = path.join(__dirname, "../../uploads/moive");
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

            image = `/uploads/moive/${filename}`;
        }

        // 3️⃣ Insert category
        const [result] = await connection.query(
            `INSERT INTO movie (movie_name, link_url, image, is_deleted)
       VALUES (?, ?, ?, ?)`,
            [movie_name, link_url, image, 0],
        );

        res.status(201).json({
            message: "Category created successfully",
            data: {
                id: result.insertId,
                movie_name,
                link_url,
                image,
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
            "SELECT * FROM movie WHERE is_deleted = FALSE ORDER BY id ASC",
        );
        res.json({
            message: "moive fetched successfully",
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
    const { movie_name, link_url } = req.body;

    if (!movie_name && !link_url) {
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
            "SELECT image FROM movie WHERE id = ? AND is_deleted = FALSE",
            [id],
        );

        if (rows.length === 0) {
            return res.status(404).json({
                Error: true,
                message: `Category with ID ${id} not found.`,
            });
        }

        const oldImage = rows[0].image;

        // 2️⃣ Compress & save new image (if uploaded)
        if (req.file) {
            const uploadDir = path.join(__dirname, "../../uploads/moive");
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

            newImage = `/uploads/moive/${filename}`;
        }

        // 3️⃣ Build update query
        const updates = [];
        const params = [];

        if (movie_name) {
            updates.push("movie_name = ?");
            params.push(movie_name);
        }


        if (link_url !== undefined) {
            updates.push("link_url = ?");
            params.push(link_url);
        }

        if (newImage) {
            updates.push("image = ?");
            params.push(newImage);
        }

        const sql = `
      UPDATE movie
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
                movie_name,
                link_url,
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
            "SELECT image FROM moive WHERE id = ?",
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
            "UPDATE moive SET is_deleted = TRUE WHERE id = ?",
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
