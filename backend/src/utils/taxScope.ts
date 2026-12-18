import { Op } from 'sequelize';
import { getTenantContext, ROOT_TENANT_ID } from '../context/tenantContext';
import { CrossTenantAccessError } from './tenantGuard';
import { Tax } from '../models/tax';

/**
 * Builds a strict tenant filter condition for Tax queries.
 * Platform SuperAdmin receives cross-tenant visibility only when not scoping to a specific fleet.
 */
export function buildTaxTenantCondition(explicitTenantId?: string | null): Record<string, any> {
  const effectiveTenantId = explicitTenantId || getTenantContext()?.tenantId || ROOT_TENANT_ID;

  if (effectiveTenantId === ROOT_TENANT_ID) {
    return {
      [Op.or]: [{ tenantId: ROOT_TENANT_ID }, { tenantId: null }],
    };
  }

  return { tenantId: effectiveTenantId };
}

/**
 * Resolves the authorized Tax filter from an authenticated Express request.
 * Non-SuperAdmin callers are strictly locked to their token/context tenantId.
 */
export function getAuthorizedTaxFilterFromRequest(req: any): Record<string, any> {
  const ctx = getTenantContext();
  const isPlatformAdmin = Boolean(ctx?.isPlatformSuperAdmin);
  const headerTenantId = (
    req?.headers?.['x-tenant-id'] ||
    req?.headers?.['x-selected-tenant-id'] ||
    ''
  )
    .toString()
    .trim();

  if (isPlatformAdmin && !headerTenantId && (!ctx?.selectedTenantId || ctx.selectedTenantId === 'all')) {
    return {};
  }

  const targetTenantId = isPlatformAdmin && headerTenantId
    ? headerTenantId
    : ctx?.tenantId || req?.tenantId || ROOT_TENANT_ID;

  return buildTaxTenantCondition(targetTenantId);
}

/**
 * Verifies every supplied taxId belongs to the owning fleet tenant.
 * Throws CrossTenantAccessError (HTTP 403) if any tax record belongs to another fleet.
 */
export async function assertTaxesBelongToTenant(
  taxIds: string[],
  targetTenantId?: string | null
): Promise<void> {
  const cleanIds = [...new Set(taxIds.map((id) => String(id || '').trim()).filter(Boolean))];
  if (cleanIds.length === 0) return;

  const ctx = getTenantContext();
  if (ctx?.isPlatformSuperAdmin && !targetTenantId) return;

  const expectedTenant = targetTenantId || ctx?.tenantId || ROOT_TENANT_ID;
  const rows = await Tax.findAll({
    where: { taxId: { [Op.in]: cleanIds } },
    attributes: ['taxId', 'tenantId'],
  });

  if (rows.length !== cleanIds.length) {
    throw new CrossTenantAccessError('Forbidden: One or more referenced tax records were not found.');
  }

  for (const row of rows) {
    const rowTenant = (row as any).tenantId || ROOT_TENANT_ID;
    if (rowTenant !== expectedTenant) {
      throw new CrossTenantAccessError(
        `Access Denied: Tax '${row.taxId}' belongs to another fleet.`
      );
    }
  }
}
