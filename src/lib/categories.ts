export const CATEGORIES = ['Produce', 'Dairy & Eggs', 'Meat & Seafood', 'Bakery', 'Frozen', 'Prepared', 'Breakfast', 'Pantry', 'Canned Goods', 'Condiments', 'Snacks', 'Beverages', 'Baby', 'Cleaning', 'Household', 'Personal Care', 'Pet', 'Other'] as const;
/** First match wins, so specific groups come before broad ones. */
const RULES: [string, RegExp][] = [
  ['Canned Goods', /\b(canned|cans? of)\b/],
  ['Meat & Seafood', /\bham\b/],
  ['Pantry', /\brice a roni\b/],
  ['Breakfast', /\b(fruit|froot) loops\b/],
  ['Frozen', /\bfrozen\b/],
  ['Pantry', /\bmac(aroni)? ?(&|and|n) ?cheese\b/],
  ['Produce', /\b(bell peppers?|baby (spinach|carrots?|kale|greens|arugula|potato(es)?|corn)|green beans|sweet potato(es)?)\b/],
  ['Baby', /\b(baby|infant|diapers?|nappy|nappies|formula|toddler|pacifier|wipes baby)\b/],
  ['Pet', /\b(pet|(?<!hot )dogs?|cats?|puppy|kitten|litter|kibble)\b/],
  ['Personal Care', /\b(shampoo|conditioner|toothpaste|toothbrush|deodorant|body wash|lotion|razors?|floss|sunscreen|hand soap|cosmetics?|hygiene|tampons?|pads)\b/],
  ['Cleaning', /\b(clean(er|ers|ing)|detergents?|bleach|dish soap|dishwasher|disinfect\w*|sponges?|laundry|softener|windex|lysol|clorox)\b/],
  ['Household', /\b(paper towels?|toilet paper|tissues?|napkins?|trash bags?|garbage bags?|foil|plastic wrap|parchment paper|batter(y|ies)|light ?bulbs?|candles?|zip ?loc|sandwich bags?)\b/],
  ['Frozen', /\b(frozen|ice[- ]creams?|popsicles?|sorbets?|gelato)\b/],
  ['Prepared', /\b(leftovers?|prepared|meal prep|homemade)\b/],
  ['Breakfast', /\b(cereals?|oat(s|meal)|granola|muesli|pancakes?|waffles?|syrups?|breakfasts?)\b/],
  ['Condiments', /\b(ketchup|mustard|mayo\w*|sauces?|salsas?|dressings?|vinegars?|jams?|jelly|jellies|spreads?|honey|peanut butter|relish|pickles?|condiments?|spices?|seasonings?|salt|pepper)\b/],
  ['Canned Goods', /\b(canned|cans? of|soups?|broths?|stock|beans?|chickpeas?|lentils?|tuna|tomato paste|legumes)\b/],
  ['Snacks', /\b(chips?|crisps|crackers?|cookies?|biscuits?|cand(y|ies)|chocolates?|popcorn|pretzels?|nuts?|almonds?|snacks?|bars?|trail mix|confectioner\w*)\b/],
  ['Beverages', /\b(water|juices?|sodas?|coffees?|teas?|beers?|wines?|drinks?|beverages?|kombucha|lemonade|seltzer|cola)\b/],
  ['Dairy & Eggs', /\b(milks?|cheeses?|yogh?urts?|butters?|creams?|eggs?|dair(y|ies)|cheddar|mozzarella|parmesan|creamer)\b/],
  ['Meat & Seafood', /\b(meats?|chicken|beef|pork|turkey|bacon|sausages?|ham|steaks?|fish|salmon|shrimp|seafoods?|lamb|deli)\b/],
  ['Bakery', /\b(breads?|bagels?|buns?|rolls|tortillas?|muffins?|croissants?|cakes?|pita|baker(y|ies))\b/],
  ['Pantry', /\b(pastas?|noodles?|spaghetti|macaroni|rice|flour|sugar|oils?|quinoa|couscous|baking|yeast|cornstarch|cereals and potatoes)\b/],
  ['Produce', /\b(apples?|bananas?|orange|oranges|berr(y|ies)|strawberr\w*|blueberr\w*|grapes?|lemons?|limes?|avocados?|tomato(es)?|potato(es)?|onions?|garlic|carrots?|lettuce|spinach|kale|broccoli|cucumbers?|peppers|celery|mushrooms?|zucchini|corn|herbs?|cilantro|parsley|basil|ginger|fruits?|vegetables?|salad|cabbage|squash|mango(es)?|pineapple|pears?|peach(es)?)\b/]
];
export const guessCategory = (text: string) => {
  const t = text.toLowerCase().replace(/[-_:]/g, ' ');
  return RULES.find(([, re]) => re.test(t))?.[0] ?? 'Other';
};
const LOC: Record<string, string> = {
  Produce: 'loc-fridge', 'Dairy & Eggs': 'loc-fridge', 'Meat & Seafood': 'loc-fridge', Prepared: 'loc-fridge', Frozen: 'loc-freezer',
  Condiments: 'loc-cabinets', Baby: 'loc-baby', Cleaning: 'loc-cleaning', Household: 'loc-household', 'Personal Care': 'loc-household', Pet: 'loc-household'
};
/** Suggested home for a category, falling back when the user has deleted that location. */
export const guessLocation = (category: string, ids: string[]) => {
  const want = LOC[category] ?? 'loc-pantry';
  return ids.includes(want) ? want : ids.includes('loc-pantry') ? 'loc-pantry' : ids[0] ?? '';
};
/** "2 milk", "milk x2", "3 cans black beans" */
export function parseQuick(input: string): { name: string; qty: number } {
  let s = input.trim().replace(/\s+/g, ' '), qty = 1;
  const a = s.match(/^(\d{1,3}(?:\.\d+)?)(?:\s*[x×]\s+|\s+)(?!(?:oz|g|kg|ml|l|lb|lbs|ct|pack|in|percent)\b)(\S.*)$/i), b = s.match(/^(.*\S)\s*[x×]\s?(\d{1,3})$/i);
  if (b) { s = b[1]; qty = +b[2]; } else if (a) { s = a[2].trim(); qty = +a[1]; }
  return { name: s.charAt(0).toUpperCase() + s.slice(1), qty: qty || 1 };
}
const STOP = new Set(['fresh', 'organic', 'large', 'small', 'whole', 'the', 'of', 'and', 'a', 'with', 'original', 'natural', 'cans', 'can', 'bag', 'box', 'bottle', 'pack', 'sliced', 'shredded', 'ground', 'dried', 'boneless', 'skinless']);
const stem = (w: string) => w.replace(/ies$/, 'y').replace(/(tomato|potato|mango|dish|peach|radish|box)es$/, '$1').replace(/([^s])s$/, '$1');
export const words = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(w => w && !STOP.has(w)).map(stem);
export const sameName = (a: string, b: string) => { const x = words(a).sort().join(' '); return !!x && x === words(b).sort().join(' '); };
