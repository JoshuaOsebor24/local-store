const express = require("express");
const pool = require("../config/db");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    console.log("SEARCH ROUTE HIT:", req.query);
    const { product, query, lat, lng } = req.query;
    const searchTerm = (product || query || "").trim();
    console.log("SEARCH TERM:", searchTerm);

    if (!searchTerm) {
      return res.status(400).json({
        message: "Product query is required",
      });
    }

    // Build dynamic pieces for distance calculation inside SQL
    const params = [`%${searchTerm}%`];
    let distanceSelect = "";
    let priceAndDistanceOrder = "product_variants.price ASC";

    const userLat = lat !== undefined ? parseFloat(lat) : undefined;
    const userLng = lng !== undefined ? parseFloat(lng) : undefined;

    const hasCoords =
      userLat !== undefined &&
      userLng !== undefined &&
      !Number.isNaN(userLat) &&
      !Number.isNaN(userLng);

    if (hasCoords) {
      // Params become: $1 searchTerm, $2 lat, $3 lng
      params.push(userLat, userLng);
      distanceSelect = `
        , SQRT(
            POWER(stores.latitude - $2, 2) +
            POWER(stores.longitude - $3, 2)
          ) * 111 AS distance_km
      `;
      priceAndDistanceOrder = "product_variants.price ASC, distance_km NULLS LAST";
    }

    const searchResult = await pool.query(
      `
      SELECT DISTINCT ON (stores.id, products.id, product_variants.variant_name)
        stores.id AS id,
        stores.store_name,
        stores.category,
        stores.address,
        stores.latitude,
        stores.longitude,
        stores.phone_number,
        stores.verified,
        stores.subscription_tier,
        stores.image_url AS store_image_url,

        products.id AS product_id,
        products.product_name,
        products.description,
        products.image_url,

        product_variants.id AS variant_id,
        product_variants.variant_name,
        product_variants.price,
        product_variants.stock_quantity,
        product_variants.in_stock
        ${distanceSelect}
      FROM products
      JOIN stores ON products.store_id = stores.id
      LEFT JOIN product_variants ON product_variants.product_id = products.id
      WHERE
        products.product_name ILIKE $1
        OR products.description ILIKE $1
        OR stores.store_name ILIKE $1
        OR COALESCE(stores.category, '') ILIKE $1
        OR COALESCE(product_variants.variant_name, '') ILIKE $1
        -- Tags removed to avoid type issues; add back when schema confirmed.
      ORDER BY
        stores.id,
        products.id,
        product_variants.variant_name,
        ${priceAndDistanceOrder}
      `,
      params
    );

    console.log("SEARCH ROW COUNT:", searchResult.rowCount);
    console.log("SEARCH SAMPLE ROWS (max 5):", searchResult.rows.slice(0, 5));

    let results = searchResult.rows.map((item) => ({
      id: item.id, // store id
      store_id: item.id,
      store_name: item.store_name,
      category: item.category,
      address: item.address,
      latitude: item.latitude,
      longitude: item.longitude,
      phone_number: item.phone_number,
      verified: item.verified,
      subscription_tier: item.subscription_tier,

      product_id: item.product_id,
      product_name: item.product_name,
      description: item.description,

      variant: item.variant_name,
      variant_name: item.variant_name,
      price: item.price,
      quantity: item.stock_quantity || null,
      in_stock: item.in_stock || null,

      image_url: item.image_url || item.store_image_url || null,
      distance_km: item.distance_km ?? null,
      distance:
        item.distance_km !== undefined && item.distance_km !== null
          ? `${Number(item.distance_km).toFixed(2)} km away`
          : "",
    }));

    // Sort by nearest if distance is available
    results.sort((a, b) => {
      if (a.distance_km == null) return 1;
      if (b.distance_km == null) return -1;
      return a.distance_km - b.distance_km;
    });

    res.json({
      message: "Search completed successfully",
      results,
    });
  } catch (error) {
    console.error("Search route error:", error?.message || error);
    res.status(500).json({
      message: "Something went wrong",
      error: error?.message || "Unknown error",
    });
  }
});

module.exports = router;
