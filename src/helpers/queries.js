
// Centralized SQL queries for user operations
export const userQueries = {
  // Check if user already exists
  checkUserExists: `
    SELECT *
    FROM users.userDetails
    WHERE email = $1;
  `,

  // Check if phone number is already used by another user
  checkPhoneUsedByOther: `
    SELECT "userId"
    FROM users.userDetails
    WHERE phone = $1
      AND country_iso = $2
      AND email <> $3
    LIMIT 1;
  `,

  // Insert new user
  insertUser: `
    INSERT INTO users.userDetails
      ("userId", email, password, "refferedCode", "refferalCode",
       phone, country_iso, passcode, "isVerified")
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
    RETURNING *;
  `,

  // Update existing unverified user
  updateExistingUser: `
    UPDATE users.userDetails
    SET
      password = $1,
      "refferedCode" = $2,
      "refferalCode" = $3,
      phone = $4,
      country_iso = $5,
      passcode = $6,
      "isVerified" = true
    WHERE email = $7
    RETURNING *;
  `,

  // Optional: Update password
  updatePassword: `
    UPDATE users.userDetails
    SET password = $1
    WHERE email = $2;
  `,

  // Get user by ID
  getUserById: `
    SELECT
      "userId",
      email,
      password,
      "isActiveUser",
      "isVerified",
      "profilePic",
      "phone",
      country_iso
    FROM users.userDetails
    WHERE "userId" = $1;
  `,

  // Get user by email (for login)
  getUserByEmail: `
    SELECT
      "userId",
      email,
      password,
      "isActiveUser",
      "isVerified"
    FROM users.userDetails
    WHERE email = $1;
  `,
  getUserByPhoneAndCountry: `
  SELECT
    "userId",
    email,
    password,
    "isActiveUser",
    "isVerified"
  FROM users.userDetails
  WHERE phone = $1
    AND country_iso = $2
  LIMIT 1;
`,

  insertOtp: `
    INSERT INTO users.otpVerify (email, otp, expires_at)
    VALUES ($1, $2, $3);
  `,

  deleteOldOtp: `
    DELETE FROM users.otpVerify
    WHERE email = $1;
  `,

  getOtpRecord: `
    SELECT otp, expires_at
    FROM users.otpVerify
    WHERE email = $1
    ORDER BY created_at DESC
    LIMIT 1;
  `,

  verifyUserEmail: `
    UPDATE users.userDetails
    SET "isVerified" = true
    WHERE email = $1;
  `,

  updateUserPassword: `
    UPDATE users.userDetails
    SET password = $1
    WHERE "userId" = $2;
  `,

  getUserByReferralCode: `
    SELECT
      "userId" AS userid,
      "refferedCode" AS refferedcode,
      "refferalCode" AS refferalcode
    FROM users.userDetails
    WHERE "refferalCode" = $1;
  `,

  // Append member to first generation
  appendFirstGen: `
    UPDATE users.userDetails
    SET "firstGen" = CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          COALESCE("firstGen", '[]'::jsonb)
        ) AS elem
        WHERE elem = $1
      )
      THEN COALESCE("firstGen", '[]'::jsonb)
           || to_jsonb(ARRAY[$1]::text[])
      ELSE "firstGen"
    END
    WHERE "userId" = $2;
  `,

  // Append member to second generation
  appendSecondGen: `
    UPDATE users.userDetails
    SET "secondGen" = CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          COALESCE("secondGen", '[]'::jsonb)
        ) AS elem
        WHERE elem = $1
      )
      THEN COALESCE("secondGen", '[]'::jsonb)
           || to_jsonb(ARRAY[$1]::text[])
      ELSE "secondGen"
    END
    WHERE "userId" = $2;
  `,

  // Append member to third generation
  appendThirdGen: `
    UPDATE users.userDetails
    SET "thirdGen" = CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          COALESCE("thirdGen", '[]'::jsonb)
        ) AS elem
        WHERE elem = $1
      )
      THEN COALESCE("thirdGen", '[]'::jsonb)
           || to_jsonb(ARRAY[$1]::text[])
      ELSE "thirdGen"
    END
    WHERE "userId" = $2;
  `,

  // Append member to fourth generation
  appendFourthGen: `
    UPDATE users.userDetails
    SET "fourthGen" = CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          COALESCE("fourthGen", '[]'::jsonb)
        ) AS elem
        WHERE elem = $1
      )
      THEN COALESCE("fourthGen", '[]'::jsonb)
           || to_jsonb(ARRAY[$1]::text[])
      ELSE "fourthGen"
    END
    WHERE "userId" = $2;
  `,

  // Append member to fifth generation
  appendFifthGen: `
    UPDATE users.userDetails
    SET "fifthGen" = CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          COALESCE("fifthGen", '[]'::jsonb)
        ) AS elem
        WHERE elem = $1
      )
      THEN COALESCE("fifthGen", '[]'::jsonb)
           || to_jsonb(ARRAY[$1]::text[])
      ELSE "fifthGen"
    END
    WHERE "userId" = $2;
  `,

  // Append member to sixth generation
  appendSixthGen: `
    UPDATE users.userDetails
    SET "sixthGen" = CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          COALESCE("sixthGen", '[]'::jsonb)
        ) AS elem
        WHERE elem = $1
      )
      THEN COALESCE("sixthGen", '[]'::jsonb)
           || to_jsonb(ARRAY[$1]::text[])
      ELSE "sixthGen"
    END
    WHERE "userId" = $2;
  `,

  // Get all six generations
  getGenerationMembers: `
    SELECT
      "firstGen",
      "secondGen",
      "thirdGen",
      "fourthGen",
      "fifthGen",
      "sixthGen"
    FROM users.userDetails
    WHERE "userId" = $1;
  `,

  getMemberDetailsByIds: `
    SELECT
      u."userId",
      u."email",
      u."created_at",
      u."refferalCode" AS "inviteCode",
      COALESCE(w."deposits", 0) AS "balance"
    FROM users.userDetails u
    LEFT JOIN users.wallets w
      ON u."userId" = w."userId"
    WHERE u."userId" = ANY($1::varchar[]);
  `,

  // Get all six generations
  getUserGenerations: `
    SELECT
      "firstGen",
      "secondGen",
      "thirdGen",
      "fourthGen",
      "fifthGen",
      "sixthGen"
    FROM users.userDetails
    WHERE "userId" = $1;
  `,

  // Generation commissions
  getGenCommissions: `
    SELECT
      "totalCommission",
      "firstGenCommission",
      "secondGenCommission",
      "thirdGenCommission",
      "fourthGenCommission",
      "fifthGenCommission",
      "sixthGenCommission"
    FROM users.wallets
    WHERE "userId" = $1;
  `,

  getUsersByIds: `
    SELECT
      "userId",
      "email",
      "isDeposited"
    FROM users.userDetails
    WHERE "userId" = ANY($1::varchar[]);
  `,

  getWalletsByUserIds: `
    SELECT
      "userId",
      "deposits",
      "totalCommission",
      "earnings",
      "isFreeMoney"
    FROM users.wallets
    WHERE "userId" = ANY($1::varchar[]);
  `,

  getWithdrawalsByUserIds: `
    SELECT
      "userId",
      SUM("amount") AS "amount"
    FROM users.withdrawals
    WHERE "userId" = ANY($1::varchar[])
      AND status != 'pending'
    GROUP BY "userId";
  `,

  getUserLevelById: `
    SELECT "userLevel"
    FROM users.wallets
    WHERE "userId" = $1;
  `,

  getMemberDetailsWithGenCounts: `
    SELECT
      u."userId",
      u.email,
      u."created_at",
      COALESCE(w."deposits", 0) AS balance,
      u."profilePic",
      COALESCE(SUM(r.commission), 0) AS commission
    FROM users.userDetails u
    LEFT JOIN users.wallets w
      ON u."userId" = w."userId"
    LEFT JOIN users.rewards r
      ON r."senderUserId" = u."userId"
      AND r."receiverUserId" = $2
    WHERE u."userId" = ANY($1::varchar[])
    GROUP BY
      u."userId",
      u.email,
      u."created_at",
      w."deposits",
      u."profilePic"
    ORDER BY u."created_at" DESC;
  `,
  getUserGenerations: `
  SELECT
    "userId",
    "firstGen",
    "secondGen",
    "thirdGen",
    "fourthGen",
    "fifthGen",
    "sixthGen"
  FROM users.userDetails
  WHERE "userId" = $1;
`,

getUsersDetailsByIds: `
  SELECT
    "userId",
    "phone",
    "created_at",
    "isDeposited",
    "firstGen",
    "secondGen",
    "thirdGen",
    "fourthGen",
    "fifthGen",
    "sixthGen"
  FROM users.userDetails
  WHERE "userId" = ANY($1::TEXT[]);
`,

getWalletsByUserIds: `
  SELECT
    "userId",
    COALESCE("deposits", 0) AS "deposits",
    COALESCE("totalCommission", 0) AS "totalCommission",
    "userLevel"
  FROM users.wallets
  WHERE "userId" = ANY($1::TEXT[]);
`,

getPartnerRewards: `
  SELECT
    "senderUserId",
    COALESCE(SUM("commission"), 0) AS "totalCommission",
    COALESCE(
      SUM(
        CASE
          WHEN ("createdAt" AT TIME ZONE 'Asia/Kolkata')::DATE = $2::DATE
          THEN "commission"
          ELSE 0
        END
      ),
      0
    ) AS "dailyCommission"
  FROM users.rewards
  WHERE "receiverUserId" = $1
    AND "senderUserId" = ANY($3::TEXT[])
  GROUP BY "senderUserId";
`,

getTodayDepositorsByIds: `
  SELECT DISTINCT "userId"
  FROM users.deposits
  WHERE "userId" = ANY($1::TEXT[])
    AND ("timestamp" AT TIME ZONE 'Asia/Kolkata')::DATE = $2::DATE;
`,
getPaidDepositsTotalByUserIds: `
  SELECT
    COALESCE(SUM("amount"), 0) AS "totalPartnerDeposits"
  FROM users.deposits
  WHERE "userId" = ANY($1::varchar[])
    AND "status" = 'paid';
`
};

