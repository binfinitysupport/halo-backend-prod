
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { generateReferralCode } from '../helpers/generateReferralCode.js';
import { isValidEmail, isValidPasscode } from '../helpers/validations.js';
import { userQueries,avengersQueries } from '../helpers/queries.js';

export const registerUser = async (req, res) => {
  const {
    countryIso,
    phone,
    email,
    password,
    passcode,
    refferedCode
  } = req.body;

  // Required-field validation
  if (!countryIso || !phone || !email || !password || !passcode) {
    return res.status(400).json({
      statusCode: 400,
      message: 'All required fields must be provided.'
    });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Invalid email format.'
    });
  }

  // Validate and normalize country ISO
  const iso = String(countryIso).trim().toLowerCase();

  if (!/^[a-z]{2}$/.test(iso)) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Invalid country code.'
    });
  }

  // Validate phone number
  const phoneStr = String(phone).trim();

  // if (!/^\d{6,15}$/.test(phoneStr)) {
  //   return res.status(400).json({
  //     statusCode: 400,
  //     message: 'Invalid phone number.'
  //   });
  // }

  // Validate passcode
  const passcodeStr = String(passcode).trim();

  if (!isValidPasscode(passcodeStr)) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Passcode must be exactly 6 digits.'
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    // 1. Check whether the email already exists
    const existingUser = await client.query(
      userQueries.checkUserExists,
      [normalizedEmail]
    );

    const userExists = existingUser.rows.length > 0;
    const isEmailVerified = existingUser.rows[0]?.isVerified;

    if (userExists && isEmailVerified) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(400).json({
        statusCode: 400,
        message: 'Email already exist.'
      });
    }

    // 2. Check whether phone + country ISO is already used
    const phoneUsed = await client.query(
      userQueries.checkPhoneUsedByOther,
      [phoneStr, iso, normalizedEmail]
    );

    if (phoneUsed.rows.length > 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(400).json({
        statusCode: 400,
        message: 'Phone number already exist.'
      });
    }

    // 3. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 4. Generate referral code
    const refferalCode = generateReferralCode();

    let userId;

    // 5. Update existing unverified user or insert new user
    if (userExists) {
      const values = [
        hashedPassword,
        refferedCode || null,
        refferalCode,
        phoneStr,
        iso,
        passcodeStr,
        normalizedEmail
      ];

      const updatedUser = await client.query(
        userQueries.updateExistingUser,
        values
      );

      userId = updatedUser.rows[0]?.userId;

      if (!userId) {
        throw new Error('Unable to update existing unverified user.');
      }
    } else {
      // Generate new user ID
      const userIdRes = await client.query(
        `SELECT nextval('user_id_seq') AS "userId";`
      );

      userId = userIdRes.rows[0].userId;

      const values = [
        userId,
        normalizedEmail,
        hashedPassword,
        refferedCode || null,
        refferalCode,
        phoneStr,
        iso,
        passcodeStr
      ];

      await client.query(userQueries.insertUser, values);
    }

    // 6. Update referral generations (first to sixth)
    if (refferedCode) {
      let currentReferralCode = refferedCode;

      const appendQueries = [
        userQueries.appendFirstGen,
        userQueries.appendSecondGen,
        userQueries.appendThirdGen,
        userQueries.appendFourthGen,
        userQueries.appendFifthGen,
        userQueries.appendSixthGen
      ];

      for (const appendQuery of appendQueries) {
        if (!currentReferralCode) break;

        // Find the user who owns this referral code
        const refRes = await client.query(
          userQueries.getUserByReferralCode,
          [currentReferralCode]
        );

        if (!refRes.rows.length) break;

        const refRow = refRes.rows[0];

        // Add new user ID to the appropriate generation
        await client.query(
          appendQuery,
          [String(userId), refRow.userid]
        );

        // Move to the next ancestor
        currentReferralCode = refRow.refferedcode || null;
      }
    }

    // 7. Commit transaction
    await client.query('COMMIT');
    transactionStarted = false;

    return res.status(201).json({
      statusCode: 201,
      message: 'User registered successfully!',
      data: {
        userId,
        email: normalizedEmail,
        phone: phoneStr,
        countryIso: iso,
        refferalCode,
        refferedCode: refferedCode || null,
        profilePic: 1
      }
    });

  } catch (err) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Registration rollback failed:', rollbackError);
      }
    }

    console.error('Error registering user:', err);

    return res.status(500).json({
      statusCode: 500,
      message: 'Internal Server Error'
    });

  } finally {
    client.release();
  }
};

export const getMasterDataForHome = async (req, res) => {
  try {
    const result = await pool.query(
      avengersQueries.getMasterDataForHome
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        statusCode: 404,
        message: "Master data not found",
        data: null,
      });
    }

    return res.status(200).json({
      statusCode: 200,
      message: "Master data fetched successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Get Master Data For Home Error:", error);

    return res.status(500).json({
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    });
  }
};