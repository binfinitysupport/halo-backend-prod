import { pool } from "../../db.js";
import { historyQueries } from "../../helpers/queries.js";
export const strategyHandler = async (userId) => {
  try {
    // Get user wallet details
    const walletResult = await pool.query(
      `
        SELECT
          "deposits",
          "adminWallet",
          "firstLevelActivatedTime",
          "secondLevelActivatedTime",
          "thirdLevelActivatedTime",
          "fourthLevelActivatedTime"
        FROM users.wallets
        WHERE "userId" = $1
      `,
      [userId]
    );

    if (walletResult.rows.length === 0) {
      return {
        statusCode: 404,
        message: "Wallet not found",
      };
    }

    const wallet = walletResult.rows[0];

    // Get recent rewards received by the user
    const ordersResult = await pool.query(historyQueries.getRewardsByUser, [userId]);

    const recentOrders = ordersResult.rows.map((order) => ({
      type: order.type,
      amount: Number(order.amount || 0).toFixed(2),
      timestamp: order.timestamp,
      senderUserId: order.senderUserId,
      discription: order.discription,
      userLevel: order.userLevel,
      server: order.server,
    }));

    return {
      statusCode: 200,
      message: "success",
      data: {
        deposits: Number(wallet.deposits || 0) + Number(wallet.adminWallet || 0),

        levelActivationTimes: {
          Level1: wallet.firstLevelActivatedTime,
          Level2: wallet.secondLevelActivatedTime,
          Level3: wallet.thirdLevelActivatedTime,
          Level4: wallet.fourthLevelActivatedTime,
        },

        recentOrders,
      },
    };
  } catch (error) {
    console.error("Strategy Handler Error:", error);

    return {
      statusCode: 500,
      message: "Internal server error",
    };
  }
};