export const adminQueries = {
  getMaintenanceStatus: `
    SELECT
      "isUnderMaintainance",
      "maintainanceImageLocation"
    FROM admin.master
    LIMIT 1;
  `,

  getPlans: `
    SELECT plans
    FROM admin.master
    LIMIT 1;
  `,

  getMaster: `
    SELECT
      "isUnderMaintainance",
      "telegramLinkOne",
      "telegramLinkTwo",
      "telegramLinkThree",
      "telegramLinkFour",
      "minimumDeposit",
      "minimumWithdrawal",
      "maintenanceDuration"
    FROM admin.master
    LIMIT 1;
  `,

  updateMasterData: (columns) => {
    const setClauses = Object.keys(columns)
      .map((key, index) => `"${key}" = $${index + 1}`)
      .join(", ");

    const values = Object.values(columns);

    return {
      text: `UPDATE admin.master SET ${setClauses} WHERE id = 1 RETURNING *;`,
      values
    };
  }
};

export const avengersQueries = {
  getProfileEarnings: `
  SELECT
    COALESCE(
      SUM(
        CASE
          WHEN (
            "senderEmail" <> 'admin@gmail.com'
            OR (
              "senderEmail" = 'admin@gmail.com'
              AND "adjustMentWallet" = 'Withdraw'
            )
          )
          AND ("createdAt" AT TIME ZONE 'Asia/Kolkata')::DATE =
              (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
          THEN "commission"
          ELSE 0
        END
      ),
      0
    ) AS "todaysEarnings",

    COALESCE(
      SUM(
        CASE
          WHEN "senderEmail" <> 'admin@gmail.com'
            OR (
              "senderEmail" = 'admin@gmail.com'
              AND "adjustMentWallet" = 'Withdraw'
            )
          THEN "commission"
          ELSE 0
        END
      ),
      0
    ) AS "cumulativeIncome"

  FROM users.rewards
  WHERE "receiverUserId" = $1;
`,
getKycData: `
  SELECT
    id,
    "userId",
    "nationality",
    "name",
    "certificateType",
    "certificateNumber",
    "status",
    "submitted_at"
  FROM users."kycRequests"
  WHERE "userId" = $1
  ORDER BY "submitted_at" DESC
  LIMIT 1;
`,
  getWalletSummary: `
    SELECT
      COALESCE(deposits, 0) AS "totalDeposits",
      COALESCE(earnings, 0) AS "totalEarnings",

      CASE
        WHEN "commissionUpdatedDate" =
          (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
        THEN COALESCE("userTodaysCommission", 0)
        ELSE 0
      END AS "usersTodaysCommission",

      COALESCE("totalCommission", 0) AS "grandTotalCommission",
      "levelPurchasedAt",
      "userLevel",
      "adminWallet"

    FROM users.wallets
    WHERE "userId" = $1;
  `,

  getFirstDepositTime: `
    SELECT "timestamp"
    FROM users.deposits
    WHERE "userId" = $1
      AND status = 'success'
    ORDER BY "timestamp" ASC
    LIMIT 1;
  `,

  createWalletIfNotExists: `
    INSERT INTO users.wallets
      ("userId", deposits, earnings, "taskMoney")
    VALUES ($1, 0, 0, 0)
    ON CONFLICT ("userId") DO NOTHING;
  `,

  getUserReferralCode: `
    SELECT "refferalCode", email
    FROM users.userDetails
    WHERE "userId" = $1;
  `,

  getMasterDataForHome: `
    SELECT
      "telegramLinkOne",
      "telegramLinkTwo",
      "telegramLinkThree",
      "telegramLinkFour",
      "gameLink",
      "homeText1",
      "homeText2"
    FROM admin.master
    LIMIT 1;
  `,

  getMasterWalletNetworks: `
    SELECT "walletNetworks", "minimumDeposit","minimumWithdrawal"
    FROM admin.master
    LIMIT 1;
  `,

  getTeamDailyCommission: `
    SELECT
      COALESCE(SUM(commission), 0) AS "teamDailyCommission"
    FROM users.rewards
    WHERE "receiverUserId" = $1
      AND DATE("createdAt") = CURRENT_DATE
      AND NOT (
        "senderEmail" = 'admin@gmail.com'
        OR "senderUserId" = "receiverUserId"
      );
  `,

  getFirstLevelBonus: `
    SELECT
      COALESCE(SUM(commission), 0) AS "firstLevelBonus"
    FROM users.rewards
    WHERE "receiverUserId" = $1
      AND "discription" = 'First Level Bonus';
  `,

  getTotalWithdrawals: `
    SELECT
      COALESCE(SUM(amount), 0) AS "totalWithdrawals"
    FROM users.withdrawals
    WHERE "userId" = $1
      AND status = 'success';
  `
};

