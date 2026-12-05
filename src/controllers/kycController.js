
import { pool } from "../db.js";

export const submitKycRequest = async (req, res) => {
  try {
    const {
      userId,
      nationality,
      name,
      certificateType,
      certificateNumber,
    } = req.body;

    if (
      !userId ||
      !nationality?.trim() ||
      !name?.trim() ||
      !certificateType?.trim() ||
      !certificateNumber?.trim()
    ) {
      return res.status(400).json({
        statusCode: 400,
        message: "All fields are required",
        data: null,
      });
    }

    const result = await pool.query(
      `INSERT INTO users."kycRequests"
        ("userId", "nationality", "name", "certificateType",
         "certificateNumber", "status", "submitted_at")
       VALUES ($1, $2, $3, $4, $5, 'pending', NOW())
       RETURNING
         id,
         "userId",
         "nationality",
         "name",
         "certificateType",
         "status",
         "submitted_at"`,
      [
        String(userId),
        nationality.trim(),
        name.trim(),
        certificateType.trim(),
        certificateNumber.trim(),
      ]
    );

    return res.status(201).json({
      statusCode: 201,
      message: "KYC submitted successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Submit KYC Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal server error",
      data: null,
    });
  }
};
