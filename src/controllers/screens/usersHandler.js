
import { pool } from "../../db.js";

const GENERATIONS = [
  { key: "L1", column: "firstGen" },
  { key: "L2", column: "secondGen" },
  { key: "L3", column: "thirdGen" },
  { key: "L4", column: "fourthGen" },
  { key: "L5", column: "fifthGen" },
  { key: "L6", column: "sixthGen" },
];

export const Users = async () => {
  try {
    // 1. Fetch all users with wallet and KYC information
    const usersResult = await pool.query(`
      SELECT
        u."id",
        u."userId",
        u."email",
        u."phone",
        u."passcode",
        u."country_iso",
        u."refferalCode",
        u."refferedCode",
        u."isActiveUser",
        u."created_at",
        u."firstGen",
        u."secondGen",
        u."thirdGen",
        u."fourthGen",
        u."fifthGen",
        u."sixthGen",

        COALESCE(kyc."name", u."email") AS "userName",
        COALESCE(kyc."status", 'not_submitted') AS "kycStatus",

        ref."userId" AS "invitedByUserId",
        ref."phone" AS "invitedByPhone",
        ref."country_iso" AS "invitedByCountry"

      FROM users.userdetails u

      LEFT JOIN LATERAL (
        SELECT
          k."name",
          k."status"
        FROM users."kycRequests" k
        WHERE k."userId" = u."userId"
        ORDER BY k."submitted_at" DESC NULLS LAST, k.id DESC
        LIMIT 1
      ) kyc ON true

      LEFT JOIN users.userdetails ref
        ON ref."refferalCode" = u."refferedCode"

      ORDER BY u."id" ASC;
    `);

    const allUsers = usersResult.rows;

    // 2. Fetch all wallets in one query
    const allUserIds = allUsers.map((user) =>
      String(user.userId)
    );

    const walletsResult = allUserIds.length
      ? await pool.query(
          `
            SELECT *
            FROM users.wallets
            WHERE "userId" = ANY($1::varchar[]);
          `,
          [allUserIds]
        )
      : { rows: [] };

    const walletMap = new Map(
      walletsResult.rows.map((wallet) => [
        String(wallet.userId),
        wallet,
      ])
    );

    // 3. Prepare all generation IDs for all users
    const userGenerationMap = new Map();
    const allGenUserIds = new Set();

    allUsers.forEach((user) => {
      const generations = GENERATIONS.map(({ key, column }) => {
        const members = Array.isArray(user[column])
          ? user[column]
          : [];

        const ids = members
          .map((member) => {
            if (typeof member === "string") {
              return member;
            }

            return member?.userId
              ? String(member.userId)
              : null;
          })
          .filter(Boolean);

        ids.forEach((id) => allGenUserIds.add(id));

        return {
          level: key,
          ids,
        };
      });

      userGenerationMap.set(
        String(user.userId),
        generations
      );
    });

    // 4. Fetch actual details of all generation users
    const uniqueGenUserIds = [...allGenUserIds];

    const detailsResult = uniqueGenUserIds.length
      ? await pool.query(
          `
            SELECT
              "userId",
              "email",
              "phone",
              "passcode",
              "country_iso",
              "isActiveUser",
              "isDeposited",
              "created_at",
              "firstGen",
              "secondGen",
              "thirdGen",
              "fourthGen",
              "fifthGen",
              "sixthGen"
            FROM users.userdetails
            WHERE "userId" = ANY($1::varchar[]);
          `,
          [uniqueGenUserIds]
        )
      : { rows: [] };

    const genUserMap = new Map(
      detailsResult.rows.map((user) => [
        String(user.userId),
        user,
      ])
    );

    // 5. Fetch wallets for all generation users
    const genWalletsResult = uniqueGenUserIds.length
      ? await pool.query(
          `
            SELECT *
            FROM users.wallets
            WHERE "userId" = ANY($1::varchar[]);
          `,
          [uniqueGenUserIds]
        )
      : { rows: [] };

    const genWalletMap = new Map(
      genWalletsResult.rows.map((wallet) => [
        String(wallet.userId),
        wallet,
      ])
    );

    // 6. Fetch rewards for all users
    const rewardsResult = allUserIds.length
      ? await pool.query(
          `
            SELECT *
            FROM users.rewards
            WHERE "receiverUserId" = ANY($1::varchar[])
            ORDER BY "createdAt" DESC;
          `,
          [allUserIds]
        )
      : { rows: [] };

    const rewardsByReceiver = new Map();
    const adminBonusByReceiver = new Map();

    rewardsResult.rows.forEach((reward) => {
      const receiverId = String(reward.receiverUserId);

      if (!rewardsByReceiver.has(receiverId)) {
        rewardsByReceiver.set(receiverId, []);
      }

      rewardsByReceiver.get(receiverId).push(reward);

      if (reward.senderEmail === "admin@gmail.com") {
        if (!adminBonusByReceiver.has(receiverId)) {
          adminBonusByReceiver.set(receiverId, []);
        }

        adminBonusByReceiver.get(receiverId).push(reward);
      }
    });

    // 7. Build generation data for each user
    const buildGenerationData = (userId) => {
      const generations =
        userGenerationMap.get(String(userId)) || [];

      const levels = [];
      const genData = [];

      generations.forEach(({ level, ids }) => {
        const generationUsers = ids
          .map((id) => {
            const user = genUserMap.get(String(id));
            const wallet = genWalletMap.get(String(id));

            if (!user) return null;

            return {
              UUID: user.userId,
              Phone: user.phone,
              passcode: user.passcode,
              VIP: wallet?.userLevel ?? "N/A",
              Deposited: Number(wallet?.deposits || 0),
              Joined: user.created_at,
              Status: user.isActiveUser === true,
              isDeposited: user.isDeposited === true,
            };
          })
          .filter(Boolean);

        // Level statistics
        let deposits = 0;
        let commission = 0;

        ids.forEach((memberId) => {
          const wallet = genWalletMap.get(String(memberId));

          deposits += Number(wallet?.deposits || 0);

          const memberRewards =
            rewardsByReceiver.get(String(userId)) || [];

          memberRewards.forEach((reward) => {
            if (
              String(reward.senderUserId) === String(memberId)
            ) {
              commission += Number(reward.commission || 0);
            }
          });
        });

        levels.push({
          level,
          members: ids.length,
          validMembers: generationUsers.filter(
            (member) => member.isDeposited
          ).length,
          deposits: Number(deposits.toFixed(2)),
          commission: Number(commission.toFixed(2)),
        });

        genData.push({
          level,
          users: generationUsers,
        });
      });

      return {
        levels,
        genData,
      };
    };

    // 8. Build admin users response
    const users = allUsers.map((user, index) => {
      const userId = String(user.userId);

      const wallet = walletMap.get(userId);

      const generations =
        userGenerationMap.get(userId) || [];

      const allTeamIds = generations.flatMap(
        (generation) => generation.ids
      );

      const directInviteIds =
        generations.find((generation) => generation.level === "L1")
          ?.ids || [];

      let activeMembers = 0;
      let inactiveMembers = 0;
      let teamDeposits = 0;

      allTeamIds.forEach((memberId) => {
        const member = genUserMap.get(String(memberId));
        const memberWallet = genWalletMap.get(String(memberId));

        if (member?.isActiveUser === true) {
          activeMembers++;
        } else if (member?.isActiveUser === false) {
          inactiveMembers++;
        }

        teamDeposits += Number(
          memberWallet?.deposits || 0
        );
      });

      // Commission received from all team members
      const userRewards =
        rewardsByReceiver.get(userId) || [];

      const commissionEarned = userRewards
        .filter((reward) =>
          allTeamIds.some(
            (memberId) =>
              String(memberId) === String(reward.senderUserId)
          )
        )
        .reduce(
          (total, reward) =>
            total + Number(reward.commission || 0),
          0
        );

      const { levels, genData } =
        buildGenerationData(userId);

      return {
        id: index + 1,

        UUID: user.userId,
        user: user.userName || user.email || "N/A",
        email: user.email || "N/A",
        passcode: user.passcode,

        level: wallet?.userLevel ?? "N/A",

        balance: Number(
          (
            Number(wallet?.adminWallet || 0) +
            Number(wallet?.deposits || 0)
          ).toFixed(2)
        ),

        flexibleWallet: Number(
          Number(wallet?.earnings || 0).toFixed(2)
        ),

        activeStrategy: Number(
          (
            Number(wallet?.deposits || 0) +
            Number(wallet?.adminWallet || 0)
          ).toFixed(2)
        ),

        team: allTeamIds.length,

        kyc: user.kycStatus,

        status: user.isActiveUser === true,

        joined: user.created_at,

        adminBonus: adminBonusByReceiver.get(userId) || [],

        directInvites: directInviteIds.length,

        activeMembers,

        inactiveMembers,

        teamDeposits: Number(
          teamDeposits.toFixed(2)
        ),

        commissionEarned: Number(
          commissionEarned.toFixed(2)
        ),

        invitedBy: user.invitedByUserId
          ? {
              phone: user.invitedByPhone
                ? `***${String(user.invitedByPhone).slice(-3)}`
                : null,
              countryIso: user.invitedByCountry,
              UUID: user.invitedByUserId,
            }
          : null,

        levels,

        genData,
      };
    });

    return {
      statusCode: 200,
      message: "success",
      data: users,
    };

  } catch (error) {
    console.error("Admin Users API Error:", error);

    return {
      statusCode: 500,
      message: "Internal Server Error",
      data: null,
    };
  }
};
