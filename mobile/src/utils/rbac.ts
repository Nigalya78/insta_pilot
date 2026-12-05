/**
 * Role-Based Access Control (RBAC) helpers matching backend TenantRole rules.
 */

export function canManageCatalogue(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function canViewCostPrice(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function canAdjustInventory(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function canWriteOrdersAndCustomers(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "AGENT";
}

export function canRecordPayments(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "AGENT";
}

export function canProcessRefunds(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function canCancelOrRejectOrder(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}
