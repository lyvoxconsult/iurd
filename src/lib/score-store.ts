import { createHash } from 'node:crypto';
import { firestore, fromFirestore } from './firestore-admin';

type LaunchData = Record<string, any>;

/** Creates a named challenge and its first launch in one Firestore transaction. */
export async function createNamedChallengeLaunch(rallyId: string, title: string, points: number, launch: LaunchData) {
  const db = firestore();
  const challengeCol = db.collection('challenges');
  const scoreCol = db.collection('scoreLaunches');
  const marker = launch.idempotencyKey
    ? db.collection('idempotencyKeys').doc(createHash('sha256').update(`scoreLaunch:${launch.idempotencyKey}`).digest('hex'))
    : null;
  return db.runTransaction(async tx => {
    const [challenges, existingKey] = await Promise.all([
      tx.get(challengeCol.where('rallyId', '==', rallyId)),
      marker ? tx.get(marker) : Promise.resolve(null),
    ]);
    if (existingKey?.exists) {
      const existing = await tx.get(scoreCol.doc(existingKey.data()!.recordId));
      if (!existing.exists || existing.data()!.rallyId !== rallyId) throw new Error('Chave de lançamento pertence a outro rali');
      return { id: existing.id, ...fromFirestore(existing.data()), duplicateIgnored: true };
    }
    const found = challenges.docs.find(doc => doc.data().active === true && doc.data().title === title);
    if (found && found.data().defaultPoints !== points) throw new Error(`Este desafio vale ${found.data().defaultPoints} pontos`);
    const now = new Date();
    const challengeRef = found?.ref || challengeCol.doc();
    const scoreRef = scoreCol.doc();
    if (!found) tx.create(challengeRef, { rallyId, title, description: null, defaultPoints: points, active: true, createdAt: now, updatedAt: now });
    const row = { ...launch, challengeId: challengeRef.id, createdAt: now, updatedAt: now };
    tx.create(scoreRef, row);
    if (marker) tx.create(marker, { recordId: scoreRef.id, rallyId });
    return { id: scoreRef.id, ...row, duplicateIgnored: false };
  });
}

/** Awards each selected tribe once, with one atomic Firestore commit. */
export async function createTribeBatchLaunch(args: {
  rallyId: string;
  challengeId?: string | null;
  challengeTitle?: string | null;
  tribeIds: string[];
  points: number;
  scoreDate: Date;
  weekNumber: number;
  weekYear: number;
  notes?: string | null;
  idempotencyKey: string;
}) {
  const db = firestore();
  const tribeIds = [...args.tribeIds].sort();
  const payloadHash = createHash('sha256').update(JSON.stringify({
    rallyId: args.rallyId,
    challenge: args.challengeId || args.challengeTitle?.trim(),
    tribeIds,
    points: args.points,
    scoreDate: args.scoreDate.toISOString(),
    notes: args.notes || null,
  })).digest('hex');
  const batchId = createHash('sha256').update(`scoreLaunchBatch:${args.idempotencyKey}`).digest('hex');
  const marker = db.collection('idempotencyKeys').doc(batchId);
  const challengeCol = db.collection('challenges');
  const scoreCol = db.collection('scoreLaunches');
  const tribeRefs = tribeIds.map(id => db.collection('tribes').doc(id));

  return db.runTransaction(async tx => {
    const existing = await tx.get(marker);
    if (existing.exists) {
      const saved = existing.data()!;
      if (saved.rallyId !== args.rallyId || saved.payloadHash !== payloadHash) {
        throw Object.assign(new Error('Chave de lançamento já usada para outra pontuação'), { status: 409 });
      }
      return { scoreLaunchIds: saved.recordIds as string[], duplicateIgnored: true };
    }

    const [tribes, challengeSnapshot] = await Promise.all([
      tx.getAll(...tribeRefs),
      args.challengeId
        ? tx.get(challengeCol.doc(args.challengeId))
        : tx.get(challengeCol.where('rallyId', '==', args.rallyId)),
    ]);
    if (tribes.some(tribe => !tribe.exists || tribe.data()!.rallyId !== args.rallyId)) {
      throw new Error('Uma ou mais tribos não pertencem ao Rally ativo');
    }

    const title = args.challengeTitle?.trim();
    const found = args.challengeId
      ? (challengeSnapshot as FirebaseFirestore.DocumentSnapshot)
      : (challengeSnapshot as FirebaseFirestore.QuerySnapshot).docs.find(
          doc => doc.data().active === true && doc.data().title === title
        );
    if (args.challengeId && (!found?.exists || found.data()!.rallyId !== args.rallyId || found.data()!.active !== true)) {
      throw new Error('Desafio não encontrado no Rally ativo');
    }
    if (found && found.data()!.defaultPoints !== args.points) {
      throw new Error(`Este desafio vale ${found.data()!.defaultPoints} pontos`);
    }

    const now = new Date();
    const challengeRef = found?.ref || challengeCol.doc(
      createHash('sha256').update(`challenge:${args.rallyId}:${title}`).digest('hex')
    );
    const scoreRefs = tribeIds.map(() => scoreCol.doc());
    if (!found) {
      tx.create(challengeRef, {
        rallyId: args.rallyId, title, description: null, defaultPoints: args.points,
        active: true, createdAt: now, updatedAt: now,
      });
    }
    tribes.forEach((tribe, index) => {
      tx.create(scoreRefs[index], {
        rallyId: args.rallyId,
        challengeId: challengeRef.id,
        targetType: 'tribe',
        targetNationId: null,
        targetTribeId: tribe.id,
        targetPersonId: null,
        snapshotNationId: tribe.data()!.nationId,
        snapshotTribeId: tribe.id,
        points: args.points,
        scoreDate: args.scoreDate,
        weekNumber: args.weekNumber,
        weekYear: args.weekYear,
        notes: args.notes || null,
        batchId,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      });
    });
    tx.create(marker, { rallyId: args.rallyId, payloadHash, recordIds: scoreRefs.map(ref => ref.id), createdAt: now });
    return { scoreLaunchIds: scoreRefs.map(ref => ref.id), duplicateIgnored: false };
  });
}