export const depositQueries = {
  insertDeposit: `
    INSERT INTO users.deposits
      ("userId", amount, status, "transactionId", "transactionAccount", track_id,"depositAddress")
    VALUES ($1, $2, $3, $4, $5, $6,$7)
    RETURNING id;
  `,

  getWalletByUserId: `
    SELECT *
    FROM users.wallets
    WHERE "userId" = $1;
  `,

  createWallet: `
    INSERT INTO users.wallets
      ("userId", deposits, "track_id", earnings, "taskMoney")
    VALUES ($1, $2, $3, 0, 0)
    RETURNING *;
  `,

  updateWalletDeposit: `
    UPDATE users.wallets
    SET
      deposits = deposits + $1,
      status = $3
    WHERE "track_id" = $2
    RETURNING *;
  `
};

export const walletQueries = {
  // Fetch wallet for update
  getWalletForUpdate: `
    SELECT earnings
    FROM users.wallets
    WHERE "userId" = $1
    FOR UPDATE;
  `,

  // Update wallet earnings after withdrawal
  updateWalletEarnings: `
    UPDATE users.wallets
    SET
      earnings = $1,
      updated_at = NOW()
    WHERE "userId" = $2;
  `,

  // Insert withdrawal
  insertWithdrawal: `
    INSERT INTO users.withdrawals
      ("userId", amount, status, "withdrawId", "withdrawAddress", timestamp)
    VALUES ($1, $2, 'pending', $3, $4, NOW());
  `
};

