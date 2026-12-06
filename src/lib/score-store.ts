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
      if (existing.data()!.kind === 'PENALTY') throw Object.assign(new Error('Chave de lançamento já usada para penalidade'), { status: 409 });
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

/** Records an auditable deduction without creating a challenge. */
export async function createPenaltyLaunch(args: {
  rallyId: string;
  targetType: 'nation' | 'tribe';
  targetId: string;
  points: number;
  reason: string;
  scoreDate: Date;
  weekNumber: number;
  weekYear: number;
  idempotencyKey: string;
}) {
  const db = firestore();
  const scoreCol = db.collection('scoreLaunches');
  const scoreRef = scoreCol.doc();
  const marker = db.collection('idempotencyKeys').doc(
    createHash('sha256').update(`scoreLaunch:${args.idempotencyKey}`).digest('hex')
  );
  const payloadHash = createHash('sha256').update(JSON.stringify({
    rallyId: args.rallyId,
    targetType: args.targetType,
    targetId: args.targetId,
    points: args.points,
    reason: args.reason,
    scoreDate: args.scoreDate.toISOString(),
  })).digest('hex');

  return db.runTransaction(async tx => {
    const existing = await tx.get(marker);
    if (existing.exists) {
      const saved = existing.data()!;
      if (saved.kind !== 'PENALTY' || saved.rallyId !== args.rallyId || saved.payloadHash !== payloadHash) {
        throw Object.assign(new Error('Chave de lançamento já usada para outra pontuação'), { status: 409 });
      }
      const previous = await tx.get(scoreCol.doc(saved.recordId));
      if (!previous.exists) throw Object.assign(new Error('Lançamento anterior não encontrado'), { status: 409 });
      return { penalty: { id: previous.id, ...fromFirestore(previous.data()) }, duplicateIgnored: true };
    }

    const targetRef = db.collection(args.targetType === 'nation' ? 'nations' : 'tribes').doc(args.targetId);
    const [rally, target] = await Promise.all([
      tx.get(db.collection('rallies').doc(args.rallyId)),
      tx.get(targetRef),
    ]);
    if (!rally.exists || rally.data()!.isActive !== true) {
      throw Object.assign(new Error('Rally ativo não encontrado'), { status: 400 });
    }
    if (!target.exists || target.data()!.rallyId !== args.rallyId) {
      throw Object.assign(new Error('Nação ou tribo não pertence ao Rally ativo'), { status: 400 });
    }

    const now = new Date();
    const row = {
      rallyId: args.rallyId,
      kind: 'PENALTY',
      challengeId: null,
      targetType: args.targetType,
      targetNationId: args.targetType === 'nation' ? args.targetId : null,
      targetTribeId: args.targetType === 'tribe' ? args.targetId : null,
      targetPersonId: null,
      snapshotNationId: args.targetType === 'nation' ? args.targetId : target.data()!.nationId,
      snapshotTribeId: args.targetType === 'tribe' ? args.targetId : null,
      points: -args.points,
      reason: args.reason,
      scoreDate: args.scoreDate,
      weekNumber: args.weekNumber,
      weekYear: args.weekYear,
      notes: null,
      idempotencyKey: args.idempotencyKey,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };
    tx.create(scoreRef, row);
    tx.create(marker, { kind: 'PENALTY', recordId: scoreRef.id, rallyId: args.rallyId, payloadHash, createdAt: now });
    return { penalty: { id: scoreRef.id, ...row }, duplicateIgnored: false };
  });
}
