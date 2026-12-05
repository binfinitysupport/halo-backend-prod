import {pool} from "../db.js";
export const adminGetDeposits = async (req, res) => {
  try {
    const depositsResult = await pool.query(
      `SELECT ud."userId",ud.phone,ud.country_iso, d.amount, d.status, d."transactionId",d."transactionAccount",d."depositAddress", d.track_id, to_char(d."timestamp", 'YYYY-MM-DD HH12:MI AM') as time
       FROM users.deposits d
       JOIN users.userDetails ud ON d."userId" = ud."userId"
       ORDER BY d."timestamp" DESC`
    );

    const deposits = depositsResult.rows.map(row => ({
      userId: row.userId,
      amount: parseFloat(row.amount),
      status: row.status,
      countryCode: row.country_iso,
      phone: row.phone,
      transactionId: row.transactionId,
      transactionAccount:row.transactionAccount,
      track_id:row.track_id,
      depositAddress:row.depositAddress,
      time: row.time
    }));

    return res.status(200).json({
      statusCode: 200,
      message: "success",
      data: { deposits }
    });
  } catch (error) {
    console.error("Admin Get Deposits Error:", error);
    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
    });
  }
}