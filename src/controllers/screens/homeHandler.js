
import { pool } from "../../db.js";
import { avengersQueries } from "../../helpers/queries.js";

export const handleHomeScreen = async (userId) => {
  try {
    // 1. Ensure wallet exists
    await pool.query(avengersQueries.createWalletIfNotExists, [userId]);

    // 2. Fetch wallet summary
    const walletResult = await pool.query(
      avengersQueries.getWalletSummary,
      [userId]
    );

    const wallet = walletResult.rows[0] || {};

    // 3. Fetch user referral code and email
    const userResult = await pool.query(
      avengersQueries.getUserReferralCode,
      [userId]
    );

    const user = userResult.rows[0];

    if (!user) {
      throw new Error("User not found");
    }

    // 4. Fetch all banners
    const bannersResult = await pool.query(
      `SELECT * FROM admin.banners`
    );

    // 5. Build referral link
    const refferalLink = `${process.env.FRONTEND_URL}/reg?tid=${user.refferalCode}`;

    // 6. Final response
    return {
      statusCode: 200,
      message: "success",
      data: {
        totalDeposits: Number(wallet.totalDeposits||0) + Number(wallet.adminWallet || 0) ?? 0,
        userTodaysCommission: wallet.usersTodaysCommission ?? 0,
        refferalLink,
        refferalCode: user.refferalCode,
        email: user.email,
        banners: bannersResult.rows
      }
    };

  } catch (error) {
    console.error("Home Screen Handler Error:", error);

    return {
      statusCode: 400,
      message: "failed",
      data: null
    };
  }
};
