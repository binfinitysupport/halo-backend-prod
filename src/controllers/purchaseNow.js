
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

    const deposits =
      Number(wallet.deposits || 0) +
      Number(wallet.adminWallet || 0);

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
      const depositBonus = roundToTwoDecimals(bonus / 2);
      const earningsBonus = roundToTwoDecimals(bonus / 2);

      // Update wallet
      await pool.query(
        `UPDATE users.wallets
   SET "deposits" = COALESCE("deposits", 0) + $1,
       "earnings" = COALESCE("earnings", 0) + $2,
       "purchaseAmount" = $3,
       "freeTrailCount" = "freeTrailCount" + 1,
       "freeTrailActivationTime" = $5
   WHERE "userId" = $4`,
        [depositBonus, earningsBonus, bonus, userId, nowTimestamp]
      );

      // Fetch user email
      const userResult = await pool.query(
        userQueries.getUserById,
        [userId]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({
          statusCode: 404,
          message: "User details not found.",
          data: null,
        });
      }

      const userEmail = userResult.rows[0].email;

      // Insert reward record
      await pool.query(
        `INSERT INTO users.rewards
         ("receiverUserId", "receiverEmail", "senderUserId", "commission", "senderEmail", "discription", "userLevel")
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

    // Validate requested level
    if (!range) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid level provided.",
        data: null,
      });
    }

    // 4. Validate sequential level purchase

    const levelOrder = [
      "Level1",
      "Level2",
      "Level3",
      "Level4",
    ];

    const currentLevelIndex =
      !userLevel || userLevel === "free"
        ? -1
        : levelOrder.indexOf(userLevel);

    const requestedLevelIndex = levelOrder.indexOf(Level);

    if (currentLevelIndex === -1 && userLevel && userLevel !== "free") {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid existing user level.",
        data: null,
      });
    }

    if (requestedLevelIndex !== currentLevelIndex + 1) {
      return res.status(400).json({
        statusCode: 400,
        message: userLevel && userLevel !== "free"
          ? `Please purchase ${levelOrder[currentLevelIndex + 1]} first.`
          : "Please purchase Level1 first.",
        data: null,
      });
    }

    // 5. Calculate frozen amount based on existing userLevel
    const frozenAmounts = {
      Level1: 70,
      Level2: 230,
      Level3: 540,
      Level4: 1100,
    };

    const frozenAmount =
  userLevel && userLevel !== "free"
    ? Number(frozenAmounts[userLevel] || 0)
    : 0;

    // 6. Calculate available balance
    const availableBalance = roundToTwoDecimals(
      deposits - frozenAmount
    );

    // 7. Check sufficient available balance
    if (availableBalance < range.max) {
      return res.status(400).json({
        statusCode: 400,
        message: "Insufficient balance!",
        data: {
          totalBalance: deposits,
          frozenAmount,
          availableBalance,
          requiredAmount: range.max,
          shortfall: roundToTwoDecimals(
            range.max - availableBalance
          ),
        },
      });
    }

    // 8. Calculate purchase amount
    const purchaseAmount = roundToTwoDecimals(range.max);

    // 9. Update wallet for level purchase
    await pool.query(
      `UPDATE users.wallets
       SET "userLevel" = $1,
           "purchaseAmount" = $2,
           "lastActivatedAt" = NULL,
           "levelPurchasedAt" = $4
       WHERE "userId" = $3`,
      [Level, purchaseAmount, userId, nowTimestamp]
    );

    // 10. Success response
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
