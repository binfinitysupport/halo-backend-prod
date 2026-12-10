import { pool } from '../db.js';
import bcrypt from 'bcryptjs';
import { userQueries } from "../helpers/queries.js";

export const resetPassword = async (req, res) => {
  try {
    const { email, password, otp } = req.body;

    // 1️⃣ Basic validation
    if (!email || !password || !otp) {
      return res.status(400).json({
        statusCode: 400,
        message: "Email, password, and OTP are required",
        data: null,
      });
    }

    // 2️⃣ Check if user exists
    const userResult = await pool.query(userQueries.getUserByEmail, [email]);
    if (userResult.rows.length === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: "User not found",
        data: null,
      });
    }

    // 3️⃣ Verify OTP
    const otpResult = await pool.query(userQueries.getOtpRecord, [email]);

    if (otpResult.rows.length === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid or expired OTP",
        data: null,
      });
    }

    const { otp: storedOtp, expires_at } = otpResult.rows[0];

    // Check OTP match
    if (storedOtp !== otp) {
      return res.status(400).json({
        statusCode: 400,
        message: "Invalid OTP",
        data: null,
      });
    }

    // Check OTP expiry
    const now = new Date();
    const expiryTime = new Date(expires_at);

    if (now > expiryTime) {
      await pool.query(userQueries.deleteOldOtp, [email]);
      return res.status(400).json({
        statusCode: 400,
        message: "OTP expired",
        data: null,
      });
    }

    // 4️⃣ Strong password validation
    // const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/;
    // if (!passwordRegex.test(password)) {
    //   return res.status(400).json({
    //     statusCode: 400,
    //     message:
    //       "Password must be at least 8 characters long, include alphanumeric.",
    //     data: null,
    //   });
    // }

    // 5️⃣ Hash new password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 6️⃣ Update password in DB
    await pool.query(userQueries.updateUserPassword, [hashedPassword, email]);

    // 7️⃣ Delete OTP record (used successfully)
    await pool.query(userQueries.deleteOldOtp, [email]);

    return res.status(200).json({
      statusCode: 200,
      message: "Password Changed Successfully",
      data: {
        userId : userResult.rows[0].userId,
        email:email
      },
    });
  } catch (error) {
    console.error("Reset Password Error:", error);
    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  }
};


export const changePassword = async (req, res) => {
  try {
    const {
      userId,
      currentPassword,
      newPassword,
      confirmPassword,
    } = req.body;

    // 1. Basic validation
    if (!userId || !currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        statusCode: 400,
        message: "User ID, current password, new password, and confirm password are required",
        data: null,
      });
    }

    // 2. Check if user exists
    const userResult = await pool.query(
      userQueries.getUserById,
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: "User not found",
        data: null,
      });
    }

    const user = userResult.rows[0];

    // 3. Verify current password
    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(400).json({
        statusCode: 400,
        message: "Current password is incorrect",
        data: null,
      });
    }

    // 4. Check new password and confirm password
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        statusCode: 400,
        message: "New password and confirm password do not match",
        data: null,
      });
    }

    // 5. Prevent reusing current password
    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.password
    );

    if (isSamePassword) {
      return res.status(400).json({
        statusCode: 400,
        message: "New password cannot be the same as current password",
        data: null,
      });
    }

    // 6. Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // 7. Update password using userId
    await pool.query(
      userQueries.updateUserPassword,
      [hashedPassword, userId]
    );

    return res.status(200).json({
      statusCode: 200,
      message: "Password Changed Successfully",
      data: {
        userId: user.userId,
      },
    });

  } catch (error) {
    console.error("Change Password Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  }
};


export const adminChangePassword = async (req, res) => {
  try {
    const { userId, password } = req.body;

    // 1. Basic validation
    if (!userId || !password) {
      return res.status(400).json({
        statusCode: 400,
        message: "User ID and password are required",
        data: null,
      });
    }

    // 2. Check if user exists
    const userResult = await pool.query(
      userQueries.getUserById,
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: "User not found",
        data: null,
      });
    }

    // 3. Hash new password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 4. Update password
    await pool.query(
      userQueries.updateUserPassword,
      [hashedPassword, userId]
    );

    return res.status(200).json({
      statusCode: 200,
      message: "Password Changed Successfully",
      data: {
        userId: userResult.rows[0].userId,
      },
    });

  } catch (error) {
    console.error("Admin Change Password Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  }
};
