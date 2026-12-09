
import { pool } from "../../db.js";
import { userQueries } from "../../helpers/queries.js";

export const getTeamsData = async (userId, isAdmin) => {
  try {
    // 1. Get logged-in user's generations
    const genRes = await pool.query(
      userQueries.getUserGenerations,
      [userId]
    );

    if (genRes.rows.length === 0) {
      return {
        statusCode: 404,
        message: "User not found",
        data: null,
      };
    }

    const {
      firstGen = [],
      secondGen = [],
      thirdGen = [],
      fourthGen = [],
      fifthGen = [],
      sixthGen = [],
    } = genRes.rows[0];

    // 2. Prepare all six generations
    const generations = [
      { key: "genOne", ids: firstGen || [] },
      { key: "genTwo", ids: secondGen || [] },
      { key: "genThree", ids: thirdGen || [] },
      { key: "genFour", ids: fourthGen || [] },
      { key: "genFive", ids: fifthGen || [] },
      { key: "genSix", ids: sixthGen || [] },
    ];

    // 3. Collect unique user IDs
    const allGenUserIds = [
      ...new Set(
        generations.flatMap((gen) =>
          gen.ids.map((id) => String(id))
        )
      ),
    ];

    // 4. Empty generations response
    if (allGenUserIds.length === 0) {
      const emptyStats = {};

      generations.forEach(({ key }) => {
        emptyStats[key] = {
          members: 0,
          effectiveMembers: 0,
          structuralVolume: 0,
          dailyPartnerReward: 0,
        };
      });

      const emptyTeamList = {};

      generations.forEach(({ key }) => {
        emptyTeamList[key] = {
          members: 0,
          users: [],
        };
      });

      return {
        statusCode: 200,
        message: "success",
        data: {
          partnersSize: 0,
          totalEffectiveMembers: 0,
          level1Depositors: 0,
          todaysNewMembers: 0,
          todaysNewDepositors: 0,
          totalPartnerPersonalCommission: 0,
          totalPartnerDeposits: 0,
          effectiveMembers: 0,
          partnerStatistics: emptyStats,
          teamList: emptyTeamList,
        },
      };
    }

    // 5. Get today's IST date
    const todayIST = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    // 6. Fetch users, wallets, rewards,
    // today's deposits and total paid deposits
    const [
      detailsRes,
      walletsRes,
      rewardsRes,
      todayDepositsRes,
      paidDepositsRes,
    ] = await Promise.all([
      pool.query(
        userQueries.getUsersDetailsByIds,
        [allGenUserIds]
      ),

      pool.query(
        userQueries.getWalletsByUserIds,
        [allGenUserIds]
      ),

      pool.query(
        userQueries.getPartnerRewards,
        [userId, todayIST, allGenUserIds]
      ),

      pool.query(
        userQueries.getTodayDepositorsByIds,
        [allGenUserIds, todayIST]
      ),

      pool.query(
        userQueries.getPaidDepositsTotalByUserIds,
        [allGenUserIds]
      ),
    ]);

    const genUsers = detailsRes.rows;
    const wallets = walletsRes.rows;
    const rewards = rewardsRes.rows;

    // 7. Create lookup maps
    const userMap = new Map(
      genUsers.map((user) => [
        String(user.userId),
        user,
      ])
    );

    const walletMap = new Map(
      wallets.map((wallet) => [
        String(wallet.userId),
        wallet,
      ])
    );

    const rewardMap = new Map(
      rewards.map((reward) => [
        String(reward.senderUserId),
        reward,
      ])
    );

    const todayDepositorIds = new Set(
      todayDepositsRes.rows.map((row) =>
        String(row.userId)
      )
    );

    // 8. Get generation statistics
    const getGenStats = (genIds) => {
      const ids = (genIds || []).map((id) => String(id));

      let effectiveMembers = 0;
      let structuralVolume = 0;
      let dailyPartnerReward = 0;

      ids.forEach((id) => {
        const user = userMap.get(id);
        const wallet = walletMap.get(id);
        const reward = rewardMap.get(id);

        if (user?.isDeposited === true) {
          effectiveMembers++;
        }

        structuralVolume += Number(
          wallet?.deposits || 0
        );

        dailyPartnerReward += Number(
          reward?.dailyCommission || 0
        );
      });

      return {
        members: ids.length,
        effectiveMembers,
        structuralVolume: Number(
          structuralVolume.toFixed(2)
        ),
        dailyPartnerReward: Number(
          dailyPartnerReward.toFixed(2)
        ),
      };
    };

    // 9. Build partner statistics
    const partnerStatistics = {};

    generations.forEach(({ key, ids }) => {
      partnerStatistics[key] = getGenStats(ids);
    });

    // 10. Overall dashboard calculations
    const partnersSize = allGenUserIds.length;

    const totalEffectiveMembers = generations.reduce(
      (total, gen) =>
        total +
        partnerStatistics[gen.key].effectiveMembers,
      0
    );

    // Gen1 deposited members
    const level1Depositors =
      partnerStatistics.genOne.effectiveMembers;

    // Today's new registrations
    const todaysNewMembers = genUsers.filter((user) => {
      if (!user.created_at) return false;

      const registrationDate = new Intl.DateTimeFormat(
        "en-CA",
        {
          timeZone: "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }
      ).format(new Date(user.created_at));

      return registrationDate === todayIST;
    }).length;

    // Today's new depositors
    const todaysNewDepositors = todayDepositorIds.size;

    // Total commission received from all six generations
    const totalPartnerPersonalCommission = rewards.reduce(
      (total, reward) =>
        total + Number(reward.totalCommission || 0),
      0
    );

    // Total actual paid deposits from all six generations
    // Excludes admin-added wallet credits
    const totalPartnerDeposits = Number(
      paidDepositsRes.rows[0]?.totalPartnerDeposits || 0
    );

    // 11. Build team list for all six generations
    const getTeamUsers = (genIds) => {
      return (genIds || [])
        .map((id) => {
          const userIdString = String(id);

          const user = userMap.get(userIdString);
          const wallet = walletMap.get(userIdString);

          if (!user) return null;

          // Count this user's own six generations
          const teamCount = [
            user.firstGen || [],
            user.secondGen || [],
            user.thirdGen || [],
            user.fourthGen || [],
            user.fifthGen || [],
            user.sixthGen || [],
          ].reduce(
            (total, gen) => total + gen.length,
            0
          );

          return {
            userId: user.userId,
            phone: user.phone,
            registeredAt: user.created_at,
            isDeposited: user.isDeposited,
            userLevel: wallet?.userLevel ?? null,
            depositAmount: Number(
              wallet?.deposits || 0
            ),
            teamCount,
          };
        })
        .filter(Boolean);
    };

    const teamList = {};

    generations.forEach(({ key, ids }) => {
      teamList[key] = {
        members: ids.length,
        users: getTeamUsers(ids),
      };
    });

    // 12. Final response
    return {
      statusCode: 200,
      message: "success",
      data: {
        partnersSize,

        totalEffectiveMembers,

        level1Depositors,

        todaysNewMembers,

        todaysNewDepositors,

        totalPartnerPersonalCommission: Number(
          totalPartnerPersonalCommission.toFixed(2)
        ),

        totalPartnerDeposits: Number(
          totalPartnerDeposits.toFixed(2)
        ),

        effectiveMembers: totalEffectiveMembers,

        partnerStatistics,

        teamList,
      },
    };

  } catch (err) {
    console.error("Teams Handler Error:", err);

    return {
      statusCode: 400,
      message: "failed",
      data: null,
    };
  }
};
