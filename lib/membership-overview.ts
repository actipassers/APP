import type {
  Application,
  Membership,
  Passer,
  Payment,
  Program,
} from "./types";
import {
  findMembershipForPasser,
  getMembershipInfo,
} from "./membership";
import { getApplicationWorkflowState, isDraftApplication } from "./workflow";

export type MembershipOverviewBatch = {
  batch: string;
  active: number;
  expiring: number;
  expired: number;
  total: number;
};

export type MembershipOverviewProgram = {
  code: string;
  name: string;
  active: number;
  total: number;
  batches: MembershipOverviewBatch[];
};

export type MembershipOverviewData = {
  pendingApplications: number;
  totalPassers: number;
  activeMembers: number;
  expiringMembers: number;
  expiredMembers: number;
  groups: MembershipOverviewProgram[];
};

type MutableBatchGroup = MembershipOverviewBatch;

type MutableProgramGroup = {
  code: string;
  active: number;
  total: number;
  batches: Map<string, MutableBatchGroup>;
};

/**
 * Build the admin-only Membership overview from the same records used by the
 * applications and renewals pages. Dates are evaluated in Asia/Manila by
 * getMembershipInfo; active includes members who are expiring soon.
 */
export function buildMembershipOverview({
  applications,
  payments,
  passers,
  memberships,
  programs,
  now = new Date(),
}: {
  applications: Application[];
  payments: Payment[];
  passers: Passer[];
  memberships: Membership[];
  programs: Program[];
  now?: Date;
}): MembershipOverviewData {
  const pendingApplications = applications.filter((application) => {
    if (isDraftApplication(application)) return false;
    const state = getApplicationWorkflowState(application, payments);
    return state === "awaiting_proof" || state === "awaiting_review";
  }).length;

  let activeMembers = 0;
  let expiringMembers = 0;
  let expiredMembers = 0;
  const groups = new Map<string, MutableProgramGroup>();

  for (const passer of passers) {
    const code = passer.program_code.trim().toUpperCase() || "UNASSIGNED";
    const batch = passer.batch.trim() || "Unassigned";
    const membership = findMembershipForPasser(memberships, passer);
    const info = getMembershipInfo(membership, now);

    if (info.isActive) activeMembers += 1;
    if (info.state === "expiring") expiringMembers += 1;
    if (info.state === "expired") expiredMembers += 1;

    let group = groups.get(code);
    if (!group) {
      group = { code, active: 0, total: 0, batches: new Map() };
      groups.set(code, group);
    }
    group.active += info.isActive ? 1 : 0;
    group.total += 1;

    let batchGroup = group.batches.get(batch);
    if (!batchGroup) {
      batchGroup = { batch, active: 0, expiring: 0, expired: 0, total: 0 };
      group.batches.set(batch, batchGroup);
    }
    batchGroup.active += info.isActive ? 1 : 0;
    batchGroup.expiring += info.state === "expiring" ? 1 : 0;
    batchGroup.expired += info.state === "expired" ? 1 : 0;
    batchGroup.total += 1;
  }

  const programOrder = new Map(
    programs.map((program, index) => [program.code.toUpperCase(), index]),
  );
  const programNames = new Map(
    programs.map((program) => [
      program.code.toUpperCase(),
      program.display_name || program.heading_label || program.code,
    ]),
  );

  const programGroups = Array.from(groups.values())
    .map((group) => ({
      code: group.code,
      name: programNames.get(group.code) || group.code,
      active: group.active,
      total: group.total,
      batches: Array.from(group.batches.values()).sort((a, b) =>
        a.batch.localeCompare(b.batch, undefined, { numeric: true }),
      ),
    }))
    .sort((a, b) => {
      const aOrder = programOrder.get(a.code) ?? 999;
      const bOrder = programOrder.get(b.code) ?? 999;
      return aOrder - bOrder || a.code.localeCompare(b.code);
    });

  return {
    pendingApplications,
    totalPassers: passers.length,
    activeMembers,
    expiringMembers,
    expiredMembers,
    groups: programGroups,
  };
}