export const historyQueries = {
  getDepositsByUser: `
    SELECT
      'deposit' AS type,
      amount,
      "timestamp",
      "transactionAccount",
      "transactionId" AS "transactionId",
      status
    FROM users.deposits
    WHERE "userId" = $1
    ORDER BY "timestamp" DESC;
  `,

  getWithdrawalsByUser: `
    SELECT
      'withdraw' AS type,
      amount,
      "timestamp",
      "withdrawId" AS "transactionId",
      status
    FROM users.withdrawals
    WHERE "userId" = $1
    ORDER BY "timestamp" DESC;
  `,

  getRewardsByUser: `
    SELECT
      'reward' AS type,
      commission AS amount,
      "createdAt" AS "timestamp",
      "senderUserId",
      "senderEmail",
      "discription",
      "adjustMentWallet",
      "userLevel",
      "server"
    FROM users.rewards
    WHERE "receiverUserId" = $1
    ORDER BY "timestamp" DESC;
  `,
  getWalletAssets: `
  SELECT
    COALESCE("deposits", 0) AS "deposits",
    COALESCE("earnings", 0) AS "earnings",
    COALESCE("adminWallet", 0) AS "adminWallet"
  FROM users.wallets
  WHERE "userId" = $1;
`,
  getUserGenerations: `
  SELECT
    "firstGen",
    "secondGen",
    "thirdGen",
    "fourthGen",
    "fifthGen",
    "sixthGen"
  FROM users.userDetails
  WHERE "userId" = $1;
`,
getTransfersByUser: `
  SELECT
    CASE
      WHEN "isConverted" = TRUE THEN 'conversion'
      WHEN "isTransfer" = TRUE THEN 'transfer'
    END AS type,
    amount,
    "createdAt" AS timestamp,
    "senderUserId",
    "reciverUserId",
    "transactionId",
    "isConverted",
    "isTransfer"
  FROM users."Transfers"
  WHERE "senderUserId" = $1
     OR "reciverUserId" = $1
  ORDER BY "createdAt" DESC;
`,
};

export const positionQueries = {
  getAllPositions: `
    SELECT
      w."userId",
      u.email AS name,
      w.earnings AS points
    FROM users.wallets w
    JOIN users.userDetails u
      ON w."userId" = u."userId"
    ORDER BY w.earnings DESC;
  `
};
