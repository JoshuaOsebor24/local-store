const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  application_name: "neara-backend",
  connectionTimeoutMillis: 10000,
  idle_in_transaction_session_timeout: 15000,
  idleTimeoutMillis: 30000,
  max: 5,
  query_timeout: 15000,
  statement_timeout: 15000,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error", {
    code: error?.code,
    message: error?.message || String(error),
    stack: error?.stack,
  });
});

module.exports = pool;
