const mysql = require("mysql2/promise");
const dotenv = require("dotenv");

dotenv.config();

let db; // pool reference

async function createPool() {
  const config = {
    host: "localhost",
    user: "root",
    password: "",
    database: "baziuum0bozaf4lpwbmp",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  };

  const ports = [Number(process.env.DB_PORT), 3306, 3307].filter(Boolean);

  for (const port of ports) {
    try {
      const pool = mysql.createPool({ ...config, port });

      // Test connection
      const conn = await pool.getConnection();
      conn.release();

      console.log(`✅ MySQL connected on port ${port}`);
      return pool;
    } catch (err) {
      console.warn(`❌ MySQL failed on port ${port}`);
    }
  }

  console.error("🚨 MySQL connection failed on all ports");
  process.exit(1);
}

// 🔥 Create pool immediately (IMPORTANT)
(async () => {
  db = await createPool();
})();

module.exports = {
  query: (...args) => db.query(...args),
  execute: (...args) => db.execute(...args),
  getConnection: () => db.getConnection(),
};
