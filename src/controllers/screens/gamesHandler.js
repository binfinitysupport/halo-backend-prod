
import { pool } from "../../db.js";

export const gamesHandler = async (userId) => {
  try {
    if (!userId) {
      return {
        statusCode: 400,
        message: "userId is required",
        data: null,
      };
    }

    // 1. Fetch wallet details
    const walletRes = await pool.query(
      `SELECT
        "userLevel",
        "deposits",
        "freeTrailCount",
        "adminWallet",
        "isLevel1Purchased",
        "isLevel2Purchased",
        "isLevel3Purchased",
        "isLevel4Purchased"
       FROM users.wallets
       WHERE "userId" = $1`,
      [userId]
    );

    if (walletRes.rows.length === 0) {
      return {
        statusCode: 404,
        message: "Wallet not found",
        data: null,
      };
    }

    const wallet = walletRes.rows[0];

    // 2. Calculate total amount
    const deposits =
      Number(wallet.deposits || 0) +
      Number(wallet.adminWallet || 0);

    // 3. Current level from database
    const dbLevel = wallet.userLevel || null;

    // 4. Free trial status
    const freeTrailCount = Number(wallet.freeTrailCount || 0);
    const isFreeTrialAvailable = freeTrailCount < 1;

    // 5. Identify activated levels
    const activatedLevels = [];

    if (wallet.isLevel1Purchased) {
      activatedLevels.push("Level1");
    }

    if (wallet.isLevel2Purchased) {
      activatedLevels.push("Level2");
    }

    if (wallet.isLevel3Purchased) {
      activatedLevels.push("Level3");
    }

    if (wallet.isLevel4Purchased) {
      activatedLevels.push("Level4");
    }

    // 6. Fetch direct invites
    const genRes = await pool.query(
      `SELECT "firstGen"
       FROM users.userDetails
       WHERE "userId" = $1`,
      [userId]
    );

    const firstGen = genRes.rows[0]?.firstGen || [];
    const directInvitesCount = firstGen.length;

    // 7. Final response
    return {
      statusCode: 200,
      message: "success",
      data: {
        isFreeTrialAvailable,
        currectLevel: dbLevel,
        activatedLevels,
        invites: directInvitesCount,
        amount: String(deposits),
      },
    };

  } catch (error) {
    console.error("Games Handler Error:", error);

    return {
      statusCode: 500,
      message: "failed",
      data: null,
    };
  }
};
