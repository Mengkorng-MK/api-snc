
const mysql = require("mysql2/promise");
const dotenv = require("dotenv");
dotenv.config();
let pool;
async function createPool() {
  const isProd = process.env.NODE_ENV === "production";

  const baseConfig = {

    host: "localhost",
    user: "root",
    password: "",
    database: "baziuum0bozaf4lpwbmp",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  }

  const ports = isProd
    ? [Number(process.env.DB_PORT_PROD || 3306)]
    : [3306, 3307];

  for (const port of ports) {
    try {
      const pool = mysql.createPool({
        ...baseConfig,
        port,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
      });

      const conn = await pool.getConnection();
      conn.release();

      console.log(`✅ MySQL connected (${isProd ? "prod" : "local"}) on port ${port}`);
      return pool;
    } catch (err) {
      console.warn(`❌ MySQL failed on port ${port}: ${err.message}`);
    }
  }

  console.error("🚨 MySQL connection failed on all ports");
  process.exit(1);
}

// INIT
(async () => {
  pool = await createPool();
})();

module.exports = {
  query: (...args) => pool.query(...args),
  execute: (...args) => pool.execute(...args),
  getConnection: () => pool.getConnection(),
};
