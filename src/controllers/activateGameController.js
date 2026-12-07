
import { pool } from "../db.js";
import { roundToTwoDecimals } from "../utils/math.js";

export const activateGame = async (req, res) => {
  const { userId, level, server } = req.body;

  if (!userId || !level || !server) {
    return res.status(400).json({
      statusCode: 400,
      message: "userId, level and server are required",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Level configuration
    const levelConfig = {
      Level1: {
        amount: 70,
        rate: 1.6,
        platformFee: 0.5,
        activationColumn: "firstLevelActivatedTime",
      },
      Level2: {
        amount: 230,
        rate: 1.8,
        platformFee: 1,
        activationColumn: "secondLevelActivatedTime",
      },
      Level3: {
        amount: 540,
        rate: 2,
        platformFee: 1,
        activationColumn: "thirdLevelActivatedTime",
      },
      Level4: {
        amount: 1100,
        rate: 2.25,
        platformFee: 1,
        activationColumn: "fourthLevelActivatedTime",
      },
    };

    const selectedLevel = levelConfig[level];

    if (!selectedLevel) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        statusCode: 400,
        message: "Invalid level",
      });
    }

    // 2. Fetch wallet and lock row
    const walletRes = await client.query(
      `
        SELECT
          "deposits",
          "adminWallet",
          "userLevel",
          "freeTrailCount",
          "firstLevelActivatedTime",
          "secondLevelActivatedTime",
          "thirdLevelActivatedTime",
          "fourthLevelActivatedTime"
        FROM users.wallets
        WHERE "userId" = $1
        FOR UPDATE
      `,
      [userId]
    );

    if (walletRes.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        statusCode: 404,
        message: "Wallet not found",
      });
    }

    const wallet = walletRes.rows[0];

    // 3. Calculate total frozen amount from activated levels
    const frozenAmounts = {
      Level1: 70,
      Level2: 230,
      Level3: 540,
      Level4: 1100,
    };

    const activationLevels = [
      {
        level: "Level1",
        column: "firstLevelActivatedTime",
      },
      {
        level: "Level2",
        column: "secondLevelActivatedTime",
      },
      {
        level: "Level3",
        column: "thirdLevelActivatedTime",
      },
      {
        level: "Level4",
        column: "fourthLevelActivatedTime",
      },
    ];

    let frozenAmount = 0;

    for (const item of activationLevels) {
      if (wallet[item.column]) {
        frozenAmount += frozenAmounts[item.level];
      }
    }

    // 4. Calculate available balance
    const totalBalance =
      Number(wallet.deposits || 0) +
      Number(wallet.adminWallet || 0);

    const availableBalance = roundToTwoDecimals(
      totalBalance - frozenAmount
    );

    // 5. Check sufficient balance
    if (availableBalance < selectedLevel.amount) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        statusCode: 400,
        message: `Insufficient balance! Available balance is ${availableBalance}. Minimum ${selectedLevel.amount} required for ${level}.`,
        data: {
          totalBalance,
          frozenAmount,
          availableBalance,
          requiredAmount: selectedLevel.amount,
          shortfall: roundToTwoDecimals(
            selectedLevel.amount - availableBalance
          ),
        },
      });
    }

    // 6. Check selected level's 24-hour cooldown
    const previousActivation =
      wallet[selectedLevel.activationColumn];

    const nowTimestamp = Date.now();

    if (previousActivation) {
      const lastActivation = new Date(
        Number(previousActivation)
      );

      const now = new Date(nowTimestamp);

      const diff =
        (now - lastActivation) / (1000 * 60 * 60);

      if (diff < 24) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          statusCode: 400,
          message: `Please wait ${(24 - diff).toFixed(1)} more hours before activating ${level} again.`,
        });
      }
    }

    // 7. Fixed purchase amount
    const purchaseAmount = selectedLevel.amount;

    // 8. Calculate total commission BEFORE platform fee
    const TotalIncome = roundToTwoDecimals(
      (purchaseAmount * selectedLevel.rate) / 100
    );

    // 9. Calculate platform fee ONLY on user's direct commission
    const platformFee = roundToTwoDecimals(
      (TotalIncome * selectedLevel.platformFee) / 100
    );

    // 10. User income AFTER platform fee
    const userIncome = roundToTwoDecimals(
      TotalIncome - platformFee
    );

    const userShare = userIncome;

    // 11. Fetch user referral details
    const meRes = await client.query(
      `
        SELECT
          "refferedCode",
          "email"
        FROM users.userDetails
        WHERE "userId" = $1
      `,
      [userId]
    );

    if (meRes.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        statusCode: 404,
        message: "User details not found",
      });
    }

    const senderEmail = meRes.rows[0].email || null;
    let currentCode = meRes.rows[0].refferedCode || null;

    // 12. Fetch six generations
    const uplines = [];

    const getByReferralCode = `
      SELECT
        "userId",
        "email",
        "refferedCode",
        "refferalCode"
      FROM users.userDetails
      WHERE "refferalCode" = $1
      LIMIT 1;
    `;

    for (let gen = 1; gen <= 6; gen++) {
      if (!currentCode) break;

      const ref = await client.query(
        getByReferralCode,
        [currentCode]
      );

      if (ref.rowCount === 0) break;

      const user = ref.rows[0];

      uplines.push({
        gen,
        userId: Number(user.userId),
        email: user.email,
      });

      currentCode = user.refferedCode || null;
    }

    // 13. Six-generation commission percentages
    const genPercents = {
      1: 8,
      2: 4,
      3: 3,
      4: 2,
      5: 1,
      6: 1,
    };

    const genBonuses = {};

    uplines.forEach((up) => {
      genBonuses[up.gen] = roundToTwoDecimals(
        (TotalIncome * genPercents[up.gen]) / 100
      );
    });

    // 14. Update user's wallet and selected level activation time
    const levelTimeColumn =
      selectedLevel.activationColumn;

    const today = new Date().toLocaleDateString(
      "en-CA",
      {
        timeZone: "Asia/Kolkata",
      }
    );

    await client.query(
      `
        UPDATE users.wallets
        SET
          "earnings" = COALESCE("earnings", 0) + $1,
          "totalCommission" = COALESCE("totalCommission", 0) + $1,

          "userTodaysCommission" =
            CASE
              WHEN "commissionUpdatedDate" = $4::DATE
              THEN COALESCE("userTodaysCommission", 0) + $1
              ELSE $1
            END,

          "commissionUpdatedDate" = $4::DATE,
          "lastActivatedAt" = $2,
          "${levelTimeColumn}" = $2

        WHERE "userId" = $3
      `,
      [userShare, nowTimestamp, userId, today]
    );

    // 15. Insert user's direct commission into rewards
    const orderId = `ORD${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    await client.query(
      `
        INSERT INTO users.rewards
        (
          "receiverUserId",
          "receiverEmail",
          "senderUserId",
          "commission",
          "platformFee",
          "senderEmail",
          "discription",
          "userLevel",
          "server",
      "orderId"
        )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `,
      [
        userId,
        senderEmail,
        userId,
        userShare,
        platformFee,
        senderEmail,
        "AGS Quantization Income",
        level,
        server,
        orderId,
      ]
    );

    // 16. Distribute six-generation commissions
    const genColumns = {
      1: '"firstGenCommission"',
      2: '"secondGenCommission"',
      3: '"thirdGenCommission"',
      4: '"fourthGenCommission"',
      5: '"fifthGenCommission"',
      6: '"sixthGenCommission"',
    };

    for (const up of uplines) {
      const bonus = genBonuses[up.gen];

      if (bonus <= 0) continue;

      const genColumn = genColumns[up.gen];

      const update = await client.query(
        `
          UPDATE users.wallets
          SET
            "earnings" = COALESCE("earnings", 0) + $1,
            "totalCommission" = COALESCE("totalCommission", 0) + $1,
            ${genColumn} = COALESCE(${genColumn}, 0) + $1
          WHERE "userId" = $2
          RETURNING "userId"
        `,
        [bonus, up.userId]
      );

      if (update.rowCount > 0) {
        await client.query(
          `
            INSERT INTO users.rewards
            (
              "receiverUserId",
              "receiverEmail",
              "senderUserId",
              "commission",
              "platformFee",
              "senderEmail",
              "discription",
      "userLevel"
            )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          `,
          [
            up.userId,
            up.email,
            userId,
            bonus,
            0,
            senderEmail,
            "Daily Team Commission",
            level,
          ]
        );
      }
    }

    // 17. Get updated wallet activation timestamps
    const updatedWalletRes = await client.query(
      `
        SELECT
          "freeTrailCount",
          "firstLevelActivatedTime",
          "secondLevelActivatedTime",
          "thirdLevelActivatedTime",
          "fourthLevelActivatedTime"
        FROM users.wallets
        WHERE "userId" = $1
      `,
      [userId]
    );

    const updatedWallet = updatedWalletRes.rows[0];

    const isFreeTrialAvailable =
      Number(updatedWallet.freeTrailCount || 0) < 1;

    await client.query("COMMIT");

    // 18. Final response
    return res.status(200).json({
      statusCode: 200,
      message: "success",
      data: {
        isFreeTrialAvailable,
        firstLevelActivatedTime:
          updatedWallet.firstLevelActivatedTime,
        secondLevelActivatedTime:
          updatedWallet.secondLevelActivatedTime,
        thirdLevelActivatedTime:
          updatedWallet.thirdLevelActivatedTime,
        fourthLevelActivatedTime:
          updatedWallet.fourthLevelActivatedTime,
        TotalIncome,
        userIncome,
        orderId,
      },
    });

  } catch (err) {
    await client.query("ROLLBACK");

    console.error("ActivateGame Error:", err);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal server error",
    });

  } finally {
    client.release();
  }
};
