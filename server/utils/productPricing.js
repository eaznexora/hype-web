/**
 * Shared size-based pricing & CSV serialization utilities for Products, Bulk CSV, and Orders.
 */

function toOptionalPositiveNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function normalizeSizePricingArray(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const size = String(item.size || '').trim();
    if (!size) continue;
    const key = size.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const sellingPrice = toOptionalPositiveNumber(
      item.sellingPrice !== undefined ? item.sellingPrice : item.price
    );
    const mrp = toOptionalPositiveNumber(
      item.mrp !== undefined ? item.mrp : item.originalPrice
    );
    const stock = toOptionalPositiveNumber(item.stock);

    if (sellingPrice !== null || mrp !== null || stock !== null) {
      out.push({ size, sellingPrice, mrp, stock });
    }
  }
  return out;
}

function resolveSizePricing(product, requestedSize) {
  const basePrice = Number(product && product.price) || 0;
  const baseMrp =
    product && product.originalPrice !== undefined && product.originalPrice !== null
      ? Number(product.originalPrice)
      : null;
  const baseStock =
    product && product.stock !== undefined && product.stock !== null
      ? Number(product.stock)
      : 0;

  const list = Array.isArray(product && product.sizePricing) ? product.sizePricing : [];
  const target = requestedSize ? String(requestedSize).trim().toLowerCase() : '';

  const entry = target
    ? list.find((e) => e && e.size && String(e.size).trim().toLowerCase() === target)
    : null;

  if (!entry) {
    return {
      price: basePrice,
      originalPrice: baseMrp,
      stock: baseStock,
      matchedSize: requestedSize ? String(requestedSize).trim() : '',
      hasSizeOverride: false,
    };
  }

  return {
    price: entry.sellingPrice !== null && entry.sellingPrice !== undefined ? Number(entry.sellingPrice) : basePrice,
    originalPrice: entry.mrp !== null && entry.mrp !== undefined ? Number(entry.mrp) : baseMrp,
    stock: entry.stock !== null && entry.stock !== undefined ? Number(entry.stock) : baseStock,
    matchedSize: entry.size,
    hasSizeOverride: true,
  };
}

function computePriceSummary(product) {
  const basePrice = Number(product && product.price) || 0;
  const sizes = Array.isArray(product && product.sizeVariants) ? product.sizeVariants : [];
  const entries = Array.isArray(product && product.sizePricing) ? product.sizePricing : [];

  if (entries.length === 0) {
    return { minPrice: basePrice, maxPrice: basePrice, hasPriceRange: false };
  }

  const activePrices = [];
  if (sizes.length > 0) {
    sizes.forEach((s) => {
      activePrices.push(resolveSizePricing(product, s).price);
    });
  } else {
    activePrices.push(basePrice);
    entries.forEach((e) => {
      if (e && e.sellingPrice !== null && e.sellingPrice !== undefined) {
        activePrices.push(Number(e.sellingPrice));
      }
    });
  }

  if (activePrices.length === 0) {
    return { minPrice: basePrice, maxPrice: basePrice, hasPriceRange: false };
  }

  const minPrice = Math.min(...activePrices);
  const maxPrice = Math.max(...activePrices);
  return {
    minPrice,
    maxPrice,
    hasPriceRange: maxPrice > minPrice,
  };
}

/**
 * Parses sizeVariants strings supporting both plain ("S,M,L,XL") and priced ("UK8:12500|UK9:13000:14999:8") tokens.
 */
function parseSizesAndPricingInput(rawSizes) {
  const empty = { sizeVariants: [], sizePricing: [], hasPricingEntries: false };
  if (rawSizes === undefined || rawSizes === null) return empty;
  const str = String(rawSizes).trim();
  if (!str) return empty;

  let tokens = [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        const sizeVariants = [];
        const rawPricing = [];
        for (const el of parsed) {
          if (typeof el === 'string' && el.trim()) {
            tokens.push(el.trim());
          } else if (el && typeof el === 'object' && el.size) {
            const sz = String(el.size).trim();
            if (sz) {
              sizeVariants.push(sz);
              rawPricing.push(el);
            }
          }
        }
        if (sizeVariants.length > 0) {
          const sizePricing = normalizeSizePricingArray(rawPricing);
          return {
            sizeVariants,
            sizePricing,
            hasPricingEntries: sizePricing.length > 0,
          };
        }
      }
    } catch (_) {}
  }

  if (tokens.length === 0) {
    tokens = str.split(/[;,|]/).map((s) => s.trim()).filter(Boolean);
  }

  const sizeVariants = [];
  const rawPricing = [];

  for (const tok of tokens) {
    if (tok.includes(':')) {
      const parts = tok.split(':');
      const sz = (parts[0] || '').trim();
      if (!sz) continue;
      sizeVariants.push(sz);
      const sellingPrice = toOptionalPositiveNumber(parts[1] !== undefined ? parts[1].trim() : '');
      const mrp = toOptionalPositiveNumber(parts[2] !== undefined ? parts[2].trim() : '');
      const stock = toOptionalPositiveNumber(parts[3] !== undefined ? parts[3].trim() : '');
      if (sellingPrice !== null || mrp !== null || stock !== null) {
        rawPricing.push({ size: sz, sellingPrice, mrp, stock });
      }
    } else {
      sizeVariants.push(tok);
    }
  }

  const sizePricing = normalizeSizePricingArray(rawPricing);
  return {
    sizeVariants,
    sizePricing,
    hasPricingEntries: sizePricing.length > 0,
  };
}

/**
 * Serializes sizes + optional per-size overrides for CSV export & templates without adding extra columns.
 */
function serializeSizesWithPricing(product) {
  const sizes = Array.isArray(product && product.sizeVariants)
    ? product.sizeVariants.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const pricingList = normalizeSizePricingArray(product && product.sizePricing);

  if (sizes.length === 0 && pricingList.length === 0) return '';

  const pricingMap = new Map(pricingList.map((e) => [e.size.toLowerCase(), e]));
  const orderedSizes = sizes.length > 0 ? sizes : pricingList.map((e) => e.size);

  if (pricingMap.size === 0) {
    return orderedSizes.join(',');
  }

  return orderedSizes
    .map((sz) => {
      const entry = pricingMap.get(sz.toLowerCase());
      if (!entry) return sz;
      const p = entry.sellingPrice !== null && entry.sellingPrice !== undefined ? String(entry.sellingPrice) : '';
      const m = entry.mrp !== null && entry.mrp !== undefined ? String(entry.mrp) : '';
      const st = entry.stock !== null && entry.stock !== undefined ? String(entry.stock) : '';
      if (!m && !st) return `${sz}:${p}`;
      if (!st) return `${sz}:${p}:${m}`;
      return `${sz}:${p}:${m}:${st}`;
    })
    .join('|');
}

module.exports = {
  normalizeSizePricingArray,
  resolveSizePricing,
  computePriceSummary,
  parseSizesAndPricingInput,
  serializeSizesWithPricing,
};
