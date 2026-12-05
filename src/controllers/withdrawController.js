import { pool } from '../db.js';
import { walletQueries } from "../helpers/queries.js";
import { v4 as uuidv4 } from "uuid";
import { roundToTwoDecimals } from "../utils/math.js";
import { isValidWithdrawalAddress } from "../helpers/validations.js";

export const withdrawController = async (req, res) => {
  const client = await pool.connect();
  try {
    const { userId, amount, passcode, withdrawAddress} = req.body;
    const withdrawAmount = roundToTwoDecimals(amount);

    if (!userId || !amount || !passcode || !withdrawAddress) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid request",
        data: null,
      });
    }

    if (!isValidWithdrawalAddress(withdrawAddress)) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid request",
        data: null,
      });
    }

    const userResult = await client.query(
      `SELECT passcode FROM users.userDetails WHERE "userId" = $1`,
      [userId]
    );

    if (userResult.rowCount === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid request",
        data: null,
      });
    }

    const validPasscode = userResult.rows[0].passcode;
    if (validPasscode !== passcode) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid request",
        data: null,
      });
    }

    await client.query("BEGIN");

    // 1️⃣ Get wallet details and lock the row
    const walletResult = await client.query(walletQueries.getWalletForUpdate, [userId]);

    if (walletResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid request",
        data: null,
      });
    }

    const { earnings } = walletResult.rows[0];

    if (Number(earnings) < withdrawAmount) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid request",
        data: null,
      });
    }

    // 3️⃣ Deduct from wallet
    const remainingBalance = roundToTwoDecimals(Number(earnings) - withdrawAmount);
    await client.query(walletQueries.updateWalletEarnings, [remainingBalance, userId]);

    await client.query(
      `UPDATE users.userDetails
       SET "withdrawAddress" = $1
       WHERE "userId" = $2`,
      [withdrawAddress, userId]
    );

    // 4️⃣ Insert withdrawal record
    const withdrawId = `WD${Date.now()}`;

    await client.query(walletQueries.insertWithdrawal, [userId, withdrawAmount, withdrawId,withdrawAddress]);

    await client.query("COMMIT");

    return res.status(200).json({
      statusCode: 200,
      message: "Withdrawal successful",
      data: { remainingBalance, withdrawId }
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (process.env.NODE_ENV === 'development') {
      console.error("Withdraw Error");
    }
    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  } finally {
    client.release();
  }
};
