// Load environment variables first
require("dotenv").config();

// Core packages
const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

// DB pool from config
const pool = require("./config/db");

// Initialize app
const app = express();

/*
--------------------------------
DATABASE CONNECTION
--------------------------------
*/
const logDbStartupCheck = async () => {
  const timeoutMs = 3000;
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("startup DB check timeout")), timeoutMs),
  );

  try {
    await Promise.race([pool.query("SELECT 1"), timeout]);
    console.log("PostgreSQL reachable via DATABASE_URL");
  } catch (err) {
    console.warn("PostgreSQL NOT reachable at startup", {
      using: "DATABASE_URL",
      error: err?.code || err?.message || err,
    });
  }
};

logDbStartupCheck();

/*
--------------------------------
MIDDLEWARE
--------------------------------
*/

// Enable CORS
app.use(cors());

// Parse JSON bodies
app.use(express.json());

// Request logger
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// Rate limiter (disabled in development)
if (process.env.NODE_ENV === "production") {
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 1000,
    message: {
      message: "Too many requests, please try again later.",
    },
  });

  app.use(apiLimiter);
}

/*
--------------------------------
ROUTES
--------------------------------
*/

const authRoutes = require("./routes/auth");
const savedStoresRoutes = require("./routes/savedStores");
const storesRoutes = require("./routes/stores");
const productsRoutes = require("./routes/products");
const variantsRoutes = require("./routes/variants");
const searchRoutes = require("./routes/search");

app.use("/auth", authRoutes);
app.use("/saved-stores", savedStoresRoutes);
app.use("/stores", storesRoutes);
app.use("/products", productsRoutes);
app.use("/variants", variantsRoutes);
app.use("/search", searchRoutes);

/*
--------------------------------
HEALTH CHECK ROUTES
--------------------------------
*/

// Simple backend check
app.get("/", (req, res) => {
  res.send("Backend running");
});

// Database check
app.get("/db-test", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({
      message: "Database connected",
      time: result.rows[0],
    });
  } catch (err) {
    console.error("DB test failed:", err);
    res.status(500).json({
      message: "Database connection failed",
      error: err?.message || String(err),
    });
  }
});

/*
--------------------------------
GLOBAL ERROR HANDLER
--------------------------------
*/

app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(500).json({
    message: "Internal server error",
  });
});

/*
--------------------------------
START SERVER
--------------------------------
*/

const PORT = process.env.PORT || 5050;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on port ${PORT}`);
});