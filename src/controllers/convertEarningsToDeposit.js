
import { pool } from "../db.js";
import crypto from "crypto";
import { roundToTwoDecimals } from "../utils/math.js";

export const convertEarningsToDeposit = async (req, res) => {
  const {
    type,
    amount,
    userId,
    reciverUserId,
    passcode,
  } = req.body;
  const senderUserId = userId;
  // 1. Basic validation
  if (
    !type ||
    amount === undefined ||
    !senderUserId ||
    !reciverUserId
  ) {
    return res.status(400).json({
      statusCode: 400,
      message: "type, amount, senderUserId and reciverUserId are required.",
      data: null,
    });
  }

  // 2. Validate transaction type
  if (!["isConverted", "isTransfer"].includes(type)) {
    return res.status(400).json({
      statusCode: 400,
      message: "Invalid transaction type.",
      data: null,
    });
  }

  // 3. Validate amount
  const convertAmount = roundToTwoDecimals(Number(amount));

  if (!Number.isFinite(convertAmount) || convertAmount <= 0) {
    return res.status(400).json({
      statusCode: 400,
      message: "Invalid amount.",
      data: null,
    });
  }

  // 4. Conversion must use the same sender and receiver
  if (
    type === "isConverted" &&
    String(senderUserId) !== String(reciverUserId)
  ) {
    return res.status(400).json({
      statusCode: 400,
      message: "For conversion, senderUserId and reciverUserId must be the same.",
      data: null,
    });
  }

  // 5. Transfer must use different users
  if (
    type === "isTransfer" &&
    String(senderUserId) === String(reciverUserId)
  ) {
    return res.status(400).json({
      statusCode: 400,
      message: "Sender and receiver cannot be the same user.",
      data: null,
    });
  }

  // 6. Passcode is mandatory for transfers
  if (type === "isTransfer" && !passcode) {
    return res.status(400).json({
      statusCode: 400,
      message: "Passcode is required for transfers.",
      data: null,
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 7. Verify sender passcode for transfers
    if (type === "isTransfer") {
      const senderResult = await client.query(
        `
        SELECT "passcode"
        FROM users.userDetails
        WHERE "userId" = $1
        `,
        [senderUserId]
      );

      if (senderResult.rows.length === 0) {
        await client.query("ROLLBACK");

        return res.status(404).json({
          statusCode: 404,
          message: "Sender not found.",
          data: null,
        });
      }

      const storedPasscode = senderResult.rows[0].passcode;

      if (
        storedPasscode === null ||
        storedPasscode === undefined ||
        String(passcode) !== String(storedPasscode)
      ) {
        await client.query("ROLLBACK");

        return res.status(401).json({
          statusCode: 401,
          message: "Invalid passcode.",
          data: null,
        });
      }
    }

    // 8. Lock sender and receiver wallets
    const walletResult = await client.query(
      `
      SELECT
        "userId",
        COALESCE("earnings", 0) AS "earnings",
        COALESCE("deposits", 0) AS "deposits"
      FROM users.wallets
      WHERE "userId" = ANY($1::TEXT[])
      ORDER BY "userId"
      FOR UPDATE
      `,
      [[senderUserId, reciverUserId]]
    );

    const senderWallet = walletResult.rows.find(
      (wallet) => String(wallet.userId) === String(senderUserId)
    );

    const receiverWallet = walletResult.rows.find(
      (wallet) => String(wallet.userId) === String(reciverUserId)
    );

    if (!senderWallet) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        statusCode: 404,
        message: "Sender wallet not found.",
        data: null,
      });
    }

    if (!receiverWallet) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        statusCode: 404,
        message: "Receiver wallet not found.",
        data: null,
      });
    }

    // 9. Check sender's available earnings
    if (Number(senderWallet.earnings) < convertAmount) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        statusCode: 400,
        message: "Insufficient earnings.",
        data: null,
      });
    }

    // 10. Generate transaction ID
    const transactionId =
      type === "isConverted"
        ? `CNV-${crypto.randomBytes(6).toString("hex").toUpperCase()}`
        : `TRNS-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

    // 11. Perform wallet updates
    if (type === "isConverted") {
      // Convert earnings into deposits in the same wallet
      await client.query(
        `
        UPDATE users.wallets
        SET
          "earnings" = COALESCE("earnings", 0) - $1,
          "deposits" = COALESCE("deposits", 0) + $1
        WHERE "userId" = $2
        `,
        [convertAmount, senderUserId]
      );
    } else {
      // Transfer sender earnings to receiver deposits

      await client.query(
        `
        UPDATE users.wallets
        SET "earnings" = COALESCE("earnings", 0) - $1
        WHERE "userId" = $2
        `,
        [convertAmount, senderUserId]
      );

      await client.query(
        `
        UPDATE users.wallets
        SET "deposits" = COALESCE("deposits", 0) + $1
        WHERE "userId" = $2
        `,
        [convertAmount, reciverUserId]
      );
    }

    // 12. Insert transaction record into Transfers table
    await client.query(
      `
      INSERT INTO users."Transfers"
      (
        "senderUserId",
        "reciverUserId",
        amount,
        "isConverted",
        "isTransfer",
        "transactionId"
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [
        senderUserId,
        reciverUserId,
        convertAmount,
        type === "isConverted",
        type === "isTransfer",
        transactionId,
      ]
    );

    // 13. Commit transaction
    await client.query("COMMIT");

    return res.status(200).json({
      statusCode: 200,
      message:
        type === "isConverted"
          ? "Earnings converted to deposit successfully."
          : "Amount transferred successfully.",
      data: {
        transactionId,
        type,
        senderUserId,
        reciverUserId,
        amount: convertAmount.toFixed(2),
      },
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Convert / Transfer Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });

  } finally {
    client.release();
  }
};
