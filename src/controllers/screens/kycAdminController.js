
import { pool } from "../../db.js";

// Get pending KYC applications
export const getKycReview = async () => {
  try {
    const result = await pool.query(`
      SELECT
        k.id,
        k."userId",
        k."name" AS "name",
        ud."phone" AS "phone",
        k."nationality" AS "country",
        k."certificateType" AS "document",
        k."certificateNumber" AS "number",
        k."submitted_at" AS "submitted"
      FROM users."kycRequests" k
      INNER JOIN users.userDetails ud
        ON ud."userId"::TEXT = k."userId"::TEXT
      WHERE k."status" = 'pending'
      ORDER BY k."submitted_at" DESC;
    `);

    return {
      statusCode: 200,
      message: "success",
      data: result.rows,
    };
  } catch (error) {
    console.error("Admin KYC Review Error:", error);

    return {
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    };
  }
};


// Approve or reject KYC
export const updateKycStatus = async (payload) => {
  try {
    const { userId, status } = payload;

    if (!userId || !status) {
      return {
        statusCode: 400,
        message: "userId and status are required",
        data: null,
      };
    }

    const normalizedStatus = status.toLowerCase();

    if (!["approved", "rejected"].includes(normalizedStatus)) {
      return {
        statusCode: 400,
        message: "Status must be approved or rejected",
        data: null,
      };
    }
    
    // Update latest pending KYC request
    const updateResult = await pool.query(
      `
        UPDATE users."kycRequests"
        SET "status" = $1
        WHERE id = (
          SELECT id
          FROM users."kycRequests"
          WHERE "userId" = $2
            AND "status" = 'pending'
          ORDER BY "submitted_at" DESC
          LIMIT 1
        )
        RETURNING
          id,
          "userId",
          "status",
          "submitted_at";
      `,
      [normalizedStatus, userId]
    );

    if (updateResult.rows.length === 0) {
      return {
        statusCode: 404,
        message: "No pending KYC request found for this user",
        data: null,
      };
    }

    return {
      statusCode: 200,
      message: `KYC ${normalizedStatus} successfully`,
      data: updateResult.rows[0],
    };
  } catch (error) {
    console.error("Admin KYC Status Update Error:", error);

    return {
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    };
  }
};
