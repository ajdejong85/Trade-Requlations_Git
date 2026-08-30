import { prisma } from "./prisma";
import { ACTOR } from "./constants";

export async function writeAudit(input: {
  entityType: string;
  entityId: string;
  field?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
  documentId?: string | null;
  actor?: string;
}) {
  return prisma.auditEvent.create({
    data: {
      actor: input.actor ?? ACTOR,
      entityType: input.entityType,
      entityId: input.entityId,
      field: input.field ?? null,
      oldValue: input.oldValue ?? null,
      newValue: input.newValue ?? null,
      reason: input.reason ?? null,
      documentId: input.documentId ?? null,
    },
  });
}

export async function listAudit(entityType?: string, entityId?: string) {
  return prisma.auditEvent.findMany({
    where: {
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
    },
    orderBy: { timestamp: "desc" },
    take: 500,
  });
}
