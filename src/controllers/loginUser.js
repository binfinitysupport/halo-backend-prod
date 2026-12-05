
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { userQueries } from '../helpers/queries.js';

// Admin emails — stored server-side ONLY
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(email => email.trim().toLowerCase())
  .filter(Boolean);

export const loginUser = async (req, res) => {
  const {
    email,
    phone,
    countryIso,
    country_iso,
    password
  } = req.body;

  // 1. Basic validation
  if (!password) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Password is required',
      data: null
    });
  }

  const normalizedEmail = email
    ? String(email).trim().toLowerCase()
    : null;

  const phoneStr = phone
    ? String(phone).trim()
    : null;

  const iso = String(countryIso || country_iso || '')
    .trim()
    .toLowerCase();

  // Require either email OR phone, not both
  if ((!normalizedEmail && !phoneStr) ||
      (normalizedEmail && phoneStr)) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Please provide either email or phone number to login.',
      data: null
    });
  }

  // Validate phone login
  if (phoneStr) {
    if (!/^\d{6,15}$/.test(phoneStr)) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Invalid phone number.',
        data: null
      });
    }

    if (!/^[a-z]{2}$/.test(iso)) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Valid country ISO is required for phone login.',
        data: null
      });
    }
  }

  try {
    let userResult;

    // 2. Find user using email or phone + country ISO
    if (normalizedEmail) {
      userResult = await pool.query(
        userQueries.getUserByEmail,
        [normalizedEmail]
      );
    } else {
      userResult = await pool.query(
        userQueries.getUserByPhoneAndCountry,
        [phoneStr, iso]
      );
    }

    if (!userResult.rows.length) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Invalid credentials',
        data: null
      });
    }

    const foundUser = userResult.rows[0];

    // 3. Compare password using bcrypt
    const isMatch = await bcrypt.compare(
      password,
      foundUser.password
    );

    if (!isMatch) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Invalid Credentials',
        data: null
      });
    }

    // 4. Check whether user is active
    if (!foundUser.isActiveUser) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Please contact support team',
        data: null
      });
    }

    // 5. Check whether email is verified
    if (!foundUser.isVerified) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Account is not Verified, Please verify your account',
        data: null
      });
    }

    // 6. Determine role — admin check happens server-side
    const role = ADMIN_EMAILS.includes(
      String(foundUser.email).toLowerCase()
    ) ? 'admin' : 'user';

    // 7. Generate JWT — expires in 7 days
    const token = jwt.sign(
      {
        userId: foundUser.userId,
        email: foundUser.email,
        role
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // 8. Successful login
    return res.status(200).json({
      statusCode: 200,
      message: 'success',
      data: {
        token,
        userId: foundUser.userId,
        email: foundUser.email,
        role,
        isActiveUser: foundUser.isActiveUser
      }
    });

  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Login Error:', error);
    }

    return res.status(500).json({
      statusCode: 500,
      message: 'Internal Server Error',
      data: null
    });
  }
};
