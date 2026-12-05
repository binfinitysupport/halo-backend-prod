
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

  try {
    // 1. Check if wallet exists
    const walletResult = await pool.query(
      `SELECT * FROM users.wallets WHERE "userId" = $1`,
      [userId]
    );

    if (walletResult.rows.length === 0) {
      return res.status(404).json({
        statusCode: 404,
        message: "Wallet not found for this user.",
        data: null,
      });
    }

    const wallet = walletResult.rows[0];

    const deposits = Number(wallet.deposits || 0) + Number(wallet.adminWallet || 0);
    const userLevel = wallet.userLevel || null;
    const isFreeMoney = wallet.isFreeMoney || false;
    const freeTrailCount = Number(wallet.freeTrailCount || 0);
    const isFreeTrailSubcraibed = freeTrailCount >= 1;
    const freeTrailActivationTime = wallet.freeTrailActivationTime
      ? Number(wallet.freeTrailActivationTime)
      : null;

    const nowTimestamp = Date.now();

    // 2. Handle Free Trial
    if (Level === "free") {
      // Check if free money already claimed
      if (isFreeTrailSubcraibed) {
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
          return res.status(400).json({
            statusCode: 400,
            message: `Please wait ${(24 - diff).toFixed(1)} more hours before next activation.`,
            data: null,
          });
        }
      }

      const bonus = roundToTwoDecimals(3);

      // Update wallet
      await pool.query(
        `UPDATE users.wallets
         SET "adminWallet" = "adminWallet" + $1,
             "purchaseAmount" = $1,
             "freeTrailCount" = "freeTrailCount" + 1,
             "freeTrailActivationTime" = $3
         WHERE "userId" = $2`,
        [bonus, userId, nowTimestamp]
      );

      // Fetch user email
      const userResult = await pool.query(
        userQueries.getUserById,
        [userId]
      );

      const userEmail = userResult.rows[0].email;

      // Insert reward record
      await pool.query(
        `INSERT INTO users.rewards
         ("receiverUserId", "receiverEmail", "senderUserId", "commission", "senderEmail", "discription","userLevel")
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          userId,
          userEmail,
          userId,
          bonus,
          userEmail,
          "Welcome Bonus",
          "free"
        ]
      );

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
      Level2: { max: 210 },
      Level3: { max: 480 },
      Level4: { max: 1100 },
    };

    const range = levelRanges[Level];

    // Validate requested level
    // if (!range) {
    //   return res.status(400).json({
    //     statusCode: 400,
    //     message: "Invalid level provided.",
    //     data: null,
    //   });
    // }

    //  If user already purchased this level, block duplicate purchase
      if (userLevel && userLevel === Level) {
        return res.status(400).json({
          statusCode: 400,
          message: `You have already purchased ${Level}.`,
        });
      }

    // 4. Check deposit eligibility
    if (deposits < range.max) {
      return res.status(400).json({
        statusCode: 400,
        message: "Insufficient balance!",
        data: null,
      });
    }

    // 5. Calculate purchase amount
    const purchaseAmount = roundToTwoDecimals(range.max);

    // 6. Update wallet for level purchase
    await pool.query(
      `UPDATE users.wallets
       SET "userLevel" = $1,
           "purchaseAmount" = $2,
           "lastActivatedAt" = NULL,
           "levelPurchasedAt" = $4
       WHERE "userId" = $3`,
      [Level, purchaseAmount, userId, Date.now()]
    );

    // 7. Success response
    return res.status(200).json({
      statusCode: 200,
      message: `${Level} purchased successfully!`,
      data: {
        userId,
        Level,
        purchaseAmount,
      },
    });

  } catch (error) {
    console.error("PurchaseNow API Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  }
};
