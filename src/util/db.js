const mysql = require("mysql2/promise");
const dotenv = require("dotenv");
dotenv.config();
const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

async function testConnection() {
  let connection;
  try {
    connection = await db.getConnection();
    console.log("Connected to MySQL database.");
  } catch (err) {
    console.error("Database connection error:", err);
    // process.exit(1);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

testConnection();

module.exports = db;
