const JWT_SECRET = process.env.JWT_SECRET;
const jwt = require("jsonwebtoken");
const create_order = require("../controller/order.controller");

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

const order = (app) => {
  app.post("/api/create-order", verifyToken, create_order.create);
};

module.exports = order;
