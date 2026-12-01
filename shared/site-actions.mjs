const actions = new Map([
  ['/#products', 'products_nav_click'],
  ['/#case-studies', 'case_studies_click'],
  ['/#about', 'about_nav_click'],
  ['/southeast-asia-garment-factory/', 'factory_click'],
  ['/products/chef-wear/', 'chef_wear_click'],
  ['/products/aprons/', 'aprons_click'],
  ['/products/casuals/', 'casuals_click'],
]);

export const siteClickEvents = [...actions.values()];

export function siteActionForHref(href) {
  if (typeof href !== 'string') return undefined;
  const path = href.startsWith('#') ? '/' + href : href;
  return actions.get(path);
}
