
// const mysql = require("mysql2/promise");
// const dotenv = require("dotenv");
// dotenv.config();
// let pool;
// async function createPool() {
//   const isProd = process.env.NODE_ENV === "production";
//   const baseConfig = {
//     host: "localhost",
//     user: "root",
//     password: "",
//     database: "baziuum0bozaf4lpwbmp",
//     waitForConnections: true,
//     connectionLimit: 10,
//     queueLimit: 0,
//   }

//   const ports = isProd
//     ? [Number(process.env.DB_PORT_PROD || 3306)]
//     : [3306, 3307];

//   for (const port of ports) {
//     try {
//       const pool = mysql.createPool({
//         ...baseConfig,
//         port,
//         waitForConnections: true,
//         connectionLimit: 10,
//         queueLimit: 0,
//       });

//       const conn = await pool.getConnection();
//       conn.release();

//       console.log(`✅ MySQL connected (${isProd ? "prod" : "local"}) on port ${port}`);
//       return pool;
//     } catch (err) {
//       console.warn(`❌ MySQL failed on port ${port}: ${err.message}`);
//     }
//   }

//   console.error("🚨 MySQL connection failed on all ports");
//   process.exit(1);
// }

// // INIT
// (async () => {
//   pool = await createPool();
// })();

// module.exports = {
//   query: (...args) => pool.query(...args),
//   execute: (...args) => pool.execute(...args),
//   getConnection: () => pool.getConnection(),
// };

const mysql = require("mysql2/promise"); // Use promise-based mysql2
const dotenv = require("dotenv");
dotenv.config();

// Create Connection Pool
const db = mysql.createPool({
  // host: process.env.DB_HOST_PROD,
  // user: process.env.DB_USER_PROD,
  // password: process.env.DB_PASS_PROD,
  // database: process.env.DB_NAME_PROD,
  // port: process.env.DB_PORT_PROD,
  // waitForConnections: true,
  // connectionLimit: 5, // Set connection limit
  // queueLimit: 0,
  // dateStrings: true, // Retus
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});
// const db = mysql.createPool({
//   host: "localhost", // Change this if your database is hosted elsewhere
//   user: "root", // Replace with your database username

//   password: "", // Replace with your database password
//   database: "jewelry", // Your database name
// });
// Function to test the connection
async function testConnection() {
  let connection;
  try {
    connection = await db.getConnection();
    console.log("Connected to MySQL database.");
  } catch (err) {
    console.error("Database connection error:", err);
    process.exit(1); // Exit the application if there’s a connection error
  } finally {
    if (connection) {
      connection.release(); // Release the connection back to the pool
    }
  }
}

// Call the test connection function
testConnection();

module.exports = db;
