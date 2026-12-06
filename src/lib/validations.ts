import { z } from 'zod';

export const CategoryEnum = z.enum(['jovem', 'membro', 'obreiro', 'colaborador']);
export const RoleEnum = z.enum(['participante', 'lider_tribo', 'lider_nacao']);
export const TargetTypeEnum = z.enum(['nation', 'tribe', 'person']);

export const personSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter no mínimo 2 caracteres'),
  nationId: z.string().min(1, 'Selecione uma nação'),
  tribeId: z.string().min(1, 'Selecione uma tribo'),
  category: CategoryEnum,
  role: RoleEnum,
  active: z.boolean().optional(),
});

export const challengeSchema = z.object({
  title: z.string().trim().min(3, 'O título deve ter no mínimo 3 caracteres'),
  description: z.string().trim().optional(),
  defaultPoints: z.coerce.number().int().positive('Os pontos devem ser um número inteiro positivo'),
});

export const scoreLaunchSchema = z
  .object({
    challengeId: z.string().nullable().optional(),
    challengeTitle: z.string().trim().min(2, 'Informe o nome do desafio').nullable().optional(),
    targetType: TargetTypeEnum,
    targetId: z.string().min(1, 'Alvo da pontuação é obrigatório').optional(),
    targetIds: z.array(z.string().min(1)).min(1).max(100).optional(),
    points: z.coerce.number().int().positive('Os pontos devem ser um número inteiro positivo'),
    scoreDate: z.string().datetime({ offset: true }).nullable().optional(),
    notes: z.string().trim().nullable().optional(),
    idempotencyKey: z.string().min(1).max(128).nullable().optional(),
  })
  .refine((data) => !!data.challengeId || !!data.challengeTitle, {
    message: 'Escreva o nome do desafio',
    path: ['challengeTitle'],
  })
  .superRefine((data, context) => {
    if (data.targetIds) {
      if (data.targetType !== 'tribe' || data.targetId || !data.idempotencyKey ||
          new Set(data.targetIds).size !== data.targetIds.length) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['targetIds'], message: 'Seleção de tribos inválida' });
      }
      if (!data.scoreDate) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['scoreDate'], message: 'Data obrigatória para lançamento em lote' });
      }
    } else if (!data.targetId) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['targetId'], message: 'Alvo da pontuação é obrigatório' });
    }
  });

export const leaderScoreLaunchSchema = z.object({
  leaderId: z.string().min(1, 'Líder é obrigatório'),
  points: z.coerce.number().int().positive('A quantidade de pontos deve ser um número inteiro positivo'),
  reason: z.string().trim().min(3, 'O motivo do lançamento é obrigatório (mínimo 3 caracteres)'),
  scoreDate: z.string().datetime({ offset: true }).nullable().optional(),
  idempotencyKey: z.string().nullable().optional(),
});

export const penaltyLaunchSchema = z.object({
  targetType: z.enum(['nation', 'tribe']),
  targetId: z.string().min(1, 'Selecione a nação ou tribo'),
  points: z.number().int().positive('Informe pontos inteiros e positivos').max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(3, 'Informe o motivo da penalidade').max(500),
  scoreDate: z.string().datetime({ offset: true }),
  idempotencyKey: z.string().min(1).max(128),
});

export const voidScoreSchema = z.object({
  launchType: z.enum(['challenge', 'penalty', 'leader']),
  launchId: z.string().min(1, 'ID do lançamento é obrigatório'),
  reason: z.string().trim().min(3, 'O motivo da anulação/estorno é obrigatório'),
});
