const { PROTECTED_ROLE } = require("../constants/protectedRoles");
const {
  roleHasPermission,
} = require("../services/spreadsheets/spreadsheetAccessPolicy");

const VIEW_ORDER_WITHOUT_CATEGORY = "view_order_without_category";

function isDeveloperAdminRole(roleNameRaw) {
  const normalized = String(roleNameRaw || "")
    .toLowerCase()
    .trim();
  if (normalized === PROTECTED_ROLE) return true;
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.includes("developer") && tokens.includes("admin");
}

async function canViewOrdersWithoutCategory(user) {
  if (!user) return false;
  if (isDeveloperAdminRole(user.role_name)) return true;
  return roleHasPermission(user.role_id, VIEW_ORDER_WITHOUT_CATEGORY);
}

function applyDepartmentAndUncategorizedFilter(
  query,
  departmentCategoryIds,
  canViewWithoutCategory
) {
  if (departmentCategoryIds.length > 0) {
    query.andWhere(function () {
      this.whereIn("category.id", departmentCategoryIds);
      if (canViewWithoutCategory) {
        this.orWhereNull("orders.child_category_id");
      }
    });
    return query;
  }

  if (!canViewWithoutCategory) {
    query.whereNotNull("orders.child_category_id");
  }
  return query;
}

function hideUncategorizedOrders(query, canViewWithoutCategory) {
  if (!canViewWithoutCategory) {
    query.whereNotNull("orders.child_category_id");
  }
  return query;
}

module.exports = {
  VIEW_ORDER_WITHOUT_CATEGORY,
  canViewOrdersWithoutCategory,
  applyDepartmentAndUncategorizedFilter,
  hideUncategorizedOrders,
};
