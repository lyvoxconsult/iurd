import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { voidScoreSchema } from '@/lib/validations';
import { firestore, fromFirestore } from '@/lib/firestore-admin';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const validated = voidScoreSchema.parse(body);

    if (validated.launchType === 'challenge' || validated.launchType === 'penalty') {
      const ref = firestore().collection('scoreLaunches').doc(validated.launchId);
      const outcome = await firestore().runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return { status: 404, error: 'Lançamento não encontrado' };
        const launch = fromFirestore(snap.data());
        if ((launch.kind === 'PENALTY') !== (validated.launchType === 'penalty')) {
          return { status: 400, error: 'Tipo de lançamento incorreto' };
        }
        if (launch.status === 'VOIDED') return { status: 400, error: 'Este lançamento já se encontra estornado/anulado' };
        const now = new Date();
        tx.update(ref, { status: 'VOIDED', voidReason: validated.reason, voidedAt: now, updatedAt: now });
        return {
          status: 200,
          launch: { id: ref.id, ...launch, status: 'VOIDED', voidReason: validated.reason, voidedAt: now, updatedAt: now },
        };
      });
      if (outcome.error) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
      return NextResponse.json({
        success: true,
        message: 'Lançamento estornado com sucesso. A trilha histórica foi preservada.',
        launch: outcome.launch,
      });
    } else {
      const launch = await prisma.leaderScoreLaunch.findUnique({
        where: { id: validated.launchId },
      });

      if (!launch) {
        return NextResponse.json({ error: 'Lançamento de líder não encontrado' }, { status: 404 });
      }

      if (launch.status === 'VOIDED') {
        return NextResponse.json({ error: 'Este lançamento já se encontra estornado/anulado' }, { status: 400 });
      }

      const updated = await prisma.leaderScoreLaunch.update({
        where: { id: validated.launchId },
        data: {
          status: 'VOIDED',
          voidReason: validated.reason,
          voidedAt: new Date(),
        },
      });

      return NextResponse.json({
        success: true,
        message: 'Pontuação de líder estornada com sucesso. A trilha histórica foi preservada.',
        launch: updated,
      });
    }
  } catch (error: any) {
    console.error('Erro ao anular lançamento:', error);
    return NextResponse.json(
      { error: error.errors?.[0]?.message || error.message || 'Erro ao processar anulação' },
      { status: 400 }
    );
  }
}
