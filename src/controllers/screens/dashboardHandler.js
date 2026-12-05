
import { pool } from "../../db.js";

export const Dashboard = async () => {
  try {
    const dashboardResult = await pool.query(`
      SELECT
        -- 1. Total registered users
        (
          SELECT COUNT(*)
          FROM users.userDetails
        ) AS "totalUsers",

        -- 2. Users registered from Monday until today (IST)
        (
          SELECT COUNT(*)
          FROM users.userDetails
          WHERE
            ("created_at" AT TIME ZONE 'Asia/Kolkata')::DATE
              >= DATE_TRUNC(
                   'week',
                   NOW() AT TIME ZONE 'Asia/Kolkata'
                 )::DATE
            AND
            ("created_at" AT TIME ZONE 'Asia/Kolkata')::DATE
              <= (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
        ) AS "thisWeekUsers",

        -- 3. Total user balances
        (
          SELECT COALESCE(
            SUM(
              COALESCE("deposits", 0) +
              COALESCE("earnings", 0) +
              COALESCE("adminWallet", 0)
            ),
            0
          )
          FROM users.wallets
        ) AS "userBalances",

        -- 4. Total successful deposits
        (
          SELECT COALESCE(SUM("amount"), 0)
          FROM users.deposits
          WHERE "status" = 'paid'
        ) AS "depositsCredited",

        -- 5. Count of pending withdrawals
        (
          SELECT COUNT(*)
          FROM users.withdrawals
          WHERE "status" = 'pending'
        ) AS "pendingWithdrawals",

        -- 6. Total amount of pending withdrawals
        (
          SELECT COALESCE(SUM("amount"), 0)
          FROM users.withdrawals
          WHERE "status" = 'pending'
        ) AS "pendingWithdrawalsAmount",

        -- 7. Total platform fee revenue
        (
          SELECT COALESCE(SUM("platformFee"), 0)
          FROM users.rewards
        ) AS "platformFeeRevenue",

        -- 8. Platform fee percentage against total task income
        (
          SELECT
            CASE
              WHEN COALESCE(
                SUM(COALESCE("commission", 0) + COALESCE("platformFee", 0)),
                0
              ) > 0
              THEN ROUND(
                (
                  SUM(COALESCE("platformFee", 0)) /
                  SUM(COALESCE("commission", 0) + COALESCE("platformFee", 0))
                ) * 100,
                2
              )
              ELSE 0
            END
          FROM users.rewards
          WHERE "discription" = 'AGS Quantization Income'
        ) AS "platformFeePercentage",

        -- 9. Active users today (IST)
        -- Only game activation reward records
        (
          SELECT COUNT(DISTINCT "senderUserId")
          FROM users.rewards
          WHERE
            "discription" = 'AGS Quantization Income'
            AND
            ("createdAt" AT TIME ZONE 'Asia/Kolkata')::DATE =
            (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
        ) AS "activeTodayUsers",

        -- 10. Active users yesterday (IST)
        -- Internal calculation only
        (
          SELECT COUNT(DISTINCT "senderUserId")
          FROM users.rewards
          WHERE
            "discription" = 'AGS Quantization Income'
            AND
            ("createdAt" AT TIME ZONE 'Asia/Kolkata')::DATE =
            (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE - 1
        ) AS "activeYesterdayUsers"
    `);

    const dashboard = dashboardResult.rows[0];

    const totalUsers = Number(dashboard.totalUsers || 0);
    const thisWeekUsers = Number(dashboard.thisWeekUsers || 0);
    const userBalances = Number(dashboard.userBalances || 0);
    const depositsCredited = Number(dashboard.depositsCredited || 0);
    const pendingWithdrawals = Number(dashboard.pendingWithdrawals || 0);
    const pendingWithdrawalsAmount = Number(
      dashboard.pendingWithdrawalsAmount || 0
    );
    const platformFeeRevenue = Number(dashboard.platformFeeRevenue || 0);
    const platformFeePercentage = Number(
      dashboard.platformFeePercentage || 0
    );

    const activeTodayUsers = Number(dashboard.activeTodayUsers || 0);
    const activeYesterdayUsers = Number(dashboard.activeYesterdayUsers || 0);

    // Calculate active user percentage compared with yesterday
    const activeTodayPercentage =
      activeYesterdayUsers > 0
        ? Number(
            (
              ((activeTodayUsers - activeYesterdayUsers) /
                activeYesterdayUsers) *
              100
            ).toFixed(1)
          )
        : 0;

    const activeTodayComparison =
      `${activeTodayPercentage > 0 ? "+" : ""}${activeTodayPercentage.toFixed(1)}% vs yesterday`;

    return {
      statusCode: 200,
      message: "success",
      data: {
        totalUsers,
        thisWeekUsers,
        userBalances,
        depositsCredited,
        pendingWithdrawals,
        pendingWithdrawalsAmount,
        platformFeeRevenue,
        platformFeePercentage,
        activeTodayUsers,
        activeTodayComparison,
      },
    };
  } catch (error) {
    console.error("Admin Dashboard API Error:", error);

    return {
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    };
  }
};
