import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentWeekInfo, applyRankingWithTies } from '@/lib/scoring';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rallyIdParam = searchParams.get('rallyId');
    const period = searchParams.get('period') || 'week'; // 'week' | 'total'
    const weekNumberParam = searchParams.get('weekNumber');
    const weekYearParam = searchParams.get('weekYear');

    let rallyId = rallyIdParam;
    if (!rallyId) {
      const active = await prisma.rally.findFirst({ where: { isActive: true } });
      rallyId = active?.id || null;
    }

    if (!rallyId) {
      return NextResponse.json({
        error: 'Nenhum rali ativo encontrado',
        nations: [],
        tribes: [],
        tribeLeaders: [],
        nationLeaders: [],
      });
    }

    const currentWeekInfo = getCurrentWeekInfo();
    const targetWeekNumber = weekNumberParam ? parseInt(weekNumberParam, 10) : currentWeekInfo.weekNumber;
    const targetWeekYear = weekYearParam ? parseInt(weekYearParam, 10) : currentWeekInfo.weekYear;

    // 1. Carregar Nações e calcular pontos
    const nations = await prisma.nation.findMany({
      where: { rallyId },
      orderBy: { orderIndex: 'asc' },
    });

    // Uma leitura por coleção mantém semanas estornadas no seletor e evita releituras.
    const allChallengeLaunches = await prisma.scoreLaunch.findMany({ where: { rallyId } });
    const challengeLaunches = allChallengeLaunches.filter((launch) =>
      launch.status === 'ACTIVE' && (period !== 'week' ||
        (launch.weekNumber === targetWeekNumber && launch.weekYear === targetWeekYear))
    );

    // Pontos acumulados de cada nação
    const nationScores = nations.map((nation) => {
      const points = challengeLaunches
        .filter((l) => l.snapshotNationId === nation.id)
        .reduce((sum, l) => sum + l.points, 0);

      return {
        item: nation,
        points,
      };
    });

    const rankedNations = applyRankingWithTies(nationScores);

    // 2. Carregar Tribos e calcular pontos
    const tribes = await prisma.tribe.findMany({
      where: { rallyId },
      orderBy: { orderIndex: 'asc' },
      include: {
        nation: { select: { id: true, name: true, color: true } },
      },
    });

    const tribeScores = tribes.map((tribe) => {
      const points = challengeLaunches
        .filter((l) => l.snapshotTribeId === tribe.id)
        .reduce((sum, l) => sum + l.points, 0);

      return {
        item: tribe,
        points,
      };
    });

    const rankedTribes = applyRankingWithTies(tribeScores);

    // 3. Buscar lançamentos de líder ativos
    const allLeaderLaunches = await prisma.leaderScoreLaunch.findMany({ where: { rallyId } });
    const leaderLaunches = allLeaderLaunches.filter((launch) =>
      launch.status === 'ACTIVE' && (period !== 'week' ||
        (launch.weekNumber === targetWeekNumber && launch.weekYear === targetWeekYear))
    );

    // 4. Ranking de Líderes de Tribo
    const tribeLeaderIdsWithScores = new Set(
      leaderLaunches.filter((launch) => launch.leaderRole === 'lider_tribo').map((launch) => launch.leaderId)
    );
    const nationLeaderIdsWithScores = new Set(
      leaderLaunches.filter((launch) => launch.leaderRole === 'lider_nacao').map((launch) => launch.leaderId)
    );

    const allTribeLeaders = await prisma.person.findMany({
      where: {
        rallyId,
        role: 'lider_tribo',
      },
      include: {
        nation: { select: { name: true, color: true } },
        tribe: { select: { name: true } },
      },
    });
    const historicalTribeLeaders = await Promise.all(
      Array.from(tribeLeaderIdsWithScores)
        .filter((id) => !allTribeLeaders.some((leader) => leader.id === id))
        .map((id) => prisma.person.findUnique({
          where: { id },
          include: {
            nation: { select: { name: true, color: true } },
            tribe: { select: { name: true } },
          },
        }))
    );
    // Preserva pontos do cargo registrado no lançamento, mesmo se o cargo atual mudou.
    const tribeLeaders = [...allTribeLeaders, ...historicalTribeLeaders].filter(
      (leader): leader is NonNullable<typeof leader> => leader !== null && leader.rallyId === rallyId &&
        ((leader.active && leader.role === 'lider_tribo') || tribeLeaderIdsWithScores.has(leader.id))
    );

    const tribeLeaderScores = tribeLeaders.map((leader) => {
      const points = leaderLaunches
        .filter((l) => l.leaderId === leader.id && l.leaderRole === 'lider_tribo')
        .reduce((sum, l) => sum + l.points, 0);

      return {
        item: leader,
        points,
      };
    });

    const rankedTribeLeaders = applyRankingWithTies(tribeLeaderScores);

    // 5. Ranking de Líderes de Nação
    const allNationLeaders = await prisma.person.findMany({
      where: {
        rallyId,
        role: 'lider_nacao',
      },
      include: {
        nation: { select: { name: true, color: true } },
        tribe: { select: { name: true } },
      },
    });
    const historicalNationLeaders = await Promise.all(
      Array.from(nationLeaderIdsWithScores)
        .filter((id) => !allNationLeaders.some((leader) => leader.id === id))
        .map((id) => prisma.person.findUnique({
          where: { id },
          include: {
            nation: { select: { name: true, color: true } },
            tribe: { select: { name: true } },
          },
        }))
    );
    // Preserva pontos do cargo registrado no lançamento, mesmo se o cargo atual mudou.
    const nationLeaders = [...allNationLeaders, ...historicalNationLeaders].filter(
      (leader): leader is NonNullable<typeof leader> => leader !== null && leader.rallyId === rallyId &&
        ((leader.active && leader.role === 'lider_nacao') || nationLeaderIdsWithScores.has(leader.id))
    );

    const nationLeaderScores = nationLeaders.map((leader) => {
      const points = leaderLaunches
        .filter((l) => l.leaderId === leader.id && l.leaderRole === 'lider_nacao')
        .reduce((sum, l) => sum + l.points, 0);

      return {
        item: leader,
        points,
      };
    });

    const rankedNationLeaders = applyRankingWithTies(nationLeaderScores);

    // Todas as semanas, inclusive as que têm apenas lançamentos estornados.
    const availableWeeksFromChallenges = allChallengeLaunches;
    const availableWeeksFromLeaders = allLeaderLaunches;

    const weeksMap = new Map<string, { weekNumber: number; weekYear: number }>();
    // Sempre incluir semana atual
    weeksMap.set(`${currentWeekInfo.weekYear}-${currentWeekInfo.weekNumber}`, {
      weekNumber: currentWeekInfo.weekNumber,
      weekYear: currentWeekInfo.weekYear,
    });
    for (const w of [...availableWeeksFromChallenges, ...availableWeeksFromLeaders]) {
      weeksMap.set(`${w.weekYear}-${w.weekNumber}`, {
        weekNumber: w.weekNumber,
        weekYear: w.weekYear,
      });
    }

    const availableWeeks = Array.from(weeksMap.values()).sort((a, b) => {
      if (a.weekYear !== b.weekYear) return b.weekYear - a.weekYear;
      return b.weekNumber - a.weekNumber;
    });

    return NextResponse.json({
      period,
      targetWeek: {
        weekNumber: targetWeekNumber,
        weekYear: targetWeekYear,
        isPartial: targetWeekYear > currentWeekInfo.weekYear ||
          (targetWeekYear === currentWeekInfo.weekYear && targetWeekNumber >= currentWeekInfo.weekNumber),
      },
      currentWeekInfo,
      availableWeeks,
      nations: rankedNations,
      tribes: rankedTribes,
      tribeLeaders: rankedTribeLeaders,
      nationLeaders: rankedNationLeaders,
    });
  } catch (error) {
    console.error('Erro ao calcular rankings:', error);
    return NextResponse.json({ error: 'Erro ao calcular rankings' }, { status: 500 });
  }
}
