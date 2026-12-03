const mongoose = require('mongoose');

/**
 * Normalize an ObjectId or populated doc to string ID.
 */
function idToStr(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
}

/**
 * Sort comparator for sibling categories.
 */
function compareCategories(a, b) {
  const orderA = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 0;
  const orderB = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 0;
  if (orderA !== orderB) return orderA - orderB;
  return String(a.name || '').localeCompare(String(b.name || ''));
}

/**
 * Build a nested 3-level category tree from flat category objects.
 */
function buildCategoryTree(flatCategories = []) {
  const sorted = [...flatCategories].sort(compareCategories);
  const nodeMap = new Map();

  sorted.forEach((cat) => {
    const id = idToStr(cat._id);
    nodeMap.set(id, {
      ...cat,
      level: cat.level || (cat.parent ? 2 : 1),
      children: [],
    });
  });

  const roots = [];
  sorted.forEach((cat) => {
    const id = idToStr(cat._id);
    const parentId = idToStr(cat.parent);
    const node = nodeMap.get(id);
    if (parentId && nodeMap.has(parentId) && parentId !== id) {
      nodeMap.get(parentId).children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
}

/**
 * Collect the target category ID plus all descendant category IDs.
 */
function collectDescendantIds(rootCat, allCategories = []) {
  if (!rootCat) return [];
  const rootId = idToStr(rootCat._id);
  const ids = new Set([rootId]);

  // Direct ancestor match first
  allCategories.forEach((c) => {
    const anc = Array.isArray(c.ancestors) ? c.ancestors.map(idToStr) : [];
    if (anc.includes(rootId) || idToStr(c.parent) === rootId) {
      ids.add(idToStr(c._id));
    }
  });

  // Fallback BFS in case any legacy docs lack populated ancestors
  let added = true;
  while (added) {
    added = false;
    allCategories.forEach((c) => {
      const cid = idToStr(c._id);
      const pid = idToStr(c.parent);
      if (pid && ids.has(pid) && !ids.has(cid)) {
        ids.add(cid);
        added = true;
      }
    });
  }

  return Array.from(ids).map((id) =>
    mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : id
  );
}

/**
 * Build ordered breadcrumb array from root ancestor to target category.
 */
function buildCategoryBreadcrumbs(targetCat, allCategories = []) {
  if (!targetCat) return [];
  const byId = new Map(allCategories.map((c) => [idToStr(c._id), c]));
  const trail = [];
  const seen = new Set();

  if (Array.isArray(targetCat.ancestors) && targetCat.ancestors.length > 0) {
    targetCat.ancestors.forEach((ancId) => {
      const id = idToStr(ancId);
      const doc = byId.get(id);
      if (doc && !seen.has(id)) {
        seen.add(id);
        trail.push({
          _id: doc._id,
          name: doc.name,
          slug: doc.slug,
          level: doc.level || 1,
        });
      }
    });
  } else {
    // Walk parent chain fallback
    const stack = [];
    let curParent = idToStr(targetCat.parent);
    while (curParent && byId.has(curParent) && !seen.has(curParent)) {
      seen.add(curParent);
      const pDoc = byId.get(curParent);
      stack.unshift({
        _id: pDoc._id,
        name: pDoc.name,
        slug: pDoc.slug,
        level: pDoc.level || 1,
      });
      curParent = idToStr(pDoc.parent);
    }
    trail.push(...stack);
  }

  trail.push({
    _id: targetCat._id,
    name: targetCat.name,
    slug: targetCat.slug,
    level: targetCat.level || (targetCat.parent ? 2 : 1),
  });

  return trail;
}

/**
 * Look up a single Category by ObjectId, exact slug, or case-insensitive name.
 */
async function findCategoryRef(CategoryModel, refValue, parentId = null) {
  if (!refValue) return null;
  const raw = String(refValue).trim();
  if (!raw) return null;

  if (mongoose.Types.ObjectId.isValid(raw)) {
    const byId = await CategoryModel.findById(raw).lean();
    if (byId) return byId;
  }

  const normalizedSlug = raw.toLowerCase();
  const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const query = {
    $or: [{ slug: normalizedSlug }, { name: new RegExp(`^${escaped}$`, 'i') }],
  };
  if (parentId) {
    const scoped = await CategoryModel.findOne({ ...query, parent: parentId }).lean();
    if (scoped) return scoped;
  }
  return CategoryModel.findOne(query).lean();
}

/**
 * Resolve Level 1 (category), Level 2 (subcategory), and Level 3 (subSubcategory)
 * consistently for Product creation, editing, and bulk import.
 */
async function resolveProductCategoryChain(
  CategoryModel,
  { category, subcategory, subSubcategory } = {}
) {
  let l3Doc = subSubcategory ? await findCategoryRef(CategoryModel, subSubcategory) : null;
  let l2Doc = subcategory ? await findCategoryRef(CategoryModel, subcategory) : null;
  let l1Doc = category ? await findCategoryRef(CategoryModel, category) : null;

  // Handle single-field deep assignment (e.g. a Level 2/3 slug passed in `category`)
  const deepestExplicit = l3Doc || l2Doc || l1Doc;
  if (deepestExplicit) {
    const level = deepestExplicit.level || (deepestExplicit.parent ? 2 : 1);
    if (level === 3) {
      l3Doc = deepestExplicit;
      if (!l2Doc && deepestExplicit.parent) {
        l2Doc = await CategoryModel.findById(deepestExplicit.parent).lean();
      }
      if (!l1Doc && l2Doc && l2Doc.parent) {
        l1Doc = await CategoryModel.findById(l2Doc.parent).lean();
      } else if (!l1Doc && Array.isArray(deepestExplicit.ancestors) && deepestExplicit.ancestors[0]) {
        l1Doc = await CategoryModel.findById(deepestExplicit.ancestors[0]).lean();
      }
    } else if (level === 2) {
      l2Doc = deepestExplicit;
      if (!l1Doc && deepestExplicit.parent) {
        l1Doc = await CategoryModel.findById(deepestExplicit.parent).lean();
      }
    } else if (level === 1 && !l1Doc) {
      l1Doc = deepestExplicit;
    }
  }

  // Ensure L1 fallback if none was found
  if (!l1Doc) {
    l1Doc =
      (await CategoryModel.findOne({ level: 1 }).sort({ displayOrder: 1, name: 1 }).lean()) ||
      (await CategoryModel.findOne().lean());
  }

  return {
    category: l1Doc ? l1Doc._id : null,
    subcategory: l2Doc ? l2Doc._id : null,
    subSubcategory: l3Doc ? l3Doc._id : null,
  };
}

module.exports = {
  idToStr,
  compareCategories,
  buildCategoryTree,
  collectDescendantIds,
  buildCategoryBreadcrumbs,
  findCategoryRef,
  resolveProductCategoryChain,
};
