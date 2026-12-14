
import { pool } from "../db.js";
import { userQueries } from "../helpers/queries.js";
import { roundToTwoDecimals } from "../utils/math.js";

export const purchaseNow = async (req, res) => {
  const { userId, Level } = req.body;

  if (!userId || !Level) {
    return res.status(400).json({
      statusCode: 400,
      message: "userId and Level are required.",
      data: null,
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Check wallet and lock the row
    const walletResult = await client.query(
      `SELECT *
       FROM users.wallets
       WHERE "userId" = $1
       FOR UPDATE`,
      [userId]
    );

    if (walletResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        statusCode: 404,
        message: "Wallet not found for this user.",
        data: null,
      });
    }

    const wallet = walletResult.rows[0];

    const deposits =
      Number(wallet.deposits || 0) +
      Number(wallet.adminWallet || 0);

    const nowTimestamp = Date.now();

    // 2. Handle Free Trial (Existing Logic)
    if (Level === "free") {
      const freeTrailCount = Number(wallet.freeTrailCount || 0);

      const isFreeTrailSubcraibed = freeTrailCount >= 1;

      const freeTrailActivationTime = wallet.freeTrailActivationTime
        ? Number(wallet.freeTrailActivationTime)
        : null;

      if (isFreeTrailSubcraibed) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          statusCode: 400,
          message: "Free money has already been claimed.",
          data: null,
        });
      }

      // Check 24-hour activation restriction
      if (freeTrailActivationTime) {
        const last = new Date(freeTrailActivationTime);
        const now = new Date();

        const diff = (now - last) / (1000 * 60 * 60);

        if (diff < 24) {
          await client.query("ROLLBACK");

          return res.status(400).json({
            statusCode: 400,
            message: `Please wait ${(24 - diff).toFixed(1)} more hours before next activation.`,
            data: null,
          });
        }
      }

      const bonus = roundToTwoDecimals(3);
      const depositBonus = roundToTwoDecimals(bonus / 2);
      const earningsBonus = roundToTwoDecimals(bonus / 2);

      // Fetch user email
      const userResult = await client.query(
        userQueries.getUserById,
        [userId]
      );

      if (userResult.rows.length === 0) {
        await client.query("ROLLBACK");

        return res.status(404).json({
          statusCode: 404,
          message: "User details not found.",
          data: null,
        });
      }

      const userEmail = userResult.rows[0].email;

      // Update wallet
      await client.query(
        `UPDATE users.wallets
         SET "deposits" = COALESCE("deposits", 0) + $1,
             "earnings" = COALESCE("earnings", 0) + $2,
             "purchaseAmount" = $3,
             "freeTrailCount" = COALESCE("freeTrailCount", 0) + 1,
             "freeTrailActivationTime" = $5
         WHERE "userId" = $4`,
        [depositBonus, earningsBonus, bonus, userId, nowTimestamp]
      );

      // Insert welcome bonus reward
      await client.query(
        `INSERT INTO users.rewards
         ("receiverUserId", "receiverEmail", "senderUserId",
          "commission", "senderEmail", "discription", "userLevel")
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          userId,
          userEmail,
          userId,
          bonus,
          userEmail,
          "Welcome Bonus",
          "free",
        ]
      );

      await client.query("COMMIT");

      return res.status(200).json({
        statusCode: 200,
        message: "Free level claimed successfully!",
        data: {
          userId,
          Level,
          purchaseAmount: bonus,
        },
      });
    }

    // 3. Level configuration
    const levelRanges = {
      Level1: { max: 70 },
      Level2: { max: 230 },
      Level3: { max: 540 },
      Level4: { max: 1100 },
    };

    const range = levelRanges[Level];

    if (!range) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        statusCode: 400,
        message: "Invalid level provided.",
        data: null,
      });
    }

    // 4. Check whether requested level is already purchased
    const purchasedColumns = {
      Level1: "isLevel1Purchased",
      Level2: "isLevel2Purchased",
      Level3: "isLevel3Purchased",
      Level4: "isLevel4Purchased",
    };

    const purchasedColumn = purchasedColumns[Level];

    if (wallet[purchasedColumn] === true) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        statusCode: 400,
        message: `${Level} has already been purchased.`,
        data: {
          userId,
          Level,
        },
      });
    }

    // 5. Calculate cumulative frozen amount
    const frozenAmounts = {
      Level1: 70,
      Level2: 230,
      Level3: 540,
      Level4: 1100,
    };

    const totalFrozen =
      (wallet.isLevel1Purchased ? frozenAmounts.Level1 : 0) +
      (wallet.isLevel2Purchased ? frozenAmounts.Level2 : 0) +
      (wallet.isLevel3Purchased ? frozenAmounts.Level3 : 0) +
      (wallet.isLevel4Purchased ? frozenAmounts.Level4 : 0);

    // 6. Calculate available balance
    const availableBalance = roundToTwoDecimals(
      deposits - totalFrozen
    );

    // 7. Check sufficient balance
    if (availableBalance < range.max) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        statusCode: 400,
        message: "Insufficient balance!",
        data: {
          totalBalance: roundToTwoDecimals(deposits),
          frozenAmount: roundToTwoDecimals(totalFrozen),
          availableBalance,
          requiredAmount: range.max,
          shortfall: roundToTwoDecimals(
            range.max - availableBalance
          ),
        },
      });
    }

    // 8. Purchase amount
    const purchaseAmount = roundToTwoDecimals(range.max);

    // 9. Update purchased-level flag and latest userLevel
    await client.query(
      `UPDATE users.wallets
       SET "${purchasedColumn}" = TRUE,
           "userLevel" = $1,
           "purchaseAmount" = $2,
           "lastActivatedAt" = NULL,
           "levelPurchasedAt" = $4
       WHERE "userId" = $3`,
      [Level, purchaseAmount, userId, nowTimestamp]
    );

    // 10. Calculate updated frozen and available balances
    const updatedFrozen = roundToTwoDecimals(
      totalFrozen + purchaseAmount
    );

    const updatedAvailable = roundToTwoDecimals(
      deposits - updatedFrozen
    );

    await client.query("COMMIT");

    // 11. Success response
    return res.status(200).json({
      statusCode: 200,
      message: `${Level} purchased successfully!`,
      data: {
        userId,
        Level,
        purchaseAmount,
        totalBalance: roundToTwoDecimals(deposits),
        totalFrozen: updatedFrozen,
        availableBalance: updatedAvailable,
      },
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("PurchaseNow API Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  } finally {
    client.release();
  }
};
