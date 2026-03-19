// Saved stores routes
// - Save a store for a user, list saved stores, and remove saved stores
const express = require("express");


const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

const pool = require("../config/db");

// Save a store for the authenticated user
// - Prevents duplicates via DB unique constraint (handled by error code 23505)
router.post("/", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { store_id } = req.body;

    if (!store_id) {
      return res.status(400).json({
        message: "store_id is required",
      });
    }

    const savedStore = await pool.query(
      "INSERT INTO saved_stores (user_id, store_id) VALUES ($1, $2) RETURNING *",
      [userId, store_id]
    );

    res.status(201).json({
      message: "Store saved successfully",
      savedStore: savedStore.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({
        message: "Store already saved",
      });
    }

    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Get all saved stores for the current authenticated user
router.get("/", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;

    const savedStores = await pool.query(
      `
      SELECT 
        saved_stores.id,
        stores.id AS store_id,
        stores.store_name,
        stores.category,
        stores.address,
        stores.latitude,
        stores.longitude,
        stores.phone_number,
        stores.verified,
        stores.subscription_tier,
        saved_stores.created_at
      FROM saved_stores
      JOIN stores ON saved_stores.store_id = stores.id
      WHERE saved_stores.user_id = $1
      ORDER BY saved_stores.created_at DESC
      `,
      [userId]
    );

    res.json({
      message: "Saved stores fetched successfully",
      savedStores: savedStores.rows,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Remove a saved store for the authenticated user
router.delete("/:storeId", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId } = req.params;

    const deletedStore = await pool.query(
      "DELETE FROM saved_stores WHERE user_id = $1 AND store_id = $2 RETURNING *",
      [userId, storeId]
    );

    if (deletedStore.rows.length === 0) {
      return res.status(404).json({
        message: "Saved store not found",
      });
    }

    res.json({
      message: "Store removed from saved stores",
      removed: deletedStore.rows[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

module.exports = router;