
import { pool } from "../../db.js";
import { avengersQueries, userQueries, adminQueries } from "../../helpers/queries.js";

export const profileHandler = async (userId) => {
  try {
    const userResult = await pool.query(userQueries.getUserById, [userId]);
    const adminData = await pool.query(adminQueries.getMaster);
    if (userResult.rows.length === 0) {
      return {
        statusCode: 404,
        message: "User not found",
        data: null,
      };
    }

    const user = userResult.rows[0];
    const admin = adminData.rows[0];
    const [earningsResult, kycResult] = await Promise.all([
      pool.query(avengersQueries.getProfileEarnings, [userId]),
      pool.query(avengersQueries.getKycData, [userId]),
    ]);

    const earnings = earningsResult.rows[0] || {};
    const kyc = kycResult.rows[0];

    return {
      statusCode: 200,
      message: "success",
      data: {
        countryCode: user.countryCode || "",
        phoneNumber: user.phone || "",
        userId: user.userId,
        todaysEarnings: Number(earnings.todaysEarnings || 0),
        cumulativeIncome: Number(earnings.cumulativeIncome || 0),
        telegramLinkOne:admin.telegramLinkOne,
        telegramLinkTwo:admin.telegramLinkTwo,
        telegramLinkThree:admin.telegramLinkThree,
        telegramLinkFour:admin.telegramLinkFour,
        kycData: kyc
          ? {
              id: kyc.id,
              nationality: kyc.nationality,
              name: kyc.name,
              certificateType: kyc.certificateType,
              certificateNumber: kyc.certificateNumber,
              status: kyc.status,
              submitted_at: kyc.submitted_at,
            }
          : {
              status: "Not Submited",
            },
      },
    };
  } catch (error) {
    console.error("Profile API Error:", error);

    return {
      statusCode: 500,
      message: "Internal server error",
      data: null,
    };
  }
};
