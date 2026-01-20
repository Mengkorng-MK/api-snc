const categories_controller = require("../controller/categories.controller");
const JWT_SECRET = process.env.JWT_SECRET;
const jwt = require("jsonwebtoken");
const uploadCategory = require("../util/middleware/uploadCategory");
function verifyToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    if (!authHeader) {
        return res.status(403).json({ error: "No token provided." });
    }
    const token = authHeader.split(" ")[1];
    if (!token) {
        return res.status(403).json({ error: "Token format invalid." });
    }
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(401).json({ error: "Invalid token." });
        }
        req.user = decoded;
        next();
    });
}
const categories = (app) => {
    app.get("/api/categories", categories_controller.getall);
    app.post("/api/categories", uploadCategory, categories_controller.create);
    app.put("/api/categories/:id", uploadCategory, categories_controller.update);
    app.delete("/api/categories/:id", categories_controller.remove);
};
module.exports = categories;
