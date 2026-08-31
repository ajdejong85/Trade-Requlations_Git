import { prisma } from "./prisma";
import {
  EXCEPTION_OWNERS,
  EXCEPTION_SEVERITY,
  type ExceptionType,
} from "./constants";
import { writeAudit } from "./audit";

export function defaultDueDate(type: ExceptionType, openedAt = new Date()): Date {
  const days = type === "screening_hit" ? 7 : type === "invalid_hts" ? 14 : 21;
  const d = new Date(openedAt);
  d.setDate(d.getDate() + days);
  return d;
}

export async function openException(input: {
  type: ExceptionType;
  entityType: string;
  entityId: string;
  sourceRule: string;
  owner?: string;
  companyId?: string | null;
  incident?: boolean;
  dueDate?: Date;
}) {
  const existing = await prisma.exception.findFirst({
    where: {
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
      status: "open",
    },
  });
  if (existing) return existing;

  const openedAt = new Date();
  const created = await prisma.exception.create({
    data: {
      type: input.type,
      severity: EXCEPTION_SEVERITY[input.type],
      entityType: input.entityType,
      entityId: input.entityId,
      owner: input.owner ?? EXCEPTION_OWNERS[input.type],
      openedAt,
      dueDate: input.dueDate ?? defaultDueDate(input.type, openedAt),
      status: "open",
      sourceRule: input.sourceRule,
      incident: input.incident ?? false,
      companyId: input.companyId ?? null,
    },
  });
  await writeAudit({
    entityType: "Exception",
    entityId: created.id,
    field: "status",
    oldValue: null,
    newValue: "open",
    reason: `Opened ${input.type} via ${input.sourceRule}`,
  });
  return created;
}

export async function closeException(
  id: string,
  resolution: string,
  status: "closed" | "waived" = "closed",
) {
  const reason = resolution.trim();
  if (!reason) {
    throw new Error("Closing an exception requires a reason.");
  }
  const current = await prisma.exception.findUnique({ where: { id } });
  if (!current) throw new Error("Exception not found.");
  const updated = await prisma.exception.update({
    where: { id },
    data: { status, resolution: reason },
  });
  await writeAudit({
    entityType: "Exception",
    entityId: id,
    field: "status",
    oldValue: current.status,
    newValue: status,
    reason,
  });
  return updated;
}

export async function openCount() {
  return prisma.exception.count({ where: { status: "open" } });
}
