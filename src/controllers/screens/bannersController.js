
import { pool } from "../../db.js";

// Get all banners for Admin
export const getAdminBanners = async () => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        kind,
        title,
        subtitle,
        is_live,
        sort_order
      FROM admin.banners
      ORDER BY
        kind ASC,
        sort_order ASC;
    `);

    return {
      statusCode: 200,
      message: "success",
      data: result.rows,
    };
  } catch (error) {
    console.error("Get Admin Banners Error:", error);

    return {
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    };
  }
};

// Update banner based on ID
export const updateAdminBanner = async (payload) => {
  try {
    const { id, kind, title, subtitle, is_live, sort_order } = payload;

    if (!id) {
      return {
        statusCode: 400,
        message: "Banner ID is required",
        data: null,
      };
    }

    // Check whether the banner exists
    const existingBanner = await pool.query(
      `
        SELECT id
        FROM admin.banners
        WHERE id = $1;
      `,
      [id]
    );

    if (existingBanner.rows.length === 0) {
      return {
        statusCode: 404,
        message: "Banner not found",
        data: null,
      };
    }

    // Update only the fields provided in the payload
    const updateResult = await pool.query(
      `
        UPDATE admin.banners
        SET
          kind = COALESCE($2, kind),
          title = COALESCE($3, title),
          subtitle = COALESCE($4, subtitle),
          is_live = COALESCE($5, is_live),
          sort_order = COALESCE($6, sort_order)
        WHERE id = $1
        RETURNING
          id,
          kind,
          title,
          subtitle,
          is_live,
          sort_order;
      `,
      [
        id,
        kind ?? null,
        title ?? null,
        subtitle ?? null,
        is_live ?? null,
        sort_order ?? null,
      ]
    );

    return {
      statusCode: 200,
      message: "Banner updated successfully",
      data: updateResult.rows[0],
    };
  } catch (error) {
    console.error("Update Admin Banner Error:", error);

    return {
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    };
  }
};
