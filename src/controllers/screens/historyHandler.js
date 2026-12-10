import { pool } from "../../db.js";
import { historyQueries } from "../../helpers/queries.js";

export const handleHistoryScreen = async (userId) => {
  try {
    const depositsResult = await pool.query(
      historyQueries.getDepositsByUser,
      [userId]
    );

    const withdrawalsResult = await pool.query(
      historyQueries.getWithdrawalsByUser,
      [userId]
    );

    const rewardsResult = await pool.query(
      historyQueries.getRewardsByUser,
      [userId]
    );

    const transfersResult = await pool.query(
      historyQueries.getTransfersByUser,
      [userId]
    );

    const walletResult = await pool.query(
      historyQueries.getWalletAssets,
      [userId]
    );

    const generationsResult = await pool.query(
      historyQueries.getUserGenerations,
      [userId]
    );

    // Wallet summary
    const deposits = Number(walletResult.rows[0]?.deposits || 0) + Number(walletResult.rows[0]?.adminWallet || 0);
    const earnings = Number(walletResult.rows[0]?.earnings || 0);

    const totalAssets = deposits + earnings;

    // Today's earnings in IST
    const todayIST = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    // Today's earnings in IST
    const todaysEarnings = rewardsResult.rows.reduce((total, reward) => {
      // Exclude Welcome Bonus
      if (reward.discription === "Welcome Bonus") {
        return total;
      }

      // Exclude admin rewards unless adjustment wallet is Withdraw
      if (
        reward.senderEmail === "admin@gmail.com" &&
        reward.adjustMentWallet !== "Withdraw"
      ) {
        return total;
      }

      const rewardDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(reward.timestamp));

      return rewardDate === todayIST
        ? total + Number(reward.amount || 0)
        : total;
    }, 0);

    // Cumulative earnings
    const cumulativeEarnings = rewardsResult.rows.reduce(
      (total, reward) => {
        // Exclude admin rewards unless adjustment wallet is Withdraw
        if (
          reward.senderEmail === "admin@gmail.com" &&
          reward.adjustMentWallet !== "Withdraw"
        ) {
          return total;
        }

        // Welcome Bonus counts as 1.5
        if (reward.discription === "Welcome Bonus") {
          return total + 1.5;
        }

        return total + Number(reward.amount || 0);
      },
      0
    );

    // Generation IDs
    const generations = generationsResult.rows[0] || {};

    const gens = {
      firstGen: generations.firstGen || [],
      secondGen: generations.secondGen || [],
      thirdGen: generations.thirdGen || [],
      fourthGen: generations.fourthGen || [],
      fifthGen: generations.fifthGen || [],
      sixthGen: generations.sixthGen || [],
    };

    // Combine all transactions
    const allTransactions = [
      ...depositsResult.rows,
      ...withdrawalsResult.rows,
      ...rewardsResult.rows,
      ...transfersResult.rows,
    ];

    // Format transactions
    const formatted = allTransactions.map((t) => {
      if (t.type === "reward") {
        const isAdmin = t.senderEmail === "admin@gmail.com";

        return {
          ...t,
          ...(isAdmin && { adminReward: true }),
        };
      }

      return {
        ...t,
        ...(t.amount !== undefined && {
          amount: Number(t.amount || 0).toFixed(2),
        }),
      };
    });

    // Sort latest first
    formatted.sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );

    return {
      statusCode: 200,
      message: "success",
      data: {
        totalAssets: totalAssets.toFixed(2),
        activeStrategy: deposits.toFixed(2),
        flexibleWallet: earnings.toFixed(2),
        todaysEarnings: todaysEarnings.toFixed(2),
        cumulativeEarnings: cumulativeEarnings.toFixed(2),
        gens,
        transactions: formatted,
      },
    };

  } catch (error) {
    console.error("History Screen Handler Error:", error);

    return {
      statusCode: 400,
      message: "failed",
      data: null,
    };
  }
};