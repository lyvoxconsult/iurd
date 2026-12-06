import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getWeekInfoForDate } from '@/lib/scoring';
import { createPenaltyLaunch } from '@/lib/score-store';
import { penaltyLaunchSchema } from '@/lib/validations';

export async function POST(req: Request) {
  try {
    const validated = penaltyLaunchSchema.parse(await req.json());
    const activeRally = await prisma.rally.findFirst({ where: { isActive: true } });
    if (!activeRally) {
      return NextResponse.json({ error: 'Nenhum Rally ativo encontrado' }, { status: 400 });
    }

    const scoreDate = new Date(validated.scoreDate);
    const week = getWeekInfoForDate(scoreDate);
    const result = await createPenaltyLaunch({
      ...validated,
      rallyId: activeRally.id,
      scoreDate,
      weekNumber: week.weekNumber,
      weekYear: week.weekYear,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error: unknown) {
    console.error('Erro ao registrar penalidade:', error);
    const issue = (error && typeof error === 'object' ? error : {}) as {
      code?: number | string; status?: number; errors?: { message: string }[]; message?: string;
    };
    if (issue.code === 8 || issue.code === 'RESOURCE_EXHAUSTED') {
      return NextResponse.json({ error: 'Limite temporário do banco atingido. Tente novamente mais tarde.' }, { status: 503 });
    }
    if (issue.errors?.length) {
      return NextResponse.json({ error: issue.errors[0].message }, { status: 400 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
    }
    if (issue.status === 400 || issue.status === 409) {
      return NextResponse.json({ error: issue.message }, { status: issue.status });
    }
    return NextResponse.json(
      { error: 'Erro ao registrar penalidade' },
      { status: 500 }
    );
  }
}
