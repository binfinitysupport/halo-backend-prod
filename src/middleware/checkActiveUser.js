
import { pool } from '../db.js';
import { userQueries } from '../helpers/queries.js';

// Admin email — same environment variable used in login API
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '')
  .trim()
  .toLowerCase();

export const checkActiveUser = async (req, res, next) => {
  try {
    const isLoginRoute = req.body.isLogin;

    let userResult;

    if (isLoginRoute) {
      // LOGIN ROUTE: Support email OR phone + country ISO
      const { email, phone, countryIso, country_iso } = req.body;

      const normalizedEmail = email
        ? String(email).trim().toLowerCase()
        : null;

      const phoneStr = phone
        ? String(phone).trim()
        : null;

      const iso = String(countryIso || country_iso || '')
        .trim()
        .toLowerCase();

      // Require either email or phone, not both
      if ((!normalizedEmail && !phoneStr) ||
          (normalizedEmail && phoneStr)) {
        return res.status(400).json({
          statusCode: 400,
          message: 'Invalid request',
          data: null
        });
      }

      // ADMIN LOGIN: Skip database user lookup
      // Login controller will validate admin password from ENV
      if (normalizedEmail && ADMIN_EMAIL &&
          normalizedEmail === ADMIN_EMAIL) {
        return next();
      }

      // Email login
      if (normalizedEmail) {
        userResult = await pool.query(
          userQueries.getUserByEmail,
          [normalizedEmail]
        );
      }

      // Phone login
      else {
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

        userResult = await pool.query(
          userQueries.getUserByPhoneAndCountry,
          [phoneStr, iso]
        );
      }

    } else {
      // ALL OTHER PROTECTED ROUTES:
      // Accept email or userId
      const { email, userId } = req.body;

      if (!email && !userId) {
        return res.status(400).json({
          statusCode: 400,
          message: 'Invalid request',
          data: null
        });
      }

      if (email) {
        userResult = await pool.query(
          userQueries.getUserByEmail,
          [String(email).trim().toLowerCase()]
        );
      } else {
        userResult = await pool.query(
          userQueries.getUserById,
          [userId]
        );
      }
    }

    // Check whether user exists
    if (!userResult || userResult.rows.length === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: isLoginRoute
          ? "Invalid credentials"
          : "User not found",
        data: null
      });
    }

    const user = userResult.rows[0];

    // Check whether user is active
    if (!user.isActiveUser) {
      return res.status(403).json({
        statusCode: 403,
        message: 'User inactive, please contact support.',
        data: null
      });
    }

    // User is active — continue
    next();

  } catch (error) {
    console.error('User Active Check Error:', error);

    return res.status(500).json({
      statusCode: 500,
      message: 'Internal Server Error',
      data: null
    });
  }
};
