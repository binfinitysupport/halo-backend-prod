
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { userQueries } from '../helpers/queries.js';

// Admin credentials — stored server-side ONLY
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '')
  .trim()
  .toLowerCase();

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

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

    // 2. ADMIN LOGIN — Check environment credentials first
    if (
      normalizedEmail &&
      ADMIN_EMAIL &&
      normalizedEmail === ADMIN_EMAIL
    ) {
      const isAdminPasswordValid =
        password === ADMIN_PASSWORD;

      if (!isAdminPasswordValid) {
        return res.status(400).json({
          statusCode: 400,
          message: 'Invalid credentials',
          data: null
        });
      }

      const token = jwt.sign(
        {
          email: ADMIN_EMAIL,
          role: 'admin'
        },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.status(200).json({
        statusCode: 200,
        message: 'success',
        data: {
          token,
          email: ADMIN_EMAIL,
          role: 'admin',
          isActiveUser: true
        }
      });
    }

    // 3. NORMAL USER LOGIN — Find user from database
    let userResult;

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

    // 4. Compare password using bcrypt
    const isMatch = await bcrypt.compare(
      password,
      foundUser.password
    );

    if (!isMatch) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Invalid credentials',
        data: null
      });
    }

    // 5. Check whether user is active
    if (!foundUser.isActiveUser) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Please contact support team',
        data: null
      });
    }

    // 6. Check whether email is verified
    if (!foundUser.isVerified) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Account is not Verified, Please verify your account',
        data: null
      });
    }

    // 7. Generate USER JWT
    const token = jwt.sign(
      {
        userId: foundUser.userId,
        email: foundUser.email,
        role: 'user'
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // 8. Successful user login
    return res.status(200).json({
      statusCode: 200,
      message: 'success',
      data: {
        token,
        userId: foundUser.userId,
        email: foundUser.email,
        role: 'user',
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
