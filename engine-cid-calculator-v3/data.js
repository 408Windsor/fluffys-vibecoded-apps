// Shared multi-brand engine catalog registry.
// Each ./brands/<brand>.js file pushes a module onto window.ECID_BRAND_MODULES:
//   { brand: string, families: string[], familyIntroYear: Record<string, number>, engines: Engine[] }
(function (global) {
  'use strict';

  const modules = Array.isArray(global.ECID_BRAND_MODULES) ? global.ECID_BRAND_MODULES : [];
  const ENGINE_CATALOG = [];
  const ENGINE_BRANDS = [];
  const ENGINE_FAMILIES = ['All'];
  const ENGINE_FAMILY_INTRO_YEAR = {};

  const seenBrands = new Set();
  const seenFamilies = new Set();

  for (const mod of modules) {
    if (!mod || !Array.isArray(mod.engines)) continue;

    if (mod.brand && !seenBrands.has(mod.brand)) {
      seenBrands.add(mod.brand);
      ENGINE_BRANDS.push(mod.brand);
    }

    if (Array.isArray(mod.families)) {
      for (const fam of mod.families) {
        if (fam && fam !== 'All' && !seenFamilies.has(fam)) {
          seenFamilies.add(fam);
          ENGINE_FAMILIES.push(fam);
        }
      }
    }

    if (mod.familyIntroYear && typeof mod.familyIntroYear === 'object') {
      Object.assign(ENGINE_FAMILY_INTRO_YEAR, mod.familyIntroYear);
    }

    for (const eng of mod.engines) {
      if (!eng) continue;
      if (!eng.brand && mod.brand) eng.brand = mod.brand;
      if (!Number.isFinite(eng.pinHeightIn)) {
        eng.pinHeightIn = Number((eng.deckHeightIn - eng.strokeIn / 2 - eng.rodLengthIn).toFixed(3));
      }
      if (!Array.isArray(eng.crankSwaps)) eng.crankSwaps = [];
      if (!Array.isArray(eng.boreSwaps)) eng.boreSwaps = [];
      if (!Array.isArray(eng.deckSwaps)) eng.deckSwaps = [];
      for (const bs of eng.boreSwaps) {
        if (!Number.isFinite(bs.boreIn) && Number.isFinite(bs.baseBoreIn)) {
          bs.boreIn = bs.baseBoreIn;
        }
      }
      if (!seenBrands.has(eng.brand)) {
        seenBrands.add(eng.brand);
        ENGINE_BRANDS.push(eng.brand);
      }
      if (eng.family && !seenFamilies.has(eng.family)) {
        seenFamilies.add(eng.family);
        ENGINE_FAMILIES.push(eng.family);
      }
      ENGINE_CATALOG.push(eng);
    }
  }

  global.ENGINE_CATALOG = ENGINE_CATALOG;
  // Backward-compatible alias consumed by older tooling or scripts
  global.FORD_ENGINES = ENGINE_CATALOG;
  global.ENGINE_BRANDS = ENGINE_BRANDS;
  global.ENGINE_FAMILIES = ENGINE_FAMILIES;
  global.ENGINE_FAMILY_INTRO_YEAR = ENGINE_FAMILY_INTRO_YEAR;
})(window);
